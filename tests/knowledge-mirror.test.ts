import test from "node:test";
import assert from "node:assert/strict";
import { normalizeConcept, knowledgeId, parseKnowledgeExtraction } from "../lib/knowledge-mirror-types.ts";
import { deriveKnowledgeProgress, type KnowledgeProgressEvent } from "../lib/knowledge-mirror-progress.ts";
// Inline fictional fixture keeps this strip-only unit test independent of loader resolution.
const passage = "The Chain rule is a prerequisite of Backpropagation. Backpropagation depends on the Chain rule.";
const concept = (name: string) => ({ name, aliases: [], passage: 1, quote: passage, confidence: "high" });
const data = () => ({ concepts: [concept("Chain rule"), concept("Backpropagation")], relations: [{ from: "Chain rule", to: "Backpropagation", type: "prerequisite_of", passage: 1, quote: passage, confidence: "medium" }] });
const parse = (value: unknown) => parseKnowledgeExtraction(JSON.stringify(value), [{ id: "fictional", page: 2, content: passage }]);

test("concept identities normalize Unicode/whitespace without conflating mathematical punctuation or tenants", () => {
  assert.equal(normalizeConcept("  Ｃhain   RULE "), "chain rule");
  assert.notEqual(normalizeConcept("C++"), normalizeConcept("C#"));
  assert.notEqual(knowledgeId("a", "course", "chain rule"), knowledgeId("b", "course", "chain rule"));
  assert.notEqual(knowledgeId("a", "one", "chain rule"), knowledgeId("a", "two", "chain rule"));
  const input = data(); input.concepts.push(concept("CHAIN RULE"));
  assert.equal(parse(input).concepts.length, 2);
});

test("extraction validates every concept/relationship quotation, endpoint, type, alias and unknown field", () => {
  assert.equal(parse(data()).relations.length, 1);
  for (const mutate of [
    (d: ReturnType<typeof data>) => { d.concepts[0].quote = "A fabricated exact quotation."; },
    (d: ReturnType<typeof data>) => { d.relations[0].type = "similar_means_prerequisite"; },
    (d: ReturnType<typeof data>) => { d.relations[0].from = "Other course concept"; },
    (d: ReturnType<typeof data>) => { d.concepts[0].passage = 5; },
    (d: ReturnType<typeof data>) => { d.relations[0].to = "Chain rule"; },
  ]) { const input = data(); mutate(input); assert.throws(() => parse(input)); }
  assert.throws(() => parse({ ...data(), mastery: 100 }));
  assert.throws(() => parse({ concepts: [concept("C")], relations: [] }), "single letters cannot be attributed to substrings of other concepts");
  assert.throws(() => parse({ concepts: [{ ...concept("Chain rule"), aliases: ["Invented synonym"] }], relations: [] }));
  assert.throws(() => parse({ concepts: [{ ...concept("Chain rule"), aliases: ["Backpropagation"] }, concept("Backpropagation")], relations: [] }));
  assert.throws(() => parse({ concepts: Array.from({ length: 11 }, () => concept("Chain rule")), relations: [] }));
  assert.deepEqual(parse({ concepts: [], relations: [] }), { concepts: [], relations: [] });
});

test("symmetric related_to candidates deduplicate without inferring causal relations", () => {
  const input = data(); input.relations[0].type = "related_to";
  input.relations.push({ ...input.relations[0], from: "Backpropagation", to: "Chain rule" });
  const output = parse(input); assert.equal(output.relations.length, 1); assert.equal(output.relations[0].type, "related_to");
});

const event = (id: string, kind: KnowledgeProgressEvent["kind"], date: string, verified = false): KnowledgeProgressEvent => ({ id, kind, occurredAt: date, verified });
test("material/AI availability and repeated questions never establish understanding or weakness", () => {
  assert.equal(deriveKnowledgeProgress([event("m", "material_available", "2026-10-20T12:00:00Z")]).status, "not_assessed");
  const asked = Array.from({ length: 30 }, (_, i) => event(`q${i}`, "asked", "2026-10-20T12:00:00Z"));
  assert.equal(deriveKnowledgeProgress(asked).status, "introduced"); assert.equal(deriveKnowledgeProgress(asked).needsReview, false);
  assert.equal(deriveKnowledgeProgress([event("f", "assessed_correct", "2026-10-20T12:00:00Z")]).status, "not_assessed");
});

test("status is order-independent, respects absolute timestamps, and requires verified assessment evidence", () => {
  const events = [event("a", "assessed_correct", "2026-10-20T12:00:00Z", true), event("b", "assessed_incorrect", "2026-10-20T09:00:00-04:00", true), event("c", "asked", "2026-10-21T12:00:00Z")];
  assert.deepEqual(deriveKnowledgeProgress(events), deriveKnowledgeProgress([...events].reverse()));
  assert.equal(deriveKnowledgeProgress(events).status, "developing"); assert.equal(deriveKnowledgeProgress(events).needsReview, true);
  assert.equal(deriveKnowledgeProgress([events[0], events[2]]).status, "demonstrated");
  assert.equal(deriveKnowledgeProgress([event("p", "practice_completed", "2026-10-20T12:00:00Z")]).status, "practicing");
  assert.equal(deriveKnowledgeProgress([event("bad", "assessed_correct", "invalid", true)]).status, "not_assessed");
});


test("compact generation rejects oversized maps and quotes while preserving legacy evaluation parsing", async () => {
  const { parseCompactKnowledgeExtraction } = await import("../lib/knowledge-mirror-types.ts");
  const concepts = Array.from({ length: 6 }, (_, i) => ({ name: `Concept ${i}`, aliases: [], passage: 1, quote: `Concept ${i} is discussed.`, confidence: "medium" }));
  const passages = [{ id: "p", page: 1, content: concepts.map(c => c.quote).join(" ") }];
  const raw = JSON.stringify({ concepts, relations: [] });
  assert.equal(parseKnowledgeExtraction(raw, passages).concepts.length, 6);
  assert.throws(() => parseCompactKnowledgeExtraction(raw, passages), /compact/);
  const quote = "Concept 0 " + "x".repeat(151);
  assert.throws(() => parseCompactKnowledgeExtraction(JSON.stringify({ concepts: [{ ...concepts[0], quote }], relations: [] }), [{ ...passages[0], content: quote }]), /compact/);
});
