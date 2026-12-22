import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "corazones-abrigados",
    compatibilityDate: "2026-01-14",
    compatibilityFlags: ["nodejs_compat", "global_fetch_strictly_public"],
    observability: {
      enabled: true,
    },
    env: {
      DB: bindings.d1({
        name: "corazones-abrigados",
        // ID local de preparación (UUID v4). Reemplazar por el ID real antes de publicar.
        id: "00000000-0000-4000-8000-000000000000",
      }),
      MEDIA: bindings.r2({
        name: "corazones-abrigados-media",
      }),
      AUTH_SECRET: bindings.secret(),
    },
  },
});
