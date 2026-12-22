import type { APIContext } from 'astro';
import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import { getDatabase, getMediaBucket } from './cloudflare';
import { HttpError, emailValue, text } from './http';
import { hashPassword } from './password';
import { requireUser } from './auth';

export interface AdminProduct {
  id: string; nombre: string; slug: string; descripcion: string; categoria_id: string;
  precio: number; estado: string; destacado: number; publicado: number;
  materiales: string; dimensiones: string; tiempo_elaboracion: string; seo_titulo: string; seo_descripcion: string;
  nombre_normalizado: string | null;
}
export interface AdminCategory { id: string; titulo: string; slug: string; descripcion: string; orden: number; nombre_normalizado: string | null; productos_count: number; }
export interface AdminImage { id: string; alt: string; nombre_original: string; }
export interface AdminUser { id: string; nombre: string; email: string; rol_id: string; activo: number; }
export interface AdminSettings { nombre_sitio: string; descripcion: string; ciudad: string; email: string; telefono: string; direccion: string; horario_atencion: string; whatsapp_numero: string; whatsapp_mensaje: string; instagram_usuario: string; instagram_url: string; }
export async function listProducts(locals: App.Locals) {
  return (await getDatabase(locals).prepare('SELECT p.*, c.titulo AS categoria FROM productos p JOIN categorias c ON c.id = p.categoria_id ORDER BY p.creado_en DESC, p.id').all<AdminProduct & { categoria: string }>()).results;
}
export async function listCategories(locals: App.Locals) {
  return (await getDatabase(locals).prepare(`SELECT c.id, c.titulo, c.slug, c.descripcion, c.orden, c.nombre_normalizado,
    (SELECT COUNT(*) FROM productos p WHERE p.categoria_id = c.id) AS productos_count
    FROM categorias c ORDER BY c.orden, c.titulo`).all<AdminCategory>()).results;
}
export async function getProduct(locals: App.Locals, id: string) {
  return getDatabase(locals).prepare('SELECT * FROM productos WHERE id = ?').bind(id).first<AdminProduct>();
}
export async function productImages(locals: App.Locals, id: string) {
  return (await getDatabase(locals).prepare('SELECT i.id, i.alt, i.nombre_original FROM imagenes i JOIN producto_imagenes pi ON pi.imagen_id = i.id WHERE pi.producto_id = ? ORDER BY pi.orden, i.id').bind(id).all<AdminImage>()).results;
}
export async function productTags(locals: App.Locals, id: string) {
  const rows = await getDatabase(locals).prepare('SELECT e.nombre FROM etiquetas e JOIN producto_etiquetas pe ON pe.etiqueta_id = e.id WHERE pe.producto_id = ? ORDER BY e.nombre').bind(id).all<{ nombre: string }>();
  return rows.results.map(row => row.nombre).join(', ');
}
export async function listUsers(locals: App.Locals) {
  return (await getDatabase(locals).prepare('SELECT id, nombre, email, rol_id, activo FROM usuarios ORDER BY nombre').all<AdminUser>()).results;
}
export async function getSettings(locals: App.Locals) {
  return getDatabase(locals).prepare('SELECT * FROM configuracion WHERE id = 1').first<AdminSettings>();
}
function integer(data: Record<string, unknown>, key: string, min = 0): number {
  const value = data[key];
  if ((typeof value !== 'string' && typeof value !== 'number') || String(value).trim() === '') throw new HttpError(400, `Revisa el campo ${key}.`);
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > 1_000_000_000) throw new HttpError(400, `Revisa el campo ${key}: usa un número entero válido.`);
  return number;
}
function flag(value: unknown): number { return value === true || value === 'on' || value === '1' || value === 1 ? 1 : 0; }
function slugValue(data: Record<string, unknown>): string {
  const slug = text(data, 'slug', 150, true);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new HttpError(400, 'La dirección debe contener letras minúsculas, números y guiones.');
  return slug;
}

