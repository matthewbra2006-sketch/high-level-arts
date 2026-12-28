/* Card payment inside the page. A "Buy this piece" button opens a panel on the
   same page and Stripe's embedded checkout renders inside it, so the buyer never
   leaves the site. The browser only talks to /api/checkout; the Stripe secret
   key stays on the server, and the price is set there too. */
(function () {
  var config = null;        // { enabled, publishableKey, mode }
  var configPromise = null;
  var stripeLib = null;     // loaded Stripe.js
  var stripe = null;        // Stripe instance
  var checkout = null;      // embedded checkout instance
  var panel = null;
  var openedFrom = null;

  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function buildPanel() {
    var wrap = make('div', 'pay-modal');
    wrap.hidden = true;

    var backdrop = make('div', 'pay-backdrop');
    backdrop.setAttribute('data-close', '');

    var card = make('div', 'pay-panel');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'payTitle');

    var head = make('div', 'pay-head');
    var titles = make('div', 'pay-titles');
    titles.appendChild(make('p', 'pay-eyebrow', 'Secure checkout'));
    var h = make('h2', 'pay-title', 'Buy this piece');
    h.id = 'payTitle';
    titles.appendChild(h);
    var sub = make('p', 'pay-sub');
    sub.setAttribute('data-pay-sub', '');
    titles.appendChild(sub);

    var close = make('button', 'pay-close');
    close.type = 'button';
    close.setAttribute('data-close', '');
    close.setAttribute('aria-label', 'Close checkout');
    close.innerHTML = '&times;';

    head.appendChild(titles);
    head.appendChild(close);

    var body = make('div', 'pay-body');
    var notice = make('div', 'pay-notice');
    notice.hidden = true;
    notice.setAttribute('data-pay-notice', '');
    var mount = make('div', 'pay-mount');
    mount.id = 'payMount';
    body.appendChild(notice);
    body.appendChild(mount);

    var foot = make('p', 'pay-foot', 'Card payment is handled by Stripe. Your card details are typed into Stripe\u2019s secure form and never reach this site.');

    card.appendChild(head);
    card.appendChild(body);
    card.appendChild(foot);
    wrap.appendChild(backdrop);
    wrap.appendChild(card);

    wrap.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) closePanel();
    });
    document.body.appendChild(wrap);
    return wrap;
  }

  function notice(text, kind, action) {
    var box = panel.querySelector('[data-pay-notice]');
    box.className = 'pay-notice' + (kind ? ' ' + kind : '');
    box.replaceChildren();
    box.hidden = false;
    box.appendChild(make('p', null, text));
    if (action) {
      var a = make('a', 'btn btn-sm btn-gold', action.label);
      a.href = action.href;
      box.appendChild(a);
    }
  }

  function clearNotice() {
    var box = panel.querySelector('[data-pay-notice]');
    box.hidden = true;
    box.replaceChildren();
  }

  function mountPoint() { return panel ? panel.querySelector('#payMount') : null; }

  function resetMount() {
    if (checkout) {
      try { checkout.destroy(); } catch (e) { /* already gone */ }
      checkout = null;
    }
    var m = mountPoint();
    if (m) m.replaceChildren();
  }

  function closePanel() {
    if (!panel || panel.hidden) return;
    resetMount();
    panel.hidden = true;
    document.documentElement.classList.remove('pay-open');
    if (openedFrom && openedFrom.focus) openedFrom.focus();
    openedFrom = null;
  }

  function openPanel(button) {
    if (!panel) panel = buildPanel();
    openedFrom = button;
    var sub = panel.querySelector('[data-pay-sub]');
    sub.textContent = button.getAttribute('data-title') && button.getAttribute('data-price')
      ? button.getAttribute('data-title') + ' \u00b7 ' + button.getAttribute('data-price')
      : '';
    clearNotice();
    resetMount();
    panel.hidden = false;
    document.documentElement.classList.add('pay-open');
    var closeBtn = panel.querySelector('.pay-close');
    if (closeBtn) closeBtn.focus();
    start(button.getAttribute('data-buy'));
  }

  function getConfig() {
    if (config) return Promise.resolve(config);
    if (configPromise) return configPromise;
    configPromise = fetch('/api/checkout', { headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('config ' + r.status); return r.json(); })
      .then(function (json) { config = json || { enabled: false }; return config; })
      .catch(function () { config = { enabled: false }; return config; });
    return configPromise;
  }

  function loadStripe() {
    if (window.Stripe) return Promise.resolve(window.Stripe);
    if (stripeLib) return stripeLib;
    stripeLib = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'https://js.stripe.com/v3';
      s.async = true;
      s.onload = function () { window.Stripe ? resolve(window.Stripe) : reject(new Error('stripe-unavailable')); };
      s.onerror = function () { reject(new Error('stripe-unavailable')); };
      document.head.appendChild(s);
    });
    return stripeLib;
  }

  function start(workId) {
    var mount = mountPoint();
    mount.replaceChildren(make('p', 'pay-loading', 'Opening secure checkout\u2026'));

    getConfig().then(function (cfg) {
      if (!cfg || !cfg.enabled || !cfg.publishableKey) {
        mount.replaceChildren();
        notice('Card payment is not switched on yet. Ask about this piece and Bola will take the payment directly.',
          'info', { label: 'Ask about this piece', href: '/index.html#contact' });
        return;
      }
      return loadStripe()
        .then(function (StripeCtor) {
          stripe = stripe || StripeCtor(cfg.publishableKey);
          return fetch('/api/checkout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ workId: workId })
          });
        })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (json) {
            if (!r.ok || !json.clientSecret) {
              var err = new Error('checkout ' + r.status);
              err.code = json.error || '';
              throw err;
            }
            return json.clientSecret;
          });
        })
        .then(function (clientSecret) {
          return stripe.initEmbeddedCheckout({
            fetchClientSecret: function () { return Promise.resolve(clientSecret); }
          });
        })
        .then(function (instance) {
          checkout = instance;
          mount.replaceChildren();
          instance.mount('#payMount');
        });
    }).catch(function (err) {
      resetMount();
      if (err && err.code === 'not-for-sale') {
        notice('This piece has no price set yet. Ask about it and Bola will tell you what it costs.',
          'info', { label: 'Ask about this piece', href: '/index.html#contact' });
      } else if (err && (err.code === 'checkout-not-configured' || err.message === 'stripe-unavailable')) {
        notice('Card payment is not switched on yet. Ask about this piece and Bola will take the payment directly.',
          'info', { label: 'Ask about this piece', href: '/index.html#contact' });
      } else {
        notice('The payment form did not open. Check your connection and try again, or ask about this piece.',
          'bad', { label: 'Ask about this piece', href: '/index.html#contact' });
      }
    });
  }

  /* Until the site has Stripe keys there is no way to pay, so the Buy buttons
     stay hidden rather than leading a buyer to a dead end. The config is read
     once on load; js/gallery.js may render the buttons just after this. */
  getConfig().then(function (cfg) {
    var root = document.documentElement;
    if (cfg && cfg.enabled) root.classList.remove('pay-off');
    else root.classList.add('pay-off');
  });

  document.addEventListener('click', function (e) {
    var button = e.target.closest('[data-buy]');
    if (!button) return;
    e.preventDefault();
    openPanel(button);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && panel && !panel.hidden) closePanel();
  });

  window.addEventListener('pagehide', function () { resetMount(); });
})();
