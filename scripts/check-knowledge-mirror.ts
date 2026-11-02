import { constants } from "node:fs";
import { readFile, stat, mkdir, realpath, open } from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { evaluateKnowledgeDataset, parseKnowledgeEvaluationDataset } from "../lib/knowledge-mirror-evaluation";
import { syntheticKnowledgeEvaluation } from "../tests/fixtures/knowledge-mirror-evaluation";

/** Offline only: no .env loader, database, provider adapter, network or accounts. */
async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg, index) => index % 2 === 0 && !["--input", "--out"].includes(arg)) || args.length % 2 || new Set(args.filter((_, index) => index % 2 === 0)).size !== args.length / 2) throw new Error("Usage: check-knowledge-mirror.ts [--input labeled.json] [--out .local-test/knowledge-mirror/report.json]");
  const options = Object.fromEntries(Array.from({length:args.length / 2}, (_, index) => [args[index * 2], args[index * 2 + 1]]));
  let dataset = syntheticKnowledgeEvaluation;
  if (options["--input"]) {
    const source = path.resolve(options["--input"]);
    if ((await stat(source)).size > 5_000_000) throw new Error("Evaluation input exceeds the 5 MB local limit");
    const content = await readFile(source, "utf8");
    if (Buffer.byteLength(content, "utf8") > 5_000_000) throw new Error("Evaluation input exceeds the 5 MB local limit");
    let parsed: unknown;
    try { parsed = JSON.parse(content); } catch { throw new Error("Evaluation input is not valid JSON; contents are not logged"); }
    dataset = parseKnowledgeEvaluationDataset(parsed);
  }
  const started = performance.now();
  const report = { ...evaluateKnowledgeDataset(dataset), offlineScoringMs: performance.now() - started };
  if (options["--out"]) {
    const root = path.resolve(".local-test"), target = path.resolve(options["--out"]);
    if (!target.startsWith(root + path.sep) || path.extname(target) !== ".json") throw new Error("Report output must be a JSON file beneath .local-test");
    await mkdir(path.dirname(target), { recursive: true });
    const realRoot = await realpath(root), realParent = await realpath(path.dirname(target));
    if (realParent !== realRoot && !realParent.startsWith(realRoot + path.sep)) throw new Error("Report directory escapes the local evaluation directory");
    const handle = await open(target, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | constants.O_NOFOLLOW, 0o600);
    try { await handle.chmod(0o600); await handle.writeFile(JSON.stringify(report, null, 2) + "\n"); } finally { await handle.close(); }
  }
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
}
main().catch(() => { process.stderr.write("Knowledge Mirror evaluation failed. Check arguments, local file access and the documented dataset schema; no input contents were logged.\n"); process.exitCode = 1; });
