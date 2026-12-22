import type { APIRoute } from 'astro';
import { requireUser } from '../../../lib/server/auth';
import { getDatabase, getMediaBucket } from '../../../lib/server/cloudflare';
import { categoryNameExists, getProduct, getSettings, listCategories, listProducts, listUsers, productImages, productNameExists, saveCategory, saveProduct, saveSettings, saveUser, uploadImage } from '../../../lib/server/admin';
import { failure, HttpError, json, readBody, readJson } from '../../../lib/server/http';

const handle: APIRoute = async context => {
  try {
    requireUser(context);
    const parts = (context.params.path ?? '').split('/');
    if (parts.length > 2) throw new HttpError(404, 'Esta ruta no existe.');
    const [resource, id] = parts;
    const method = context.request.method;
    const db = getDatabase(context.locals);
    if (resource === 'usuarios' || resource === 'configuracion' || resource === 'roles') requireUser(context, true);
    if (method === 'GET') {
      if (resource === 'productos') {
        if (!id) {
          const checkName = context.url.searchParams.get('verificar_nombre');
          if (checkName !== null) {
            const exclude = context.url.searchParams.get('excluir') || undefined;
            return json({ existe: await productNameExists(context.locals, checkName, exclude) });
          }
          return json(await listProducts(context.locals));
        }
        const product = await getProduct(context.locals, id);
        if (!product) throw new HttpError(404, 'El producto ya no existe.');
        return json({ ...product, imagenes: await productImages(context.locals, id) });
      }
      if (resource === 'categorias' && !id) {
        const checkName = context.url.searchParams.get('verificar_nombre');
        if (checkName !== null) {
          const exclude = context.url.searchParams.get('excluir') || undefined;
          return json({ existe: await categoryNameExists(context.locals, checkName, exclude) });
        }
        return json(await listCategories(context.locals));
      }
      if (resource === 'usuarios' && !id) return json(await listUsers(context.locals));
      if (resource === 'configuracion' && !id) return json(await getSettings(context.locals));
      if (resource === 'roles' && !id) return json((await db.prepare('SELECT * FROM roles').all()).results);
      if (resource === 'imagenes' && id) {
        const image = await db.prepare('SELECT objeto_key, tipo_mime FROM imagenes WHERE id=?').bind(id).first<{ objeto_key: string; tipo_mime: string }>();
        const object = image ? await getMediaBucket(context.locals).get(image.objeto_key) : null;
        if (!image || !object) throw new HttpError(404, 'La foto ya no existe.');
        return new Response(object.body as unknown as ReadableStream<Uint8Array>, { headers: { 'Content-Type': image.tipo_mime, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
      }
    }
    if (method === 'POST' || method === 'PATCH') {
      if (resource === 'imagenes' && method === 'POST' && !id) {
        if (!context.request.headers.get('Content-Type')?.startsWith('multipart/form-data;')) throw new HttpError(415, 'Se requiere una foto.');
        return json(await uploadImage(context, await readBody(context.request, 5 * 1024 * 1024 + 16000)), 201);
      }
      if ((method === 'PATCH' && !id && resource !== 'configuracion') || (method === 'POST' && id)) throw new HttpError(405, 'Método no permitido.');
      const data = await readJson(context.request);
      if (resource === 'productos') return json(await saveProduct(context, data, id), id ? 200 : 201);
      if (resource === 'categorias') return json(await saveCategory(context, data, id), id ? 200 : 201);
      if (resource === 'usuarios') return json(await saveUser(context, data, id), id ? 200 : 201);
      if (resource === 'configuracion' && method === 'PATCH' && !id) return json(await saveSettings(context, data));
    }
    if (method === 'DELETE' && id) {
      if (resource === 'productos' || resource === 'categorias') {
        const sql = resource === 'productos' ? 'DELETE FROM productos WHERE id=?' : 'DELETE FROM categorias WHERE id=?';
        const result = await db.prepare(sql).bind(id).run();
        if (!result.meta.changes) throw new HttpError(404, 'El registro ya no existe.');
        return json({ ok: true });
      }
      if (resource === 'imagenes') {
        const references = await db.prepare(`SELECT imagen_id FROM producto_imagenes WHERE imagen_id=? UNION ALL SELECT imagen_id FROM categorias WHERE imagen_id=? UNION ALL SELECT logo_id FROM configuracion WHERE logo_id=? OR favicon_id=?`).bind(id, id, id, id).first();
        if (references) throw new HttpError(409, 'Primero retira la foto de los productos o de la configuración.');
        const image = await db.prepare('SELECT objeto_key FROM imagenes WHERE id=?').bind(id).first<{ objeto_key: string }>();
        if (!image) throw new HttpError(404, 'La foto ya no existe.');
        await db.prepare('DELETE FROM imagenes WHERE id=?').bind(id).run();
        await getMediaBucket(context.locals).delete(image.objeto_key);
        return json({ ok: true });
      }
    }
    throw new HttpError(404, 'Esta operación no existe.');
  } catch (error) { return failure(error); }
};
export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const DELETE = handle;
