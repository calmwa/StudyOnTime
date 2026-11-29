import { constants } from "node:fs";
import { mkdir, open, realpath, rm } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { showcasePractice } from "../tests/fixtures/showcase-practice";
import { engineeringPdf } from "../tests/fixtures/engineering-pdf";

/** Offline draft export only: no environment loader, account, provider or DB. */
async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== "--out-dir") throw new Error("arguments");
  const root = path.resolve(".local-test"), target = path.resolve(args[1]);
  if (!target.startsWith(root + path.sep)) throw new Error("path");
  await mkdir(root, { recursive: true });
  const physicalRoot = await realpath(root);
  if (physicalRoot !== path.join(await realpath("."), ".local-test")) throw new Error("path");
  const parent = await realpath(path.dirname(target));
  if (parent !== physicalRoot && !parent.startsWith(physicalRoot + path.sep)) throw new Error("path");
  const pdf = engineeringPdf(showcasePractice.pages), sourceHash = createHash("sha256").update(pdf).digest("hex");
  const heading = "Fictional draft material. Human review and target approval are pending. No real student evidence or validated mastery.\n\n";
  const questions = showcasePractice.items.map((item, index) => `## ${index + 1}. ${item.title}\n\nItem: ${item.id} · Source PDF page ${item.page}\n\n${item.criteria.map(criterion => `- ${criterion.prompt}${criterion.rule.kind === "choice" ? "\n" + criterion.rule.options.map(option => `  - ${option.id}: ${option.label}`).join("\n") : ""}`).join("\n")}\n`).join("\n");
  const answers = showcasePractice.items.map((item, index) => `## ${index + 1}. ${item.title}\n\n${item.workedSolution.map(step => `- ${step}`).join("\n")}\n\nSource PDF page ${item.page}: ${item.quote}\n\nProposed mechanical expectations:\n\n${item.vectors.map(vector => `- ${vector.name}: ${vector.expectedEarnedPoints}/${vector.expectedPossiblePoints} points for ${JSON.stringify(vector.answers)}`).join("\n")}\n\nReviewer: [pending]\nDecision: [pending]\nNotes on content, assumptions, units, key and concept alignment: [pending]\n`).join("\n");
  const review = { format: "showcase-review-v1", synthetic: true, approval: "pending", humanReviewed: 0, source: { file: "source.pdf", sha256: sourceHash, physicalPages: showcasePractice.pages.length },
    items: showcasePractice.items.map(item => ({ id: item.id, page: item.page, status: "pending_human_review", reviewer: null, decision: null, notes: "" })),
    applicationWrites: 0, providerCalls: 0, releaseApproved: false };
  const rehearsal = `# Local showcase rehearsal\n\n${heading}Run npm run check:showcase from the repository with supported Node 22. The launcher uses temporary SQLite/storage and controlled responses. It does not consume edited review files or provision this bundle.\n\nExpected initial profile: Unit consistency = provisional practice strength after three distinct correct items; Axial stress = review after a wrong item; Axial strain = building evidence after a skipped part; Force equilibrium = not assessed. Repeated delivery must preserve one attempt. Planner preview creates no task; explicit confirmation/replay creates one task. Source withdrawal hides stale practice/graph/citations.\n\nRead questions.md and source.pdf first. Review answer-review.md separately, then record actual human decisions in review.json. Keep pending items pending until reviewed. These drafts have no live account binding or authenticated approval. Follow the existing owner preview/approval workflow for any later authorized target.\n\nThe test calls the stored extraction worker directly, not live event transport. Model output is controlled, so this does not validate teaching quality, independent learning or production readiness.\n`;
  await mkdir(target, { mode: 0o700 });
  try {
    const files: [string, string | Buffer][] = [
      ["source.pdf", pdf], ["assignment.md", `# ${showcasePractice.assignment.name}\n\n${heading}${showcasePractice.assignment.instructions}\n`],
      ["questions.md", `# Student question drafts\n\n${heading}${questions}`], ["answer-review.md", `# Reviewer sheet: proposed keys and worked solutions\n\n${heading}${answers}`],
      ["drafts.json", JSON.stringify(showcasePractice, null, 2) + "\n"], ["review.json", JSON.stringify(review, null, 2) + "\n"], ["REHEARSAL.md", rehearsal],
    ];
    for (const [name, content] of files) {
      const handle = await open(path.join(target, name), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
      try { await handle.writeFile(content); } finally { await handle.close(); }
    }
    process.stdout.write(JSON.stringify({ synthetic: true, draftItems: showcasePractice.items.length, sourcePages: showcasePractice.pages.length, humanReviewed: 0, approval: "pending", applicationWrites: 0, providerCalls: 0 }) + "\n");
  } catch (error) { await rm(target, { recursive: true, force: true }); throw error; }
}
main().catch(() => { process.stderr.write("Showcase preparation failed. Use --out-dir with a new directory beneath .local-test and an existing parent. No application data or provider was used.\n"); process.exitCode = 1; });
