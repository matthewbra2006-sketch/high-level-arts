'use strict';
/* GET /api/checkout-status?session_id=cs_... - what the thank-you page shows.
   Read straight from Stripe, so the page never claims a payment it cannot see. */

const stripe = require('./_lib/stripe');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'method-not-allowed' });
  if (!stripe.configured()) return res.status(503).json({ error: 'checkout-not-configured' });

  const id = String(req.query.session_id || '').trim();
  if (!/^cs_[A-Za-z0-9_]{10,140}$/.test(id)) return res.status(400).json({ error: 'bad-session' });

  try {
    const s = await stripe.request('GET', '/checkout/sessions/' + encodeURIComponent(id), null);
    const details = s.customer_details || {};
    return res.status(200).json({
      status: s.status || '',
      paymentStatus: s.payment_status || '',
      amountTotal: typeof s.amount_total === 'number' ? s.amount_total : null,
      currency: s.currency || 'usd',
      email: details.email || '',
      workTitle: (s.metadata && s.metadata.work_title) || ''
    });
  } catch (e) {
    console.error('checkout-status: stripe lookup failed', e.status || '', e.message || '');
    return res.status(502).json({ error: 'stripe-error' });
  }
};
