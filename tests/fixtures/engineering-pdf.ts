/** Small, reproducible engineering lectures with known source pages. */
export function engineeringPdf(pages: string[]) {
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  for (const [index, text] of pages.entries()) {
    const lines = text.match(/.{1,70}(?:\s|$)/g) || [text];
    const content = `BT /F1 12 Tf 30 700 Td ${lines.map((line, i) => `${i ? "0 -18 Td " : ""}(${line.trim().replace(/[\\()]/g, "\\$&")}) Tj`).join(" ")} ET`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`, `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`);
  }
  let data = "%PDF-1.4\n"; const offsets = [0];
  objects.forEach((object, i) => { offsets.push(Buffer.byteLength(data)); data += `${i + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(data);
  data += `xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(n => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(data);
}
export const beamLecture = ["Begin beam analysis with a free body diagram showing loads and supports.", "Bending stress uses sigma = M y / I. Use consistent units for moment and inertia."];
export const thermalLecture = ["Thermal expansion depends on temperature change and material properties."];
