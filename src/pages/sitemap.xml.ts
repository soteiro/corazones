import type { APIRoute } from 'astro';
import { productoUrl } from '../lib/catalogo';
import { listProductoSlugs } from '../lib/server/catalogo';
import { getDatabase } from '../lib/server/cloudflare';

export const GET: APIRoute = async ({ locals, site, url }) => {
  const productos = await listProductoSlugs(getDatabase(locals));
  const pages = ['/', '/catalogo', ...productos.map(producto => productoUrl(producto.slug))];
  const entries = pages.map(path => `  <url><loc>${new URL(path, site ?? url.origin).href}</loc></url>`);
  return new Response([
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>',
  ].join('\n'), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
