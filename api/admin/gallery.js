'use strict';
const { getDoc, setDoc, verifyIdToken, bearer } = require('../_lib/fb');
const SEED = require('../../data/seed.json');

function clone(o) { return JSON.parse(JSON.stringify(o)); }

function find(state, slug, id) {
  const cat = (state.categories || []).find(function (c) { return c.slug === slug; });
  if (!cat) return null;
  const i = (cat.works || []).findIndex(function (w) { return w.id === id; });
  if (i === -1) return null;
  return { cat: cat, index: i, work: cat.works[i] };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  let user;
  try {
    user = await verifyIdToken(bearer(req));
  } catch (e) {
    return res.status(e.status || 401).json({ error: e.status === 403 ? 'not-an-editor' : 'unauthorized' });
  }

  let state;
  try {
    state = await getDoc('gallery/state');
  } catch (e) {
    return res.status(503).json({ error: 'storage-unavailable' });
  }
  const missing = !state || !state.categories;
  if (missing) state = clone(SEED);

  if (req.method === 'GET') {
    if (missing) {
      // first admin visit on an empty database: write the 73 works once
      state.version = 1;
      state.updatedAt = new Date().toISOString();
      state.updatedBy = user.email;
      try { await setDoc('gallery/state', state, bearer(req)); } catch (e) {}
    }
    return res.status(200).json(state);
  }
  if (req.method !== 'POST' && req.method !== 'PATCH') return res.status(405).json({ error: 'method-not-allowed' });

  const body = req.body || {};
  const op = String(body.op || '');

  if (op === 'seed') {
    const existing = await getDoc('gallery/state');
    if (existing && existing.categories && (existing.categories.length > 1 || existing.version > 1)) {
      return res.status(409).json({ error: 'already-seeded' });
    }
    const seedState = clone(SEED);
    seedState.version = 1;
    seedState.updatedAt = new Date().toISOString();
    seedState.updatedBy = user.email;
    await setDoc('gallery/state', seedState, bearer(req));
    return res.status(200).json(seedState);
  }

  if (typeof body.version === 'number' && typeof state.version === 'number' && body.version !== state.version) {
    return res.status(409).json({ error: 'stale', state: state });
  }

  const hit = find(state, String(body.slug || ''), String(body.id || ''));
  if (!hit && op !== 'seed') return res.status(404).json({ error: 'work-not-found' });

  if (op === 'sale') {
    hit.work.forSale = !!body.value;
  } else if (op === 'price') {
    const v = body.value;
    if (v === null || v === undefined || v === '') {
      hit.work.priceMinor = null;
    } else {
      const n = Math.round(Number(v));
      if (!isFinite(n) || n < 1 || n > 100000000) return res.status(400).json({ error: 'bad-price' });
      hit.work.priceMinor = n;
    }
  } else if (op === 'move') {
    const dir = body.dir === -1 ? -1 : 1;
    const to = hit.index + dir;
    if (to < 0 || to >= hit.cat.works.length) return res.status(400).json({ error: 'out-of-range' });
    const w = hit.cat.works.splice(hit.index, 1)[0];
    hit.cat.works.splice(to, 0, w);
  } else if (op === 'delete') {
    hit.cat.works.splice(hit.index, 1);
  } else {
    return res.status(400).json({ error: 'unknown-op' });
  }

  /* Card payment moved into the site's own checkout, so a payment link left
     over from the old editor must not survive a save. */
  (state.categories || []).forEach(function (c) {
    (c.works || []).forEach(function (w) { if ('paymentLink' in w) delete w.paymentLink; });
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
