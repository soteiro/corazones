import { env } from "cloudflare:workers";
import type { D1Database, R2Bucket } from "@cloudflare/workers-types";

export function getDatabase(_locals?: App.Locals): D1Database {
  const database = env.DB;
  if (!database) {
    throw new Error("Falta el binding DB. Revisa cloudflare.config.ts y aplica pnpm db:migrate.");
  }
  return database;
}

export function getMediaBucket(_locals?: App.Locals): R2Bucket {
  const bucket = env.MEDIA;
  if (!bucket) {
    throw new Error("Falta el binding MEDIA. Revisa cloudflare.config.ts.");
  }
  return bucket;
}
