# AGENTS.md - Reglas del Proyecto

## Tech Stack

- Sitio y servidor: Astro 7 con TypeScript y Tailwind 4.
- Datos: Cloudflare D1, migraciones SQL en `migrations/`.
- Imágenes: Cloudflare R2 mediante el binding `MEDIA`.
- Deployment: Cloudflare Workers (`cloudflare.config.ts` y CLI `cf`). Panel en `/admin`, API en `/api/admin` y `/api/auth`.

## Comandos Útiles
- Usa siempre `pnpm` para instalar dependencias y ejecutar comandos; usa `pnpm exec` en lugar de `npx`.
- Instalar: `pnpm install`
- Revisar tipos: `pnpm check`
- Aplicar migraciones locales: `pnpm db:migrate`
- Build: `pnpm build`
- Dev: `pnpm dev`

## Guía de Estilo y Reglas

- Usa Tailwind CSS para estilos, evitando CSS en línea o archivos CSS separados.
- **Nunca** uses `any` en TypeScript; define tipos específicos.
- Mantén los componentes pequeños y reutilizables.
- Mantén las consultas SQL en `src/lib/server/`, separadas de las vistas.
- Usa bindings de Cloudflare desde el servidor; no expongas credenciales al navegador.
- **Nunca** uses librerías externas para componentes simples si puedes usar Tailwind.
- Los mensajes de commit deben seguir el estándar `Conventional Commits`.
- **Siempre** los commits en ingles.
- Flujo de ramas: mantener únicamente las ramas `main` (producción) y `qa` (trabajo y pruebas); integrar cambios en `qa` antes de pasarlos a `main`.
