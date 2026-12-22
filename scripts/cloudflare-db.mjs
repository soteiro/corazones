import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));

export async function getDatabaseId() {
  const mod = await import(pathToFileURL(resolve(projectRoot, 'cloudflare.config.ts')).href);
  const raw = typeof mod.default === 'function' ? mod.default({ mode: 'development' }) : mod.default;
  const db = raw?.worker?.env?.DB;
  if (!db || db.type !== 'd1' || !db.id) {
    throw new Error('Falta el id del binding DB en cloudflare.config.ts.');
  }
  return db.id;
}
