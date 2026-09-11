import mammoth from "mammoth";

export async function extractDocumentText(buffer: Buffer, fileName: string, contentType?: string): Promise<{ text: string; format: string }> {
  const lower = fileName.toLowerCase();
  if (contentType === "application/pdf" || lower.endsWith(".pdf")) {
    // pdf-parse has optional fixture loading at module evaluation time; defer
    // the import so Next.js build-time route discovery never touches fixtures.
    const { default: pdfParse } = await import("pdf-parse/lib/pdf-parse.js");
    const result = await pdfParse(buffer);
    return { text: result.text, format: "pdf" };
  }
  if (contentType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || lower.endsWith(".docx")) {
    const result = await mammoth.extractRawText({ buffer });
    return { text: result.value, format: "docx" };
  }
  if (contentType?.startsWith("text/") || /\.(txt|md|csv)$/i.test(lower)) {
    return { text: buffer.toString("utf8"), format: "text" };
  }
  throw new Error("Unsupported document format. Supported formats: PDF, DOCX, TXT, MD, and CSV.");
}
