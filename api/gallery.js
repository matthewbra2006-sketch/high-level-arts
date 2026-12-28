'use strict';
const { getDoc } = require('./_lib/fb');
const link = require('./_lib/link');
const SEED = require('../data/seed.json');

function view(state) {
  return {
    version: state.version || 0,
    currency: state.currency || 'USD',
    categories: (state.categories || []).map(function (c) {
      return {
        slug: c.slug,
        title: c.title,
        works: (c.works || []).map(function (w) {
          const pay = link.read(w.paymentLink);
          return {
            id: w.id,
            src: w.src,
            forSale: !!w.forSale,
            priceMinor: typeof w.priceMinor === 'number' ? w.priceMinor : null,
            paymentLink: pay.ok ? pay.value : null
          };
        })
      };
    })
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'method-not-allowed' });
  try {
    const doc = await getDoc('gallery/state');
    const state = doc && doc.categories ? doc : SEED;
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=300');
    return res.status(200).json(view(state));
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ error: 'gallery-unavailable' });
  }
};
