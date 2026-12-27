'use strict';
const crypto = require('crypto');
const { getDoc, setDoc, verifyIdToken, bearer, MAX_IMAGE_BYTES } = require('../_lib/fb');
const SEED = require('../../data/seed.json');

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method-not-allowed' });

  let user;
  try {
    user = await verifyIdToken(bearer(req));
  } catch (e) {
    return res.status(e.status || 401).json({ error: e.status === 403 ? 'not-an-editor' : 'unauthorized' });
  }

  const body = req.body || {};
  const slug = String(body.gallery || '');
  const contentType = String(body.contentType || '');
  const b64 = String(body.data || '').replace(/^data:[^;]+;base64,/, '');

  if (TYPES.indexOf(contentType) === -1) return res.status(415).json({ error: 'bad-type' });
  let bytes;
  try { bytes = Buffer.from(b64, 'base64'); } catch (e) { return res.status(400).json({ error: 'bad-data' }); }
  if (!bytes.length) return res.status(400).json({ error: 'bad-data' });
  if (bytes.length > MAX_IMAGE_BYTES) return res.status(413).json({ error: 'too-large', max: MAX_IMAGE_BYTES });

  let state;
  try {
    state = await getDoc('gallery/state');
  } catch (e) {
    return res.status(503).json({ error: 'storage-unavailable' });
  }
  if (!state || !state.categories) state = JSON.parse(JSON.stringify(SEED));

  const cat = state.categories.find(function (c) { return c.slug === slug; });
  if (!cat) return res.status(404).json({ error: 'gallery-not-found' });
  if (typeof body.version === 'number' && typeof state.version === 'number' && body.version !== state.version) {
    return res.status(409).json({ error: 'stale', state: state });
  }

  const id = crypto.randomBytes(9).toString('hex');
  try {
    await setDoc('works/' + id, {
      data: bytes.toString('base64'),
      contentType: contentType,
      byteSize: bytes.length,
      createdAt: new Date().toISOString(),
      uploadedBy: user.email
    }, bearer(req));
  } catch (e) {
    return res.status(503).json({ error: 'storage-unavailable' });
  }

  cat.works.push({
    id: id,
    src: '/img/' + id,
    forSale: slug === 'ready-for-sale',
    priceMinor: null
  });
  state.version = (state.version || 0) + 1;
  state.updatedAt = new Date().toISOString();
  state.updatedBy = user.email;

  try {
    await setDoc('gallery/state', state, bearer(req));
  } catch (e) {
    return res.status(503).json({ error: 'storage-unavailable' });
  }
  return res.status(200).json(state);
};
