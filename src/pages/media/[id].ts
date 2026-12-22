import type { APIRoute } from "astro";
import { getDatabase, getMediaBucket } from "../../lib/server/cloudflare";
import { getImagenPublica } from "../../lib/server/catalogo";

const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]);

// Sólo lectura pública. La escritura se incorporará con el CMS autenticado.
export const GET: APIRoute = async ({ params, locals, request }) => {
  if (!params.id) return new Response(null, { status: 404 });

  const image = await getImagenPublica(getDatabase(locals), params.id);
  if (!image || !imageTypes.has(image.tipo_mime)) return new Response(null, { status: 404 });

  const object = await getMediaBucket(locals).get(image.objeto_key);
  if (!object) return new Response(null, { status: 404 });

  const headers = new Headers({
    "Content-Type": image.tipo_mime,
    "Content-Length": String(object.size),
    "Cache-Control": "public, max-age=300",
    "X-Content-Type-Options": "nosniff",
    ETag: object.httpEtag,
  });

  if (request.headers.get("If-None-Match") === object.httpEtag) {
    return new Response(null, { status: 304, headers });
  }

  // Workers y el DOM tipan los mismos streams web con definiciones distintas.
  const body = object.body as unknown as ReadableStream<Uint8Array>;
  return new Response(body, { headers });
};
