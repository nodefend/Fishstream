export function createAgentClient({ request = fetch } = {}) {
  const ready = request('/api/chat/status', { cache: 'no-store' })
    .then((response) => response.ok ? response.json() : { enabled: false })
    .catch(() => ({ enabled: false }));
  return {
    ready,
    async answer({ question, history, context, signal }) {
      const response = await request('/api/chat', {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json', 'X-Fishstream-Client': '1' },
        body: JSON.stringify({ question, history, context }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không kết nối được AI. Hãy thử lại.');
      return result;
    },
  };
}
