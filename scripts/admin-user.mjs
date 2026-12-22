import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { spawnSync } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hashPassword } from '../src/lib/server/password.ts';
import { getDatabaseId, projectRoot } from './cloudflare-db.mjs';

const { values, positionals } = parseArgs({ options: {
  email: { type: 'string' }, nombre: { type: 'string' }, remote: { type: 'boolean', default: false },
  mode: { type: 'string' },
  'password-stdin': { type: 'boolean', default: false },
  database: { type: 'string' },
  'persist-to': { type: 'string' },
}, allowPositionals: true });
const [action] = positionals;
if (!['create', 'reset-password'].includes(action) || !values.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email) || values.email.length > 254 || (action === 'create' && !values.nombre?.trim())) {
  console.error('Uso: pnpm admin:user create --email correo --nombre "Nombre" [--remote]\n     pnpm admin:user reset-password --email correo [--remote]\nLa contraseña se pide sin mostrarla. Para automatización: --password-stdin.');
  process.exit(1);
}
let password;
if (values['password-stdin']) {
  let input = '';
  for await (const chunk of process.stdin) { input += chunk; if (input.length > 1024) throw new Error('Entrada demasiado larga.'); }
  password = input.replace(/\r?\n$/, '');
} else {
  if (!process.stdin.isTTY) throw new Error('Usa una terminal interactiva o --password-stdin.');
  let muted = false;
  const output = new Writable({ write(chunk, encoding, callback) { if (!muted) process.stdout.write(chunk, encoding); callback(); } });
  const prompt = createInterface({ input: process.stdin, output, terminal: true });
  process.stdout.write('Contraseña nueva (12–128 caracteres): ');
  muted = true;
  password = await prompt.question('');
  process.stdout.write('\nRepite la contraseña: ');
  const confirmation = await prompt.question('');
  prompt.close(); process.stdout.write('\n');
  if (password !== confirmation) throw new Error('Las contraseñas no coinciden.');
}
const hash = await hashPassword(password);
password = undefined;
const email = values.email.toLowerCase().trim();
const batch = action === 'create'
  ? [{ sql: 'INSERT INTO usuarios (id,email,nombre,password_hash,rol_id) VALUES (?,?,?,?,?)', params: [crypto.randomUUID(), email, values.nombre.trim(), hash, 'administrador'] }]
  : [
      { sql: 'UPDATE usuarios SET password_hash=? WHERE email=? AND activo=1', params: [hash, email] },
      { sql: 'UPDATE sesiones SET revocada=1 WHERE usuario_id IN (SELECT id FROM usuarios WHERE email=?)', params: [email] },
    ];
const mode = values.mode || (values.remote ? 'production' : 'development');
const databaseId = values.database || await getDatabaseId({ mode, remote: values.remote });
const directory = await mkdtemp(join(tmpdir(), 'corazones-admin-'));
try {
  const file = join(directory, 'usuario.json');
  await writeFile(file, JSON.stringify({ batch }), { mode: 0o600 });
  const args = ['exec', 'cf', 'd1', 'raw', databaseId, '--quiet', '--body:file', file];
  if (values.mode) args.push('--mode', values.mode);
  if (!values.remote) args.push('--local');
  if (values['persist-to']) args.push('--persist-to', values['persist-to']);
  const result = spawnSync('pnpm', args, { cwd: projectRoot, encoding: 'utf8', env: { ...process.env, CLOUDFLARE_TELEMETRY_DISABLED: '1' } });
  if (result.status !== 0) throw new Error('No se pudo actualizar el usuario. Comprueba las migraciones, el correo y tu acceso a D1.');
  const output = JSON.parse(result.stdout);
  if (action === 'reset-password' && output[0]?.meta?.changes !== 1) throw new Error('No existe un usuario activo con ese correo.');
  console.log(action === 'create' ? 'Administrador creado.' : 'Contraseña restablecida y sesiones revocadas.');
} finally { await rm(directory, { recursive: true, force: true }); }
