import { createSharedDeck } from '../_shareStore.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { shareId } = await createSharedDeck(req.body);
    return res.status(200).json({ shareId });
  } catch (error) {
    const status = typeof error?.statusCode === 'number' ? error.statusCode : 500;
    const code = error?.message || 'SHARE_CREATE_FAILED';
    if (status >= 500) {
      console.error('[Share Create API] Failed:', error);
    }
    return res.status(status).json({ error: code });
  }
}
