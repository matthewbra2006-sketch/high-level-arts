'use strict';
/* Payment links are pasted into the editor by hand, so they are checked once
   when they are saved and again when they are published. Only https links are
   kept: a link is rendered straight into an anchor's href. */

const MAX = 500;
const HTTPS = /^https:\/\/[^\s"'<>\\]+$/i;

function read(value) {
  if (value === null || value === undefined) return { ok: true, value: null };
  const s = String(value).trim();
  if (!s) return { ok: true, value: null };
  if (s.length > MAX || !HTTPS.test(s)) return { ok: false, value: null };
  return { ok: true, value: s };
}

module.exports = { read, MAX };
