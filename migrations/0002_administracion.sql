CREATE TABLE roles (
  id TEXT PRIMARY KEY CHECK (id IN ('administrador', 'editor')),
  nombre TEXT NOT NULL
);
INSERT INTO roles VALUES ('administrador', 'Administrador'), ('editor', 'Editor');

CREATE TABLE usuarios (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) > 0),
  password_hash TEXT NOT NULL,
  rol_id TEXT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE sesiones (
  id TEXT PRIMARY KEY NOT NULL,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  refresh_hash TEXT NOT NULL,
  refresh_anterior_hash TEXT,
  rotada_en INTEGER,
  expira_en INTEGER NOT NULL,
  revocada INTEGER NOT NULL DEFAULT 0 CHECK (revocada IN (0, 1))
);
CREATE INDEX sesiones_usuario ON sesiones(usuario_id);
CREATE TABLE intentos_acceso (
  clave TEXT PRIMARY KEY NOT NULL,
  ventana INTEGER NOT NULL,
  cantidad INTEGER NOT NULL
);

-- La restricción también protege frente a dos peticiones simultáneas.
CREATE TRIGGER proteger_ultimo_administrador
BEFORE UPDATE OF rol_id, activo ON usuarios
WHEN OLD.rol_id = 'administrador' AND OLD.activo = 1
  AND (NEW.rol_id <> 'administrador' OR NEW.activo = 0)
  AND NOT EXISTS (SELECT 1 FROM usuarios WHERE id <> OLD.id AND rol_id = 'administrador' AND activo = 1)
BEGIN
  SELECT RAISE(ABORT, 'ultimo_administrador');
END;
CREATE TRIGGER proteger_borrado_administrador
BEFORE DELETE ON usuarios
WHEN OLD.rol_id = 'administrador' AND OLD.activo = 1
  AND NOT EXISTS (SELECT 1 FROM usuarios WHERE id <> OLD.id AND rol_id = 'administrador' AND activo = 1)
BEGIN
  SELECT RAISE(ABORT, 'ultimo_administrador');
END;
