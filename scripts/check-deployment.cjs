const { loadEnvConfig } = require('@next/env');

/** Check configuration shape only; no connections are made or secrets printed. */
function validateDeployment(env) {
  const failures = [];
  for (const key of ['DATABASE_URL', 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'CLERK_SECRET_KEY', 'AUTH_SESSION_SECRET', 'ENCRYPTION_SECRET', 'S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_REGION']) {
    if (!env[key]) failures.push(`${key} is missing`);
  }
  for (const key of ['AUTH_SESSION_SECRET', 'ENCRYPTION_SECRET', 'CRON_SECRET', 'JOB_WORKER_SECRET']) {
    if (env[key] && (env[key].length < 32 || /replace-with/i.test(env[key]))) failures.push(`${key} must be a unique random secret of at least 32 characters`);
  }
  if (env.AUTH_SESSION_SECRET && env.AUTH_SESSION_SECRET === env.ENCRYPTION_SECRET) failures.push('Session and encryption secrets must differ');
  if (env.CRON_SECRET && (env.CRON_SECRET === env.AUTH_SESSION_SECRET || env.CRON_SECRET === env.ENCRYPTION_SECRET)) failures.push('CRON_SECRET must differ from session and encryption secrets');
  if (env.JOB_WORKER_SECRET && (env.JOB_WORKER_SECRET === env.AUTH_SESSION_SECRET || env.JOB_WORKER_SECRET === env.ENCRYPTION_SECRET)) failures.push('JOB_WORKER_SECRET must differ from session and encryption secrets');
  try {
    const database = new URL(env.DATABASE_URL);
    if (database.protocol !== 'mysql:' || /^(localhost|127\.|\[::1\])/.test(database.hostname)) failures.push('DATABASE_URL must reference hosted MySQL');
    if (database.searchParams.get('sslaccept') !== 'strict') failures.push('DATABASE_URL must require verified TLS with sslaccept=strict');
  } catch { failures.push('DATABASE_URL must be a valid MySQL URL'); }
  if (env.LOCAL_DEV_MODE) failures.push('Remove LOCAL_DEV_MODE for production');
  for (const key of ['AUTH_SESSION_SECRET', 'ENCRYPTION_SECRET', 'CRON_SECRET', 'JOB_WORKER_SECRET']) {
    if (/local-demo-|local-development-|uncc-academic-copilot-dev-secret/i.test(env[key] || '')) failures.push(`${key} must not use a known development secret`);
  }
  if (env.AUTH_DEV_USER_ID) failures.push('Remove AUTH_DEV_USER_ID for production');
  if (!env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith('pk_live_') || !env.CLERK_SECRET_KEY?.startsWith('sk_live_')) failures.push('Use production Clerk keys');
  if (env.STORAGE_PROVIDER !== 's3') failures.push('STORAGE_PROVIDER must be s3');
  if (env.S3_ENDPOINT && !env.S3_ENDPOINT.startsWith('https://')) failures.push('S3_ENDPOINT must use HTTPS');

  const aiProvider = (env.AI_PROVIDER || 'openai').toLowerCase();
  if (!['openai', 'gemini', 'ollama'].includes(aiProvider)) failures.push('AI_PROVIDER must be openai, gemini, or ollama');
  if (aiProvider === 'openai' && !env.OPENAI_API_KEY?.trim()) failures.push('OPENAI_API_KEY is required for OpenAI');
  if (aiProvider === 'gemini' && !env.GEMINI_API_KEY) failures.push('GEMINI_API_KEY is required for Gemini');
  if (aiProvider === 'ollama' && !env.OLLAMA_BASE_URL?.startsWith('https://')) failures.push('Configure a hosted AI provider');

  if (env.BACKGROUND_SYNC_ENABLED === 'true' && !(env.JOB_WORKER_SECRET || env.CRON_SECRET)) {
    failures.push('BACKGROUND_SYNC_ENABLED requires JOB_WORKER_SECRET or CRON_SECRET and an operational scheduler');
  }
  return failures;
}

if (require.main === module) {
  // Explicit environment values override files, as they do in a hosted build.
  process.env.NODE_ENV = 'production';
  loadEnvConfig(process.cwd(), false);
  const failures = validateDeployment(process.env);
  if (failures.length) {
    console.error(failures.map(f => `- ${f}`).join('\n'));
    process.exitCode = 1;
  } else {
    console.log('Deployment configuration checks passed. Verify database TLS, backups, bucket privacy, Clerk domain, and provider connectivity in the hosted environment.');
    if (process.env.BACKGROUND_SYNC_ENABLED === 'true') console.log('Background sync is enabled: verify the authenticated scheduler is processing jobs.');
  }
}

module.exports = { validateDeployment };
