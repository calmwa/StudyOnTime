import assert from "node:assert/strict";
import test from "node:test";
import { chunkText, rankChunks } from "../lib/rag.ts";

test("chunks preserve content with overlap", () => {
  const text = "Alpha concept. ".repeat(300);
  const chunks = chunkText(text, 500, 50);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.join(" ").includes("Alpha concept"));
});

test("ranks matching passages and ignores unrelated content", () => {
  const ranked = rankChunks([
    { id: "1", document_id: "d", file_name: "notes", course_id: "c", chunk_index: 0, content: "Bellman Ford relaxes edges repeatedly." , score: 0},
    { id: "2", document_id: "d", file_name: "notes", course_id: "c", chunk_index: 1, content: "Bayesian inference updates a prior with evidence.", score: 0},
  ], "Bellman Ford edge relaxation");
  assert.equal(ranked[0].id, "1");
  assert.equal(ranked.length, 1);
});
