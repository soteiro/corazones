UPDATE configuracion
SET
  nombre_sitio = CASE WHEN nombre_sitio = 'Corazones Abrigados' THEN 'Sueños Abrigados' ELSE nombre_sitio END,
  descripcion = CASE WHEN descripcion = 'Tejidos con alma de la Patagonia' THEN 'Tejidos hechos a mano en Coyhaique' ELSE descripcion END
WHERE id = 1;
