/* quote form: posts to EmailJS, no backend */
(function () {
  var SERVICE_ID = "service_2cpf8fj";
  var TEMPLATE_ID = "template_f5xpy5r";
  var PUBLIC_KEY = "Quv-NDFXhqOAtK7gh";
  var ENDPOINT = "https://api.emailjs.com/api/v1.0/email/send";

  var modal = null, panel = null, form = null, errBox = null, sendBtn = null, lastFocus = null;

  function build() {
    modal = document.createElement('div');
    modal.className = 'qm';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'qm-title');
    modal.innerHTML =
      '<div class="qm-panel" role="document">' +
        '<button class="qm-close" type="button" aria-label="Close">&times;</button>' +
        '<h2 id="qm-title">Get a quote<span class="qm-swash" aria-hidden="true"></span></h2>' +
        '<p class="qm-sub">Tell Bola what you have in mind. He answers by email.</p>' +
        '<form novalidate>' +
          '<div class="qm-row">' +
            '<div class="field"><label for="qm-name">Your name</label>' +
              '<input id="qm-name" name="name" type="text" autocomplete="name" required></div>' +
            '<div class="field"><label for="qm-phone">Phone</label>' +
              '<input id="qm-phone" name="phone" type="tel" autocomplete="tel" required></div>' +
          '</div>' +
          '<div class="field"><label for="qm-email">Email</label>' +
            '<input id="qm-email" name="email" type="email" autocomplete="email" required></div>' +
          '<div class="field"><label for="qm-interest">What do you need</label>' +
            '<select id="qm-interest" name="interest" required>' +
              '<option value="" selected disabled>Choose one</option>' +
              '<option value="Portraits">Portraits</option>' +
              '<option value="Murals">Murals</option>' +
              '<option value="Icons">Icons</option>' +
              '<option value="Other">Other</option>' +
            '</select></div>' +
          '<div class="field"><label for="qm-message">About the project</label>' +
            '<textarea id="qm-message" name="message" placeholder="Size, place, timing, anything you already know." required></textarea></div>' +
          '<div class="qm-hp" aria-hidden="true"><label for="qm-company">Company</label>' +
            '<input id="qm-company" name="company" type="text" tabindex="-1" autocomplete="off"></div>' +
          '<div class="qm-foot">' +
            '<button class="qm-send" type="submit">Send request</button>' +
            '<span class="qm-alt">or call <a href="tel:+14245424625">424-542-4625</a></span>' +
          '</div>' +
          '<p class="qm-err" role="alert"></p>' +
        '</form>' +
        '<div class="qm-done" hidden>' +
          '<div class="qm-tick" aria-hidden="true">&#10003;</div>' +
          '<h3>Thanks, <span class="qm-who"></span>.</h3>' +
          '<p>Your request is with Bola now. He answers by email, usually within a day or two.</p>' +
          '<p>If it is urgent, call <a class="qm-tel" href="tel:+14245424625">424-542-4625</a>.</p>' +
          '<button class="qm-again" type="button">Send another request</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);

    panel = modal.querySelector('.qm-panel');
    form = modal.querySelector('form');
    errBox = modal.querySelector('.qm-err');
    sendBtn = modal.querySelector('.qm-send');

    modal.querySelector('.qm-close').addEventListener('click', close);
    modal.addEventListener('mousedown', function (e) { if (e.target === modal) close(); });
    modal.querySelector('.qm-again').addEventListener('click', function () {
      modal.querySelector('.qm-done').hidden = true;
      form.hidden = false;
      form.reset();
      errBox.classList.remove('is-on');
      var first = form.querySelector('input');
      if (first) first.focus();
    });
    form.addEventListener('submit', submit);
  }

  function open() {
    if (!modal) build();
    lastFocus = document.activeElement;
    modal.classList.add('is-open');
    document.body.classList.add('qm-open');
    var first = form.querySelector('input');
    if (first) setTimeout(function () { first.focus(); }, 60);
  }

  function close() {
    if (!modal) return;
    modal.classList.remove('is-open');
    document.body.classList.remove('qm-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function say(msg) {
    errBox.textContent = msg;
    errBox.classList.add('is-on');
  }

  function submit(e) {
    e.preventDefault();
    errBox.classList.remove('is-on');
    // read through FormData: form.name is the form's own name property, not the input
    var fd = new FormData(form);
    function val(k) { var v = fd.get(k); return v == null ? '' : String(v).trim(); }
    var d = {
      name: val('name'),
      email: val('email'),
      phone: val('phone'),
      interest: val('interest'),
      message: val('message')
    };
    if (val('company')) return;                                     // honeypot
    if (!d.name) return say('Please add your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) return say('Please check the email address.');
    if (!d.phone) return say('Please add a phone number.');
    if (!d.interest) return say('Please choose what you need.');
    if (d.message.length < 10) return say('A line or two about the project, please.');

    sendBtn.disabled = true;
    var label = sendBtn.textContent;
    sendBtn.textContent = 'Sending...';

    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: SERVICE_ID,
        template_id: TEMPLATE_ID,
        user_id: PUBLIC_KEY,
        template_params: {
          name: d.name,
          email: d.email,
          phone: d.phone,
          interest: d.interest,
          message: d.message,
          title: 'New quote request from ' + d.name,
          page: location.pathname
        }
      })
    }).then(function (r) {
      if (!r.ok) throw new Error('send failed ' + r.status);
      form.hidden = true;
      var done = modal.querySelector('.qm-done');
      done.querySelector('.qm-who').textContent = d.name.split(' ')[0];
      done.hidden = false;
      modal.querySelector('.qm-close').focus();
    }).catch(function (err) {
      say('That did not go through' + (err && err.message ? ' (' + err.message + ')' : '') +
          '. Please try again, or call 424-542-4625.');
    }).then(function () {
      sendBtn.disabled = false;
      sendBtn.textContent = label;
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal && modal.classList.contains('is-open')) close();
  });

  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    var label = (a.textContent || '').toLowerCase();
    if (href === '#contact' || href === 'index.html#contact' ||
        label.indexOf('get a quote') !== -1 || label.indexOf('request a quote') !== -1) {
      e.preventDefault();
      e.stopPropagation();
      open();
    }
  }, true);

  window.bolaQuote = { open: open, close: close };
})();
