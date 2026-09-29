import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';
import { postgresImage } from './preservation.mjs';
import { prisma } from './baseline-existing.mjs';

const suite = process.argv[2] || 'access';
if (!['access', 'media', 'reports', 'pricing', 'work-items', 'cost-sources', 'payments', 'financial-review', 'homewyse', 'work-packages', 'change-execution', 'variance-learning', 'home-record', 'field-day', 'estimate-execution', 'memory', 'scout', 'readiness', 'selections', 'takeoff', 'estimate-acceptance', 'milestone-billing', 'report-guide', 'company-scope', 'delivery-scope', 'token-surface'].includes(suite)) throw new Error('Unknown disposable test suite.');
const database = 'flipside_migration_' + suite;
const name = `flipside-${suite}-test-` + randomBytes(6).toString('hex');
const password = randomBytes(24).toString('hex');
let started = false;
function docker(args, options = {}) {
  const result = spawnSync('docker', args, { encoding: 'utf8', timeout: 120000, ...options });
  if (result.status !== 0) throw new Error('Disposable access database operation failed: ' + args[0]);
  return result.stdout.trim();
}
try {
  docker(['run', '-d', '--name', name, '--label', 'flipside.disposable=access-test',
    '-p', '127.0.0.1::5432', '--env', 'POSTGRES_PASSWORD', '--env', 'POSTGRES_DB', postgresImage], {
    env: { ...process.env, POSTGRES_PASSWORD: password, POSTGRES_DB: database },
  });
  started = true;
  // `pg_isready` answers as soon as the postmaster is listening, which is still a moment before the
  // database accepts a query. Requiring a real query closes the window that made back-to-back suite
  // runs fail at `migrate deploy` roughly once per battery.
  for (let i = 0; i < 60; i++) {
    const ready = spawnSync('docker', ['exec', name, 'psql', '-U', 'postgres', '-d', database, '-tAc', 'select 1'], { stdio: 'ignore' }).status === 0;
    if (ready) break;
    if (i === 59) throw new Error('Disposable access database did not accept a query in time.');
    await setTimeout(500);
  }
  const port = docker(['port', name, '5432']).split(':').pop();
  const url = `postgresql://postgres:${password}@127.0.0.1:${port}/${database}`;
  // `migrate deploy` is idempotent, so a transient connection failure is retried rather than reported
  // as a red suite. A real failure still surfaces on the last attempt, with the CLI output attached.
  for (let attempt = 1; ; attempt++) {
    try { prisma(['migrate', 'deploy'], url); break; }
    catch (error) {
      if (attempt >= 4) throw error;
      await setTimeout(1500 * attempt);
    }
  }
  const result = spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', '--test', `scripts/${suite}.test.ts`], {
    stdio: 'inherit', env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: url },
  });
  process.exitCode = result.status ?? 1;
} catch (error) {
  console.error(error.code || error.message.replace(/postgres(?:ql)?:\/\/\S+/g, '[redacted]'));
  process.exitCode = 1;
} finally {
  if (started) docker(['rm', '-f', '-v', name]);
}
