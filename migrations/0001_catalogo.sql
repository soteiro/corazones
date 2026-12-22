CREATE TABLE imagenes (
  id TEXT PRIMARY KEY NOT NULL,
  objeto_key TEXT NOT NULL UNIQUE,
  nombre_original TEXT NOT NULL,
  tipo_mime TEXT NOT NULL CHECK (tipo_mime IN (
    'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'
  )),
  bytes INTEGER NOT NULL CHECK (bytes > 0),
  ancho INTEGER CHECK (ancho > 0),
  alto INTEGER CHECK (alto > 0),
  alt TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE categorias (
  id TEXT PRIMARY KEY NOT NULL,
  titulo TEXT NOT NULL CHECK (length(trim(titulo)) > 0),
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) > 0),
  descripcion TEXT NOT NULL DEFAULT '',
  imagen_id TEXT REFERENCES imagenes(id) ON DELETE SET NULL,
  orden INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE productos (
  id TEXT PRIMARY KEY NOT NULL,
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) > 0),
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) > 0),
  descripcion TEXT NOT NULL DEFAULT '',
  categoria_id TEXT NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  precio INTEGER NOT NULL CHECK (precio >= 0 AND typeof(precio) = 'integer'),
  estado TEXT NOT NULL DEFAULT 'disponible'
    CHECK (estado IN ('disponible', 'vendido', 'a-pedido')),
  destacado INTEGER NOT NULL DEFAULT 0 CHECK (destacado IN (0, 1)),
  publicado INTEGER NOT NULL DEFAULT 0 CHECK (publicado IN (0, 1)),
  materiales TEXT NOT NULL DEFAULT '',
  dimensiones TEXT NOT NULL DEFAULT '',
  tiempo_elaboracion TEXT NOT NULL DEFAULT '',
  seo_titulo TEXT NOT NULL DEFAULT '',
  seo_descripcion TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE producto_imagenes (
  producto_id TEXT NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  imagen_id TEXT NOT NULL REFERENCES imagenes(id) ON DELETE CASCADE,
  orden INTEGER NOT NULL DEFAULT 0 CHECK (orden >= 0),
  PRIMARY KEY (producto_id, imagen_id)
);

CREATE TABLE etiquetas (
  id TEXT PRIMARY KEY NOT NULL,
  nombre TEXT NOT NULL UNIQUE CHECK (length(trim(nombre)) > 0)
);

CREATE TABLE producto_etiquetas (
  producto_id TEXT NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  etiqueta_id TEXT NOT NULL REFERENCES etiquetas(id) ON DELETE CASCADE,
  PRIMARY KEY (producto_id, etiqueta_id)
);

CREATE TABLE configuracion (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  nombre_sitio TEXT NOT NULL DEFAULT 'Corazones Abrigados',
  descripcion TEXT NOT NULL DEFAULT 'Tejidos con alma de la Patagonia',
  logo_id TEXT REFERENCES imagenes(id) ON DELETE SET NULL,
  favicon_id TEXT REFERENCES imagenes(id) ON DELETE SET NULL,
  email TEXT NOT NULL DEFAULT '',
  telefono TEXT NOT NULL DEFAULT '',
  direccion TEXT NOT NULL DEFAULT '',
  horario_atencion TEXT NOT NULL DEFAULT '',
  whatsapp_numero TEXT NOT NULL DEFAULT '',
  whatsapp_mensaje TEXT NOT NULL DEFAULT '¡Hola! Me interesan tus productos tejidos',
  instagram_usuario TEXT NOT NULL DEFAULT '',
  instagram_url TEXT NOT NULL DEFAULT '',
  actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX productos_publicados ON productos(publicado, creado_en DESC, id);
CREATE INDEX productos_destacados ON productos(publicado, destacado, creado_en DESC, id);
CREATE INDEX productos_categoria ON productos(categoria_id, publicado);
CREATE INDEX producto_imagenes_orden ON producto_imagenes(producto_id, orden, imagen_id);
CREATE INDEX producto_imagenes_imagen ON producto_imagenes(imagen_id);
CREATE INDEX producto_etiquetas_etiqueta ON producto_etiquetas(etiqueta_id);

-- Sólo configuración inicial: no se importan productos ni contactos de prueba.
INSERT INTO configuracion (id) VALUES (1);
