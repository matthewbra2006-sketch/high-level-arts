'use strict';
/* Stripe helpers for the embedded checkout.
   The secret key lives only in the Vercel environment (STRIPE_SECRET_KEY) and
   is never sent to the browser. When it is missing every caller here reports
   "not connected" instead of failing: the site keeps working without payment. */

const API = 'https://api.stripe.com/v1';

function secretKey() {
  return String(process.env.STRIPE_SECRET_KEY || '').trim();
}

function publishableKey() {
  return String(process.env.STRIPE_PUBLISHABLE_KEY || '').trim();
}

function configured() {
  return Boolean(secretKey() && publishableKey());
}

function mode() {
  const s = secretKey();
  if (!s) return 'off';
  return /^(sk|rk)_live_/.test(s) ? 'live' : 'test';
}

/* Stripe wants form-encoded brackets: line_items[0][price_data][unit_amount] */
function flatten(value, prefix, out) {
  if (value === null || value === undefined) return;
  if (Array.isArray(value)) {
    value.forEach(function (v, i) { flatten(v, prefix + '[' + i + ']', out); });
    return;
  }
  if (typeof value === 'object') {
    Object.keys(value).forEach(function (k) {
      flatten(value[k], prefix ? prefix + '[' + k + ']' : k, out);
    });
    return;
  }
  out.append(prefix, String(value));
}

async function send(url, init) {
  const res = await fetch(url, init);
  let json = {};
  try { json = await res.json(); } catch (e) { /* Stripe always answers JSON; keep the status if not */ }
  if (!res.ok) {
    const err = new Error((json.error && json.error.message) || 'Stripe request failed (' + res.status + ')');
    err.status = res.status;
    err.code = (json.error && json.error.code) || '';
    throw err;
  }
  return json;
}

async function request(method, path, params) {
  const body = new URLSearchParams();
  if (params) flatten(params, '', body);
  const headers = { Authorization: 'Bearer ' + secretKey() };
  if (method === 'GET') {
    const q = body.toString();
    return send(API + path + (q ? '?' + q : ''), { method: 'GET', headers: headers });
  }
  headers['Content-Type'] = 'application/x-www-form-urlencoded';
  return send(API + path, { method: method, headers: headers, body: body.toString() });
}

module.exports = { configured, mode, publishableKey, secretKey, request };
