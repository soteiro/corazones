import type { D1Database } from "@cloudflare/workers-types";
import type { ConfiguracionSitio, EstadoProducto, ImagenResumen, Producto, ProductoDetalle } from "../models";
import { getDatabase } from "./cloudflare";

interface ProductoRow {
  id: string;
  nombre: string;
  slug: string;
  descripcion: string;
  precio: number;
  estado: EstadoProducto;
  destacado: number;
  materiales: string;
  dimensiones: string;
  tiempo_elaboracion: string;
  categoria_id: string;
  categoria_titulo: string;
  categoria_slug: string;
  imagen_id: string | null;
  imagen_alt: string | null;
}

interface ProductoDetalleRow {
  id: string;
  nombre: string;
  slug: string;
  descripcion: string;
  precio: number;
  estado: EstadoProducto;
  destacado: number;
  materiales: string;
  dimensiones: string;
  tiempo_elaboracion: string;
  seo_titulo: string;
  seo_descripcion: string;
  categoria_id: string;
  categoria_titulo: string;
  categoria_slug: string;
}

interface ImagenRow {
  id: string;
  alt: string;
  ancho: number | null;
  alto: number | null;
}

function mapProductoRow(row: ProductoRow): Producto {
  return {
    id: row.id,
    nombre: row.nombre,
    slug: row.slug,
    descripcion: row.descripcion,
    precio: row.precio,
    estado: row.estado,
    destacado: row.destacado === 1,
    materiales: row.materiales,
    dimensiones: row.dimensiones,
    tiempoElaboracion: row.tiempo_elaboracion,
    categoria: { id: row.categoria_id, titulo: row.categoria_titulo, slug: row.categoria_slug },
    imagen: row.imagen_id ? { id: row.imagen_id, alt: row.imagen_alt ?? "" } : null,
  };
}

interface ConfiguracionRow {
  nombre_sitio: string;
  descripcion: string;
  ciudad: string;
  logo_id: string | null;
  logo_alt: string | null;
  favicon_id: string | null;
  favicon_alt: string | null;
  email: string;
  telefono: string;
  direccion: string;
  horario_atencion: string;
  whatsapp_numero: string;
  whatsapp_mensaje: string;
  instagram_usuario: string;
  instagram_url: string;
}

export async function listProductos(
  database: D1Database,
  options: { destacados?: boolean; limite?: number } = {},
): Promise<Producto[]> {
  if (options.limite !== undefined && (!Number.isInteger(options.limite) || options.limite < 1)) {
    throw new RangeError("El límite debe ser un entero positivo.");
  }

  const query = `
    SELECT p.id, p.nombre, p.slug, p.descripcion, p.precio, p.estado,
      p.destacado, p.materiales, p.dimensiones, p.tiempo_elaboracion,
      c.id AS categoria_id, c.titulo AS categoria_titulo, c.slug AS categoria_slug,
      i.id AS imagen_id, i.alt AS imagen_alt
    FROM productos p
    JOIN categorias c ON c.id = p.categoria_id
    LEFT JOIN imagenes i ON i.id = (
      SELECT pi.imagen_id FROM producto_imagenes pi
      WHERE pi.producto_id = p.id ORDER BY pi.orden, pi.imagen_id LIMIT 1
    )
    WHERE p.publicado = 1 ${options.destacados ? "AND p.destacado = 1" : ""}
    ORDER BY p.creado_en DESC, p.id
    ${options.limite !== undefined ? "LIMIT ?" : ""}
  `;
  const statement = database.prepare(query);
  const { results } = await (
    options.limite === undefined ? statement : statement.bind(options.limite)
  ).all<ProductoRow>();

  return results.map(mapProductoRow);
}

export async function getProductoBySlug(
  database: D1Database,
  slug: string,
): Promise<ProductoDetalle | null> {
  const row = await database
    .prepare(`
      SELECT p.id, p.nombre, p.slug, p.descripcion, p.precio, p.estado,
        p.destacado, p.materiales, p.dimensiones, p.tiempo_elaboracion,
        p.seo_titulo, p.seo_descripcion,
        c.id AS categoria_id, c.titulo AS categoria_titulo, c.slug AS categoria_slug
      FROM productos p
      JOIN categorias c ON c.id = p.categoria_id
      WHERE p.slug = ? AND p.publicado = 1
      LIMIT 1
    `)
    .bind(slug)
    .first<ProductoDetalleRow>();

  if (!row) return null;

  const [imagenesResult, etiquetasResult] = await Promise.all([
    database
      .prepare(`
        SELECT i.id, i.alt, i.ancho, i.alto
        FROM producto_imagenes pi
        JOIN imagenes i ON i.id = pi.imagen_id
        WHERE pi.producto_id = ?
        ORDER BY pi.orden, pi.imagen_id
      `)
      .bind(row.id)
      .all<ImagenRow>(),
    database
      .prepare(`
        SELECT e.nombre
        FROM producto_etiquetas pe
        JOIN etiquetas e ON e.id = pe.etiqueta_id
        WHERE pe.producto_id = ?
        ORDER BY e.nombre
      `)
      .bind(row.id)
      .all<{ nombre: string }>(),
  ]);

  const imagenes: ImagenResumen[] = imagenesResult.results.map((img) => ({
    id: img.id,
    alt: img.alt ?? "",
    ancho: img.ancho,
    alto: img.alto,
  }));

  return {
    id: row.id,
    nombre: row.nombre,
    slug: row.slug,
    descripcion: row.descripcion,
    precio: row.precio,
    estado: row.estado,
    destacado: row.destacado === 1,
    materiales: row.materiales,
    dimensiones: row.dimensiones,
    tiempoElaboracion: row.tiempo_elaboracion,
    seoTitulo: row.seo_titulo,
    seoDescripcion: row.seo_descripcion,
    categoria: {
      id: row.categoria_id,
      titulo: row.categoria_titulo,
      slug: row.categoria_slug,
    },
    imagen: imagenes[0] ?? null,
    imagenes,
    etiquetas: etiquetasResult.results.map((tag) => tag.nombre),
  };
}

