import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

test("production worker rejects unsigned and forged invocations even with INNGEST_DEV set", async () => {
  const previous = { ...process.env };
  Object.assign(process.env,{ NODE_ENV:"production", NEXT_PUBLIC_STUDY_BUDDY_ENABLED:"true", KNOWLEDGE_MIRROR_ENABLED:"true", STUDY_IMPORTS_ENABLED:"true", INNGEST_DEV:"1", INNGEST_EVENT_KEY:"test-event-key", INNGEST_SIGNING_KEY:`signkey-prod-${"a".repeat(64)}` });
  try {
    const route = await import("../../app/api/inngest/route");
    for (const method of ["POST","PUT"] as const) {
      const unsigned = await route[method](new NextRequest("http://localhost/api/inngest",{method,body:"{}"}),{});
      assert.equal(unsigned.status,401);
      const forged = await route[method](new NextRequest("http://localhost/api/inngest",{method,body:"{}",headers:{"content-type":"application/json","x-inngest-signature":`t=${Math.floor(Date.now()/1000)}&s=${"b".repeat(64)}`}}),{});
      assert.ok([400,401,403].includes(forged.status),`Forged ${method} got ${forged.status}`);
    }
    process.env.NEXT_PUBLIC_STUDY_BUDDY_ENABLED="false";
    for (const method of ["GET","POST","PUT"] as const) assert.equal((await route[method](new NextRequest("http://localhost/api/inngest",{method}),{})).status,404);
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env,previous);
  }
});
