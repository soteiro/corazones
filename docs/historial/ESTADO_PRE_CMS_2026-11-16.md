# Estado de Corazones Abrigados

Revisión del código local: 16 de noviembre de 2026.

## Actualización: migración a Cloudflare Workers

Por indicación del usuario, el despliegue pasa a Cloudflare Workers antes de
continuar con los pendientes de interfaz. Se usa siempre pnpm.

- Se instaló `@astrojs/cloudflare` 12.6.13, compatible con Astro 5.18.2, y
  Wrangler 4.59.2, la misma versión que usa el adaptador. Se conservaron los
  cambios de dependencias que ya existían al iniciar la migración.
- Astro conserva el renderizado en servidor. `frontend/wrangler.jsonc` configura
  el Worker `corazones-abrigados`, compatibilidad con Node y el binding `ASSETS`.
  `frontend/public/.assetsignore` excluye el código del Worker de los assets.
- Se retiraron el adaptador, los dos `netlify.toml` y los directorios generados
  de Netlify. Se regeneró el lockfile con pnpm para quitar sus paquetes opcionales
  instalados. Las menciones residuales de `@netlify/blobs` en el lockfile son
  metadatos de peers opcionales de `unstorage`, sin paquete instalado.
- `pnpm preview` ejecuta Wrangler localmente; `pnpm deploy` compila y publica.
  El README del frontend documenta los comandos y el alta del proyecto en
  Cloudflare con raíz `frontend`, build `pnpm build` y despliegue
  `pnpm exec wrangler deploy`.
- Variables de build: `PUBLIC_SANITY_PROJECT_ID=qsk5q0dj`,
  `PUBLIC_SANITY_DATASET=production`, `PUBLIC_SANITY_API_VERSION=2024-01-01`.
  Se conservó el `.env` local. Si no cambia el proyecto de Sanity, hay que copiar
  esos valores al entorno de compilación de Cloudflare y reconstruir.
- Validado: `pnpm build`, empaquetado con `pnpm exec wrangler deploy --dry-run`
  y respuestas HTTP 200 de `/` y `/catalogo` en el runtime local de Cloudflare,
  consultando Sanity. No se publicó ni se cambió la cuenta remota de Netlify.

Próximo paso: configurar las variables de build en Cloudflare, conectar el
repositorio y publicar; después retomar navegación, contenido y tipografía.
Los apartados siguientes conservan la revisión anterior como antecedente.

## Dónde quedó

El proyecto tiene una primera implementación del sitio y del catálogo conectado a
Sanity. Los últimos commits se concentraron en configurar el despliegue en Netlify;
todavía hay recorridos de navegación y contenidos por completar. La revisión no
confirma que la versión desplegada esté operativa ni que se hayan cargado los datos
definitivos del emprendimiento.

- Rama revisada: `dev`, commit `c874df850c1178f2053ea2831c9e063b98c9f97f`, del
  22 de febrero de 2026. Coincide con la referencia local `origin/dev`; no se
  consultó el remoto durante esta revisión.
- `main` local y la referencia local `origin/main` apuntan a `b607972`.
- La diferencia final entre `main` y `dev` afecta solamente a
  `frontend/netlify.toml`. Los commits intermedios agregaron y luego eliminaron un
  workflow de despliegue; actualmente no hay archivos versionados en
  `.github/workflows`.
- Al iniciar no había modificaciones de archivos versionados. Existía un
  `.cassandra-memory.json` sin seguimiento que apuntaba al proyecto 2, Cassandra.
  El usuario identificó el proyecto correcto como el 13 y autorizó corregir el JSON.

## Propósito y estructura

Catálogo de tejidos artesanales de Coyhaique, con productos administrables y
consultas por WhatsApp e Instagram. `requerimientos.md` plantea inicio, galería,
ficha individual, sobre mí, contacto y un panel para gestionar productos. El flujo
actual de consulta usa WhatsApp; no se implementaron carrito ni pagos.

Hay una diferencia de nombre pendiente de confirmar: los requerimientos y el
Studio dicen **Sueños Abrigados**, mientras que el frontend usa principalmente
**Corazones Abrigados**. El nombre del encabezado y del pie también puede provenir
de la configuración de Sanity.

