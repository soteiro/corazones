# Panel de administración

Implementado el 17 de noviembre de 2026. Panel en `/admin`, endpoints de Astro en `/api/admin/*` y `/api/auth/*`, datos en D1 y fotos en R2. No se ha desplegado ni se han creado cuentas reales.

## Preparación local

Desde la raíz del repositorio, usando Node 22.18+ o 24 y pnpm:

```sh
pnpm install
pnpm db:migrate
cp .dev.vars.example .dev.vars
node -e "process.stdout.write(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Guarda el valor generado como `AUTH_SECRET` dentro de `.dev.vars`, ignorado por Git. Usa un secreto diferente por entorno, con al menos 32 bytes aleatorios y sin prefijo `PUBLIC_`. Después crea el administrador con tus datos:

```sh
pnpm admin:user create --email tu-correo@ejemplo.cl --nombre "Tu nombre"
pnpm dev
```

El comando pide y confirma la contraseña sin mostrarla. No la pongas en argumentos del proceso. Abre `http://localhost:4321/admin`. No hay credenciales predeterminadas ni registro público.

## Recuperar acceso

La recuperación por comando privado fue elegida por el usuario. No requiere proveedor de correo:

```sh
pnpm admin:user reset-password --email tu-correo@ejemplo.cl
```

Restablece la contraseña de una cuenta activa y revoca todas sus sesiones. Para automatización existe `--password-stdin`; la contraseña viaja por stdin. El comando no activa cuentas deshabilitadas.

## Permisos

| Acción | Editor | Administrador |
| --- | --- | --- |
| Crear, editar, publicar y eliminar productos | Sí | Sí |
| Gestionar categorías y fotos | Sí | Sí |
| Cambiar su propia contraseña | Sí | Sí |
| Editar nombre del sitio y contactos | No | Sí |
| Crear usuarios, cambiar roles y desactivar accesos | No | Sí |

`roles` contiene `administrador` y `editor`. `usuarios.rol_id` referencia el rol. API y páginas comprueban los permisos en el servidor. Cambiar un usuario revoca sus sesiones. Triggers de SQLite impiden desactivar, degradar o borrar al último administrador activo, incluso ante solicitudes simultáneas.

## Autenticación

- JWT HS256 mediante `jose`, validando algoritmo, tipo, emisor, audiencia, sujeto y expiración.
- Acceso de **15 minutos** y renovación de **7 días**. Son duraciones elegidas para esta aplicación: JWT no prescribe una duración universal. Los siete días son un límite absoluto que no se extiende al renovar.
- Cookies `HttpOnly`, `SameSite=Strict`, `Path=/`; en HTTPS además `Secure`, prefijo `__Host-` y sin `Domain`. Sólo se permite HTTP en loopback para desarrollo. Los tokens no se entregan al JavaScript del panel.
- `sesiones` guarda hashes del refresh, usuario, expiración y revocación. Cada solicitud consulta permisos y estado de la cuenta en D1.
- Renovación automática al expirar el acceso, rotación atómica y revocación por reutilización. Se toleran diez segundos para solicitudes concurrentes, entregando sólo acceso y sin reponer el refresh anterior.
- Cerrar sesión elimina cookies y revoca en D1. Cambiar/recuperar contraseña revoca las sesiones anteriores.
- Contraseñas de 12–128 caracteres, scrypt con salt de 16 bytes, `N=16384`, `r=8`, `p=5`, salida de 32 bytes y comparación sin salida anticipada. Configuración de 16 MiB de [OWASP para scrypt](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt), implementada con `@noble/hashes` y comprobada en workerd local.
- Diez intentos por correo y treinta por IP en ventanas de quince minutos, persistidos en D1. Mensaje genérico de credenciales y hash del mismo coste para correos inexistentes.
- CSRF: toda escritura requiere `Origin` idéntico al del sitio y rechaza `Sec-Fetch-Site: cross-site`. Sin CORS ni escrituras mediante GET.
- Respuestas privadas con `no-store`, `noindex`, `X-Frame-Options: DENY`, `nosniff` y referente del mismo origen.

