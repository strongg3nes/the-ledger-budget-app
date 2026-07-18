import { getStore } from '@netlify/blobs';

const STORE_NAME = 'budget-tracker';
const KEY = 'data';

function store() {
  return getStore({
    name: STORE_NAME,
    siteID: process.env.BLOBS_SITE_ID,
    token: process.env.BLOBS_TOKEN,
  });
}

export async function handler(event) {
  const s = store();

  if (event.httpMethod === 'GET') {
    const existing = await s.get(KEY, { type: 'json' });
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(existing || null),
    };
  }

  if (event.httpMethod === 'POST') {
    try {
      const body = JSON.parse(event.body || '{}');
      await s.setJSON(KEY, body);
      return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: true }) };
    } catch (err) {
      return { statusCode: 400, body: JSON.stringify({ ok: false, error: String(err) }) };
    }
  }

  return { statusCode: 405, body: 'Method Not Allowed' };
}
