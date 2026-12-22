import { bindings, defineConfig } from "cf/config";

const LOCAL_D1_ID = "00000000-0000-4000-8000-000000000000";

export default defineConfig(({ mode }) => {
  const isQa = mode === "qa";
  const suffix = isQa ? "-qa" : "";
  const databaseId = isQa
    ? process.env.CLOUDFLARE_D1_ID_QA || process.env.CLOUDFLARE_D1_ID || LOCAL_D1_ID
    : process.env.CLOUDFLARE_D1_ID || LOCAL_D1_ID;

  return {
    worker: {
      name: `corazones-abrigados${suffix}`,
      compatibilityDate: "2026-01-14",
      compatibilityFlags: ["nodejs_compat", "global_fetch_strictly_public"],
      observability: {
        enabled: true,
      },
      env: {
        DB: bindings.d1({
          name: `corazones-abrigados${suffix}`,
          // ID local de preparación (UUID v4). En despliegues remotos usar CLOUDFLARE_D1_ID_QA / CLOUDFLARE_D1_ID.
          id: databaseId,
        }),
        MEDIA: bindings.r2({
          name: `corazones-abrigados-media${suffix}`,
        }),
        AUTH_SECRET: bindings.secret(),
      },
    },
  };
});
