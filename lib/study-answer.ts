/** A valid citation location is not proof of support. Display checked quotations
 * separately from model-written teaching, which is explicitly general guidance. */
export function validatedStudyAnswer(raw: string, passages: string[]): string {
  const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")) as { explanation?: unknown; evidence?: unknown };
  if (!parsed || typeof parsed.explanation !== "string" || !parsed.explanation.trim() || parsed.explanation.length > 2000 || !Array.isArray(parsed.evidence) || parsed.evidence.length < 1 || parsed.evidence.length > 3) throw new Error("Invalid study answer");
  const normalize = (value: string) => value.replace(/\s+/g, " ").trim();
  const evidence = parsed.evidence.map((item: unknown) => {
    if (!item || typeof item !== "object") throw new Error("Invalid evidence");
    const { source, quote } = item as { source?: unknown; quote?: unknown };
    if (typeof source !== "number" || !Number.isInteger(source) || source < 1 || source > passages.length || typeof quote !== "string" || normalize(quote).length < 12 || quote.length > 500 || !normalize(passages[source - 1]).includes(normalize(quote))) throw new Error("Unsupported quotation");
    return `“${normalize(quote)}” [Source ${source}]`;
  });
  // Source markers belong exclusively to validated quotations, never free-form teaching.
  if (/\[Source\b/i.test(parsed.explanation)) throw new Error("Unverified citation in explanation");
  return `From your selected material:\n${evidence.join("\n")}\n\nGeneral explanation:\n${parsed.explanation.trim()}`;
}
