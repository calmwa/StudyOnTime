/** Preserve policy wording and its exceptions instead of inferring permission from Canvas dates. */
export function latePolicyExcerpts(text: string): string[] {
  const heading = /(?:^|\n)\s*(?:Late (?:Assignments?|Submission|Policy)\b|Assignment Due Dates and Grace Period\b)/gim;
  const matches = [...text.matchAll(heading)];
  return matches.slice(0, 3).map(match => {
    const section = text.slice(match.index!, match.index! + 2400).trim();
    const nextHeading = section.search(/\n\s*(?:Academic Integrity|Exams and Make-Ups|Drop Rule|Non-discrimination|Grading Policies|University Policies)\b/i);
    return (nextHeading > 0 ? section.slice(0, nextHeading) : section).trim();
  });
}
