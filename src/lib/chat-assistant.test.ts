import { MAX_CHAT_HISTORY, trimChatHistory, type ChatMessage } from '@/lib/chat-assistant';

function conversation(length: number): ChatMessage[] {
  return Array.from({ length }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: `viesti ${i}`,
  }));
}

describe('trimChatHistory', () => {
  it('sends a short conversation unchanged', () => {
    const messages = conversation(5);
    expect(trimChatHistory(messages)).toEqual(messages);
  });

  it('keeps only the most recent messages, within what the server accepts', () => {
    const trimmed = trimChatHistory(conversation(MAX_CHAT_HISTORY + 9));
    expect(trimmed.length).toBeLessThanOrEqual(MAX_CHAT_HISTORY);
    expect(trimmed[trimmed.length - 1].content).toBe(`viesti ${MAX_CHAT_HISTORY + 8}`);
  });

  it('always starts the trimmed history with a user message', () => {
    const trimmed = trimChatHistory(conversation(MAX_CHAT_HISTORY + 10));
    expect(trimmed[0].role).toBe('user');
  });
});
