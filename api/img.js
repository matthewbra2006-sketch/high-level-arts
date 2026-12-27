'use strict';
/* GET /img/<id> - serves an uploaded artwork photo from Firestore. */
const { getDoc } = require('./_lib/fb');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();
  const id = String(req.query.id || '');
  if (!/^[a-f0-9]{18}$/.test(id)) return res.status(404).end();
  try {
    const doc = await getDoc('works/' + id);
    if (!doc || !doc.data) return res.status(404).end();
    const buf = Buffer.from(doc.data, 'base64');
    res.setHeader('Content-Type', doc.contentType || 'image/jpeg');
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.status(200).send(buf);
  } catch (e) {
    return res.status(503).end();
  }
};
