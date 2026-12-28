'use strict';
/* GET  /api/checkout  - is card payment switched on, and which publishable key
                        should the page load.
   POST /api/checkout  - creates one Stripe Embedded Checkout session for one
                        painting and returns its client secret.

   The price comes from the gallery record, never from the browser, so a buyer
   cannot change what a piece costs. The secret key stays on the server. */

const stripe = require('./_lib/stripe');
const { getDoc } = require('./_lib/fb');
const SEED = require('../data/seed.json');

const MAX_PRICE_MINOR = 100000000; // $1,000,000 - the same ceiling the editor uses
const MIN_PRICE_MINOR = 50;       // Stripe's floor for a USD charge
const SHIP_TO = ['US', 'CA'];     // where a painting can be posted
const WINDOW_MS = 10 * 60 * 1000;
const MAX_SESSIONS = 12;

const recent = new Map();

function throttled(ip) {
  const now = Date.now();
  const slot = recent.get(ip);
  if (!slot || now - slot.start > WINDOW_MS) {
    recent.set(ip, { start: now, count: 1 });
    if (recent.size > 5000) recent.clear();
    return false;
  }
  slot.count += 1;
  return slot.count > MAX_SESSIONS;
}

function findWork(state, id) {
  const cats = (state && state.categories) || [];
  for (let c = 0; c < cats.length; c++) {
    const works = cats[c].works || [];
    for (let i = 0; i < works.length; i++) {
      if (works[i].id === id) return { cat: cats[c], work: works[i], index: i };
    }
  }
  return null;
}

function baseUrl(req) {
  const host = String(req.headers.host || '');
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim() || 'https';
  return proto + '://' + host;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const on = stripe.configured();
    return res.status(200).json({
      enabled: on,
      publishableKey: on ? stripe.publishableKey() : null,
      mode: stripe.mode()
    });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method-not-allowed' });

  const here = baseUrl(req);
  const origin = String(req.headers.origin || '');
  if (origin) {
    let host = '';
    try { host = new URL(origin).host; } catch (e) { host = ''; }
    if (host !== String(req.headers.host || '')) return res.status(403).json({ error: 'bad-origin' });
  }

  if (!stripe.configured()) return res.status(503).json({ error: 'checkout-not-configured' });

  const ip = String((req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown');
  if (throttled(ip)) return res.status(429).json({ error: 'too-many-requests' });

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const id = String(body.workId || '').trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return res.status(400).json({ error: 'bad-work' });

  let state;
  try {
    const doc = await getDoc('gallery/state');
    state = doc && doc.categories ? doc : SEED;
  } catch (e) {
    state = SEED; // the site itself falls back to the same seed
  }

  const hit = findWork(state, id);
  if (!hit) return res.status(404).json({ error: 'work-not-found' });

  const price = hit.work.priceMinor;
  if (typeof price !== 'number' || !isFinite(price) || price < MIN_PRICE_MINOR || price > MAX_PRICE_MINOR) {
    return res.status(409).json({ error: 'not-for-sale' });
  }

  const kind = hit.cat.slug === 'ready-for-sale' ? 'Original painting' : 'Original painting, ' + hit.cat.title;
  const name = kind + ' (Artwork ' + (hit.index + 1) + ')';
  const image = typeof hit.work.src === 'string' && /^\/[^\s]+$/.test(hit.work.src) ? here + hit.work.src : '';

  try {
    const session = await stripe.request('POST', '/checkout/sessions', {
      ui_mode: 'embedded',
      mode: 'payment',
      locale: 'auto',
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: price,
          product_data: image ? { name: name, images: [image] } : { name: name }
        }
      }],
      return_url: here + '/checkout/complete?session_id={CHECKOUT_SESSION_ID}',
      shipping_address_collection: { allowed_countries: SHIP_TO },
      phone_number_collection: { enabled: true },
      custom_text: { submit: { message: 'Shipping is arranged with you after payment.' } },
      metadata: { work_id: id, gallery: String(hit.cat.slug || ''), work_title: name },
      payment_intent_data: { description: name }
    });
    if (!session || !session.client_secret) return res.status(502).json({ error: 'stripe-error' });
    return res.status(200).json({ clientSecret: session.client_secret });
  } catch (e) {
    console.error('checkout: stripe session failed', e.status || '', e.code || '', e.message || '');
    return res.status(502).json({ error: 'stripe-error' });
  }
};