function normalizeName(name: string): string {
  return name.toLocaleLowerCase('es-CL').normalize('NFD')
    .replace(/([aeiou])\p{M}+/gu, '$1').normalize('NFC')
    .trim().replace(/\s+/gu, ' ');
}

export async function productNameExists(locals: App.Locals, name: string, excludeId?: string): Promise<boolean> {
  return catalogNameExists(locals, 'producto', name, excludeId);
}

export async function categoryNameExists(locals: App.Locals, name: string, excludeId?: string): Promise<boolean> {
  return catalogNameExists(locals, 'categoría', name, excludeId);
}

async function catalogNameExists(locals: App.Locals, kind: 'producto' | 'categoría', name: string, excludeId?: string): Promise<boolean> {
  const key = normalizeName(name);
  if (!key) return false;
  const db = getDatabase(locals);
  const table = kind === 'producto' ? 'productos' : 'categorias';
  const column = kind === 'producto' ? 'nombre' : 'titulo';
  const direct = excludeId
    ? await db.prepare(`SELECT id FROM ${table} WHERE nombre_normalizado = ? AND id != ? LIMIT 1`).bind(key, excludeId).first<{ id: string }>()
    : await db.prepare(`SELECT id FROM ${table} WHERE nombre_normalizado = ? LIMIT 1`).bind(key).first<{ id: string }>();
  if (direct) return true;
  const legacyQuery = excludeId
    ? db.prepare(`SELECT ${column} AS nombre FROM ${table} WHERE nombre_normalizado IS NULL AND id != ?`).bind(excludeId)
    : db.prepare(`SELECT ${column} AS nombre FROM ${table} WHERE nombre_normalizado IS NULL`);
  const { results: legacy } = await legacyQuery.all<{ nombre: string }>();
  return legacy.some(row => normalizeName(row.nombre) === key);
}

async function catalogNameKey(
  db: D1Database,
  kind: 'producto' | 'categoría',
  name: string,
  existing?: { id: string; name: string; key: string | null },
): Promise<string | null> {
  const key = normalizeName(name);
  if (existing && normalizeName(existing.name) === key) return existing.key;
  const errorMessage = kind === 'producto'
    ? 'Ya existe un producto con ese nombre. Usa un nombre distinto.'
    : 'Ya existe una categoría con ese nombre. Usa un nombre distinto.';
  const table = kind === 'producto' ? 'productos' : 'categorias';
  const column = kind === 'producto' ? 'nombre' : 'titulo';
  const duplicate = existing
    ? await db.prepare(`SELECT id FROM ${table} WHERE nombre_normalizado = ? AND id != ? LIMIT 1`).bind(key, existing.id).first()
    : await db.prepare(`SELECT id FROM ${table} WHERE nombre_normalizado = ? LIMIT 1`).bind(key).first();
  if (duplicate) throw new HttpError(409, errorMessage);
  const { results: legacy } = existing
    ? await db.prepare(`SELECT ${column} AS nombre FROM ${table} WHERE nombre_normalizado IS NULL AND id != ?`).bind(existing.id).all<{ nombre: string }>()
    : await db.prepare(`SELECT ${column} AS nombre FROM ${table} WHERE nombre_normalizado IS NULL`).all<{ nombre: string }>();
  if (legacy.some(row => normalizeName(row.nombre) === key)) throw new HttpError(409, errorMessage);
  return key;
}

function slugFromName(name: string, fallback: string): string {
  return name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    .slice(0, 110).replace(/-$/g, '') || fallback;
}

