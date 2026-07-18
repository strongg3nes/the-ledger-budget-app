import { getStore } from '@netlify/blobs';

const STORE_NAME = 'budget-tracker';
const KEY = 'data';

export async function handler(event) {
  const store = getStore(STORE_NAME);

  if (event.httpMethod === 'GET') {
    const existing = await store.get(KEY, { type: 'json' });
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(existing || null),
    };
  }

  if (event.httpMethod === 'POST') {
    try {
      const body = JSON.parse(event.body || '{}');
      await store.setJSON(KEY, body);
      return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: true }) };
    } catch (err) {
      return { statusCode: 400, body: JSON.stringify({ ok: false, error: String(err) }) };
    }
  }

  return { statusCode: 405, body: 'Method Not Allowed' };
}
