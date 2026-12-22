# Revisión frontend con Impeccable

16 de noviembre de 2026. Auditoría del árbol de trabajo local posterior a la
preparación de Cloudflare. Alcance: inicio, catálogo y componentes compartidos.
No se modificó el código de la interfaz ni se publicó el sitio.

## Resultado

**Integridad de implementación: requiere correcciones antes de publicar.** La
paleta y el lenguaje del catálogo tienen continuidad, pero varios controles
dibujados no funcionan o no se pueden descubrir con teclado/tacto. Además, el
CSS global contradice las dimensiones declaradas por los componentes y la
tipografía configurada no llega al navegador.

Estos hallazgos describen el estado actual; no se atribuyen automáticamente a los
cambios recientes de infraestructura.

| Dimensión de Impeccable | Puntuación | Evidencia principal |
| --- | ---: | --- |
| Accesibilidad | 1/4 | Foco de consulta invisible, controles sin nombre y contrastes bajos. |
| Rendimiento | 2/4 | Cliente sin React, pero biblioteca completa de iconos e imágenes sin adaptación por dispositivo. |
| Tema y tokens | 2/4 | Colores definidos; fuentes y tokens `brand-*` desconectados. |
| Adaptación a dispositivos | 1/4 | Menú móvil inerte, consulta dependiente de hover y recortes al ampliar texto. |
| Integridad de implementación | 2/4 | Controles de muestra, conflicto de CSS y semántica incompleta. |
| **Total** | **8/20** | **Franja 6–9: correcciones significativas pendientes.** |

La puntuación corresponde a la escala técnica de Impeccable, no a una nota de
preferencia estética ni a una certificación de accesibilidad. Se evalúa el tema
claro existente; no se penaliza la ausencia de un modo oscuro no solicitado.

Se agruparon **12 hallazgos: 0 P0, 6 P1, 6 P2 y 0 P3**. Las repeticiones entre
pantallas se cuentan una vez por problema.

## Método y alcance comprobado

- Chromium con Playwright, axe-core 4.14.1 y el detector de Impeccable.
- Inicio y catálogo a 1440 × 1000 y 390 × 844; comprobación adicional a 320 px.
- Estado vacío y dos productos temporales: una imagen de proporción 2:1, un
  producto sin imagen y un nombre largo. Contactos temporales para hacer visibles
  los enlaces que no aparecen en una base vacía.
- Toques sintetizados, navegación/foco de teclado, hover, filtros y preferencia
  de movimiento reducido. Emulación de texto al 200 % mediante tamaño raíz.
- Una ronda conjunta de capturas y medidas; no hubo iteraciones de rediseño.
- Se restauró la configuración y se retiraron productos y objeto R2 temporales.
  No se modificaron datos remotos.

La emulación táctil no sustituye una prueba en un teléfono físico. En este
Chromium, `(hover:hover)` siguió devolviendo `true` en el contexto con touch;
la observación sobre tacto se limita al toque sintetizado que no reveló el CTA.
El fallo independiente de teclado sí quedó confirmado con foco activo y opacidad
efectiva cero. La ampliación de fuente es una prueba de resistencia, pendiente de
confirmar también con zoom y ajustes de texto reales de los navegadores destino.

## Hallazgos P1 — resolver antes de publicar

### F01. El menú móvil no abre

