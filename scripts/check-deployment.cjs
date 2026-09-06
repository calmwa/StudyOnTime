const { loadEnvConfig } = require('@next/env');
loadEnvConfig(process.cwd());
const failures = [];
for (const key of ['DATABASE_URL', 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'CLERK_SECRET_KEY', 'AUTH_SESSION_SECRET', 'ENCRYPTION_SECRET', 'CRON_SECRET', 'S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']) {
  if (!process.env[key]) failures.push(`${key} is missing`);
}
for (const key of ['AUTH_SESSION_SECRET', 'ENCRYPTION_SECRET', 'CRON_SECRET']) {
  if (process.env[key] && (process.env[key].length < 32 || /replace-with/i.test(process.env[key]))) failures.push(`${key} must be a unique random secret of at least 32 characters`);
}
if (process.env.AUTH_SESSION_SECRET && process.env.AUTH_SESSION_SECRET === process.env.ENCRYPTION_SECRET) failures.push('Session and encryption secrets must differ');
try {
  const database = new URL(process.env.DATABASE_URL);
  if (database.protocol !== 'mysql:' || /^(localhost|127\.|\[::1\])/.test(database.hostname)) failures.push('DATABASE_URL must reference hosted MySQL');
} catch { failures.push('DATABASE_URL must be a valid MySQL URL'); }
if (process.env.AUTH_DEV_USER_ID) failures.push('Remove AUTH_DEV_USER_ID for production');
if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith('pk_live_') || !process.env.CLERK_SECRET_KEY?.startsWith('sk_live_')) failures.push('Use production Clerk keys');
if (process.env.STORAGE_PROVIDER !== 's3') failures.push('STORAGE_PROVIDER must be s3');
if (process.env.S3_ENDPOINT && !process.env.S3_ENDPOINT.startsWith('https://')) failures.push('S3_ENDPOINT must use HTTPS');
if (process.env.AI_PROVIDER === 'gemini' && !process.env.GEMINI_API_KEY) failures.push('GEMINI_API_KEY is required for Gemini');
if (process.env.AI_PROVIDER !== 'gemini' && !process.env.OLLAMA_BASE_URL?.startsWith('https://')) failures.push('Configure a hosted AI provider');
if (failures.length) { console.error(failures.map(f => `- ${f}`).join('\n')); process.exitCode = 1; }
else console.log('Deployment configuration checks passed. Verify database TLS, backups, bucket privacy, Clerk domain, and Cron in the hosted environment.');
