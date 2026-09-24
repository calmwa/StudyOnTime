export interface RetrievedChunk {
  id: string;
  document_id: string;
  file_name: string;
  canvas_url?: string;
  course_id: string;
  course_code?: string;
  chunk_index: number;
  content: string;
  score: number;
}

const STOP_WORDS = new Set("the a an and or but if then than for from with into onto in on at of to is are was were be been this that these those it its as by about how what when where why who which".split(" "));

export function chunkText(text: string, maxCharacters = 1800, overlap = 240): string[] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
  if (!normalized) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < normalized.length) {
    let end = Math.min(normalized.length, start + maxCharacters);
    if (end < normalized.length) {
      const boundary = Math.max(start + Math.floor(maxCharacters * 0.55), normalized.lastIndexOf("\n", end), normalized.lastIndexOf(". ", end));
      if (boundary > start) end = boundary + (normalized[boundary] === "." ? 1 : 0);
    }
    const chunk = normalized.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= normalized.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}

export function queryTerms(query: string): string[] {
  return [...new Set((query.toLowerCase().match(/[a-z0-9][a-z0-9_-]{1,}/g) || []).filter((term) => !STOP_WORDS.has(term)))];
}

export function rankChunks(chunks: RetrievedChunk[], query: string, limit = 6): RetrievedChunk[] {
  const terms = queryTerms(query);
  if (!terms.length) return [];
  return chunks.map((chunk) => {
    const haystack = chunk.content.toLowerCase();
    const score = terms.reduce((sum, term) => {
      const matches = haystack.match(new RegExp(`\\b${term.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}\\b`, "g"))?.length || 0;
      return sum + Math.min(matches, 8) / Math.sqrt(Math.max(1, haystack.length / 500));
    }, 0);
    return { ...chunk, score };
  }).filter((chunk) => chunk.score > 0).sort((a, b) => b.score - a.score).slice(0, Math.max(1, Math.min(limit, 10)));
}

/** Never merge chunks across PDF page boundaries. Legacy/non-PDF chunks have no page. */
export function chunkExtractedDocument(document: { text: string; pages?: { pageNumber: number; text: string }[] }) {
  return document.pages
    ? document.pages.flatMap(page => chunkText(page.text).map(content => ({ content, pageNumber: page.pageNumber })))
    : chunkText(document.text).map(content => ({ content, pageNumber: null }));
}
