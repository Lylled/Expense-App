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

/** Sends the whole conversation so far to the chat-assistant edge function
 * and returns its reply, plus any chart/action it proposed. Stateless on
 * the server - the full message history goes out on every call, mirroring
 * how the Messages API itself works. */
export async function sendChatMessage(
  messages: ChatMessage[]
): Promise<{ data: ChatAssistantResponse | null; error: string | null }> {
  const { data, error } = await supabase.functions.invoke('chat-assistant', {
    body: { messages },
  });
  // error.message is always the generic "non-2xx status code" - the
  // function's own message (e.g. the daily limit's 429) is in the body.
  if (error) return { data: null, error: await describeFunctionError(error) };
  if (data?.error) return { data: null, error: data.error as string };
  return { data: data as ChatAssistantResponse, error: null };
}
