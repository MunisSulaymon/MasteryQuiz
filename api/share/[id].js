import { getSharedDeck } from '../_shareStore.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const rawId = Array.isArray(req.query?.id) ? req.query.id[0] : req.query?.id;
    const deck = await getSharedDeck(rawId);

    if (!deck) {
      return res.status(404).json({ error: 'LINK_EXPIRED' });
    }

    return res.status(200).json(deck);
  } catch (error) {
    const status = typeof error?.statusCode === 'number' ? error.statusCode : 500;
    const code = error?.message || 'SHARE_FETCH_FAILED';
    if (status >= 500) {
      console.error('[Share Fetch API] Failed:', error);
    }
    return res.status(status).json({ error: code });
  }
}
