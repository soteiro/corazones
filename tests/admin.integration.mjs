import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SignJWT, decodeJwt } from 'jose';
import { hashPassword, verifyPassword } from '../src/lib/server/password.ts';

const cwd = dirname(dirname(fileURLToPath(import.meta.url)));
const directory = await mkdtemp(join(tmpdir(), 'corazones-admin-test-'));
const stateDir = join(directory, 'state');
const databaseId = crypto.randomUUID();
const secret = crypto.randomUUID() + crypto.randomUUID();
const password = 'Una clave de prueba privada 123';
const port = Number(process.env.ADMIN_TEST_PORT ?? 4391);
const base = `http://127.0.0.1:${port}`;
const checks = [];
let worker;
let logs = '';

async function cf(args) {
  const child = spawn('pnpm', ['exec', 'cf', ...args], {
    cwd,
    env: { ...process.env, CLOUDFLARE_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = ''; let errors = '';
  child.stdout.on('data', chunk => { output += chunk; }); child.stderr.on('data', chunk => { errors += chunk; });
  const code = await new Promise(resolve => child.on('close', resolve));
  assert.equal(code, 0, errors || output);
  return output;
}
async function sql(statement, params = []) {
  const file = join(directory, 'query.json');
  await writeFile(file, JSON.stringify({ batch: [{ sql: statement, params }] }), { mode: 0o600 });
  return JSON.parse(await cf(['d1', 'raw', databaseId, '--local', '--persist-to', stateDir, '--quiet', '--body:file', file]));
}
function client(initial = {}) {
  const cookies = { ...initial };
  return {
    cookies,
    async request(path, { method = 'GET', data, body, origin = base } = {}) {
      const response = await fetch(base + path, { method, redirect: 'manual', headers: {
        Cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; '),
        ...(method !== 'GET' ? { Origin: origin } : {}),
        ...(data ? { 'Content-Type': 'application/json' } : {}),
      }, body: data ? JSON.stringify(data) : body });
      for (const cookie of response.headers.getSetCookie()) {
        const [pair] = cookie.split(';'); const index = pair.indexOf('=');
        cookies[pair.slice(0, index)] = pair.slice(index + 1);
      }
      return response;
    },
  };
}
async function check(name, run) { await run(); checks.push(name); console.log(`✓ ${name}`); }
try {
  const sourceOutput = resolve(cwd, '.cloudflare/output/v1');
  const testOutput = join(directory, '.cloudflare/output/v1');
  await cp(sourceOutput, testOutput, { recursive: true });
  const workerConfigPath = join(testOutput, 'workers/default/worker.config.json');
  const workerConfig = JSON.parse(await readFile(workerConfigPath, 'utf8'));
  workerConfig.name = 'corazones-admin-test';
  workerConfig.env.DB = { type: 'd1', name: 'admin-test', id: databaseId };
  workerConfig.env.MEDIA = { type: 'r2', name: 'admin-test-media' };
  await writeFile(workerConfigPath, JSON.stringify(workerConfig), { mode: 0o600 });
  await writeFile(join(directory, '.dev.vars'), `AUTH_SECRET=${secret}\n`, { mode: 0o600 });

  await symlink(resolve(cwd, 'node_modules'), join(directory, 'node_modules'));
  const astroConfigPath = join(directory, 'astro.config.mjs');
  await writeFile(astroConfigPath, `import cloudflare from "@astrojs/cloudflare";
export default {
  output: "server",
  session: false,
  adapter: cloudflare({ imageService: "passthrough", persistState: { path: ${JSON.stringify(stateDir)} } }),
};
`, { mode: 0o600 });

  await cf(['d1', 'migrations', 'apply', databaseId, '--local', '--persist-to', stateDir, '--dir', resolve(cwd, 'migrations')]);
  const hash = await hashPassword(password);
  await sql('INSERT INTO usuarios (id,email,nombre,password_hash,rol_id) VALUES (?,?,?,?,?),(?,?,?,?,?)', [
    'admin-test', 'admin@example.test', 'Administradora', hash, 'administrador',
    'editor-test', 'editor@example.test', 'Editora', hash, 'editor',
  ]);
  await sql('INSERT INTO categorias (id,titulo,slug) VALUES (?,?,?)', ['categoria-legacy', 'Téjidos anteriores', 'otra-direccion']);

  worker = spawn('pnpm', ['exec', 'astro', 'preview', '--root', directory, '--host', '127.0.0.1', '--port', String(port), '--ignore-lock'], {
    cwd,
    detached: true,
    env: { ...process.env, CLOUDFLARE_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  worker.stdout.on('data', chunk => { logs += chunk; }); worker.stderr.on('data', chunk => { logs += chunk; });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (worker.exitCode !== null) throw new Error('El Worker salió inesperadamente: ' + logs);
    try { if ((await fetch(base + '/admin/login')).ok) break; } catch {}
    if (attempt === 99) throw new Error('El Worker no inició: ' + logs);
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  const admin = client(); const editor = client(); const anonymous = client();
  await check('rutas privadas y CSRF', async () => {
    assert.equal((await anonymous.request('/admin')).status, 303);
    assert.equal((await anonymous.request('/api/admin/productos')).status, 401);
    assert.equal((await anonymous.request('/api/auth/login', { method: 'POST', origin: 'https://otro.example', data: { email: 'admin@example.test', password } })).status, 403);
    const response = await anonymous.request('/api/auth/login', { method: 'POST', data: { email: 'admin@example.test', password: 'Contraseña equivocada' } });
    assert.equal(response.status, 401);
  });
  await check('login, JWT y cookies HttpOnly/SameSite', async () => {
    // Vector generado previamente con @noble/hashes/scrypt para garantizar compatibilidad de hashes existentes.
    const legacyHash = 'scrypt$16384$8$5$0123456789abcdef0123456789abcdef$18c94b33e06857b4ef38fdaf52a013c4944fc31e722a504a737b13c7ab71bc7f';
    assert.equal(await verifyPassword('Una clave de prueba con ñ y á 123!', legacyHash), true);
    assert.equal(await verifyPassword('Una clave distinta que no coincide', legacyHash), false);
    assert.equal(await verifyPassword('Una clave de prueba con ñ y á 123!', legacyHash + '$extra'), false);
    const response = await admin.request('/api/auth/login', { method: 'POST', data: { email: 'ADMIN@example.test', password } });
    assert.equal(response.status, 200, await response.text());
    const cookies = response.headers.getSetCookie(); assert.equal(cookies.length, 2);
    assert.ok(cookies.every(value => /HttpOnly/i.test(value) && /SameSite=Strict/i.test(value) && /Path=\//.test(value)));
    const access = decodeJwt(admin.cookies.ca_access), refresh = decodeJwt(admin.cookies.ca_refresh);
    assert.equal(access.exp - access.iat, 900); assert.equal(refresh.exp - refresh.iat, 604800);
    assert.equal((await admin.request('/admin')).status, 200);
    assert.equal((await editor.request('/api/auth/login', { method: 'POST', data: { email: 'editor@example.test', password } })).status, 200);
  });
  await check('permisos de editor en API y páginas, incluidas barras finales', async () => {
    for (const path of ['/api/admin/usuarios', '/api/admin/roles', '/api/admin/configuracion']) assert.equal((await editor.request(path)).status, 403);
    for (const path of ['/admin/usuarios', '/admin/usuarios/', '/admin/configuracion/']) assert.equal((await editor.request(path)).status, 303);
    assert.equal((await editor.request('/api/admin/usuarios', { method: 'POST', data: {} })).status, 403);
    assert.equal((await editor.request('/api/admin/configuracion', { method: 'PATCH', data: {} })).status, 403);
  });
  let category, product, image;
  await check('categorías, validación, borrador y publicación en catálogo', async () => {
    let response = await admin.request('/api/admin/categorias', { method: 'POST', data: { titulo: 'Tejidos de prueba', slug: 'tejidos-prueba', orden: 0 } });
    assert.equal(response.status, 201); category = (await response.json()).id;
    const data = { nombre: 'Tejido prueba privada', slug: 'tejido-prueba', categoria_id: category, precio: '25000', estado: 'disponible', descripcion: '<script>alert(1)</script>', imagenes: '', etiquetas: 'lana, regalo' };
    assert.equal((await admin.request('/api/admin/productos', { method: 'POST', data: { ...data, precio: -2 } })).status, 400);
    response = await editor.request('/api/admin/productos', { method: 'POST', data }); assert.equal(response.status, 201); product = (await response.json()).id;
    assert.ok(!(await (await fetch(base + '/catalogo')).text()).includes(data.nombre));
    assert.equal((await admin.request(`/api/admin/categorias/${category}`, { method: 'DELETE' })).status, 409);
    response = await editor.request(`/api/admin/productos/${product}`, { method: 'PATCH', data: { ...data, publicado: true, destacado: true } });
    assert.equal(response.status, 200, await response.text());
    const html = await (await fetch(base + '/catalogo')).text(); assert.ok(html.includes(data.nombre)); assert.ok(!html.includes(data.descripcion));
  });
  await check('subida real a R2, fotos privadas y publicación', async () => {
    const invalid = new FormData(); invalid.set('foto', new File(['<svg/>'], 'foto.jpg', { type: 'image/jpeg' }));
    assert.equal((await admin.request('/api/admin/imagenes', { method: 'POST', body: invalid })).status, 400);
    const body = new FormData();
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
    body.set('foto', new File([png], 'tejido.png', { type: 'image/png' })); body.set('alt', 'Tejido de prueba');
    const upload = await admin.request('/api/admin/imagenes', { method: 'POST', body }); assert.equal(upload.status, 201, upload.status === 201 ? '' : await upload.text()); image = (await upload.json()).id;
    assert.equal((await fetch(`${base}/media/${image}`)).status, 404);
    assert.equal((await anonymous.request(`/api/admin/imagenes/${image}`)).status, 401);
    assert.equal((await admin.request(`/api/admin/imagenes/${image}`)).status, 200);
    const data = await (await admin.request(`/api/admin/productos/${product}`)).json();
    const saved = await admin.request(`/api/admin/productos/${product}`, { method: 'PATCH', data: { ...data, imagenes: image } }); assert.equal(saved.status, 200, await saved.text());
    const photo = await fetch(`${base}/media/${image}`); assert.equal(photo.status, 200); assert.deepEqual(Buffer.from(await photo.arrayBuffer()), png);
    assert.equal((await admin.request(`/api/admin/imagenes/${image}`, { method: 'DELETE' })).status, 409);
  });
  await check('vista de detalle de producto, galería, borradores 404 y sitemap', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
    const secondUploadBody = new FormData();
    secondUploadBody.set('foto', new File([png], 'tejido-2.png', { type: 'image/png' }));
    secondUploadBody.set('alt', 'Detalle del punto');
    const secondUpload = await admin.request('/api/admin/imagenes', { method: 'POST', body: secondUploadBody });
    assert.equal(secondUpload.status, 201);
    const secondImage = (await secondUpload.json()).id;

    const currentProduct = await (await admin.request(`/api/admin/productos/${product}`)).json();
    const updated = await admin.request(`/api/admin/productos/${product}`, {
      method: 'PATCH',
      data: {
        ...currentProduct,
        imagenes: `${image},${secondImage}`,
        materiales: 'Hilo de lana merino',
        dimensiones: '180 x 35 cm',
      },
    });
    assert.equal(updated.status, 200, await updated.text());

    const draftRes = await admin.request('/api/admin/productos', {
      method: 'POST',
      data: { nombre: 'Borrador secreto', slug: 'borrador-secreto', categoria_id: category, precio: '19000', estado: 'disponible', publicado: false },
    });
    assert.equal(draftRes.status, 201);

    const relatedRes = await admin.request('/api/admin/productos', {
      method: 'POST',
      data: { nombre: 'Cuello abrigado', slug: 'cuello-abrigado', categoria_id: category, precio: '15000', estado: 'disponible', publicado: true },
    });
    assert.equal(relatedRes.status, 201);

    const detailRes = await fetch(`${base}/catalogo/tejido-prueba`);
    assert.equal(detailRes.status, 200);
    const detailHtml = await detailRes.text();
    assert.ok(detailHtml.includes('Tejido prueba privada'));
    assert.ok(detailHtml.includes('$25.000'));
    assert.ok(detailHtml.includes('Hilo de lana merino'));
    assert.ok(detailHtml.includes('180 x 35 cm'));
    assert.ok(detailHtml.includes('#lana'));
    assert.ok(detailHtml.includes('#regalo'));
    assert.ok(detailHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!detailHtml.replace(/<meta\b[^>]*>/g, '').includes('<script>alert(1)</script>'));
    assert.ok(detailHtml.includes(`/media/${image}`));
    assert.ok(detailHtml.includes(`/media/${secondImage}`));
    assert.ok(detailHtml.includes('fetchpriority="high"'));
    assert.ok(detailHtml.includes('1 / 2'));
    assert.ok(detailHtml.includes('data-gallery-open'));
    assert.ok(detailHtml.includes('data-gallery-lightbox'));
    assert.ok(detailHtml.includes('closedby="any"'));
    assert.ok(detailHtml.includes(`rel="canonical" href="${base}/catalogo/tejido-prueba"`));
    assert.ok(detailHtml.includes('property="og:type" content="product"'));
    assert.ok(detailHtml.includes('"@type":"Product"'));
    assert.ok(detailHtml.includes('Cuello abrigado'));

    const catalogHtml = await (await fetch(`${base}/catalogo`)).text();
    assert.ok(catalogHtml.includes('href="/catalogo/tejido-prueba"'));
    const homeHtml = await (await fetch(base)).text();
    assert.ok(homeHtml.includes('href="/catalogo/tejido-prueba"'));

    const draftDetail = await fetch(`${base}/catalogo/borrador-secreto`);
    assert.equal(draftDetail.status, 404);
    const draftHtml = await draftDetail.text();
    assert.ok(!draftHtml.includes('Borrador secreto'));
    assert.ok(draftHtml.includes('name="robots" content="noindex"'));

    const missingDetail = await fetch(`${base}/catalogo/no-existe-esta-pieza`);
    assert.equal(missingDetail.status, 404);
    assert.ok((await missingDetail.text()).includes('No encontramos este tejido'));

    const sitemap = await (await fetch(`${base}/sitemap.xml`)).text();
    assert.ok(sitemap.includes(`<loc>${base}/catalogo/tejido-prueba</loc>`));
    assert.ok(sitemap.includes(`<loc>${base}/catalogo/cuello-abrigado</loc>`));
    assert.ok(!sitemap.includes('borrador-secreto'));
  });
  await check('direcciones automáticas y avisos de nombres repetidos', async () => {
    const oldName = await admin.request('/api/admin/categorias', { method: 'POST', data: { titulo: 'TEJIDOS anteriores' } });
    assert.equal(oldName.status, 409);
    assert.match((await oldName.json()).error, /Ya existe una categoría con ese nombre/);

    const createdCategory = await admin.request('/api/admin/categorias', { method: 'POST', data: { titulo: 'Górros de lana' } });
    assert.equal(createdCategory.status, 201, await createdCategory.clone().text());
    const { id: categoryId } = await createdCategory.json();
    const categories = await (await admin.request('/api/admin/categorias')).json();
    assert.equal(categories.find(value => value.id === categoryId).slug, 'gorros-de-lana');

    const categoryConflict = await admin.request('/api/admin/categorias', { method: 'POST', data: { titulo: 'gorros  de lana' } });
    assert.equal(categoryConflict.status, 409);
    assert.match((await categoryConflict.json()).error, /Ya existe una categoría con ese nombre/);

    const data = { nombre: 'Górro azul', categoria_id: categoryId, precio: '18000', estado: 'disponible' };
    const responses = await Promise.all([
      admin.request('/api/admin/productos', { method: 'POST', data }),
      editor.request('/api/admin/productos', { method: 'POST', data: { ...data, nombre: 'GORRO   AZUL' } }),
    ]);
    assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
    assert.match((await responses.find(response => response.status === 409).json()).error, /Ya existe un producto con ese nombre/);
    const { id } = await responses.find(response => response.status === 201).json();

    const rename = await admin.request(`/api/admin/productos/${id}`, { method: 'PATCH', data: { ...data, nombre: 'Gorro celeste' } });
    assert.equal(rename.status, 200, await rename.text());
    const saved = await (await admin.request(`/api/admin/productos/${id}`)).json();
    assert.equal(saved.slug, 'gorro-azul');
    assert.equal(saved.nombre, 'Gorro celeste');

    const existsCheck = await (await admin.request('/api/admin/productos?verificar_nombre=GORRO%20%20CELESTE')).json();
    assert.equal(existsCheck.existe, true);
    const selfCheck = await (await admin.request(`/api/admin/productos?verificar_nombre=Gorro%20celeste&excluir=${id}`)).json();
    assert.equal(selfCheck.existe, false);
    const freshCheck = await (await admin.request('/api/admin/productos?verificar_nombre=Bufanda%20nueva')).json();
    assert.equal(freshCheck.existe, false);

    const catExists = await (await admin.request('/api/admin/categorias?verificar_nombre=GORROS%20%20DE%20LANA')).json();
    assert.equal(catExists.existe, true);
    const catSelf = await (await admin.request(`/api/admin/categorias?verificar_nombre=Gorros%20de%20lana&excluir=${categoryId}`)).json();
    assert.equal(catSelf.existe, false);

    const beforeOrder = (await (await admin.request('/api/admin/categorias')).json()).map(c => c.id);
    const lastId = beforeOrder[beforeOrder.length - 1];
    assert.equal((await admin.request(`/api/admin/categorias/${lastId}`, { method: 'PATCH', data: { mover: 'arriba' } })).status, 200);
    const afterOrder = (await (await admin.request('/api/admin/categorias')).json()).map(c => c.id);
    assert.equal(afterOrder[beforeOrder.length - 2], lastId);
    const withCount = (await (await admin.request('/api/admin/categorias')).json()).find(c => c.id === categoryId);
    assert.equal(withCount.productos_count, 1);
  });
  await check('configuración chilena y rastreo del sitio público', async () => {
    const site = await (await admin.request('/api/admin/configuracion')).json();
    assert.equal(site.nombre_sitio, 'Sueños Abrigados');
    assert.equal(site.ciudad, 'Coyhaique');
    const home = await (await fetch(base)).text();
    assert.ok(home.includes('Sueños Abrigados'));
    assert.ok(home.includes(`&copy; ${new Date().getFullYear()} Sueños Abrigados. Todos los derechos reservados.`));
    assert.ok(home.includes('/images/hero-tejidos.webp'));
    assert.equal((await fetch(base + '/images/hero-tejidos.webp')).status, 200);
    assert.ok(!home.includes('#historia'));
    assert.ok(!home.includes('id="historia"'));
    assert.ok(home.includes('Tejidos artesanales en Coyhaique'));
    assert.ok(home.includes('"addressLocality":"Coyhaique","addressCountry":"CL"'));
    const catalog = await (await fetch(base + '/catalogo?vista=prueba')).text();
    assert.ok(catalog.includes(`rel="canonical" href="${base}/catalogo"`));
    assert.ok(catalog.includes('id="filter-section"'));
    assert.ok(catalog.includes('aria-pressed="true"'));
    assert.ok(catalog.includes('aria-pressed:hover:text-white'));
    const sitemap = await (await fetch(base + '/sitemap.xml')).text();
    assert.ok(sitemap.includes(`<loc>${base}/catalogo</loc>`));
    assert.ok(!sitemap.includes('/admin'));
    assert.ok((await (await fetch(base + '/robots.txt')).text()).includes(`Sitemap: ${base}/sitemap.xml`));
    assert.equal((await anonymous.request('/admin/login')).headers.get('X-Robots-Tag'), 'noindex, nofollow');
  });
  await check('creación de usuarios y último administrador protegido', async () => {
    const response = await admin.request('/api/admin/usuarios', { method: 'POST', data: { nombre: 'Nueva editora', email: 'nueva@example.test', rol_id: 'editor', password } });
    assert.equal(response.status, 201, await response.text());
    assert.equal((await admin.request('/api/admin/usuarios/admin-test', { method: 'PATCH', data: { nombre: 'Administradora', email: 'admin@example.test', rol_id: 'editor', activo: true } })).status, 409);
  });
  await check('JWT alterado, expiración de acceso y rotación/reutilización', async () => {
    const forged = client({ ca_access: admin.cookies.ca_access.slice(0, -5) + 'xxxxx' });
    assert.equal((await forged.request('/api/admin/productos')).status, 401);
    const before = admin.cookies.ca_refresh;
    const claims = decodeJwt(admin.cookies.ca_access);
    const expired = await new SignJWT({ sid: claims.sid, kind: 'access' }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setSubject(claims.sub).setIssuer('corazones-admin').setAudience('corazones-admin').setIssuedAt(Math.floor(Date.now()/1000)-1000).setJti(crypto.randomUUID()).setExpirationTime(Math.floor(Date.now()/1000)-100).sign(new TextEncoder().encode(secret));
    admin.cookies.ca_access = expired;
    assert.equal((await admin.request('/api/admin/productos')).status, 200);
    assert.notEqual(admin.cookies.ca_refresh, before);
    // La ventana de concurrencia no repone el refresh consumido.
    const concurrent = client({ ca_refresh: before });
    const concurrentResponse = await concurrent.request('/api/admin/productos');
    assert.equal(concurrentResponse.status, 200);
    assert.ok(concurrentResponse.headers.getSetCookie().every(cookie => !cookie.startsWith('ca_refresh=')));
    await sql('UPDATE sesiones SET rotada_en = rotada_en - 11 WHERE id = ?', [claims.sid]);
    assert.equal((await client({ ca_refresh: before }).request('/api/admin/productos')).status, 401);
    assert.equal((await admin.request('/api/admin/productos')).status, 401);
    assert.equal((await admin.request('/api/auth/login', { method: 'POST', data: { email: 'admin@example.test', password } })).status, 200);
  });
  await check('cambio de contraseña y revocación de otras sesiones', async () => {
    const other = client(); await other.request('/api/auth/login', { method: 'POST', data: { email: 'editor@example.test', password } });
    assert.equal((await editor.request('/api/auth/password', { method: 'POST', data: { actual: password, password: 'Otra clave de prueba 456' } })).status, 200);
    assert.equal((await other.request('/api/admin/productos')).status, 401);
    assert.equal((await editor.request('/api/admin/productos')).status, 200);
  });
  await check('cierre de sesión revoca ambos tokens', async () => {
    const stolen = client({ ...admin.cookies });
    assert.equal((await admin.request('/api/auth/logout', { method: 'POST' })).status, 303);
    assert.equal((await stolen.request('/api/admin/productos')).status, 401);
  });
  await check('límite persistente de intentos', async () => {
    for (let i = 0; i < 10; i++) assert.equal((await anonymous.request('/api/auth/login', { method: 'POST', data: { email: 'ausente@example.test', password: 'corta' } })).status, 401);
    assert.equal((await anonymous.request('/api/auth/login', { method: 'POST', data: { email: 'ausente@example.test', password } })).status, 429);
  });
  await check('comando privado: crear y recuperar contraseña', async () => {
    for (const args of [['create', '--email', 'cli@example.test', '--nombre', 'CLI'], ['reset-password', '--email', 'cli@example.test']]) {
      const result = spawnSync('node', ['scripts/admin-user.mjs', ...args, '--password-stdin', '--database', databaseId, '--persist-to', stateDir], { cwd, input: password + '\n', encoding: 'utf8', env: { ...process.env, CLOUDFLARE_TELEMETRY_DISABLED: '1' } });
      assert.equal(result.status, 0, result.stderr); assert.ok(!result.stdout.includes(password));
    }
  });
  console.log(`${checks.length} grupos de comprobaciones correctos. Datos aislados en un directorio temporal.`);
  if (process.env.ADMIN_TEST_KEEP_ALIVE === '1') {
    console.log('Vista previa de pruebas disponible en ' + base + '. Pulsa Enter para cerrarla y retirar los datos temporales.');
    await new Promise(resolve => process.stdin.once('data', resolve));
    process.stdin.pause();
  }
} catch (error) {
  console.error(logs.slice(-6000)); throw error;
} finally {
  if (worker?.pid) {
    try { process.kill(-worker.pid, 'SIGTERM'); } catch {}
    await new Promise(resolve => worker.exitCode !== null ? resolve() : worker.once('close', resolve));
  }
  await rm(directory, { recursive: true, force: true });
}
