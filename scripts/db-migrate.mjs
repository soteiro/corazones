import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';
import { getDatabaseId, projectRoot } from './cloudflare-db.mjs';

const { values } = parseArgs({
  options: {
    remote: { type: 'boolean', default: false },
    database: { type: 'string' },
    'persist-to': { type: 'string' },
  },
});

const databaseId = values.database || await getDatabaseId();
const args = ['exec', 'cf', 'd1', 'migrations', 'apply', databaseId];
if (!values.remote) args.push('--local');
if (values['persist-to']) args.push('--persist-to', values['persist-to']);

const result = spawnSync('pnpm', args, {
  cwd: projectRoot,
  stdio: 'inherit',
  env: { ...process.env, CLOUDFLARE_TELEMETRY_DISABLED: '1' },
});
process.exit(result.status ?? 1);
