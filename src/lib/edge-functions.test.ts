import { describeFunctionError } from '@/lib/edge-functions';

function functionError(body: string, status = 429) {
  return Object.assign(new Error('Edge Function returned a non-2xx status code'), {
    context: { status, text: async () => body },
  });
}

describe('describeFunctionError', () => {
  it("returns the function's own { error } message instead of supabase-js's generic one", async () => {
    const error = functionError(JSON.stringify({ error: 'Olet saavuttanut päivittäisen viestirajan.' }));
    await expect(describeFunctionError(error)).resolves.toBe('Olet saavuttanut päivittäisen viestirajan.');
  });

  it('shows a non-JSON body with its HTTP status', async () => {
    await expect(describeFunctionError(functionError('Bad gateway', 502))).resolves.toBe('Bad gateway (HTTP 502)');
  });

  it('says so when the body is empty', async () => {
    await expect(describeFunctionError(functionError('', 500))).resolves.toBe('Tyhjä vastaus palvelimelta (HTTP 500)');
  });

  it('falls back to the error message when the body cannot be read', async () => {
    const error = Object.assign(new Error('network down'), {
      context: { text: async () => Promise.reject(new Error('already read')) },
    });
    await expect(describeFunctionError(error)).resolves.toBe('network down');
  });

  it('handles an error with no response attached', async () => {
    await expect(describeFunctionError(new Error('offline'))).resolves.toBe('offline');
  });
});
