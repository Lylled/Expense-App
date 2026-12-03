import { describeFunctionError } from '@/lib/edge-functions';
import { supabase } from '@/lib/supabase';

export type ChatRole = 'user' | 'assistant';

export type ChatMessage = {
  role: ChatRole;
  content: string;
};

export type ChartSpec = {
  type: 'bar' | 'line' | 'pie';
  title: string;
  labels: string[];
  values: number[];
};

export type ProposedExpense = {
  amount: number;
  categoryId: string;
  description?: string;
  expenseDate?: string;
};

export type ProposedBudget = {
  categoryId: string | null;
  periodKind: 'month' | 'all_time';
  amount: number;
};

export type ChatAssistantResponse = {
  reply: string;
  chart: ChartSpec | null;
  proposedExpense: ProposedExpense | null;
  proposedBudget: ProposedBudget | null;
};

// The chat-assistant edge function refuses more than this many messages or
// characters per message (MAX_MESSAGES / MAX_MESSAGE_LENGTH there).
export const MAX_CHAT_HISTORY = 40;
export const MAX_CHAT_MESSAGE_LENGTH = 4000;

/** The part of a long conversation that's sent: the most recent messages,
 * within the server's limit, starting with a user message so the history
 * never opens mid-exchange. Older context is dropped rather than the whole
 * request being refused. */
export function trimChatHistory(messages: ChatMessage[]): ChatMessage[] {
  if (messages.length <= MAX_CHAT_HISTORY) return messages;
  const recent = messages.slice(-MAX_CHAT_HISTORY);
  const firstUser = recent.findIndex((message) => message.role === 'user');
  return firstUser > 0 ? recent.slice(firstUser) : recent;
}

/** Sends the whole conversation so far to the chat-assistant edge function
 * and returns its reply, plus any chart/action it proposed. Stateless on
 * the server - the full message history goes out on every call, mirroring
 * how the Messages API itself works. */
export async function sendChatMessage(
  messages: ChatMessage[]
): Promise<{ data: ChatAssistantResponse | null; error: string | null }> {
  const { data, error } = await supabase.functions.invoke('chat-assistant', {
    body: { messages: trimChatHistory(messages) },
  });
  // error.message is always the generic "non-2xx status code" - the
  // function's own message (e.g. the daily limit's 429) is in the body.
  if (error) return { data: null, error: await describeFunctionError(error) };
  if (data?.error) return { data: null, error: data.error as string };
  return { data: data as ChatAssistantResponse, error: null };
}
