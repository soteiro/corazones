import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
export const LOCAL_D1_ID = '00000000-0000-4000-8000-000000000000';

export async function getDatabaseId({ mode = 'development', remote = false } = {}) {
  const mod = await import(pathToFileURL(resolve(projectRoot, 'cloudflare.config.ts')).href);
  const raw = typeof mod.default === 'function' ? mod.default({ mode, isPreview: false }) : mod.default;
  const db = raw?.worker?.env?.DB;
  if (!db || db.type !== 'd1' || !db.id) {
    throw new Error('Falta el id del binding DB en cloudflare.config.ts.');
  }
  if (remote && db.id === LOCAL_D1_ID) {
    const varName = mode === 'qa' ? 'CLOUDFLARE_D1_ID_QA (o CLOUDFLARE_D1_ID)' : 'CLOUDFLARE_D1_ID';
    throw new Error(`No se puede operar en remoto con el ID local de prueba. Define ${varName} o pasa --database <uuid>.`);
  }
  return db.id;
}
