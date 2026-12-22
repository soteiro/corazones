/// <reference types="astro/client" />

interface CloudflareEnv {
  DB: import("@cloudflare/workers-types").D1Database;
  MEDIA: import("@cloudflare/workers-types").R2Bucket;
  AUTH_SECRET?: string;
}

declare module "cloudflare:workers" {
  export const env: CloudflareEnv;
}

declare namespace App {
  interface Locals {
    configuracionSitio?: Promise<import("./lib/models").ConfiguracionSitio>;
    usuario?: import("./lib/server/auth").AuthUser;
  }
}

interface Window {
  lucide?: { createIcons(): void };
}