- **Dónde:** [Header.astro](../frontend/src/components/Header.astro#L17), botón y
  panel de las líneas 17–22 y 76–97.
- **Categorías:** adaptación, accesibilidad e integridad.
- **Prueba:** antes y después del toque, el panel permaneció oculto. No hay
  manejador de apertura, nombre accesible, `aria-expanded` ni `aria-controls`.
- **Impacto:** desde móvil no se pueden usar las opciones que el botón promete.
  El catálogo todavía se puede alcanzar por enlaces alternativos del sitio;
  por eso se clasifica P1 y no P0.
- **Recomendación:** implementar apertura/cierre, estado accesible, cierre con
  Escape y al seguir un enlace; comprobar foco y orientación del dispositivo.
- **Comando sugerido:** `$impeccable adapt`, seguido de `$impeccable harden`.

### F02. Consultar depende exclusivamente del hover

- **Dónde:** [ProductCard.astro](../frontend/src/components/ProductCard.astro#L27).
- **Categorías:** accesibilidad y adaptación.
- **Prueba:** enlace enfocado por teclado, `:focus-visible = true`, opacidad
  efectiva **0**. Al hacer hover de escritorio, la opacidad pasa a **1**. Después
  del toque sintetizado siguió en **0**.
- **Impacto:** la acción principal de cada producto existe, pero no se descubre
  visualmente con teclado y no apareció en la prueba táctil.
- **Norma:** la ausencia de un foco visible contradice el propósito de
  [WCAG 2.4.7](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html).
- **Recomendación:** mantener una acción visible en pantallas táctiles y mostrarla
  también con `focus-within`; conservar el hover como mejora de escritorio.
- **Comandos sugeridos:** `$impeccable adapt` y `$impeccable harden`.

### F03. La regla global de imágenes rompe el encuadre de producto

- **Dónde:** [global.css](../frontend/src/styles/global.css#L31) y
  [ProductCard.astro](../frontend/src/components/ProductCard.astro#L19).
- **Categorías:** integridad y adaptación.
- **Prueba:** una imagen válida de 400 × 200 terminó en **280 × 140** dentro de un
  marco de **280 × 373,33** en escritorio; en móvil, **358 × 179** dentro de
  **358 × 477,33**. La zona restante queda blanca.
- **Causa:** `height: auto` está fuera de las capas CSS y prevalece sobre la
  utilidad `h-full`. `object-cover` no puede llenar el marco con esa altura.
- **Impacto:** las proporciones de la foto determinan huecos grandes en las
  tarjetas. El mismo selector afecta al hero y a las imágenes de historia.
- **Recomendación:** situar el reset en la capa base o acotarlo para que las
  dimensiones específicas de los componentes puedan prevalecer.
- **Comando sugerido:** `$impeccable adapt`.

### F04. Hay texto normal por debajo del contraste AA

- **Dónde:** tokens de [global.css](../frontend/src/styles/global.css#L3), precios
  y descripciones de ProductCard, botones turquesa y textos del pie.
- **Categorías:** accesibilidad y tema.
- **Pruebas reproducidas con axe y cálculo de luminancia:**

| Combinación | Contraste aproximado | Caso |
| --- | ---: | --- |
| Gris `#708090` sobre crudo `#F9F7F2` | 3,78:1 | Descripciones, contador y estado vacío. |
| Turquesa `#2C8C99` sobre crudo | 3,68:1 | Precios de 16 px. |
| Blanco sobre turquesa | 3,94:1 | Botones y distintivos pequeños. |
| Crudo al 80 % sobre verde | 3,87:1 | Enlaces y descripción del pie. |
| Crudo al 60 % sobre verde | 2,91:1 | Texto legal del pie. |

- **Impacto:** lectura difícil de descripciones, precios, contactos y acciones.
- **Norma:** el texto normal requiere al menos 4,5:1; el texto grande, 3:1, con
  las excepciones previstas en
  [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).
- **Recomendación:** separar colores de superficie, texto y botón; conservar
  la familia de tonos y ajustar los valores de cada función.
- **Comando sugerido:** `$impeccable colorize`.

### F05. Controles e iconos de contacto sin nombre accesible

- **Dónde:** [Header.astro](../frontend/src/components/Header.astro#L67) y enlaces
  de [Footer.astro](../frontend/src/components/Footer.astro#L27).
- **Categoría:** accesibilidad.
- **Prueba:** axe detectó `button-name` para la lupa o el menú según el viewport;
  con contactos configurados detectó `link-name` para Instagram, WhatsApp y correo.
- **Impacto:** un lector de pantalla no identifica qué hace el control o qué
  canal de contacto abre.
- **Recomendación:** añadir nombres de acción específicos y ocultar a tecnologías
  de asistencia los SVG puramente decorativos.
- **Norma relacionada:** WCAG 4.1.2 y 2.4.4, según el elemento.
- **Comando sugerido:** `$impeccable harden`.

### F06. El contenido del hero se recorta al ampliar el texto

- **Dónde:** altura `85vh` y `overflow-hidden` de
  [Hero.astro](../frontend/src/components/Hero.astro#L5), anchuras de Header y
  ocultación global del desborde.
- **Categorías:** adaptación y accesibilidad.
- **Prueba:** con raíz al 200 %, el H1 llega a **480 px de alto**, pero el hero
  permanece en **717,39 px**. La captura muestra texto recortado y las acciones
  inferiores fuera de la zona visible del hero; la marca también queda cortada.
- **Impacto:** ampliar el texto hace desaparecer contenido y acciones.
- **Recomendación:** permitir crecimiento vertical, reducir dependencias de
  alturas rígidas y revisar cómo encoge la marca en la navegación.
- **Normas relacionadas:** redimensionado de texto y reflujo, que requieren
  una comprobación adicional con zoom real.
- **Comando sugerido:** `$impeccable adapt`.

## Hallazgos P2 — siguiente pasada

### F07. La lupa no ejecuta ninguna acción

- **Dónde:** [Header.astro](../frontend/src/components/Header.astro#L65).
- **Categoría:** integridad.
- **Prueba:** clic sin cambio de URL ni aparición de campos o diálogos; tampoco
  existe un manejador en el código.
- **Impacto:** se promete una búsqueda que no está implementada.
- **Recomendación:** implementar su flujo o retirar el control hasta que exista.
- **Comando sugerido:** `$impeccable harden`.

### F08. Las fuentes de marca y varios tokens no están conectados

- **Dónde:** [tailwind.config.js](../frontend/tailwind.config.js#L17),
  [global.css](../frontend/src/styles/global.css#L1) y Layout.
- **Categorías:** tema e integridad.
- **Prueba:** H1 con `ui-serif, Georgia, ...`; cuerpo y marca con familias de
  sistema. `--font-script`, `--color-brand-text` y `--color-brand-crudo` están
  vacíos. El navegador no solicitó ningún TTF/WOFF, aunque se carga la hoja de
  `@font-face`.
- **Impacto:** Dancing Script, Lora y Montserrat están en el repositorio, pero la
  interfaz no utiliza la identidad tipográfica declarada.
- **Recomendación:** definir los tokens efectivos de Tailwind 4 y unificar las
  familias antes de ajustar tamaños y espaciado.
- **Comando sugerido:** `$impeccable typeset`.

### F09. La navegación sticky no permanece en pantalla

- **Dónde:** [Header.astro](../frontend/src/components/Header.astro#L10) y
  [global.css](../frontend/src/styles/global.css#L12).
- **Categorías:** adaptación e integridad.
- **Prueba:** tras desplazar el catálogo hasta los productos, la marca queda en
  `y = -228` en escritorio y `y = -671` en móvil, pese a `sticky top-0`.
- **Impacto:** el acceso a navegación se pierde al desplazarse, contrario al
  comportamiento declarado por el componente.
- **Causa a corregir:** los contenedores globales con overflow interfieren con
  el contenedor de referencia de sticky.
- **Recomendación:** resolver el desborde en su origen y comprobar navbar y
  barra de filtros con contenido suficientemente largo.
- **Comando sugerido:** `$impeccable adapt`.

### F10. Semántica de página y estado de filtros incompletos

- **Dónde:** [Layout.astro](../frontend/src/layouts/Layout.astro#L34), encabezados
  de tarjetas/pie y [catalogo.astro](../frontend/src/pages/catalogo.astro#L76).
- **Categoría:** accesibilidad.
- **Prueba:** cero elementos `main`; axe detectó `region`, `landmark-one-main`
  y saltos de encabezado. Al seleccionar una categoría, el resultado cambia pero
  `aria-pressed` y `aria-live` siguen ausentes.
- **Impacto:** cuesta orientarse por regiones y conocer el filtro seleccionado
  o la actualización de resultados usando tecnologías de asistencia.
- **Recomendación:** introducir un main, ordenar la jerarquía de títulos, exponer
  el estado de los filtros y anunciar cambios del contador de forma moderada.
- **Normas relacionadas:** WCAG 1.3.1, 4.1.2 y 4.1.3 según cada defecto; la regla
  de landmark por sí sola es una recomendación de estructura.
- **Comando sugerido:** `$impeccable harden`.

### F11. El botón flotante ignora la preferencia de movimiento reducido

- **Dónde:** [WhatsappButton.astro](../frontend/src/components/WhatsappButton.astro#L48).
- **Categoría:** accesibilidad.
- **Prueba:** con `prefers-reduced-motion: reduce`, `ping-interval` y
  `vibrate-interval` continúan en ejecución, con ciclos de 15 y 60 segundos.
- **Impacto:** la vibración y el pulso siguen activos para quien ha solicitado
  reducir animaciones.
- **Recomendación:** ofrecer una presentación quieta de esos adornos y conservar
  feedback útil de interacción.
- **Comando sugerido:** `$impeccable animate`.

### F12. Imágenes y biblioteca de iconos admiten una carga más económica

- **Dónde:** Hero, StorySection, hero del catálogo y script de Layout.
- **Categoría:** rendimiento.
- **Prueba:** mismas URL `w=1920` en escritorio/móvil; fotos de historia sin
  lazy loading; biblioteca Lucide completa de **387.755 bytes sin comprimir**.
- **Impacto:** se transporta más código e imagen del necesario para una página
  con pocos iconos y fotos pequeñas en móvil.
- **Recomendación:** tamaños responsivos y dimensiones reservadas; lazy loading
  para fotos de historia, manteniendo prioritaria la imagen principal; incluir
  únicamente los iconos utilizados. El tamaño indicado no es el peso transferido
  bajo compresión ni una medición de Core Web Vitals.
- **Comando sugerido:** `$impeccable optimize`.

## Observaciones que no se convierten en defectos confirmados

1. **Tres imágenes de inicio no cargaron:** hero y dos fotos de historia,
   `naturalWidth = 0`; la imagen externa del catálogo sí cargó. No se pudo
   establecer un estado HTTP con las herramientas usadas. Se conserva como
   incidencia por confirmar/reemplazar, sin afirmar que sean 404 ni atribuirla
   al servidor del proyecto. La evaluación de contraste sobre esas fotos queda
   incompleta. El conflicto de encuadre F03 se comprobó por separado con una
   imagen PNG local válida.
2. **Marca del pie con contraste 1,36:1:** es muy tenue, pero WCAG 1.4.3 exceptúa
   logotipos/nombres de marca. El aviso de axe sobre ese nombre no se cuenta como
   incumplimiento AA. Los restantes problemas de contraste sí permanecen.
3. **Detector Impeccable: cero hallazgos**, con las dos excepciones ya existentes
   de la flecha del tooltip de WhatsApp. Se conservaron; no se agregaron ignores.
4. **Tamaños táctiles:** menú de 40 × 40 px y lupa de 20 × 20 px. Se recomienda
   una zona cómoda cercana a 44 × 44, pero el mínimo AA de WCAG 2.5.8 es 24 × 24
   con excepciones de espaciado; no se declaró un incumplimiento sólo por estar
   debajo de 44. [Criterio y excepciones](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).
5. **320 px:** el contenedor de la marca llega a x = 344, pero el texto se divide
   en líneas y no se confirmó pérdida de contenido en esa captura. No se cuenta
   como defecto independiente. La pérdida a texto 200 % sí es visible.

## Qué conviene mantener

- Paleta de tonos tierra y verdes consistente entre secciones.
- Renderizado en servidor y ausencia de un framework de cliente sin uso.
- Estados vacíos honestos y contactos que sólo aparecen al configurarlos.
- Precios localizados en CLP, filtro funcional y texto escapado por Astro.
- Imágenes de producto con lazy loading y alternativa cuando no hay fotografía.
- Datos separados de las vistas: las correcciones de interfaz pueden hacerse
  sin cambiar el esquema D1 ni las rutas de R2.

## Patrones y orden de trabajo sugerido

Se repiten tres causas: controles cuyo aspecto está más completo que su
comportamiento, CSS global que contradice los componentes y estado visual sin
equivalente accesible. La primera pasada debe resolver esas bases, conservando
la dirección visual actual.

1. **P1 — `$impeccable adapt`:** menú, consulta táctil/teclado, encuadre de
   imágenes y crecimiento al ampliar texto; comprobar también sticky.
2. **P1 — `$impeccable harden`:** nombres accesibles y comportamiento de
   controles, semántica y estados de filtro; decidir la búsqueda.
3. **P1/P2 — `$impeccable colorize` y `$impeccable typeset`:** contraste de cada
   función de color y conexión efectiva de las fuentes.
4. **P2 — `$impeccable animate` y `$impeccable optimize`:** movimiento reducido,
   imágenes responsivas e iconos necesarios.
5. **Cierre — `$impeccable polish`:** revisión final después de las correcciones.

Las pasadas pueden aplicarse juntas o por separado. Después corresponde volver
a ejecutar `$impeccable audit` para comprobar las correcciones.

## Evidencias visuales

Estas capturas contienen datos temporales de auditoría, no un catálogo real.
No se han anotado ni retocado.

- [Inicio móvil](revisiones/frontend-2026-11-16/mobile-home-empty.png).
- [Catálogo con productos en escritorio](revisiones/frontend-2026-11-16/desktop-catalogo-populated.png).
- [Catálogo con productos en móvil](revisiones/frontend-2026-11-16/mobile-catalogo-populated.png).
- [Texto al 200 %](revisiones/frontend-2026-11-16/mobile-home-text-200-percent.png).

Las medidas y resultados completos de esta ejecución se guardaron temporalmente
en `/tmp/corazones-front-audit/evidence.json`. No se probaron Safari, Firefox,
teléfonos físicos, lectores de pantalla reales ni rendimiento en red móvil.