export async function saveProduct(context: APIContext, data: Record<string, unknown>, existingId?: string) {
  const db = getDatabase(context.locals);
  const id = existingId ?? crypto.randomUUID();
  const existing = existingId ? await getProduct(context.locals, id) : null;
  if (existingId && !existing) throw new HttpError(404, 'El producto ya no existe.');
  const name = text(data, 'nombre', 150, true);
  const key = await catalogNameKey(db, 'producto', name, existing ? { id: existing.id, name: existing.nombre, key: existing.nombre_normalizado } : undefined);
  const slug = data.slug === undefined ? existing?.slug ?? slugFromName(name, 'producto') : slugValue(data);
  const alternateSlug = data.slug === undefined ? `${slug}-${id}` : slug;
  const state = text(data, 'estado', 20, true);
  if (!['disponible', 'vendido', 'a-pedido'].includes(state)) throw new HttpError(400, 'Selecciona una disponibilidad válida.');
  const category = text(data, 'categoria_id', 100, true);
  if (!await db.prepare('SELECT id FROM categorias WHERE id = ?').bind(category).first()) throw new HttpError(400, 'Selecciona una categoría existente.');
  const fields = [text(data, 'descripcion', 10000), category,
    integer(data, 'precio'), state, flag(data.destacado), flag(data.publicado),
    data.materiales === undefined ? existing?.materiales ?? '' : text(data, 'materiales', 1000),
    data.dimensiones === undefined ? existing?.dimensiones ?? '' : text(data, 'dimensiones', 500),
    data.tiempo_elaboracion === undefined ? existing?.tiempo_elaboracion ?? '' : text(data, 'tiempo_elaboracion', 500)];
  const seoTitle = data.seo_titulo === undefined ? null : text(data, 'seo_titulo', 150);
  const seoDescription = data.seo_descripcion === undefined ? null : text(data, 'seo_descripcion', 500);
  const images = text(data, 'imagenes', 4000).split(',').filter(Boolean);
  if (images.length > 12 || new Set(images).size !== images.length) throw new HttpError(400, 'Puedes agregar hasta 12 fotos distintas.');
  for (const image of images) if (!await db.prepare('SELECT id FROM imagenes WHERE id = ?').bind(image).first()) throw new HttpError(400, 'Una de las fotos ya no existe. Vuelve a subirla.');
  const updateTags = data.etiquetas !== undefined || !existingId;
  const tags = updateTags ? [...new Set(text(data, 'etiquetas', 1000).split(',').map(t => t.trim()).filter(Boolean))] : [];
  if (tags.length > 20 || tags.some(t => t.length > 50)) throw new HttpError(400, 'Usa hasta 20 etiquetas de 50 caracteres.');
  const statements: D1PreparedStatement[] = [existingId
    ? db.prepare(`UPDATE productos SET nombre=?, nombre_normalizado=?, slug=?, descripcion=?, categoria_id=?, precio=?, estado=?, destacado=?, publicado=?, materiales=?, dimensiones=?, tiempo_elaboracion=?,
        seo_titulo=COALESCE(?,seo_titulo), seo_descripcion=COALESCE(?,seo_descripcion), actualizado_en=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`)
      .bind(name, key, slug, ...fields, seoTitle, seoDescription, id)
    : db.prepare(`INSERT INTO productos (nombre,nombre_normalizado,slug,descripcion,categoria_id,precio,estado,destacado,publicado,materiales,dimensiones,tiempo_elaboracion,seo_titulo,seo_descripcion,id)
        VALUES (?,?,CASE WHEN EXISTS(SELECT 1 FROM productos WHERE slug=?) THEN ? ELSE ? END,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(name, key, slug, alternateSlug, slug, ...fields, seoTitle ?? '', seoDescription ?? '', id),
    db.prepare('DELETE FROM producto_imagenes WHERE producto_id = ?').bind(id),
  ];
  images.forEach((image, index) => statements.push(db.prepare('INSERT INTO producto_imagenes (producto_id, imagen_id, orden) VALUES (?, ?, ?)').bind(id, image, index)));
  if (updateTags) {
    statements.push(db.prepare('DELETE FROM producto_etiquetas WHERE producto_id = ?').bind(id));
    for (const tag of tags) {
      statements.push(db.prepare('INSERT INTO etiquetas (id, nombre) VALUES (?, ?) ON CONFLICT(nombre) DO NOTHING').bind(crypto.randomUUID(), tag));
      statements.push(db.prepare('INSERT INTO producto_etiquetas (producto_id, etiqueta_id) SELECT ?, id FROM etiquetas WHERE nombre = ?').bind(id, tag));
    }
  }
  await db.batch(statements);
  return { id };
}
export async function saveCategory(context: APIContext, data: Record<string, unknown>, id?: string) {
  const db = getDatabase(context.locals);
  if (id && (data.mover === 'arriba' || data.mover === 'abajo')) {
    const categories = await listCategories(context.locals);
    const index = categories.findIndex(category => category.id === id);
    if (index === -1) throw new HttpError(404, 'La categoría ya no existe.');
    const target = data.mover === 'arriba' ? index - 1 : index + 1;
    if (target >= 0 && target < categories.length) {
      [categories[index], categories[target]] = [categories[target], categories[index]];
      await db.batch(categories.map((category, orden) => db.prepare('UPDATE categorias SET orden=? WHERE id=?').bind(orden, category.id)));
    }
    return { id };
  }
  const existing = id ? await db.prepare('SELECT * FROM categorias WHERE id=?').bind(id).first<AdminCategory>() : null;
  if (id && !existing) throw new HttpError(404, 'La categoría ya no existe.');
  const name = text(data, 'titulo', 150, true);
  const key = await catalogNameKey(db, 'categoría', name, existing ? { id: existing.id, name: existing.titulo, key: existing.nombre_normalizado } : undefined);
  const slug = data.slug === undefined ? existing?.slug ?? slugFromName(name, 'categoria') : slugValue(data);
  const description = data.descripcion === undefined ? existing?.descripcion ?? '' : text(data, 'descripcion', 2000);
  const order = data.orden === undefined || data.orden === '' ? existing?.orden ?? 0 : integer(data, 'orden');
  if (id) {
    const result = await db.prepare('UPDATE categorias SET titulo=?, nombre_normalizado=?, slug=?, descripcion=?, orden=? WHERE id=?').bind(name, key, slug, description, order, id).run();
    if (!result.meta.changes) throw new HttpError(404, 'La categoría ya no existe.');
  } else {
    id = crypto.randomUUID();
    const alternateSlug = data.slug === undefined ? `${slug}-${id}` : slug;
    const nextOrder = data.orden === undefined || data.orden === ''
      ? ((await db.prepare('SELECT COALESCE(MAX(orden) + 1, 0) AS next FROM categorias').first<{ next: number }>())?.next ?? 0)
      : order;
    await db.prepare(`INSERT INTO categorias (titulo,nombre_normalizado,slug,descripcion,orden,id)
      VALUES (?,?,CASE WHEN EXISTS(SELECT 1 FROM categorias WHERE slug=?) THEN ? ELSE ? END,?,?,?)`)
      .bind(name, key, slug, alternateSlug, slug, description, nextOrder, id).run();
  }
  return { id };
}
export async function saveSettings(context: APIContext, data: Record<string, unknown>) {
  requireUser(context, true);
  const email = text(data, 'email', 254);
  if (email) emailValue(data);
  const whatsapp = text(data, 'whatsapp_numero', 20);
  if (whatsapp && !/^\+?[0-9]{8,15}$/.test(whatsapp)) throw new HttpError(400, 'Escribe WhatsApp con código de país, por ejemplo +56912345678.');
  const instagram = text(data, 'instagram_url', 500);
  if (instagram) {
    try { const url = new URL(instagram); if (url.protocol !== 'https:' || !['instagram.com', 'www.instagram.com'].includes(url.hostname) || url.username || url.password) throw new Error(); }
    catch { throw new HttpError(400, 'Usa una dirección https://www.instagram.com/ válida.'); }
  }
  const city = data.ciudad === undefined ? null : text(data, 'ciudad', 100, true);
  await getDatabase(context.locals).prepare(`UPDATE configuracion SET nombre_sitio=?, descripcion=?, ciudad=COALESCE(?,ciudad), email=?, telefono=?, direccion=?, horario_atencion=?, whatsapp_numero=?, whatsapp_mensaje=?, instagram_usuario=?, instagram_url=?, actualizado_en=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1`).bind(
    text(data, 'nombre_sitio', 150, true), text(data, 'descripcion', 1000), city, email,
    text(data, 'telefono', 50), text(data, 'direccion', 500), text(data, 'horario_atencion', 500), whatsapp,
    text(data, 'whatsapp_mensaje', 1000), text(data, 'instagram_usuario', 100), instagram,
  ).run();
  return { ok: true };
}
export async function saveUser(context: APIContext, data: Record<string, unknown>, id?: string) {
  requireUser(context, true);
  const db = getDatabase(context.locals);
  const role = text(data, 'rol_id', 30, true);
  if (!['administrador', 'editor'].includes(role)) throw new HttpError(400, 'Selecciona un rol válido.');
  const email = emailValue(data);
  const name = text(data, 'nombre', 150, true);
  if (id) {
    const result = await db.batch([
      db.prepare('UPDATE usuarios SET nombre=?, email=?, rol_id=?, activo=? WHERE id=?').bind(name, email, role, flag(data.activo), id),
      db.prepare('UPDATE sesiones SET revocada=1 WHERE usuario_id=?').bind(id),
    ]);
    if (!result[0].meta.changes) throw new HttpError(404, 'El usuario ya no existe.');
  } else {
    const password = typeof data.password === 'string' ? data.password : '';
    if (password.length < 12 || password.length > 128) throw new HttpError(400, 'Usa una contraseña de entre 12 y 128 caracteres.');
    id = crypto.randomUUID();
    await db.prepare('INSERT INTO usuarios (id, email, nombre, password_hash, rol_id) VALUES (?, ?, ?, ?, ?)').bind(id, email, name, await hashPassword(password), role).run();
  }
  return { id };
}
export async function uploadImage(context: APIContext, bytes: Uint8Array<ArrayBuffer>) {
  const form = await new Response(bytes, { headers: { 'Content-Type': context.request.headers.get('Content-Type') ?? '' } }).formData();
  const file = form.get('foto');
  if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024) throw new HttpError(400, 'Selecciona una foto JPG, PNG o WebP de hasta 5 MB.');
  const content = new Uint8Array(await file.arrayBuffer());
  const starts = (...values: number[]) => values.every((v, i) => content[i] === v);
  const mime = starts(0xff, 0xd8, 0xff) ? 'image/jpeg' : starts(137, 80, 78, 71, 13, 10, 26, 10) ? 'image/png'
    : new TextDecoder().decode(content.slice(0, 4)) === 'RIFF' && new TextDecoder().decode(content.slice(8, 12)) === 'WEBP' ? 'image/webp' : '';
  if (!mime || file.type !== mime) throw new HttpError(400, 'El contenido de la foto debe ser JPG, PNG o WebP.');
  const id = crypto.randomUUID();
  const key = `productos/${id}`;
  const alt = typeof form.get('alt') === 'string' ? String(form.get('alt')).trim().slice(0, 500) : '';
  const name = file.name.replace(/[\x00-\x1f/\\]/g, '').slice(0, 200) || 'foto';
  const bucket = getMediaBucket(context.locals);
  await bucket.put(key, content, { httpMetadata: { contentType: mime } });
  try {
    await getDatabase(context.locals).prepare('INSERT INTO imagenes (id, objeto_key, nombre_original, tipo_mime, bytes, alt) VALUES (?, ?, ?, ?, ?, ?)').bind(id, key, name, mime, content.byteLength, alt).run();
  } catch (error) { await bucket.delete(key); throw error; }
  return { id, alt, nombre_original: name };
}
