import type { APIContext } from 'astro';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}
export function sameOrigin(context: APIContext): void {
  if (context.request.headers.get('Origin') !== context.url.origin || context.request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    throw new HttpError(403, 'La solicitud debe hacerse desde este sitio. Recarga la página e inténtalo otra vez.');
  }
}
export async function readBody(request: Request, maxBytes = 64 * 1024): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(request.headers.get('Content-Length')) > maxBytes) throw new HttpError(413, 'El archivo o formulario es demasiado grande.');
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (reader) while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) { await reader.cancel(); throw new HttpError(413, 'El archivo o formulario es demasiado grande.'); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) throw new HttpError(415, 'Se requiere un formulario JSON.');
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(await readBody(request)));
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'El formulario no es válido.');
  }
}
export function text(data: Record<string, unknown>, key: string, max = 500, required = false): string {
  const value = data[key];
  if (value !== undefined && typeof value !== 'string') throw new HttpError(400, `Revisa el campo ${key}.`);
  const result = (value ?? '').toString().trim();
  if (result.length > max || (required && !result)) throw new HttpError(400, `Revisa el campo ${key}${required ? ': es obligatorio' : ''}.`);
  return result;
}
export function emailValue(data: Record<string, unknown>): string {
  const email = text(data, 'email', 254, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Escribe un correo electrónico válido.');
  return email;
}
export function failure(error: unknown): Response {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  const message = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ''}` : '';
  if (message.includes('ultimo_administrador')) return json({ error: 'Debe quedar al menos un administrador activo.' }, 409);
  if (message.includes('UNIQUE constraint failed: productos.nombre_normalizado')) return json({ error: 'Ya existe un producto con ese nombre. Usa un nombre distinto.' }, 409);
  if (message.includes('UNIQUE constraint failed: categorias.nombre_normalizado')) return json({ error: 'Ya existe una categoría con ese nombre. Usa un nombre distinto.' }, 409);
  if (message.includes('UNIQUE constraint')) return json({ error: 'Ya existe un registro con ese correo, nombre o dirección.' }, 409);
  if (message.includes('FOREIGN KEY constraint')) return json({ error: 'Este registro está en uso o ya no existe. Revisa los datos antes de continuar.' }, 409);
  console.error('Error del panel:', error instanceof Error ? error.name : 'desconocido');
  return json({ error: 'No se pudo completar la operación. Inténtalo de nuevo.' }, 500);
}
