/* Bola Artist - fills the galleries, the counts and the Ready for sale section
   from the gallery API. The markup already in the page stays as the fallback. */
(function () {
  var ICONS = ['coptic', 'italy', 'byzantine', 'mosaic'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function countText(n) { return n === 1 ? '1 work' : n + ' works'; }

  function priceText(minor) {
    if (typeof minor !== 'number') return 'Price on request';
    var d = minor / 100;
    var s = d % 1 === 0
      ? d.toLocaleString('en-US')
      : d.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return '$' + s;
  }

  function tiles(cat, title) {
    return cat.works.map(function (w, i) {
      return '<a class="tile reveal" href="#" data-lb="' + esc(w.src) + '" data-cap="' + esc(title) +
        '" role="button" aria-label="Open artwork ' + (i + 1) + '"><span class="frame"><img src="' +
        esc(w.src) + '" alt="' + esc(title) + ' by Bola Artist" loading="lazy"></span></a>';
    }).join('');
  }

  /* A work gets a Buy button only when it has both a price and a payment link.
     The link is the seller's own Stripe Payment Link, opened in a new tab, so
     the site itself never handles a card or a key. */
  function buyHref(w) {
    if (typeof w.priceMinor !== 'number') return '';
    var link = typeof w.paymentLink === 'string' ? w.paymentLink.trim() : '';
    return /^https:\/\/[^\s]+$/i.test(link) ? link : '';
  }

  function saleItems(list) {
    if (!list.length) return '<p class="sale-empty">Nothing is for sale right now. Ask about any piece in the galleries and I will tell you what it costs.</p>';
    return list.map(function (item, i) {
      var w = item.work, title = item.title, buy = buyHref(w);
      var ask = buy
        ? '<a class="btn btn-sm btn-ask" href="/index.html#contact">Ask about this piece</a>'
        : '<a class="btn btn-sm btn-ink" href="/index.html#contact">Ask about this piece</a>';
      var pay = buy
        ? '<a class="btn btn-sm btn-gold btn-buy" href="' + esc(buy) + '" target="_blank" rel="noopener noreferrer">' +
          'Buy this piece<span class="sr-only"> (opens Stripe in a new tab)</span></a>'
        : '';
      return '<article class="sale-item"><a class="tile reveal" href="#" data-lb="' + esc(w.src) + '" data-cap="' +
        esc(title) + '" role="button" aria-label="Open artwork ' + (i + 1) + '"><span class="frame"><img src="' +
        esc(w.src) + '" alt="' + esc(title) + ' by Bola Artist" loading="lazy"></span></a>' +
        '<div class="sale-meta' + (buy ? ' has-buy' : '') + '"><div><small>' + esc(title) + ' &middot; Artwork ' + (i + 1) + '</small><strong>' +
        esc(priceText(w.priceMinor)) + '</strong></div>' +
        '<div class="sale-actions">' + pay + ask + '</div></div>' +
        (buy ? '<small class="pay-note">Card payment is handled by Stripe, in a new tab.</small>' : '') +
        '</article>';
    }).join('');
  }

  function saleList(state) {
    var out = [];
    state.categories.forEach(function (c) {
      (c.works || []).forEach(function (w) {
        if (c.slug === 'ready-for-sale' || w.forSale) {
          out.push({ work: w, title: c.slug === 'ready-for-sale' ? 'Ready for sale' : c.title });
        }
      });
    });
    return out;
  }

  function render(state) {
    var byslug = {};
    state.categories.forEach(function (c) { byslug[c.slug] = c; });

    var sale = saleList(state);

    document.querySelectorAll('[data-gallery]').forEach(function (box) {
      var slug = box.getAttribute('data-gallery');
      if (slug === 'ready-for-sale') {
        box.innerHTML = saleItems(sale);
      } else if (byslug[slug]) {
        box.innerHTML = tiles(byslug[slug], byslug[slug].title);
      }
    });

    var counts = {};
    Object.keys(byslug).forEach(function (s) { counts[s] = (byslug[s].works || []).length; });
    counts.icons = ICONS.reduce(function (n, s) { return n + (counts[s] || 0); }, 0);
    counts['ready-for-sale'] = sale.length;

    document.querySelectorAll('[data-count]').forEach(function (el) {
      var slug = el.getAttribute('data-count');
      if (typeof counts[slug] === 'number') el.textContent = countText(counts[slug]);
    });

    var card = document.querySelector('[data-card="ready-for-sale"]');
    if (card) {
      card.hidden = sale.length === 0;
      var img = card.querySelector('[data-card-img]');
      if (img && sale.length) img.src = sale[0].work.src;
    }

    var tilesNow = document.querySelectorAll('[data-gallery] .reveal');
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          en.target.classList.add('in');
          io.unobserve(en.target);
        });
      }, { threshold: 0.01, rootMargin: '0px 0px -6% 0px' });
      tilesNow.forEach(function (el) { io.observe(el); });
    } else {
      tilesNow.forEach(function (el) { el.classList.add('in'); });
    }
  }

  fetch('/api/gallery', { headers: { Accept: 'application/json' } })
    .then(function (r) { if (!r.ok) throw new Error('gallery ' + r.status); return r.json(); })
    .then(render)
    .catch(function () { /* the markup already in the page stays */ });
})();
