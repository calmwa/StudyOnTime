import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { extractDocumentText } from "../../lib/document-extract";

import { pdfFixture } from "../fixtures/pdf";

test("maintained PDF engine extracts text and rejects excessive pages and malformed input", async () => {
  const result = await extractDocumentText(pdfFixture(), "fixture.pdf", "application/pdf");
  assert.equal(result.format, "pdf"); assert.match(result.text, /CoursePilot safe PDF extraction/);
  await assert.rejects(extractDocumentText(pdfFixture(301), "excessive.pdf"), /300 pages/);
  await assert.rejects(extractDocumentText(Buffer.from("not a pdf"), "invalid.pdf"));
});

test("DOCX extraction rejects compressed expansion and excessive entry counts", async () => {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>');
  zip.file("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>CoursePilot safe DOCX extraction</w:t></w:r></w:p></w:body></w:document>');
  const valid = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  assert.match((await extractDocumentText(valid, "fixture.docx")).text, /CoursePilot safe DOCX extraction/);
  zip.file("expansion.bin", Buffer.alloc(21 * 1024 * 1024));
  const large = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  assert.ok(large.length < 100_000);
  await assert.rejects(extractDocumentText(large, "oversized.docx"), /expanded size limit/);
  const many = new JSZip(); for (let i = 0; i < 1001; i++) many.file(`${i}.txt`, "x");
  await assert.rejects(extractDocumentText(await many.generateAsync({ type: "nodebuffer" }), "many.docx"), /too many archive entries/);
  await assert.rejects(extractDocumentText(Buffer.from("x".repeat(1_000_001)), "huge.txt"), /too much text/);
});
