/** Fictional development material and controlled extraction, not student data or
 * a provider-quality benchmark. Never insert into an existing real account. */
export const syntheticKnowledgeText = "The Chain rule is a prerequisite of Backpropagation. Backpropagation depends on the Chain rule for differentiating composed functions.";
export const syntheticKnowledgeExtraction = {
  concepts: [
    { name: "Chain rule", aliases: [], passage: 1, quote: "The Chain rule is a prerequisite of Backpropagation.", confidence: "high" },
    { name: "Backpropagation", aliases: [], passage: 1, quote: "Backpropagation depends on the Chain rule for differentiating composed functions.", confidence: "medium" },
  ],
  relations: [{ from: "Chain rule", to: "Backpropagation", type: "prerequisite_of", passage: 1, quote: "The Chain rule is a prerequisite of Backpropagation.", confidence: "medium" }],
};
