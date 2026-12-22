ALTER TABLE productos ADD COLUMN nombre_normalizado TEXT;
ALTER TABLE categorias ADD COLUMN nombre_normalizado TEXT;

-- El servidor compara también los registros anteriores, que no tienen clave.
CREATE UNIQUE INDEX productos_nombre_normalizado ON productos(nombre_normalizado);
CREATE UNIQUE INDEX categorias_nombre_normalizado ON categorias(nombre_normalizado);

ALTER TABLE configuracion ADD COLUMN ciudad TEXT NOT NULL DEFAULT 'Coyhaique'
  CHECK (length(trim(ciudad)) BETWEEN 1 AND 100);
