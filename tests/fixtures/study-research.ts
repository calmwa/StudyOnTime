/** Fictional public research, never a live source or quality benchmark. */
export const researchUrl = "https://teaching.example.edu/gradient-descent";
export function researchResponse() {
  const text = "Gradient descent updates parameters in the direction of the negative gradient to reduce an objective. [1]";
  return { status: "completed", usage: { input_tokens: 80, output_tokens: 60 }, output: [
    { type: "web_search_call", status: "completed", action: { type: "search", sources: [{ url: researchUrl }] } },
    { type: "message", content: [{ type: "output_text", text, annotations: [{ type: "url_citation", url: researchUrl, title: "Fictional university teaching notes", start_index: text.indexOf("[1]"), end_index: text.length }] }] },
  ] };
}
export function researchAnswer(detailed = false) {
  return {
    calculations: detailed ? [{ expression: "2 - 0.1 * (2 * 2)", result: "1.6", units: "", meaning: "Hypothetical gradient descent update" }] : [],
    status: "supported", answer: "Gradient descent follows the negative gradient to reduce an objective. [Web 1]", courseConnection: "",
    lesson: detailed ? { intuition: "Imagine following the downhill slope. [Web 1]", steps: "1. Compute a gradient. 2. Update parameters. [Web 1]", example: "Hypothetical example: for f(x)=x², x=2 and a step size of 0.1 give the next x=1.6. [Web 1]", mistakes: "A large step can overshoot the minimum. [Web 1]", check: "How would a smaller step change progress?" } : null,
    evidence: [{ kind: "web", source: 1, quote: "" }],
  };
}
