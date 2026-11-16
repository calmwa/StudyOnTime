import { constants } from "node:fs";
import { open, readFile, stat, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { bindReviewedPracticeQuestion } from "../lib/knowledge-mirror-practice-binding";

/** Offline only: no environment loader, database, provider or hosted writes. */
async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 4 || args[0] !== "--input" || args[2] !== "--out-dir") throw new Error("arguments");
  const source = path.resolve(args[1]), target = path.resolve(args[3]), root = path.resolve(".local-test");
  if (!target.startsWith(root + path.sep)) throw new Error("path");
  const metadata = await stat(source);
  if (!metadata.isFile() || metadata.size > 2000000) throw new Error("bounds");
  const raw = await readFile(source, "utf8"); if (Buffer.byteLength(raw) > 2000000) throw new Error("bounds");
  const input = JSON.parse(raw);
  if (!input || Array.isArray(input) || Object.keys(input).sort().join() !== "entries,format" || input.format !== "practice-binding-batch-v1" || !Array.isArray(input.entries) || input.entries.length < 1 || input.entries.length > 20 || input.entries.some((entry: unknown) => !entry || typeof entry !== "object" || Array.isArray(entry) || Object.keys(entry).sort().join() !== "question,snapshot")) throw new Error("input");
  const results = input.entries.map((entry: { question: unknown; snapshot: unknown }) => bindReviewedPracticeQuestion(entry.question, entry.snapshot));
  await mkdir(root, { recursive: true });
  const realRoot = await realpath(root);
  if (realRoot !== path.join(await realpath("."), ".local-test")) throw new Error("path");
  // Require an existing parent so an untrusted output path cannot create
  // directories through a symlink before its physical boundary is checked.
  const parent = await realpath(path.dirname(target));
  if (parent !== realRoot && !parent.startsWith(realRoot + path.sep)) throw new Error("path");
  await mkdir(target, { mode: 0o700 }); // Exclusive: never reuse or overwrite a review bundle.
  try {
    const manifest = [];
    for (const [index, result] of results.entries()) {
      if (result.status === "blocked") { manifest.push({ entry: index + 1, ...result }); continue; }
      const file = `package-${index + 1}.json`;
      const handle = await open(path.join(target, file), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
      try { await handle.writeFile(JSON.stringify(result.packet, null, 2) + "\n"); } finally { await handle.close(); }
      manifest.push({ entry: index + 1, status: result.status, approval: result.approval, file, binding: result.binding });
    }
    const ready = results.filter((result: { status: string }) => result.status === "ready").length;
    await writeFile(path.join(target, "manifest.json"), JSON.stringify({ format: "practice-binding-manifest-v1", entries: manifest, ready, blocked: results.length - ready, applicationWrites: 0, providerCalls: 0, reviewAuthorityVerified: false, releaseApproved: false }, null, 2) + "\n", { mode: 0o600, flag: "wx" });
    process.stdout.write(JSON.stringify({ ready, blocked: results.length - ready, applicationWrites: 0, providerCalls: 0, approval: "pending" }) + "\n");
  } catch (error) { await rm(target, { recursive: true, force: true }); throw error; }
}
main().catch(() => { process.stderr.write("Practice binding preparation failed. Check bounded input, exact snapshot fields and a new directory beneath .local-test. No input contents were logged.\n"); process.exitCode = 1; });
