'use strict';
/* Shared Firebase helpers for the Bola Artist API.
   Firestore is read publicly (the gallery is the website) and written only by
   the two admin addresses, which the security rules enforce as well. */
const crypto = require('crypto');

const PROJECT = 'bola-artist-gallery';
const API_KEY = 'AIzaSyDZcW8uDNd8OIfjDfsDupcVI6Cyllr30hY';
const BASE = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents';
const ALLOWED = ['boladabash88@yahoo.com', 'matthewbra2006@gmail.com'];
const MAX_IMAGE_BYTES = 700 * 1024;

function enc(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  const fields = {};
  Object.keys(v).forEach(function (k) { fields[k] = enc(v[k]); });
  return { mapValue: { fields: fields } };
}

function dec(v) {
  if (!v || typeof v !== 'object') return null;
  if ('nullValue' in v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return ((v.arrayValue && v.arrayValue.values) || []).map(dec);
  if ('mapValue' in v) {
    const out = {};
    const f = (v.mapValue && v.mapValue.fields) || {};
    Object.keys(f).forEach(function (k) { out[k] = dec(f[k]); });
    return out;
  }
  return null;
}

async function getDoc(path, token) {
  const url = BASE + '/' + path + (token ? '' : '?key=' + API_KEY);
  const res = await fetch(url, token ? { headers: { Authorization: 'Bearer ' + token } } : undefined);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('firestore read ' + res.status);
  const j = await res.json();
  const out = {};
  const f = j.fields || {};
  Object.keys(f).forEach(function (k) { out[k] = dec(f[k]); });
  return out;
}

async function setDoc(path, obj, token) {
  const res = await fetch(BASE + '/' + path, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: enc(obj) })
  });
  if (!res.ok) throw new Error('firestore write ' + res.status + ' ' + (await res.text()).slice(0, 300));
  return true;
}

let keyCache = { keys: null, exp: 0 };

async function jwks() {
  if (keyCache.keys && Date.now() < keyCache.exp) return keyCache.keys;
  const res = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
  if (!res.ok) throw Object.assign(new Error('keys unavailable'), { status: 503 });
  const j = await res.json();
  keyCache = { keys: j.keys || [], exp: Date.now() + 3600 * 1000 };
  return keyCache.keys;
}

async function verifyIdToken(idToken) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw Object.assign(new Error('bad token'), { status: 401 });
  let header, payload;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch (e) {
    throw Object.assign(new Error('bad token'), { status: 401 });
  }
  if (header.alg !== 'RS256') throw Object.assign(new Error('bad token'), { status: 401 });
  const keys = await jwks();
  const k = keys.find(function (x) { return x.kid === header.kid; });
  if (!k) throw Object.assign(new Error('bad token'), { status: 401 });
  const ok = crypto.verify(
    'RSA-SHA256',
    Buffer.from(parts[0] + '.' + parts[1]),
    crypto.createPublicKey({ key: { kty: 'RSA', n: k.n, e: k.e }, format: 'jwk' }),
    Buffer.from(parts[2], 'base64url')
  );
  if (!ok) throw Object.assign(new Error('bad token'), { status: 401 });
  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== PROJECT) throw Object.assign(new Error('bad token'), { status: 401 });
  if (payload.iss !== 'https://securetoken.google.com/' + PROJECT) throw Object.assign(new Error('bad token'), { status: 401 });
  if (!(payload.exp > now)) throw Object.assign(new Error('expired'), { status: 401 });
  if (!payload.sub) throw Object.assign(new Error('bad token'), { status: 401 });
  const email = String(payload.email || '').toLowerCase();
  if (payload.email_verified !== true || ALLOWED.indexOf(email) === -1) {
    throw Object.assign(new Error('not allowed'), { status: 403 });
  }
  return { uid: payload.sub, email: email };
}

function bearer(req) {
  const h = req.headers.authorization || req.headers.Authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1] : '';
}

module.exports = {
  PROJECT, API_KEY, ALLOWED, MAX_IMAGE_BYTES,
  enc, dec, getDoc, setDoc, verifyIdToken, bearer
};
