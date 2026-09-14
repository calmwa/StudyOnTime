import { pdfFixture } from "../fixtures/pdf";
import { test, expect } from "@playwright/test";

test("API responses prohibit caching and framing; cross-origin saves fail", async ({ request, page }) => {
  const response = await request.get("/api/settings");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  for (const headers of ([{ origin: "https://attacker.example" }, { "sec-fetch-site": "cross-site" }] as Record<string, string>[])) {
    const rejected = await request.post("/api/settings", { data: { app_mode: "demo" }, headers });
    expect(rejected.status()).toBe(403);
  }
  await page.goto("/");
  const status = await page.evaluate(async () => (await fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ app_mode: "demo" }) })).status);
  expect(status).toBe(200);
});


test("PDF uploads extract text through the running Next server", async ({ request }) => {
  const courses = await (await request.get("/api/courses")).json();
  const uploaded = await request.post("/api/rag/ingest-file", { multipart: { course_id: courses.courses[0].id, file: { name: "security-fixture.pdf", mimeType: "application/pdf", buffer: pdfFixture() } } });
  expect(uploaded.status()).toBe(200);
  const result = await uploaded.json();
  const document = await request.get(`/api/documents/${result.document_id}`);
  expect(document.status()).toBe(200);
  expect(await document.text()).toContain("CoursePilot safe PDF extraction");
});
