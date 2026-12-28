/* High Level Arts - site behaviour (shared by every page) */
(function () {
  var burger = document.getElementById('burger');
  var nav = document.getElementById('nav');
  if (burger && nav) {
    burger.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.classList.toggle('nav-open', open);
      document.body.style.overflow = open ? 'hidden' : '';
    });
  }
  document.querySelectorAll('.has-menu > .nav-link').forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.preventDefault();
      b.parentElement.classList.toggle('open');
    });
  });

  // second level of the work menu: hover on desktop, tap on the chevron anywhere
  document.querySelectorAll('.sub-toggle').forEach(function (t) {
    t.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var wrap = t.closest('.sub-wrap');
      var open = wrap.classList.toggle('open');
      t.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.sub-wrap')) {
      document.querySelectorAll('.sub-wrap.open').forEach(function (w) {
        w.classList.remove('open');
        var b = w.querySelector('.sub-toggle');
        if (b) b.setAttribute('aria-expanded', 'false');
      });
    }
  });

  // images arrive one after another as they come up the page
  var io = new IntersectionObserver(function (entries) {
    var i = 0;
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      en.target.style.transitionDelay = Math.min(i * 0.07, 0.28) + 's';
      i += 1;
      en.target.classList.add('in');
      io.unobserve(en.target);
    });
  }, { threshold: 0.01, rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('.reveal').forEach(function (el) { io.observe(el); });

  // the page itself settles in, and fades out before the next one
  requestAnimationFrame(function () { document.body.classList.add('is-ready'); });
  window.addEventListener('pageshow', function () {
    document.body.classList.remove('is-leaving');
    document.body.classList.add('is-ready');
  });
  var calmNav = window.matchMedia('(prefers-reduced-motion: reduce)');
  // the hero picture rises faster than the page and fades as it leaves
  (function () {
    var hero = document.querySelector('.hero');
    var media = document.querySelector('.hero-media');
    if (!hero || !media || calmNav.matches) return;
    var hh = hero.offsetHeight, queued = false;
    function lift() {
      var s = window.pageYOffset || document.documentElement.scrollTop || 0;
      var slack = hero.offsetHeight * 0.12;
      var d = Math.min(s * 0.30, slack);
      media.style.setProperty('--py', (-d).toFixed(1) + 'px');
      var f = Math.max(0, Math.min(1, (s / hero.offsetHeight - 0.50) / 0.50));
      media.style.opacity = String(Math.max(0.15, 1 - 0.85 * f));
      queued = false;
    }
    window.addEventListener('scroll', function () {
      if (!queued) { queued = true; requestAnimationFrame(lift); }
    }, { passive: true });
    window.addEventListener('resize', lift, { passive: true });
    lift();
  })();

  document.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (!a || calmNav.matches) return;
    var href = a.getAttribute('href') || '';
    if (a.target === '_blank' || a.hasAttribute('data-lb')) return;
    if (!href || href.charAt(0) === '#' || /^(mailto|tel|https?:)/i.test(href)) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    document.body.classList.add('is-leaving');
    setTimeout(function () { window.location.href = href; }, 170);
  });


  var lb = document.getElementById('lightbox');
  if (lb) {
    var img = document.getElementById('lbImg');
    var cap = document.getElementById('lbCap');
    function tiles() { return Array.prototype.slice.call(document.querySelectorAll('[data-lb]')); }
    var idx = 0;
    function show(i) {
      var all = tiles();
      if (!all.length) return;
      idx = (i + all.length) % all.length;
      var t = all[idx];
      img.src = t.getAttribute('data-lb');
      img.alt = t.getAttribute('data-cap') || 'Artwork';
      cap.textContent = (t.getAttribute('data-cap') || '') + ' \u00b7 ' + (idx + 1) + ' / ' + all.length;
      lb.classList.add('is-open');
      document.body.style.overflow = 'hidden';
    }
    function close() {
      lb.classList.remove('is-open');
      document.body.style.overflow = '';
      setTimeout(function () { if (!lb.classList.contains('is-open')) img.removeAttribute('src'); }, 320);
    }
    // delegated, so tiles that the gallery script adds later still open
    function tileOf(e) { return e.target.closest ? e.target.closest('[data-lb]') : null; }
    document.addEventListener('click', function (e) {
      var t = tileOf(e);
      if (!t) return;
      e.preventDefault();
      show(tiles().indexOf(t));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var t = tileOf(e);
      if (!t) return;
      e.preventDefault();
      show(tiles().indexOf(t));
    });
    document.getElementById('lbClose').addEventListener('click', close);
    document.getElementById('lbNext').addEventListener('click', function () { show(idx + 1); });
    document.getElementById('lbPrev').addEventListener('click', function () { show(idx - 1); });
    lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
    document.addEventListener('keydown', function (e) {
      if (!lb.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') show(idx + 1);
      if (e.key === 'ArrowLeft') show(idx - 1);
    });
  }

})();