export async function listProductosRelacionados(
  database: D1Database,
  options: { productoId: string; categoriaId: string; limite?: number },
): Promise<Producto[]> {
  const limite = options.limite ?? 4;
  if (!Number.isInteger(limite) || limite < 1) {
    throw new RangeError("El límite debe ser un entero positivo.");
  }

  const { results } = await database
    .prepare(`
      SELECT p.id, p.nombre, p.slug, p.descripcion, p.precio, p.estado,
        p.destacado, p.materiales, p.dimensiones, p.tiempo_elaboracion,
        c.id AS categoria_id, c.titulo AS categoria_titulo, c.slug AS categoria_slug,
        i.id AS imagen_id, i.alt AS imagen_alt
      FROM productos p
      JOIN categorias c ON c.id = p.categoria_id
      LEFT JOIN imagenes i ON i.id = (
        SELECT pi.imagen_id FROM producto_imagenes pi
        WHERE pi.producto_id = p.id ORDER BY pi.orden, pi.imagen_id LIMIT 1
      )
      WHERE p.publicado = 1 AND p.id != ?
      ORDER BY CASE WHEN p.categoria_id = ? THEN 0 ELSE 1 END, p.destacado DESC, p.creado_en DESC, p.id
      LIMIT ?
    `)
    .bind(options.productoId, options.categoriaId, limite)
    .all<ProductoRow>();

  return results.map(mapProductoRow);
}

export async function listProductoSlugs(
  database: D1Database,
): Promise<Array<{ slug: string }>> {
  const { results } = await database
    .prepare("SELECT slug FROM productos WHERE publicado = 1 ORDER BY creado_en DESC, id")
    .all<{ slug: string }>();
  return results;
}

async function readConfiguracion(database: D1Database): Promise<ConfiguracionSitio> {
  const row = await database.prepare(`
    SELECT c.*, logo.alt AS logo_alt, favicon.alt AS favicon_alt
    FROM configuracion c
    LEFT JOIN imagenes logo ON logo.id = c.logo_id
    LEFT JOIN imagenes favicon ON favicon.id = c.favicon_id
    WHERE c.id = 1
  `).first<ConfiguracionRow>();

  if (!row) {
    throw new Error("Falta la configuración inicial. Aplica las migraciones D1.");
  }

  return {
    nombreSitio: row.nombre_sitio,
    descripcion: row.descripcion,
    ciudad: row.ciudad,
    logo: row.logo_id ? { id: row.logo_id, alt: row.logo_alt ?? "" } : null,
    favicon: row.favicon_id ? { id: row.favicon_id, alt: row.favicon_alt ?? "" } : null,
    email: row.email,
    telefono: row.telefono,
    direccion: row.direccion,
    horarioAtencion: row.horario_atencion,
    whatsapp: { numero: row.whatsapp_numero, mensajePredeterminado: row.whatsapp_mensaje },
    instagram: { usuario: row.instagram_usuario, url: row.instagram_url },
  };
}

// La promesa vive en locals: cada solicitud consulta la configuración una sola vez.
export function getConfiguracion(locals: App.Locals): Promise<ConfiguracionSitio> {
  return locals.configuracionSitio ??= readConfiguracion(getDatabase(locals));
}

export interface ImagenPublica {
  objeto_key: string;
  tipo_mime: string;
}

export function getImagenPublica(database: D1Database, id: string): Promise<ImagenPublica | null> {
  return database.prepare(`
    SELECT i.objeto_key, i.tipo_mime FROM imagenes i
    WHERE i.id = ? AND (
      EXISTS (
        SELECT 1 FROM producto_imagenes pi JOIN productos p ON p.id = pi.producto_id
        WHERE pi.imagen_id = i.id AND p.publicado = 1
      ) OR EXISTS (
        SELECT 1 FROM configuracion c WHERE c.logo_id = i.id OR c.favicon_id = i.id
      ) OR EXISTS (
        SELECT 1 FROM categorias c JOIN productos p ON p.categoria_id = c.id
        WHERE c.imagen_id = i.id AND p.publicado = 1
      )
    )
  `).bind(id).first<ImagenPublica>();
}
