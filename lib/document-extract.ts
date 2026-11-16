import mammoth from "mammoth";
import JSZip from "jszip";
import { createRequire } from "node:module";
import { Readable } from "node:stream";

const MAX_EXPANDED_BYTES = 20 * 1024 * 1024;
const MAX_TEXT_CHARACTERS = 1_000_000;

export class DocumentExtractionError extends Error {
  constructor(message: string, readonly status: 415 | 422 = 422) { super(message); this.name = "DocumentExtractionError"; }
}

/** Validate actual streamed expansion, including archives with false size metadata. */
async function validateDocxArchive(buffer: Buffer) {
  const archive = await JSZip.loadAsync(buffer);
  const entries = Object.values(archive.files);
  if (entries.length > 1000) throw new DocumentExtractionError("Document contains too many archive entries");
  let expanded = 0;
  for (const entry of entries) {
    if (entry.dir) continue;
    const stream = new Readable().wrap(entry.nodeStream("nodebuffer"));
    for await (const chunk of stream) {
      expanded += chunk.byteLength;
      if (expanded > MAX_EXPANDED_BYTES) throw new DocumentExtractionError("Document exceeds the expanded size limit");
    }
  }
}

export async function extractDocumentText(buffer: Buffer, fileName: string, contentType?: string): Promise<{ text: string; format: string; pages?: { pageNumber: number; text: string }[] }> {
  try { return await extract(buffer, fileName, contentType); }
  catch (error) {
    if (error instanceof DocumentExtractionError) throw error;
    throw new DocumentExtractionError("This file could not be read. Choose a valid, unencrypted document with selectable text.");
  }
}

async function extract(buffer: Buffer, fileName: string, contentType?: string) {
  if (buffer.byteLength > 15 * 1024 * 1024) throw new DocumentExtractionError("Document exceeds the size limit");
  const lower = fileName.toLowerCase();
  if (contentType === "application/pdf" || lower.endsWith(".pdf")) {
    const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const require = createRequire(`${process.cwd()}/package.json`);
    pdf.GlobalWorkerOptions.workerSrc = require.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs");
    const loading = pdf.getDocument({ data: new Uint8Array(buffer), useWorkerFetch: false, useWasm: false, useSystemFonts: false, disableFontFace: true, stopAtErrors: true, verbosity: 0 });
    try {
      const document = await loading.promise;
      if (document.numPages > 300) throw new DocumentExtractionError("PDF documents must contain 300 pages or fewer");
      let text = "";
      const pages: { pageNumber: number; text: string }[] = [];
      for (let index = 1; index <= document.numPages; index++) {
        const pageStart = text.length;
        const page = await document.getPage(index);
        const stream = page.streamTextContent().getReader();
        try {
          while (true) {
            const { value, done } = await stream.read();
            if (done) break;
            for (const item of value.items) {
              if (!("str" in item)) continue;
              text += item.str + (item.hasEOL ? "\n" : " ");
              if (text.length > MAX_TEXT_CHARACTERS) { await stream.cancel(); throw new DocumentExtractionError("Document contains too much text"); }
            }
          }
        } finally { stream.releaseLock(); page.cleanup(); }
        pages.push({ pageNumber: index, text: text.slice(pageStart).trim() });
        text += "\n";
      }
      return { text, format: "pdf", pages };
    } finally { await loading.destroy(); }
  }
  if (contentType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || lower.endsWith(".docx")) {
    await validateDocxArchive(buffer);
    const result = await mammoth.extractRawText({ buffer });
    if (result.value.length > MAX_TEXT_CHARACTERS) throw new DocumentExtractionError("Document contains too much text");
    return { text: result.value, format: "docx" };
  }
  if (contentType?.startsWith("text/") || /\.(txt|md|csv)$/i.test(lower)) {
    const text = buffer.toString("utf8");
    if (text.length > MAX_TEXT_CHARACTERS) throw new DocumentExtractionError("Document contains too much text");
    return { text, format: "text" };
  }
  throw new DocumentExtractionError("Unsupported document format. Supported formats: PDF, DOCX, TXT, MD, and CSV.", 415);
}
