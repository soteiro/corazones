# Corazones Abrigados

Catálogo de tejidos artesanales con Astro 7, TypeScript y Tailwind 4 sobre
Cloudflare Workers (`@astrojs/cloudflare` 15 y CLI `cf`). D1 contiene los datos
y R2 almacena las imágenes. Se usa siempre pnpm.

## Desarrollo local

Ejecutar desde la raíz del repositorio con Node.js 22.18+ o 24:

```sh
pnpm install
pnpm db:migrate
pnpm dev
```

D1 y R2 se emulan localmente. No hace falta una cuenta de Cloudflare para
desarrollar. La primera migración crea productos, categorías, imágenes,
etiquetas y una configuración inicial del sitio; no agrega productos ni
contactos de prueba. Los productos nuevos son borradores por defecto
(`publicado = 0`).

El adaptador expone los bindings locales de D1 y R2 también en `astro dev`.
`cf` y Astro comparten el estado persistente de `.cloudflare/state/v3/`.

| Comando | Uso |
| --- | --- |
| `pnpm dev` | Desarrollo con recarga automática. |
| `pnpm check` | Comprobación de TypeScript y archivos Astro. |
| `pnpm build` | Generar el Worker y los archivos públicos en `.cloudflare/output/v1/`. |
| `pnpm preview` | Ejecutar el build en el runtime local de Cloudflare (`astro preview`). |
| `pnpm db:migrate` | Aplicar migraciones exclusivamente a D1 local. |
| `pnpm db:migrate:remote` | Aplicar migraciones a D1 remoto, una vez configurado. |
| `pnpm deploy` | Compilar y publicar con `cf deploy --prebuilt`. |
| `pnpm test:admin` | Compilar y probar el panel con Worker/D1/R2 aislados. |
| `pnpm admin:user create --email correo --nombre "Nombre"` | Crear administrador por comando privado. |
| `pnpm admin:user reset-password --email correo` | Recuperar contraseña y revocar sesiones. |

## Estructura

- `src/`: páginas, componentes y rutas de servidor.
- `src/lib/server/`: consultas a D1 y acceso a bindings.
- `migrations/`: esquema SQL versionado.
- `cloudflare.config.ts`: configuración de Workers, D1, R2 y secretos.
- `requerimientos.md`: alcance del producto.
- `docs/ESTADO_PROYECTO.md`: estado actual y trabajo pendiente.
- `docs/ADMINISTRACION.md`: guía del panel `/admin`.

## Bindings y variables

No hay variables de conexión que copiar a un `.env`. Las variables
`PUBLIC_SANITY_*` dejaron de usarse y pueden retirarse de Cloudflare.

| Binding | Recurso | Acceso |
| --- | --- | --- |
| `DB` | Base D1 `corazones-abrigados` | Sólo servidor. |
| `MEDIA` | Bucket R2 `corazones-abrigados-media` | Sólo servidor. |
| `ASSETS` | Archivos estáticos del build | Configurado automáticamente por `@astrojs/cloudflare`. |

Los bindings están tipados en `src/env.d.ts` y se obtienen desde
`cloudflare:workers` (`import { env } from "cloudflare:workers"`). El panel está implementado en `/admin` (productos,
categorías, fotos, contactos, usuarios y roles) y usa JWT en cookies HttpOnly
con recuperación por comando privado. Requiere `AUTH_SECRET` en los secretos del
Worker o en `.dev.vars` local, ignorado por Git. Copiar `.dev.vars.example` y
seguir [la guía del panel](docs/ADMINISTRACION.md) para generar el secreto y
crear el primer administrador. La segunda migración agrega usuarios, roles,
sesiones y límites de acceso, sin crear credenciales predeterminadas.

La tercera migración configura Coyhaique como ciudad inicial y agrega el control
de nombres repetidos para productos y categorías. El panel genera sus direcciones
automáticamente y conserva las existentes al editar. La ciudad se puede ajustar
en **Más opciones → Sitio y contactos**. El sitio usa la ciudad para el pie y los
metadatos públicos, y ofrece `/sitemap.xml` y `/robots.txt`.

## Datos e imágenes

Las consultas SQL están en `src/lib/server/catalogo.ts`; los componentes reciben
modelos tipados sin depender de respuestas de un proveedor externo. La
configuración se consulta una vez por solicitud.

Los precios CLP se guardan como enteros y la disponibilidad es independiente de la
publicación. Las fotos se relacionan con productos mediante una tabla con orden;
en R2 se guarda el archivo y en D1, su clave y metadatos.

`GET /media/:id` busca la referencia en D1 y sirve el objeto de R2. Sólo expone
imágenes asociadas a productos publicados, a sus categorías o a la configuración
pública. Devuelve 404 para borradores, objetos ausentes y tipos no admitidos.
Admite JPEG, PNG, WebP, AVIF y GIF; responde con ETag y caché de cinco minutos.
Las URL de las fotos son del mismo sitio; no hace falta hacer público el bucket.

El panel `/admin` y las escrituras `/api/admin/*` requieren autenticación. Hay
subida de fotos, ajuste a WebP en el navegador, selección de portada y edición de
productos/categorías/contactos. Las fotos privadas se sirven por ruta protegida.

## Crear recursos en Cloudflare

Los siguientes comandos se ejecutan una vez para preparar el entorno remoto:

```sh
pnpm exec cf auth login
pnpm exec cf d1 create --name corazones-abrigados
pnpm exec cf r2 buckets create --name corazones-abrigados-media
```

Copiar el `id` (UUID) que devuelve D1 en `cloudflare.config.ts`. El ID
`00000000-0000-4000-8000-000000000000` es sólo un marcador local (UUID v4).
Revisar también el nombre del Worker y del bucket si se eligieron otros.

Aplicar el esquema y publicar:

```sh
pnpm db:migrate:remote
pnpm exec cf workers secrets update AUTH_SECRET --worker corazones-abrigados --type secret_text
pnpm admin:user create --email tu-correo@ejemplo.cl --nombre "Tu nombre" --remote
pnpm check
pnpm deploy
```

Estos comandos de creación/publicación no se ejecutan al instalar, compilar ni
aplicar las migraciones locales.

Para conectar el repositorio con Workers Builds:

| Ajuste | Valor |
| --- | --- |
| Directorio raíz | `/` (raíz del repositorio) |
| Comando de build | `pnpm check && pnpm build` |
| Comando de despliegue | `pnpm exec cf deploy --prebuilt` |

Crear D1 y R2, configurar el ID y aplicar las migraciones remotas antes de servir
tráfico. No se necesitan `DATABASE_URL`, claves S3 ni variables públicas para
usar los bindings.

Si se usa un CI externo con token, guardar `CLOUDFLARE_API_TOKEN` y
`CLOUDFLARE_ACCOUNT_ID` en los secretos de ese CI.

Referencias: [Astro en Cloudflare](https://docs.astro.build/en/guides/integrations-guide/cloudflare/),
[migraciones D1](https://developers.cloudflare.com/d1/reference/migrations/) y
[API de R2 desde Workers](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/).
