# Estado de Corazones Abrigados

Actualizado el 17 de noviembre de 2026.

## Último avance: panel de administración

El usuario aceptó las correcciones del frontend y aclaró que las fotos externas
faltantes no importan por ahora. Se implementó `/admin` con endpoints de Astro,
JWT en cookies HttpOnly, acceso de 15 minutos y renovación de 7 días. Migración
`0002_administracion.sql`: usuarios, roles, sesiones revocables, límites de
acceso y protección del último administrador. Roles iniciales: administrador y
editor, con permisos comprobados en servidor.

Panel para productos, categorías, publicación, fotos con optimización a WebP en
el navegador, configuración/contactos, usuarios y cambio de contraseña.
Recuperación y creación de administradores por comando privado, elegida por el
usuario. CSRF por origen, rotación de refresh y hash scrypt. Guía de preparación:
[ADMINISTRACION.md](ADMINISTRACION.md). El entorno local ya tiene `AUTH_SECRET`
en `.dev.vars`. Queda crear el primer administrador real. Sin commit ni despliegue.

Verificación final: `pnpm check` sin errores, advertencias ni hints; build y once
grupos de pruebas de integración correctos con Worker/D1/R2 aislados. Migración
0002 aplicada también a D1 local. Chromium: siete pantallas en escritorio y móvil,
sin violaciones de axe ni errores JS; formulario real de foto/creación/edición/
publicación correcto. Evidencia en `docs/revisiones/admin-2026-11-17/`. Los datos
de comprobación y el servidor temporal se retiraron. El detector señaló la fuente
Montserrat ya existente; se conserva la identidad aceptada por el usuario.
Con `pnpm dev` se comprobó el acceso, la redirección sin sesión, el rechazo de
la API privada y la protección por origen. Los formularios usan POST incluso
si JavaScript no se ejecuta, para mantener las contraseñas fuera de la URL.

## Base actual

Sitio y servidor Astro 5.18.2 con TypeScript y Tailwind 4, desplegable en Cloudflare
Workers mediante `@astrojs/cloudflare` 12.6.13 y Wrangler 4.59.2. Se usa pnpm.

La elección del usuario es concentrar la aplicación en Cloudflare: D1 para datos,
R2 para imágenes y un CMS propio. Sanity sólo contenía pruebas, según confirmó el
usuario; no hubo contenido real que importar.

## Limpieza realizada

- Retirado `backend-feli/`, que contenía el Studio, esquemas y documentación antigua.
- Retirados clientes, consultas GROQ, generación de URL y variables de Sanity.
- Eliminadas las dependencias de React, sin componentes que las utilizaran.
- Retirados los componentes no montados de talleres/testimonio, assets del starter
  y páginas vacías de acerca de/contacto. El enlace del pie apunta a la historia
  existente.
- Retirada la configuración de Netlify. Las menciones de `@netlify/blobs` que
  permanecen en el lockfile son metadatos opcionales de `unstorage`; no es una
  dependencia instalada.
- Se conservaron los cambios locales previos, los requerimientos, las fuentes,
  los iconos, el prototipo de diseño y la configuración de skills.

## Preparación de Cloudflare

- `wrangler.jsonc` declara `DB` (D1), `MEDIA` (R2) y `ASSETS`.
- `migrations/0001_catalogo.sql` crea productos, categorías, imágenes,
  relaciones de galería y etiquetas, y configuración del sitio. Incluye índices,
  relaciones y restricciones; los productos son borradores por defecto y los
  precios CLP se guardan como enteros.
- La migración inicia sólo la configuración: no crea productos ni contactos
  ficticios.
- `src/lib/server/` concentra SQL y acceso a bindings. Los modelos
  TypeScript son independientes de las vistas. La configuración se comparte
  dentro de cada solicitud.
- Inicio y catálogo consultan D1. Las tarjetas usan fotos de `/media/:id` y los
  contactos se muestran sólo cuando están configurados.
- La ruta de imágenes entrega bytes de R2, valida la referencia pública en D1,
  permite formatos raster y responde con ETag y caché de cinco minutos.
- El desarrollo local y la vista previa comparten `.wrangler/state/v3/`.
  No se requieren variables de conexión en `.env`.
- El `README.md` raíz documenta instalación, migraciones,
  desarrollo y preparación del entorno remoto.

## Verificación

| Comprobación | Resultado |
| --- | --- |
| `pnpm check` | 0 errores, advertencias e hints. |
| `pnpm build` | Correcto para Cloudflare Workers. |
| `pnpm db:migrate` | Primera migración aplicada correctamente a D1 local. |
| `pnpm exec wrangler deploy --dry-run` | Empaquetado correcto, con bindings DB, MEDIA y ASSETS. |
| Astro dev y vista previa | Catálogo e inicio responden HTTP 200 usando D1 local. |
| Catálogo vacío | Sin productos ni contactos de ejemplo. |
| Productos de comprobación | Publicados visibles; borradores ocultos; destacados y orden de portada correctos. |
| Imágenes R2 | Bytes y MIME correctos, ETag/304 y 404 para ausentes, huérfanas y borradores. |
| Cambio de publicación | Se refleja entre solicitudes en catálogo y acceso a imágenes. |
| Chromium en escritorio/móvil | Sin desborde horizontal; filtros y marcador sin foto funcionan; sin errores JS. |
| Texto de producto con HTML | Escapado por Astro, sin ejecución de scripts. |
| `git diff --check` | Correcto. |

Se usaron registros y objetos temporales exclusivamente locales y se retiraron
al terminar. Las capturas se guardaron en `/tmp/`; no se agregaron fixtures al
catálogo ni archivos de prueba al repositorio.

## Pendiente

La auditoría inicial con Impeccable se conserva en
[REVISION_FRONTEND.md](REVISION_FRONTEND.md): rúbrica histórica de 8/20, con
seis P1 y seis P2. El 17 de noviembre se corrigieron y verificaron los seis P1,
registrados antes de la implementación como tareas Cassandra #263–#268.
El [informe de correcciones](CORRECCIONES_FRONTEND_2026-11-17.md) contiene cambios,
medidas y capturas. Menú funcional, consulta visible con tacto/teclado, encuadre
correcto, contraste y nombres accesibles verificados; cabeceras sin recortes y
documento sin desborde a texto 200 % en 320/390 px y zoom real 200 % en Chromium.
Tipos y build correctos; datos temporales retirados. Cambios locales sin commit.

Retirar la lupa sin acción también resuelve F07. Siguen pendientes F08–F12 del sitio público:
fuentes/tokens, revisión completa de sticky, semántica y filtros accesibles,
movimiento reducido y optimización de imágenes/iconos. Las tres fotos externas
de inicio no existen según aclaró el usuario, quien indicó que no son prioridad
por ahora y aceptó el resto de la interfaz. No se recalculó la puntuación global.

1. Crear el administrador real siguiendo la guía del panel. Revisar el panel
   con la clienta y cargar sus categorías y productos reales.
2. Crear los recursos remotos D1/R2. Reemplazar en `wrangler.jsonc` el ID local
   `00000000-0000-0000-0000-000000000000` por el `database_id` real, aplicar
   migraciones remotas y publicar. No se crearon recursos ni se publicó el sitio.
3. Confirmar marca y contactos reales. El detalle público del producto y la
   edición de portada/historia siguen fuera de esta implementación del panel.

La revisión histórica previa se conserva en
[historial/ESTADO_PRE_CMS_2026-11-16.md](historial/ESTADO_PRE_CMS_2026-11-16.md).
