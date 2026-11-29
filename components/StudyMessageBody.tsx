import type { StudyMessage } from "@/lib/study-workspace";
import { safeStudyWebUrl } from "@/lib/study-research-contract";
import { StudyDisclosure, StudyInlineText, StudyLongText } from "./StudyDisclosure";

const lessonTitles = { intuition: "Intuition", steps: "Step by step", example: "Worked hypothetical example", mistakes: "Common mistakes", check: "Check your understanding" };
export function StudyMessageBody({ message, onAssignment }: { message: StudyMessage; onAssignment: () => void }) {
  return <>
    {message.researchMode && <p className={`mb-2 text-xs ${message.researchMode === "calculation" ? "Arithmetic computed locally" : message.researchMode === "unavailable" ? "text-amber-200" : "text-gray-400"}`}>
      {message.researchMode === "calculation" ? "Arithmetic computed locally" : message.researchMode === "unavailable" ? "Web research wasn't available for this response." : message.researchMode === "course_requirement" ? "Course instructions determine this answer." : message.researchMode === "class" ? "Class context only" : message.researchMode === "cached" ? "Using recent web research" : "Web research"}
    </p>}
    <StudyLongText text={message.content} webCitations={message.webCitations} title={message.role === "user" ? "Read full question" : message.answerDepth === "lesson" && !message.lesson ? "Read full lesson" : "Read full response"} />
    {message.lesson && <section aria-label="Detailed lesson" className="mt-4">
      <h3 className="text-sm font-medium text-violet-200">Detailed lesson</h3>
      {(Object.keys(lessonTitles) as (keyof typeof lessonTitles)[]).map(key => <StudyDisclosure key={key} title={lessonTitles[key]}><p className="whitespace-pre-wrap text-sm"><StudyInlineText text={message.lesson![key]} webCitations={message.webCitations} /></p></StudyDisclosure>)}
      <p className="text-xs text-gray-400">The check is optional practice, not a graded assessment.</p>
    </section>}
    {!!message.calculations?.length && <StudyDisclosure title={`Checked arithmetic · ${message.calculations.length}`}><div className="space-y-2 text-sm">{message.calculations.map((calculation, index) => <p key={index}>{calculation.meaning}: {calculation.expression} = {calculation.result} {calculation.units}</p>)}<p className="text-xs text-gray-400">These arithmetic operations were checked. Formula choice, assumptions and physical units still need comparison with your sources.</p></div></StudyDisclosure>}
    {!!message.webCitations?.length && <StudyDisclosure title={`Web references · ${message.webCitations.length}`}><ol className="space-y-3">{message.webCitations.map((source, index) => {
      const url = safeStudyWebUrl(source.url); if (!url) return null;
      return <li key={`${url}:${index}`}><a className="text-violet-300 underline" href={url} target="_blank" rel="noopener noreferrer">Web {index + 1} · {source.title}</a><p className="mt-1 text-xs text-gray-400">{new URL(url).hostname} · Retrieved {new Date(source.retrievedAt).toLocaleDateString()}</p></li>;
    })}</ol></StudyDisclosure>}
    {!!message.assignmentEvidence?.length && <StudyDisclosure title="Assignment context"><div className="space-y-2">{message.assignmentEvidence.map((item, index) => <blockquote key={index} className="text-sm text-gray-300">“{item.quote}”</blockquote>)}<button type="button" onClick={onAssignment}>View assignment instructions</button></div></StudyDisclosure>}
  </>;
}