| Directorio | Responsabilidad | Versiones instaladas al revisar |
| --- | --- | --- |
| `frontend/` | Sitio Astro con Tailwind, cliente Sanity y adaptador Netlify | Astro 5.16.12, Tailwind 4.1.16, React 19.2.0, adaptador Netlify 6.6.4 |
| `backend-feli/` | Sanity Studio: esquemas, formularios y estructura editorial | Sanity 4.22.0, React 19.2.3, TypeScript 5.9.3 |

`backend-feli` contiene el Studio; el contenido se obtiene del servicio Sanity.
La configuración del Studio usa el proyecto `qsk5q0dj`, dataset `production`.
El frontend obtiene su conexión de tres variables:
`PUBLIC_SANITY_PROJECT_ID`, `PUBLIC_SANITY_DATASET` y
`PUBLIC_SANITY_API_VERSION`. Existen `.env` local y `.env.example` en el frontend;
los valores privados no se reproducen aquí.

## Implementación existente

- Inicio con presentación, hasta cuatro productos destacados, propuesta de valor
  e historia. El layout comparte promoción, encabezado, botón de WhatsApp y pie.
- `/catalogo` consulta productos en Sanity, muestra imagen, descripción breve,
  precio CLP y distintivos de estado/destacado. Tiene filtros por categoría y
  contador implementados en el navegador, más enlaces de consulta por WhatsApp.
- Encabezado y pie consultan nombre/logo y datos de contacto; el botón flotante
  consulta número y mensaje de WhatsApp.
- Modelo editorial de productos con nombre, slug, varias fotos, descripción,
  categoría, precio, disponibilidad, etiquetas, destacado, materiales, dimensiones,
  tiempo de elaboración y SEO. Hay esquema de categorías y formularios de
  configuración, inicio, páginas y sobre mí.
- Estructura de Studio adaptada a productos y categorías, biblioteca de medios y
  protección de documentos únicos contra borrado/duplicado mediante acciones.
- Fuentes e iconos Lucide disponibles como archivos locales.
- Astro usa `output: "server"` y el adaptador Netlify. El Studio incluye una
  configuración Netlify para servir su SPA. No se realizó ningún despliegue.

La existencia de estos componentes no equivale a una validación del recorrido con
contenido real: los builds no prueban las consultas SSR ni las interacciones.

## Pendientes encontrados en el código

| Prioridad sugerida | Hallazgo y efecto | Evidencia |
| --- | --- | --- |
| Alta | El menú móvil tiene botón y panel oculto, pero no hay manejador que lo abra. En móvil no se puede usar ese panel para navegar. | `frontend/src/components/Header.astro`; los únicos manejadores actuales del frontend inicializan iconos y filtros. |
| Alta | `/acercade` y `/contacto` son archivos de cero bytes. El pie enlaza a `/acercade`, por lo que ofrece una página sin contenido. | `frontend/src/pages/acercade.astro`, `frontend/src/pages/contacto.astro`, `frontend/src/components/Footer.astro`. |
| Alta | No existe ruta de detalle de producto. Las tarjetas muestran la primera imagen y enlazan a WhatsApp; el slug no se usa para navegar y no hay galería individual. | `frontend/src/pages/`, `frontend/src/components/ProductCard.astro`, `requerimientos.md`. |
| Media | La configuración JS de Tailwind no está conectada desde la configuración actual. En el CSS generado falta `.font-script`, y las familias serif/sans conservan los valores de sistema en lugar de Lora/Montserrat. También faltan las utilidades `bg-brand-crudo` y `text-brand-text`. | `frontend/tailwind.config.js`, `frontend/src/styles/global.css`, `frontend/astro.config.mjs`, CSS generado por el build. |
| Media | Los documentos `home`, `sobreMi`, `page` y `settings` existen en Studio, pero el frontend sólo consulta `producto` y `configuracion`. Hero, historia y otros textos/imágenes siguen fijos en el código. Favicon, colores de marca y SEO editorial tampoco se conectan al layout. | `backend-feli/schemaTypes/`, `frontend/src/lib/sanity.ts`, `frontend/src/components/`, `frontend/src/layouts/Layout.astro`. |
| Media | El botón de búsqueda no tiene comportamiento. El filtro del catálogo sólo cubre categoría; no hay filtro de disponibilidad ni de etiquetas. | `frontend/src/components/Header.astro`, `frontend/src/pages/catalogo.astro`. |
| Media | Los enlaces WhatsApp pueden usar números de ejemplo o vacíos cuando falta configuración. Sólo se elimina `+`; no se normalizan espacios u otros caracteres. Conviene validar el contacto antes de publicar. | `frontend/src/components/WhatsappButton.astro`, `frontend/src/components/ProductGrid.astro`, `frontend/src/pages/catalogo.astro`. |
| Media | La configuración se consulta por separado desde varios componentes. No hay manejo explícito de errores de Sanity: una consulta fallida puede impedir renderizar la página SSR. | Consultas en Header, Footer, WhatsappButton, ProductGrid y catálogo; `frontend/src/lib/sanity.ts`. |
| Baja | Hay componentes de talleres y testimonio que no se montan. El esquema de testimonio fue eliminado en el último cambio funcional. Los README siguen siendo las plantillas de Astro y Sanity/Shopify. | `frontend/src/pages/index.astro`, `frontend/src/components/WorkshopSection.astro`, `frontend/src/components/Testimonial.astro`, commit `b607972`, ambos README. |

