const { loadEnvConfig } = require("@next/env");

async function main() {
  loadEnvConfig(process.cwd(), !process.argv.includes("--production"));
  const pk = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "";
  const sk = process.env.CLERK_SECRET_KEY || "";
  const match = pk.match(/^pk_(test|live)_(.+)$/);
  if (!match || !sk.startsWith(`sk_${match[1]}_`)) throw new Error("Set matching development or production Clerk keys.");
  const domain = Buffer.from(match[2], "base64").toString("utf8").replace(/\$$/, "");
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) throw new Error("The publishable key contains an invalid Clerk domain.");
  async function json(url, authenticated = false) {
    const response = await fetch(url, { headers: authenticated ? { Authorization: `Bearer ${sk}` } : {}, redirect: "error", signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`Clerk ${authenticated ? "backend" : "frontend"} verification returned HTTP ${response.status}. Check the selected instance and keys.`);
    return response.json();
  }
  const [backend, frontend, instance] = await Promise.all([
    json("https://api.clerk.com/v1/jwks", true),
    json(`https://${domain}/.well-known/jwks.json`),
    json("https://api.clerk.com/v1/instance", true),
  ]);
  const matches = backend.keys?.some(b => frontend.keys?.some(f => b.kid === f.kid && b.n === f.n && b.e === f.e && b.kty === f.kty));
  if (!matches) throw new Error("The Clerk publishable and secret keys do not identify the same signing keys. Copy both from the same instance.");
  console.log(`Clerk key pair verified against matching signing keys (${instance.environment_type || match[1]} instance).`);
  if (process.env.AUTH_DEV_USER_ID) throw new Error("Clear AUTH_DEV_USER_ID before browser authentication testing.");
  console.log("Development bypass is disabled. Next: verify sign-in/sign-out and two separate users in a browser.");
  if (process.argv.includes("--production") && match[1] !== "live") throw new Error("Production configuration still uses development Clerk keys.");
}

main().catch(error => { console.error(error instanceof TypeError ? "Clerk network check failed. Check DNS/network access and retry." : error.message); process.exitCode = 1; });
