import test from "node:test";
import assert from "node:assert/strict";
import { canvasAssignmentFileReferences, assignmentInstructionsHash, MAX_ASSIGNMENT_FILE_LINKS } from "../lib/canvas-file-references.ts";
const domain = "https://canvas.example.edu";
const references = (html: string) => canvasAssignmentFileReferences(html, domain, 81);

test("Canvas assignment links accept canonical same-school paths and deduplicate without retaining secrets", () => {
  const result = references(`<a href="/courses/81/files/42/download?verifier=PRIVATE&amp;download_frd=1">Lecture</a>
    <a href='https://canvas.example.edu/api/v1/files/42'>duplicate</a>
    <a href=/files/43/preview#page=2>Notes</a>
    <a href="&#47;api/v1/courses/81/files/44">PDF</a>`);
  assert.deepEqual(result, [42, 43, 44].map(canvasFileId => ({ canvasFileId, upstreamReference: `/courses/81/files/${canvasFileId}` })));
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|verifier|page=/);
});

test("external URLs, foreign courses, unsafe protocols and invalid IDs are not assignment associations", () => {
  const urls = ["https://evil.example/files/1", "//evil.example/files/2", "/courses/82/files/3", "javascript:/files/4", "http://canvas.example.edu/files/5", "https://user:pass@canvas.example.edu/files/6", "/files/0", "/files/2147483648", "/files/42/../43", "/files/%34%32", "/courses/81/pages/files/7", "/files/1x"];
  assert.deepEqual(references(urls.map(href => `<a href="${href}">File</a>`).join("")), []);
  assert.deepEqual(canvasAssignmentFileReferences('<a href="/files/1">File</a>', "not-a-domain", 81), []);
});

test("only actual anchor href attributes count, excluding comments, scripts and ambiguous duplicate attributes", () => {
  assert.deepEqual(references(`<!-- <a href="/files/1">Hidden</a> -->
    <script>const a='<a href="/files/2">Fake</a>';</script>
    <template><a href="/files/3">Template</a></template>
    <a data-href="/files/4">Data</a><a title='href="/files/5"'>Title</a>
    <a href="/files/6" href="/files/7">Ambiguous</a><img src="/files/8">
    <a title="a > b" href="/files/9">Real</a>`).map(item => item.canvasFileId), [9]);
});

test("association extraction is bounded and fingerprints include school, course and exact instructions", () => {
  assert.equal(references(Array.from({ length: 60 }, (_, i) => `<a href="/files/${i + 1}">F</a>`).join("")).length, MAX_ASSIGNMENT_FILE_LINKS);
  assert.deepEqual(references("x".repeat(200001)), []);
  const first = assignmentInstructionsHash("Original", domain, 81);
  assert.equal(first, assignmentInstructionsHash("Original", domain, 81));
  assert.notEqual(first, assignmentInstructionsHash("Revised", domain, 81));
  assert.notEqual(first, assignmentInstructionsHash("Original", domain, 82));
  assert.notEqual(first, assignmentInstructionsHash("Original", "https://other.example.edu", 81));
});
