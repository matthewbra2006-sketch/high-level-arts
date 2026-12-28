/* Bola Artist - gallery editor. Firebase sign-in, then every change goes
   through /api/admin/*, which checks the ID token and the admin allowlist. */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var list = $('#works'), galleries = $('#galleries'), status = $('#status');
  var state = null, auth = null, busy = false, pendingKey = 'bola-sign-in-email';

  function feedback(text, bad) {
    status.textContent = text || '';
    status.className = bad ? 'bad' : '';
    if (bad) status.scrollIntoView({ block: 'nearest' });
  }

  function remember(email) {
    try { if (email) localStorage.setItem(pendingKey, email); else localStorage.removeItem(pendingKey); } catch (e) {}
  }
  function pending() {
    try { return localStorage.getItem(pendingKey) || ''; } catch (e) { return ''; }
  }

  async function api(path, opts) {
    var user = auth && auth.currentUser;
    if (!user) throw new Error('Please sign in again.');
    var headers = new Headers((opts && opts.headers) || {});
    headers.set('Authorization', 'Bearer ' + (await user.getIdToken()));
    var r = await fetch('/api/admin/' + path, Object.assign({}, opts || {}, { headers: headers, cache: 'no-store' }));
    if (!r.ok) {
      var map = {
        401: 'Please sign in again.',
        403: 'This account cannot edit the gallery.',
        409: 'The gallery changed. Refresh and try again.',
        413: 'That photo is too large.',
        415: 'Choose a JPG, PNG or WebP photo.'
      };
      var err = new Error(map[r.status] || 'The gallery did not respond. Try again.');
      err.status = r.status;
      throw err;
    }
    return r.json();
  }

  function draw() {
    var c = state.categories.filter(function (x) { return x.slug === galleries.value; })[0];
    if (!c) return;
    list.replaceChildren();
    c.works.forEach(function (work, i) {
      var row = document.createElement('li');
      var img = document.createElement('img');
      img.src = work.src;
      img.alt = c.title + ' artwork ' + (i + 1);
      img.loading = 'lazy';
      row.append(img);

      if (c.slug === 'ready-for-sale') {
        var note = document.createElement('p');
        note.className = 'listed';
        note.textContent = 'Listed for sale';
        row.append(note);
      } else {
        var label = document.createElement('label');
        var tick = document.createElement('input');
        tick.type = 'checkbox';
        tick.checked = !!work.forSale;
        tick.disabled = busy;
        tick.addEventListener('change', function () {
          change({ op: 'sale', slug: c.slug, id: work.id, value: tick.checked }, 'Sale status saved.');
        });
        label.append(tick, ' Ready for sale');
        row.append(label);
      }

      var priceLabel = document.createElement('label');
      var price = document.createElement('input');
      price.type = 'number';
      price.inputMode = 'decimal';
      price.min = '0.01';
      price.max = '1000000';
      price.step = '0.01';
      price.placeholder = 'Not set';
      price.value = typeof work.priceMinor === 'number' ? (work.priceMinor / 100).toFixed(2) : '';
      price.disabled = busy;
      priceLabel.append('Price (USD)', price);

      var save = document.createElement('button');
      save.type = 'button';
      save.textContent = 'Save price';
      save.disabled = busy;
      save.addEventListener('click', function () {
        if (!price.validity.valid) { price.reportValidity(); return; }
        var value = price.value === '' ? null : Math.round(Number(price.value) * 100);
        change({ op: 'price', slug: c.slug, id: work.id, value: value }, value === null ? 'Price cleared.' : 'Price saved.');
      });
      var priceRow = document.createElement('div');
      priceRow.className = 'field-row';
      priceRow.append(priceLabel, save);
      row.append(priceRow);

      var payBox = document.createElement('div');
      payBox.className = 'field-row pay-box';
      var linkLabel = document.createElement('label');
      linkLabel.className = 'pay-link';
      var pay = document.createElement('input');
      pay.type = 'url';
      pay.inputMode = 'url';
      pay.autocomplete = 'off';
      pay.spellcheck = false;
      pay.placeholder = 'https://buy.stripe.com/...';
      pay.value = typeof work.paymentLink === 'string' ? work.paymentLink : '';
      pay.disabled = busy;
      linkLabel.append('Payment link', pay);

      var saveLink = document.createElement('button');
      saveLink.type = 'button';
      saveLink.textContent = 'Save link';
      saveLink.disabled = busy;
      saveLink.addEventListener('click', function () {
        var value = pay.value.trim();
        if (value && !/^https:\/\/[^\s]+$/i.test(value)) {
          feedback('A payment link has to start with https://', true);
          pay.focus();
          return;
        }
        change({ op: 'link', slug: c.slug, id: work.id, value: value || null },
          value ? 'Payment link saved.' : 'Payment link cleared.');
      });

      var buyState = document.createElement('p');
      buyState.className = 'buy-state';
      var hasPrice = typeof work.priceMinor === 'number';
      var hasLink = typeof work.paymentLink === 'string' && work.paymentLink !== '';
      buyState.textContent = hasPrice && hasLink
        ? 'Buy button is showing on the site.'
        : hasPrice
          ? 'Price set. Add a payment link to show the Buy button.'
          : hasLink
            ? 'Link saved. Add a price to show the Buy button.'
            : 'No Buy button: it needs a price and a payment link.';
      if (hasPrice && hasLink) buyState.classList.add('on');

      payBox.append(linkLabel, saveLink, buyState);
      row.append(payBox);

      var controls = document.createElement('div');
      controls.className = 'controls';
      [['Move up', -1, i === 0], ['Move down', 1, i === c.works.length - 1], ['Delete', 0, false]].forEach(function (spec) {
        var button = document.createElement('button');
        button.type = 'button';
        button.textContent = spec[0];
        button.disabled = busy || spec[2];
        button.setAttribute('aria-label', spec[0] + ': artwork ' + (i + 1));
        button.addEventListener('click', function () {
          if (spec[1]) return change({ op: 'move', slug: c.slug, id: work.id, dir: spec[1] }, 'Order saved.');
          if (!window.confirm('Remove this photo from the gallery?')) return;
          change({ op: 'delete', slug: c.slug, id: work.id }, 'Photo removed.');
        });
        controls.append(button);
      });
      row.append(controls);
      list.append(row);
    });
    if (!c.works.length) {
      var empty = document.createElement('li');
      empty.textContent = 'No photos in this gallery yet.';
      list.append(empty);
    }
  }

  async function change(body, message) {
    if (busy) return;
    busy = true;
    draw();
    try {
      body.version = state.version;
      state = await api('gallery', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      feedback(message);
    } catch (e) {
      if (e.status === 409 && e.state) { state = e.state; }
      feedback(e.message, true);
    } finally {
      busy = false;
      draw();
    }
  }

  async function shrink(file) {
    if (file.size > 15 * 1024 * 1024) throw new Error('Choose a photo under 15 MB.');
    if (['image/jpeg', 'image/png', 'image/webp'].indexOf(file.type) === -1) throw new Error('Choose a JPG, PNG or WebP photo.');
    var img = await createImageBitmap(file);
    var size = Math.min(1, 1400 / Math.max(img.width, img.height));
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * size));
    canvas.height = Math.max(1, Math.round(img.height * size));
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (img.close) img.close();
    var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', 0.82); });
    if (!blob) throw new Error('That photo could not be read.');
    if (blob.size > 680 * 1024) throw new Error('That photo is still too large. Try a smaller one.');
    return blob;
  }

  function base64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result).split(',')[1] || ''); };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  $('#add').addEventListener('submit', async function (e) {
    e.preventDefault();
    if (busy) return;
    var file = $('#file').files[0], slug = galleries.value;
    if (!file || !slug) return;
    busy = true;
    draw();
    try {
      feedback('Uploading…');
      var blob = await shrink(file);
      state = await api('image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gallery: slug, version: state.version, contentType: 'image/jpeg', data: await base64(blob) })
      });
      $('#add').reset();
      feedback('Photo uploaded.');
    } catch (err) {
      feedback(err.message, true);
    } finally {
      busy = false;
      draw();
    }
  });

  galleries.addEventListener('change', draw);

  function start(stateData) {
    state = stateData;
    galleries.replaceChildren();
    state.categories.forEach(function (c) {
      var o = document.createElement('option');
      o.value = c.slug;
      o.textContent = c.title;
      galleries.append(o);
    });
    galleries.value = 'portraits';
    if (!galleries.value && galleries.options.length) galleries.selectedIndex = 0;
    $('#login').hidden = true;
    $('#editor').hidden = false;
    draw();
  }

  function explain(err) {
    return ({
      'auth/invalid-action-code': 'This link has expired or was already used. Request a new link and open the newest email.',
      'auth/expired-action-code': 'This link expired. Request a new one and open the newest email.',
      'auth/too-many-requests': 'Firebase limited sign-in requests. Wait before trying again.',
      'auth/quota-exceeded': 'This site has reached its email limit. Try again later.',
      'auth/unauthorized-domain': 'This page is not authorized for sign-in.',
      'auth/network-request-failed': 'Could not reach Firebase. Check your connection and try again.',
      'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Open this page in Safari or Chrome and try again.',
      'auth/popup-closed-by-user': 'Google sign-in was closed. Try again when ready.',
      'auth/operation-not-allowed': 'That sign-in method is not enabled.'
    })[err && err.code] || '';
  }

  async function showGallery(user) {
    if (!user || !$('#editor').hidden) return;
    feedback('Signed in. Loading the gallery…');
    try {
      if (!user.emailVerified) { await auth.signOut(); feedback('This email is not verified.', true); return; }
      start(await api('gallery'));
      $('#logout').hidden = false;
      feedback('Signed in as ' + user.email + '.');
    } catch (e) {
      if (e.status === 403) { await auth.signOut(); feedback('This account cannot edit the gallery.', true); }
      else feedback(e.message, true);
    }
  }

  function boot() {
    if (!window.firebase) { feedback('Could not load the sign-in library. Reload the page.', true); return; }
    var config = {
      apiKey: 'AIzaSyDZcW8uDNd8OIfjDfsDupcVI6Cyllr30hY',
      appId: '1:250957031327:web:03a82c8afa3d32bde6ffaa',
      authDomain: 'bola-artist-gallery.firebaseapp.com',
      messagingSenderId: '250957031327',
      projectId: 'bola-artist-gallery'
    };
    var app = firebase.initializeApp(config);
    auth = app.auth();
    $('#login').hidden = false;

    var form = $('#loginForm'), emailBtn = $('#emailBtn'), field = $('#email');
    var link = auth.isSignInWithEmailLink(location.href) ? location.href : '';
    var finishing = Boolean(link);

    auth.onAuthStateChanged(function (user) {
      if (finishing || !user) return;
      showGallery(user);
    });

    async function redeem(email) {
      if (!email) return;
      emailBtn.disabled = true;
      feedback('Checking your sign-in link…');
      try {
        var cred = await auth.signInWithEmailLink(email, link);
        remember('');
        link = '';
        finishing = false;
        history.replaceState(null, '', location.pathname);
        await showGallery(cred.user);
      } catch (e) {
        feedback(explain(e) || 'Could not complete sign-in. Try again in this browser.', true);
      } finally {
        emailBtn.disabled = false;
      }
    }

    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var email = field.value.trim().toLowerCase();
      if (finishing) return redeem(email);
      if (auth.currentUser) return showGallery(auth.currentUser);
      emailBtn.disabled = true;
      try {
        remember(email);
        await auth.sendSignInLinkToEmail(email, { url: location.origin + '/admin/', handleCodeInApp: true });
        feedback('If that address can open the editor, a sign-in link is on its way. Open it in this browser.');
      } catch (e) {
        feedback(explain(e) || 'Could not send a sign-in link. Wait a moment and try again.', true);
      } finally {
        emailBtn.disabled = false;
      }
    });

    $('#googleBtn').addEventListener('click', async function () {
      var btn = this;
      btn.disabled = true;
      try {
        var provider = new firebase.auth.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        var result = await auth.signInWithPopup(provider);
        await showGallery(result.user);
      } catch (e) {
        feedback(explain(e) || 'Could not sign in with Google. Try again.', true);
      } finally {
        btn.disabled = false;
      }
    });

    if (finishing) {
      $('#loginCopy').textContent = 'Finish signing in. If the link opened in a different browser, enter the email address that received it.';
      emailBtn.textContent = 'Finish signing in';
      var saved = pending();
      if (saved) { field.value = saved; redeem(saved); }
      else feedback('Enter the email address you used to request this link.');
    }

    $('#logout').addEventListener('click', async function () {
      await auth.signOut();
      location.reload();
    });
  }

  window.addEventListener('load', boot);
})();
