import { scryptAsync } from '@noble/hashes/scrypt.js';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';

// Configuración scrypt de OWASP con 16 MiB, compatible con Workers.
const options = { N: 16384, r: 8, p: 5, dkLen: 32, maxmem: 32 * 1024 * 1024 };
export function validPassword(password: string): boolean {
  return password.length >= 12 && password.length <= 128;
}
export async function hashPassword(password: string): Promise<string> {
  if (!validPassword(password)) throw new Error('Usa una contraseña de entre 12 y 128 caracteres.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await scryptAsync(password, salt, options);
  return `scrypt$16384$8$5$${bytesToHex(salt)}$${bytesToHex(hash)}`;
}
export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, n, r, p, salt, expected] = encoded.split('$');
  if (algorithm !== 'scrypt' || n !== '16384' || r !== '8' || p !== '5' || !/^[a-f0-9]{32}$/.test(salt ?? '') || !/^[a-f0-9]{64}$/.test(expected ?? '')) return false;
  const actual = await scryptAsync(password, hexToBytes(salt), options);
  const target = hexToBytes(expected);
  let difference = 0;
  for (let i = 0; i < actual.length; i++) difference |= actual[i] ^ target[i];
  return difference === 0;
}
