import { createHash, randomUUID } from "node:crypto";
import type { StudyMessage } from "./study-workspace";
/** Legacy IDs are stable without inventing timestamps or student actions. */
export function identifyStudyMessages(userId: string, assignmentId: string, messages: StudyMessage[]): StudyMessage[] {
  return messages.map((message, index) => ({ ...message, id: message.id || createHash("sha256").update(JSON.stringify(["legacy-study-message-v1", userId, assignmentId, index, message.role, message.content])).digest("hex") }));
}
export function newStudyMessage(message: StudyMessage): StudyMessage {
  return { ...message, id: randomUUID(), createdAt: new Date().toISOString() };
}