## Contenido

Productos con categoría, precio entero en CLP, disponibilidad, descripción, materiales, dimensiones, tiempo de elaboración, etiquetas, destacado, borrador/publicación y campos SEO. Producto, galería y etiquetas se guardan en una transacción D1. Una categoría con productos no se puede eliminar.

Hasta doce fotos por producto y selección de portada. El navegador reduce el lado mayor a 1800 px y convierte a WebP con calidad 0,85. El servidor limita a 5 MB, comprueba firmas JPG/PNG/WebP, utiliza claves aleatorias R2 y retira el objeto si falla el registro en D1. El ajuste se realiza en el navegador, no mediante un servicio de transformación del servidor.

Fotos de borradores y recién subidas se previsualizan por ruta privada. `/media/:id` conserva la comprobación de referencias públicas; un archivo previamente publicado puede quedar en caché pública hasta cinco minutos. Quitar una foto de la galería no elimina su objeto R2. No hay pantalla de limpieza de archivos huérfanos; la API permite borrar archivos sin referencias.

La configuración edita marca, descripción y contactos. No incluye editor de portada/historia ni constructor de páginas. Las fotos externas faltantes quedan fuera de esta etapa por indicación del usuario.

## API

Los formularios envían JSON salvo la subida multipart. Se validan campos en el servidor, se parametriza SQL y los errores no muestran consultas ni credenciales. Implementación con [endpoints nativos de Astro](https://docs.astro.build/en/guides/endpoints/).

| Ruta | Métodos |
| --- | --- |
| `/api/auth/login`, `/api/auth/logout`, `/api/auth/refresh`, `/api/auth/password` | POST |
| `/api/admin/productos` | GET, POST |
| `/api/admin/productos/:id` | GET, PATCH, DELETE |
| `/api/admin/categorias` | GET, POST |
| `/api/admin/categorias/:id` | PATCH, DELETE |
| `/api/admin/configuracion` | GET, PATCH; administrador |
| `/api/admin/usuarios` | GET, POST; administrador |
| `/api/admin/usuarios/:id` | PATCH; administrador |
| `/api/admin/roles` | GET; administrador |
| `/api/admin/imagenes` | POST multipart: `foto`, `alt` |
| `/api/admin/imagenes/:id` | GET privado, DELETE si no tiene referencias |

## Verificación y producción

```sh
pnpm check
pnpm test:admin
```

La prueba compila y levanta un Worker con D1/R2 aislados en un directorio temporal. Comprueba autenticación, autorización, CSRF, borradores/publicación, subida y privacidad de fotos, validación, revocación, rotación/concurrencia, último administrador, límites y recuperación por comando. No toca los datos locales del proyecto ni recursos remotos. Requiere poder iniciar procesos y puertos locales.

La pasada visual en Chromium revisó siete pantallas en escritorio y móvil, con axe sin violaciones ni errores JS. Se completó desde formularios reales la subida optimizada, creación, edición y publicación de un producto. Inicio, formulario de producto y usuarios no desbordaron a 320 px con texto 200 %. Evidencia en `docs/revisiones/admin-2026-11-17/`. No se probaron Safari ni teléfonos físicos.

Antes de publicar, preparar D1/R2 reales según `README.md`, configurar el `id` de D1 en `cloudflare.config.ts` y ejecutar:

```sh
pnpm exec cf workers secrets update AUTH_SECRET --worker corazones-abrigados --type secret_text
pnpm db:migrate:remote
pnpm admin:user create --email tu-correo@ejemplo.cl --nombre "Tu nombre" --remote
```

El hash de contraseñas es deliberadamente costoso: validar el presupuesto CPU antes de producción. Workers Free limita a 10 ms por petición y este panel no se ha validado en ese plan; consultar [límites de Cloudflare](https://developers.cloudflare.com/workers/platform/limits/#cpu-time). No se ha contratado un plan, creado recursos remotos ni publicado la aplicación.
