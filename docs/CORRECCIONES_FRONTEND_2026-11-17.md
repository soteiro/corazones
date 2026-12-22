# Correcciones prioritarias del frontend

17 de noviembre de 2026. Alcance: seis hallazgos P1 de
[la auditoría inicial](REVISION_FRONTEND.md), conservando la identidad visual.
Las tareas se crearon en Cassandra, proyecto 13, antes de modificar la interfaz.

## Tareas terminadas

| Cassandra | Hallazgo | Cambio y evidencia de cierre |
| --- | --- | --- |
| #263 | F01: menú móvil inerte | Apertura/cierre con tacto y teclado, `aria-expanded`, nombre de acción y referencia al panel. Escape devuelve el foco al botón. Los enlaces y el toque fuera cierran el panel; cambiar a escritorio restablece el estado. Pruebas funcionales correctas. |
| #264 | F02: Consultar sólo visible con hover | Acción visible permanentemente, área de 44 px de alto y nombre específico de producto. Opacidad efectiva 1 tanto sin hover táctil como con foco de teclado; contorno de foco de 2 px y URL de WhatsApp con el producto. |
| #265 | F03: encuadre de imágenes roto | El reset de imágenes está en la capa base; `h-full` y `object-cover` prevalecen. Una imagen de 400 × 200 ocupa el marco completo: 280 × 373,33 px en escritorio y 358 × 477,33 px en móvil. |
| #266 | F04: contraste insuficiente | Gris y turquesa ajustados; textos del pie sin transparencias que reduzcan legibilidad. Cabeceras con fondo y velo oscuro para sostener el contraste incluso ante una foto blanca o ausente. Axe sin violaciones de contraste en las páginas comprobadas. |
| #267 | F05: controles y contactos sin nombre | Menú y enlaces de Instagram, WhatsApp y correo con nombres accesibles; iconos decorativos ocultos a tecnologías de asistencia. Retirada la lupa que no tenía acción. Axe sin `button-name` ni `link-name` con contactos configurados. |
| #268 | F06: recortes al ampliar texto | Cabeceras con altura mínima y crecimiento según contenido; marca flexible. Correo y enlaces sociales del pie se adaptan; CTA del catálogo admite varias líneas y el pulso flotante queda acotado. Inicio y catálogo sin desborde horizontal a 320/390 px con texto al 200 %, y con zoom real de Chromium al 200 %. |

## Verificación

- `pnpm check`: 21 archivos, cero errores, advertencias e hints.
- `pnpm build`: correcto para Cloudflare Workers después de los últimos cambios.
- `git diff --check`: correcto.
- Detector Impeccable: cero hallazgos en la pasada sobre los archivos modificados;
  los escaneos automáticos posteriores tampoco señalaron problemas.
- Chromium 153.0.8010.12 y axe-core 4.14.1: inicio y catálogo a 1440 × 1000 y
  390 × 844, teclado y tacto sintetizado, dos productos y contactos temporales.
  Sin errores JavaScript.
- Comprobación adicional de texto al 200 % a 320 y 390 px. Se compara el ancho
  del documento con `clientWidth`, para detectar también el ajuste automático
  del viewport móvil que podría esconder un desborde.
- Zoom real al 200 % mediante `chrome.tabs.setZoom` en un perfil temporal:
  viewport CSS de 1280 a 640 px y `devicePixelRatio` de 1 a 2; menú funcional
  e inicio/catálogo sin desborde.

| Combinación | Contraste calculado |
| --- | ---: |
| Gris sobre crudo | 5,48:1 |
| Turquesa sobre crudo | 5,42:1 |
| Blanco sobre turquesa | 5,80:1 |
| Crudo sobre verde | 5,02:1 |
| Blanco al 85 % sobre foto blanca con velo negro del 65 % | 5,61:1 |

La imagen horizontal de prueba fue servida por Playwright para aislar el
comportamiento del CSS. No se repitió la validación del almacenamiento R2.
La configuración local se restauró, los registros temporales se retiraron y el
servidor se detuvo. No se crearon recursos ni se modificaron datos remotos.

## Evidencia

- [Resultados y medidas](revisiones/frontend-2026-11-17/evidencia.json).
- [Menú móvil abierto](revisiones/frontend-2026-11-17/mobile-menu.png).
- [Productos en escritorio](revisiones/frontend-2026-11-17/desktop-catalog-products.png).
- [Productos en móvil](revisiones/frontend-2026-11-17/mobile-catalog-products.png).
- [Zoom del navegador al 200 %](revisiones/frontend-2026-11-17/home-browser-zoom-200.png).

Las capturas corresponden a la pasada conjunta de escritorio/móvil. Después se
confirmaron por medidas los ajustes finales de desborde, sin otra ronda visual.
Los productos y contactos que aparecen son exclusivamente datos de comprobación.

## Pendientes

La retirada de la lupa también resuelve F07. Continúan F08 (fuentes/tokens),
F09 (comprobación completa de navegación y filtros sticky), F10 (semántica y
estados accesibles de filtros), F11 (movimiento reducido) y F12 (carga de
imágenes e iconos). Axe aún señala `heading-order`, `landmark-one-main` y
`region`, correspondientes a F10. No se recalculó la rúbrica global de la
auditoría inicial.

Las tres fotos externas de inicio siguen sin cargar en esta prueba; su reemplazo
o diagnóstico continúa pendiente. No se probaron Safari, Firefox, lectores de
pantalla ni teléfonos físicos. También siguen pendientes el CMS, contenido y
contactos reales, recursos remotos y publicación. Los cambios quedan locales,
sin commit ni despliegue.
