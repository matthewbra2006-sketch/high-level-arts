/* The page Stripe returns to after a payment. It asks the server what Stripe
   says about the session, so it never claims a payment it cannot see. */
(function () {
  var out = document.getElementById('payStatus');
  var lines = document.getElementById('payLines');
  var params = new URLSearchParams(location.search);
  var id = params.get('session_id') || '';

  function line(label, value) {
    if (!value) return null;
    var row = document.createElement('div');
    row.className = 'pay-line';
    var l = document.createElement('span');
    l.textContent = label;
    var v = document.createElement('strong');
    v.textContent = value;
    row.appendChild(l);
    row.appendChild(v);
    return row;
  }

  function money(minor, currency) {
    if (typeof minor !== 'number') return '';
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: (currency || 'usd').toUpperCase()
      }).format(minor / 100);
    } catch (e) {
      return '$' + (minor / 100).toFixed(2);
    }
  }

  if (!id) {
    out.textContent = 'There is no payment to show on this page. If you have just paid, the receipt from Stripe is your record.';
    return;
  }

  fetch('/api/checkout-status?session_id=' + encodeURIComponent(id), { headers: { Accept: 'application/json' } })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, json: j }; }); })
    .then(function (res) {
      var s = res.json || {};
      if (!res.ok) throw new Error(s.error || 'status');
      if (s.paymentStatus === 'paid') {
        out.textContent = 'Payment received. Bola will email you about shipping. A receipt from Stripe is on its way to your inbox.';
      } else if (s.paymentStatus === 'unpaid' && s.status === 'complete') {
        out.textContent = 'Your payment is still being confirmed. Stripe will email you as soon as it clears.';
      } else if (s.paymentStatus === 'unpaid') {
        out.textContent = 'This payment was not completed. Nothing has been charged. You can go back and try again.';
      } else {
        out.textContent = 'Stripe is still working on this payment. A receipt will follow by email.';
      }
      var rows = [
        line('Piece', s.workTitle),
        line('Total', money(s.amountTotal, s.currency)),
        line('Receipt', s.email)
      ].filter(Boolean);
      rows.forEach(function (r) { lines.appendChild(r); });
      if (rows.length) lines.hidden = false;
    })
    .catch(function () {
      out.textContent = 'We could not read the payment back from Stripe on this page. If you were charged, Stripe has emailed you a receipt; if you were not, nothing was taken.';
    });
})();
