import { chromium } from "@playwright/test";
import { loadEnvConfig } from "@next/env";
import { randomUUID } from "node:crypto";
import { createSessionToken } from "../lib/auth";
import { prisma } from "../lib/prisma";
loadEnvConfig(process.cwd());
async function main() {
  const userId = `test-browser-${randomUUID()}`;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    const base = process.env.TEST_BASE_URL || "http://localhost:3000";
    await context.addCookies([{ name: "ac_session", value: createSessionToken({ userId, expiresAt: Math.floor(Date.now() / 1000) + 300 }), url: base }]);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(base);
    await page.waitForTimeout(2000);
    const response = await context.request.get(`${base}/api/courses`);
    if (!response.ok()) throw new Error(`Courses returned ${response.status()}`);
    const data = await response.json();
    if (data.courses.length !== 0) throw new Error("New account received courses");
    await page.getByRole("button", { name: "Canvas connection and settings" }).click();
    await page.getByRole("link", { name: "Export my data" }).waitFor();
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    const deleted = page.waitForResponse(response => response.url().endsWith("/api/account/data") && response.request().method() === "DELETE");
    await page.getByRole("button", { name: "Delete my data", exact: true }).click();
    if (!(await deleted).ok()) throw new Error("Browser deletion failed");
    if (errors.length) throw new Error(errors.join('\n'));
    console.log("Browser smoke passed: app renders and authenticated account starts empty.");
  } finally { await browser.close(); await prisma.user.deleteMany({ where: { id: userId } }); await prisma.$disconnect(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
