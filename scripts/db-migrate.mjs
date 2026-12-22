import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';
import { getDatabaseId, projectRoot } from './cloudflare-db.mjs';

const { values } = parseArgs({
  options: {
    remote: { type: 'boolean', default: false },
    mode: { type: 'string' },
    database: { type: 'string' },
    'persist-to': { type: 'string' },
  },
});

const mode = values.mode || (values.remote ? 'production' : 'development');
const databaseId = values.database || await getDatabaseId({ mode, remote: values.remote });
const args = ['exec', 'cf', 'd1', 'migrations', 'apply', databaseId];
if (values.mode) args.push('--mode', values.mode);
if (!values.remote) args.push('--local');
if (values['persist-to']) args.push('--persist-to', values['persist-to']);

const result = spawnSync('pnpm', args, {
  cwd: projectRoot,
  stdio: 'inherit',
  env: { ...process.env, CLOUDFLARE_TELEMETRY_DISABLED: '1' },
});
process.exit(result.status ?? 1);