No hay scripts de pruebas en ninguno de los dos `package.json`. El frontend
contiene varios usos de `any`, aunque su `AGENTS.md` los prohíbe. La guía también
menciona `pnpm test`, pero ese script no existe.

## Verificación realizada

Con Node 24.16.0 y pnpm 10.33.3, usando las dependencias ya instaladas:

| Comprobación | Resultado |
| --- | --- |
| `cd frontend && pnpm build` | Correcto. Genera función SSR para Netlify. Advertencia de Astro/Vite sobre `fontData` en el runtime de fuentes. |
| `cd backend-feli && pnpm build` | Correcto. El primer intento encontró una restricción de escritura del entorno en `~/.config/sanity`; al repetir con permiso de ejecución ampliado compiló. Advierte que las actualizaciones automáticas están activadas sin `appId`. |
| `cd backend-feli && pnpm exec tsc --noEmit --incremental false` | Correcto, sin errores TypeScript. |
| Inspección del CSS generado | Confirma la ausencia de tipografía personalizada y de dos utilidades de marca usadas por el layout. |
| `git diff --check` | Correcto. |

No se añadieron pruebas ni se cambió el código de la aplicación. No se verificaron
el sitio publicado, la configuración real de Netlify, CORS/permisos del dataset,
contenido editorial, interacción en navegador ni el typecheck de archivos Astro.
El Studio configura Node 18 en su `netlify.toml`; ese entorno de despliegue no se
reprodujo en esta comprobación local.

## Por dónde retomar

Estas son propuestas de continuidad derivadas de la revisión, no decisiones de
producto aprobadas ni tareas creadas en Cassandra:

1. Recuperar la navegación mínima: menú móvil, página enlazada de acerca de y
   contacto; decidir si la ficha de producto sigue dentro del alcance y completar
   ese recorrido si corresponde.
2. Conectar la tipografía y los contenidos editables necesarios, confirmar el nombre
   de marca y cargar/verificar fotos y datos reales de contacto.
3. Probar inicio → catálogo → filtro → consulta por WhatsApp en escritorio y móvil,
   y comprobar el despliegue SSR en Netlify antes de dar el catálogo por terminado.

## Referencias para reconstruir el avance

- `requerimientos.md`: alcance original, aún descrito como etapa de definición.
- `ac2bd04` (13-02-2026): integración de Sanity en catálogo y configuración.
- `b346f7c` (13-02-2026): layout compartido y enlace de inicio.
- `b607972` (22-02-2026): adaptador Netlify, botón WhatsApp y retiro de testimonio.
- `c874df8` (22-02-2026): eliminación del workflow de despliegue; HEAD revisado.

La síntesis y cuatro fichas se guardaron en Cassandra, proyecto **13**
(`suenos abrigados`), revisión **1**, fichas **69–72**. El acceso quedó disponible
al reintentar después del despliegue. La ficha del proyecto confirma que es una
galería autoadministrable encargada por la madre del usuario; su criterio de
finalización es que la clienta esté contenta y sepa usar la aplicación.
