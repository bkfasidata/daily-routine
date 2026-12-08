import { insert, remove, update } from "@/lib/db/repo";
import { getDB } from "@/lib/db/db";
import type { TutorChat, TutorMessage } from "@/lib/types";
import type { TutorScenario } from "@/features/ai/prompts";

export function createChat(scenario: TutorScenario, level: TutorChat["level"], title: string) {
  return insert("en_tutor_chats", { title: title.slice(0, 120), scenario, level, messages: [] });
}

/** Append messages to a chat (re-reads the row so two quick sends don't overwrite each other). */
export async function appendMessages(id: string, msgs: TutorMessage[]) {
  const cur = await getDB().en_tutor_chats.get(id);
  if (!cur) return;
  return update("en_tutor_chats", id, { messages: [...cur.messages, ...msgs].slice(-200) });
}

export const deleteChat = (id: string) => remove("en_tutor_chats", id);

/** Earlier turns sent to the model as context (most recent 12). */
export const historyFor = (c: TutorChat) => c.messages.slice(-12).map((m) => ({ role: m.role, content: m.content }));
