// POCKETS website: builds the 3D phone, drives the scroll scenes (phone standing up, turning between tabs, the number
// being spent, the computer opening), switches Spanish/English and light/dark, and signs in.
(function () {
  'use strict';
  var root = document.documentElement;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = matchMedia('(hover: hover) and (pointer: fine)');

  /* ---------- English copy (Spanish lives in the HTML) ---------- */
  var EN = {
    'skip': 'Skip to content',
    'theme.toDark': 'Switch to dark mode', 'theme.toLight': 'Switch to light mode',
    'nav.features': 'Features', 'nav.friends': 'Friends', 'nav.privacy': 'Privacy', 'nav.install': 'Install',
    'cta.open': 'Open Pockets', 'cta.how': 'How to install', 'cta.signin': 'Sign in', 'cta.start': 'Start free', 'cta.have': 'I already have an account',
    'auth.title': 'Get into Pockets', 'auth.close': 'Close', 'auth.signin': 'Sign in', 'auth.create': 'Create account',
    'auth.name': 'Your name', 'auth.email': 'Email', 'auth.emailPh': 'you@email.com', 'auth.pass': 'Password', 'auth.passPh': 'Your password', 'auth.passNew': 'At least 8 characters',
    'auth.forgot': 'Forgot your password?', 'auth.or': 'or', 'auth.google': 'Continue with Google',
    'auth.sample': 'Try it with sample data', 'auth.sampleSub': 'Made-up accounts and expenses, no account needed',
    'auth.more': 'More ways to start', 'auth.moreSub': 'Without an account, or from a saved backup',
    'auth.note': 'Use the same account as on your iPhone and your data comes right back. Only you can see it.',
    'auth.busySignin': 'Signing in…', 'auth.busyCreate': 'Creating your account…', 'auth.busyGoogle': 'Opening Google…', 'auth.opening': 'Opening Pockets…',
    'auth.needEmail': 'Write your email first.', 'auth.needPass': 'Write your password.', 'auth.resetSent': 'We sent you an email to choose a new password.',
    'err.wrong': 'Wrong email or password.', 'err.exists': 'There is already an account with that email. Sign in instead.',
    'err.weak': 'Use at least 8 characters for the password.', 'err.email': "That email doesn't look right.",
    'err.network': "No internet connection. Try again when you're online.", 'err.popup': 'The Google window was closed or blocked. Try email and password instead.',
    'err.many': 'Too many tries. Wait a minute and try again.', 'err.other': "Something went wrong. Try again.",
    'hero.title': 'Money that<br><span>knows its place.</span>',
    'hero.lede': "Split your pay into pockets and see each morning what's safe to spend today. In pesos, by quincena, on your iPhone.",
    'hero.facts': 'Free · No app store · English and Spanish',
    'frag.bill.t': 'Spotify is due tomorrow', 'frag.bill.s': '$16.900 will be paid automatically from Visa Gold.',
    'frag.pocket': 'Transport', 'frag.pocket.s': 'left of $120.000', 'frag.settle.t': 'Laura pays you',
    'rail.0': 'Home', 'rail.label': 'App screens', 'nav.number': 'Your number', 'num.h': 'Watch your week get spent.', 'det.3m': 'Light by day, Medianoche by night.',
    'note.pay': 'Your quincena arrives today', 'note.card': 'Visa Gold is due on the 15th', 'rail.1': 'Pockets', 'rail.2': 'Accounts', 'rail.3': 'Calendar', 'rail.4': 'Insights', 'rail.6': 'Friends', 'nav.label': 'Sections',
    'meter.p': 'The bar along the bottom tells you how you are doing, in the colours of Colombia.', 'meter.label': 'Examples',
    'meter.ok': 'Blue: doing fine', 'meter.warn': 'Yellow: careful', 'meter.bad': 'Red: you went over',
    'hide.label': 'Safe to spend this week', 'hide.btn': 'Hide amounts', 'hide.show': 'Show amounts',
    'shot.home': 'Pockets Home: $577.000 safe to spend this week, with your pockets below',
    'shot.budget': 'Pockets Budget: monthly income and weekly pockets', 'shot.accounts': 'Pockets Accounts: net worth, banks and cash',
    'shot.calendar': 'Pockets Calendar: streak, days of the month and bills', 'shot.insights': 'Pockets Insights: a savings tip and spending by category',
    'shot.social': 'Friends and trips in Pockets: who owes you and who you owe',
    'f0.h': 'One number. Every morning.',
    'f0.p': 'Open the app and see what you can spend today, this week and this month. No spreadsheets, no guessing.',
    'f0.c0': 'Today', 'f0.c1': 'This week', 'f0.c2': 'This month',
    'f1.h': 'Your pay, already sorted.',
    'f1.p': 'Split each paycheck into pockets for groceries, transport, going out and savings. Each one starts over every week or every quincena.',
    'f1.c0': 'Monday to Sunday', 'f1.c1': '1st–15th and 16th–end', 'f1.c2': 'Leftovers carry over',
    'f2.h': 'All your accounts, together.',
    'f2.p': 'Banks, savings, cash, cards and your investments (stocks, CDTs, funds and cesantías) in one place, with your net worth up to date.',
    'f2.c0': 'Credit cards', 'f2.c1': 'Savings with interest', 'f2.c2': '“This isn’t mine”',
    'f3.h': 'No bill catches you off guard.',
    'f3.p': 'Income, bills, subscriptions and card payments repeat on their own. Pockets moves the money and tells you on the lock screen.',
    'f3.c0': 'Real notifications', 'f3.c1': 'Automatic payments', 'f3.c2': 'Monthly calendar',
    'f4.h': 'See where it all went.',
    'f4.p': 'Categories, budgets and monthly reports. Export everything to Excel, with a sheet ready to hand to an AI.',
    'f4.c0': 'Categories', 'f4.c1': '5 charts', 'f4.c2': 'Excel with a "For AI" sheet',
    'f5.h': 'CDTs to stocks, one view.',
    'f5.p': "CDTs, investment funds, voluntary pension and cesantías next to your stocks, converted with today's TRM.",
    'f5.c2': 'Cesantías', 'f5.c3': 'Stocks in USD',
    'f6.h': 'Trips without the math.',
    'f6.p': 'Add friends by email, share a trip and log who paid. Pockets works out who owes whom, with chat, photos and GIFs.',
    'f6.c0': 'Shared trips', 'f6.c1': 'Settle up', 'f6.c2': 'Trip chat',
    'f7.h': 'Yours. Only yours.',
    'f7.p': 'Lock it with Face ID and hide every amount with one tap. Your data lives on your phone; the cloud is just a copy, if you want one.',
    'f7.c1': 'Hide amounts', 'f7.c2': 'Cloud copy',
    'desk.h': 'On your computer, too.',
    'desk.p': 'Open the same link on your computer and Pockets fits the big screen, with a side menu. With an account, everything stays in sync between the two.',
    'desk.alt': 'Pockets on a computer: Home with pockets, upcoming bills and recent spending',
    'det.h': 'And the little things.',
    'det.0': 'It opens only for you.',
    'det.1.h': 'Hide amounts', 'det.1': 'One tap before you show someone your screen.',
    'det.2.h': 'Real notifications', 'det.2': 'Bills, pay day and card due dates, on the lock screen.',
    'det.3.h': 'Dark mode', 'det.3': 'Plus any background color you like.',
    'det.4.h': 'English or Spanish', 'det.4': 'Switch any time.',
    'det.5.h': 'Backup and sync', 'det.5': 'A copy in the cloud, or saved to a file.',
    'det.6.h': 'Your own Home', 'det.6': 'Move and hide the blocks you see first.',
    'det.7.h': 'Practice tour', 'det.7': 'Learn it with sample data, without touching yours.',
    'ins.h': 'Install it in three steps.',
    'ins.p': "Pockets isn't on the App Store. It installs from Safari and updates itself.",
    'ins.s0': 'Open the link in Safari', 'ins.s0p': 'On your iPhone, open the address below in Safari.',
    'ins.s1': 'Tap Share', 'ins.s1p': "It's the square with the arrow pointing up, at the bottom of the screen.",
    'ins.s2': 'Tap “Add to Home Screen”', 'ins.s2a': 'Copy', 'ins.s2b': 'Add to Home Screen', 'ins.s2p': 'Pockets lands on your Home Screen and opens like any other app.',
    'ins.copy': 'Copy link', 'ins.copied': 'Copied',
    'ins.note': 'On Android or a computer? Open it in the browser; it works the same.',
    'faq.h': 'What everyone asks.',
    'faq.0q': 'Does it cost anything?', 'faq.0a': 'No. Pockets is free and has no paid version.',
    'faq.1q': 'Does it connect to my bank?', 'faq.1a': "No. You log your spending and income, or schedule them to repeat. Pockets never asks for your bank passwords.",
    'faq.2q': 'Where does my data live?', 'faq.2a': 'On your phone. If you create an account, a copy is kept in the cloud so you can see it on other devices. You can also save a copy to a file.',
    'faq.3q': 'Do I need an account?', 'faq.3a': 'Not to start. An account (email or Google) is only needed for sync and for trips with friends.',
    'faq.4q': 'Can I try it without my own data?', 'faq.4a': 'Yes. When it opens, tap “More ways to start”, then “Try it with sample data”.',
    'faq.5q': "Why isn't it on the App Store?", 'faq.5a': "It's a web app: it installs from Safari, updates itself and doesn't need to go through the store.",
    'close.h': 'Every peso,<br><span>in its pocket.</span>',
    'close.p': 'Free, in English or Spanish, and ready for your next quincena.',
    'foot.p': 'Made in Colombia for pesos, quincenas and the TRM. The screens show the real app with sample data.',
    'foot.app': 'Open the app', 'foot.faq': 'Questions'
  };
  var META = {
    es: { title: 'Pockets · Tu plata, en su lugar', copied: 'Copiado' },
    en: { title: 'Pockets · Money that knows its place', copied: 'Copied' }
  };

  // Remember the Spanish text that ships in the HTML so switching back is exact.
  var ES = {};
  document.querySelectorAll('[data-i18n]').forEach(function (el) { ES[el.dataset.i18n] = el.textContent; });
  document.querySelectorAll('[data-i18n-html]').forEach(function (el) { ES[el.dataset.i18nHtml] = el.innerHTML; });
  document.querySelectorAll('[data-i18n-alt]').forEach(function (el) { ES[el.dataset.i18nAlt] = el.alt; });
  ES['ins.copied'] = META.es.copied;
  // Spanish for messages that only appear from code (the rest is the HTML itself).
  ES['auth.signin'] = 'Iniciar sesión'; ES['auth.create'] = 'Crear cuenta'; ES['auth.close'] = 'Cerrar';
  ES['auth.busySignin'] = 'Entrando…'; ES['auth.busyCreate'] = 'Creando tu cuenta…'; ES['auth.busyGoogle'] = 'Abriendo Google…'; ES['auth.opening'] = 'Abriendo Pockets…';
  ES['auth.needEmail'] = 'Escribe primero tu correo.'; ES['auth.needPass'] = 'Escribe tu contraseña.'; ES['auth.resetSent'] = 'Te enviamos un correo para elegir una contraseña nueva.';
  ES['auth.emailPh'] = 'tu@correo.com'; ES['auth.passPh'] = 'Tu contraseña'; ES['auth.passNew'] = 'Al menos 8 caracteres';
  ES['err.wrong'] = 'El correo o la contraseña no coinciden.'; ES['err.exists'] = 'Ya hay una cuenta con ese correo. Inicia sesión.';
  ES['err.weak'] = 'Usa al menos 8 caracteres en la contraseña.'; ES['err.email'] = 'Ese correo no parece correcto.';
  ES['err.network'] = 'No hay conexión a internet. Intenta de nuevo cuando tengas.'; ES['err.popup'] = 'La ventana de Google se cerró o se bloqueó. Prueba con correo y contraseña.';
  ES['err.many'] = 'Demasiados intentos. Espera un minuto e intenta de nuevo.'; ES['err.other'] = 'Algo salió mal. Intenta de nuevo.';
  ES['theme.toDark'] = 'Cambiar a modo oscuro'; ES['theme.toLight'] = 'Cambiar a modo claro';
  ES['hide.show'] = 'Mostrar montos'; ES['nav.label'] = 'Secciones'; ES['rail.label'] = 'Pantallas de la app'; ES['meter.ok'] = 'Azul: vas bien'; ES['meter.warn'] = 'Amarillo: con cuidado'; ES['meter.bad'] = 'Rojo: te pasaste'; ES['meter.label'] = 'Ejemplos';

  var lang = root.lang === 'en' ? 'en' : 'es';
  function t(key) { return (lang === 'en' ? EN : ES)[key] || ES[key] || ''; }

  function applyLang() {
    root.lang = lang;
    document.title = META[lang].title;
    document.querySelectorAll('[data-i18n]').forEach(function (el) { var v = t(el.dataset.i18n); if (v) el.textContent = v; });
    document.querySelectorAll('[data-i18n-html]').forEach(function (el) { var v = t(el.dataset.i18nHtml); if (v) el.innerHTML = v; });
    document.querySelectorAll('[data-i18n-alt]').forEach(function (el) { var v = t(el.dataset.i18nAlt); if (v) el.alt = v; });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) { var v = t(el.dataset.i18nPh); if (v) el.placeholder = v; });
    document.querySelectorAll('[data-i18n-label]:not(#themeBtn)').forEach(function (el) { var v = t(el.dataset.i18nLabel); if (v) el.setAttribute('aria-label', v); });
    if (window.__hideLang) window.__hideLang();
    if (window.__authLang) window.__authLang();
    applyShots();
    themeLabel();
    document.querySelectorAll('.lang button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === lang)); });
  }
  /* ---------- Light / dark ---------- */
  var themeBtn = document.getElementById('themeBtn');
  function theme() { return root.dataset.theme === 'dark' ? 'dark' : 'light'; }
  function applyShots() {
    document.querySelectorAll('img[data-shot]').forEach(function (img) {
      var dark = img.dataset.fixed ? img.dataset.fixed === 'dark' : theme() === 'dark';
      img.src = 'screens/' + lang + (dark ? '-dark' : '') + '/' + img.dataset.shot + '.jpg';
    });
  }
  function themeLabel() { themeBtn.setAttribute('aria-label', t(theme() === 'dark' ? 'theme.toLight' : 'theme.toDark')); }
  function setTheme(next, save) {
    var swap = function () {
      root.dataset.theme = next;
      applyShots(); themeLabel();
    };
    if (save) { try { localStorage.setItem('pockets-site-theme', next); } catch (e) {} }
    if (document.startViewTransition && !reduce.matches) document.startViewTransition(swap); else swap();
  }
  themeBtn.addEventListener('click', function () { setTheme(theme() === 'dark' ? 'light' : 'dark', true); });
  // Follow the system while the visitor hasn't picked one.
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (e) {
    var saved = null; try { saved = localStorage.getItem('pockets-site-theme'); } catch (err) {}
    if (saved !== 'light' && saved !== 'dark') setTheme(e.matches ? 'dark' : 'light', false);
  });

  document.querySelectorAll('.lang button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.lang === lang) return;
      lang = b.dataset.lang;
      try { localStorage.setItem('pockets-site-lang', lang); } catch (e) {}
      applyLang();
    });
  });

  /* ---------- The phone: a real 3D body ---------- */
  // The phone's side: short strips standing round a w×h rounded rectangle, so it has a body from any angle.
  function buildEdge(el, w, h, r, depth) {
    var parts = [], STEPS = 6;
    function strip(x, y, len, deg) { parts.push([x, y, len, deg]); }
    strip(w / 2, 0, w - 2 * r, 0); strip(w, h / 2, h - 2 * r, 90); strip(w / 2, h, w - 2 * r, 180); strip(0, h / 2, h - 2 * r, 270);
    [[w - r, r, -90], [w - r, h - r, 0], [r, h - r, 90], [r, r, 180]].forEach(function (c) {
      for (var k = 0; k < STEPS; k++) {
        var a = (c[2] + (k + 0.5) * 90 / STEPS) * Math.PI / 180;
        strip(c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), 2 * r * Math.sin(Math.PI / 4 / STEPS) * 1.08, c[2] + (k + 0.5) * 90 / STEPS + 90);
      }
    });
    parts.forEach(function (p) {
      var s = document.createElement('i'); s.className = 'edge';
      s.style.width = p[2].toFixed(2) + 'px'; s.style.height = depth + 'px';
      s.style.transform = 'translate3d(' + (p[0] - p[2] / 2).toFixed(2) + 'px,' + (p[1] - depth / 2).toFixed(2) + 'px,0) rotateZ(' + p[3].toFixed(2) + 'deg) rotateX(90deg)';
      el.appendChild(s);
    });
  }
  var turns = [];
  var tpl = document.getElementById('phoneTpl');
  document.querySelectorAll('.phone').forEach(function (ph) {
    var turn = document.createElement('div'); turn.className = 'turn';
    turn.appendChild(tpl.content.cloneNode(true));
    var shots = turn.querySelector('.shots');
    var names = ph.dataset.multi ? ph.dataset.multi.split(',') : [ph.dataset.shot];
    names.forEach(function (n, i) {
      var img = document.createElement('img');
      img.dataset.shot = n; img.alt = ''; img.decoding = 'async';
      if (i === 0) img.className = 'on'; else img.loading = 'lazy';
      shots.appendChild(img);
    });
    buildEdge(turn, 300, 620, 54, 26);
    ph.appendChild(turn);
    turns.push(turn);
  });
  // Which side faces you decides whether the screen or the back shows.
  function facesBack(turn) {
    var m = new DOMMatrix(), e = turn, chain = [];
    while (e && !e.classList.contains('story-stage') && !e.classList.contains('hero-stage')) { chain.unshift(e); e = e.parentElement; }
    chain.forEach(function (x) { var tr = getComputedStyle(x).transform; if (tr && tr !== 'none') m = m.multiply(new DOMMatrix(tr)); });
    return m.m33 < 0;
  }
  function refreshFacing(ms) {
    var until = performance.now() + ms;
    (function loop() { turns.forEach(function (t) { t.classList.toggle('facing-back', facesBack(t)); }); if (performance.now() < until) requestAnimationFrame(loop); })();
  }
  applyLang();

  /* ---------- Scroll scenes ---------- */
  var nav = document.getElementById('nav');
  var hero = document.querySelector('.hero'), heroCopy = document.querySelector('.hero-copy'), heroSticky = document.querySelector('.hero-sticky');
  var story = document.getElementById('funciones'), spin = document.getElementById('spin'), storyRig = document.getElementById('storyRig');
  var storyPhone = document.getElementById('storyPhone');
  var caps = Array.prototype.slice.call(document.querySelectorAll('.cap'));
  var railItems = Array.prototype.slice.call(document.querySelectorAll('#rail li'));
  var numSec = document.getElementById('numero'), numBig = document.getElementById('numBig'), numState = document.getElementById('numState'), numMeter = document.getElementById('numMeter');
  var laptop = document.getElementById('laptop'), desk = document.getElementById('computador');
  var clamp = function (v) { return Math.max(0, Math.min(1, v)); };
  // How far the page has scrolled through a tall section: 0 when it reaches the top, 1 when its end does.
  function progress(sec) { var r = sec.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); }

  var current = 0, angle = 0, swapT = 0, wanted = 0;
  function showShot(i) {
    wanted = i;
    var imgs = storyPhone.querySelectorAll('.shots img'), next = imgs[i];
    next.loading = 'eager';
    var swap = function () { if (wanted === i) imgs.forEach(function (img, k) { img.classList.toggle('on', k === i); }); };
    if (next.complete && next.naturalWidth) swap();
    else (next.decode ? next.decode() : Promise.reject()).then(swap, function () { next.addEventListener('load', swap, { once: true }); });
  }
  function activate(i) {
    if (i === current) return;
    var dir = i > current ? 1 : -1;
    current = i;
    caps.forEach(function (c, k) { c.classList.toggle('on', k === i); });
    railItems.forEach(function (li, k) { li.classList.toggle('on', k === i); li.querySelector('button').setAttribute('aria-current', k === i ? 'true' : 'false'); });
    clearTimeout(swapT);
    if (reduce.matches) { showShot(i); return; }
    // The phone turns all the way round and comes back on the next screen (the swap happens while its back faces you).
    angle += 360 * dir;
    spin.style.transform = 'rotateY(' + angle + 'deg)';
    refreshFacing(1000);
    swapT = setTimeout(function () { showShot(i); }, 360);
  }
  railItems[0].classList.add('on');
  // The buttons under the phone work like the app's tab bar: tap one and the page scrolls to that screen,
  // so the phone turns round to it.
  railItems.forEach(function (li, i) {
    li.querySelector('button').addEventListener('click', function () {
      var top = story.getBoundingClientRect().top + scrollY;
      var span = story.offsetHeight - innerHeight;
      scrollTo({ top: top + span * (i + 0.5) / caps.length, behavior: reduce.matches ? 'auto' : 'smooth' });
    });
  });

  var fmtCOP = function (v) { var s = Math.round(Math.abs(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return (v < 0 ? '−$' : '$') + s; };
  var BUDGET = 900000, FROM = 577000, TO = -84000, numKey = '';
  function frame() {
    nav.classList.toggle('scrolled', scrollY > 8);
    var still = reduce.matches;
    // Hero: the phone lies back and stands up to face you; the words make room.
    var hp = still ? 1 : progress(hero);
    heroSticky.style.setProperty('--p', (1 - (1 - hp) * (1 - hp)).toFixed(3)); // eased: it rises fast, then settles
    heroCopy.style.opacity = String(1 - clamp((hp - 0.08) / 0.3));
    heroCopy.style.transform = 'translateY(' + (-hp * 90).toFixed(1) + 'px) scale(' + (1 - hp * 0.08).toFixed(3) + ')';
    heroCopy.style.visibility = hp > 0.4 ? 'hidden' : '';
    // Story: which tab is showing, and a slow sway while you scroll.
    var sp = progress(story);
    activate(Math.min(caps.length - 1, Math.floor(sp * caps.length * 0.999)));
    if (!still) {
      storyRig.style.setProperty('--ry', (Math.sin(sp * 6) * 14 - 8).toFixed(2) + 'deg');
      storyRig.style.setProperty('--rx', (5 + Math.cos(sp * 5) * 4).toFixed(2) + 'deg');
    }
    // The number: the week gets spent as you scroll; the meter fills and turns yellow, then red.
    var np = still ? 0.18 : clamp(progress(numSec) * 1.15);
    var left = FROM + (TO - FROM) * np, spent = BUDGET - left, ratio = left / BUDGET;
    numBig.textContent = fmtCOP(Math.round(left / 1000) * 1000);
    numMeter.style.width = (clamp(spent / BUDGET) * 100).toFixed(1) + '%';
    var key = left < 0 ? 'meter.bad' : ratio < 0.3 ? 'meter.warn' : 'meter.ok';
    if (key !== numKey) {
      numKey = key; numState.dataset.i18n = key; numState.textContent = t(key);
      numMeter.style.backgroundColor = key === 'meter.bad' ? 'var(--meter-bad)' : key === 'meter.warn' ? 'var(--meter-warn)' : 'var(--meter-ok)';
    }
    // The computer opens as it comes up.
    if (laptop) {
      var r = desk.getBoundingClientRect(), d = still ? 1 : clamp((innerHeight - r.top) / (innerHeight * 0.9));
      laptop.style.setProperty('--d', d.toFixed(3));
    }
  }
  var queued = false;
  function onScroll() { if (!queued) { queued = true; requestAnimationFrame(function () { queued = false; frame(); }); } }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  frame();
  // Warm the story's screens once it is close, so turns never show a blank screen.
  new IntersectionObserver(function (entries, o) {
    if (entries.some(function (e) { return e.isIntersecting; })) { storyPhone.querySelectorAll('.shots img').forEach(function (img) { img.loading = 'eager'; }); o.disconnect(); }
  }, { rootMargin: '800px 0px' }).observe(story);

  /* ---------- Bento tiles lean toward the pointer ---------- */
  if (finePointer.matches && !reduce.matches) document.querySelectorAll('.tilt').forEach(function (tile) {
    tile.addEventListener('pointermove', function (e) {
      var r = tile.getBoundingClientRect();
      tile.style.setProperty('--ty', (((e.clientX - r.left) / r.width - 0.5) * 8).toFixed(2) + 'deg');
      tile.style.setProperty('--tx', (-((e.clientY - r.top) / r.height - 0.5) * 8).toFixed(2) + 'deg');
    });
    tile.addEventListener('pointerleave', function () { tile.style.setProperty('--tx', '0deg'); tile.style.setProperty('--ty', '0deg'); });
  });

  /* ---------- Privacy: hide amounts, as in the app ---------- */
  var hideBtn = document.getElementById('hideBtn'), hideNum = document.getElementById('hideNum');
  var hidden = false;
  function hideLabel() { hideBtn.querySelector('span').textContent = t(hidden ? 'hide.show' : 'hide.btn'); }
  window.__hideLang = function () { hideLabel(); if (numKey) numState.textContent = t(numKey); };
  hideBtn.addEventListener('click', function () {
    hidden = !hidden;
    hideNum.classList.toggle('hidden', hidden);
    hideNum.setAttribute('aria-hidden', String(hidden));
    hideBtn.setAttribute('aria-pressed', String(hidden));
    hideLabel();
  });

  /* ---------- Sign in (the website is the front door; the app finishes the job) ----------
     Same Firebase project and version as the app, in the same browser, so signing in here signs the app in too.
     After signing in, a short note in localStorage ("pockets-handoff") tells the app to bring back the data;
     nothing personal goes in the URL. See app/src/lib/handoff.ts. */
  var FB = 'https://www.gstatic.com/firebasejs/11.10.0/';
  var CONFIG = {
    apiKey: 'AIzaSyBSxMmcFuvYlDA4LKRnCRg-1uRnKosWdgk', authDomain: 'pockets-rodar.firebaseapp.com', projectId: 'pockets-rodar',
    storageBucket: 'pockets-rodar.firebasestorage.app', messagingSenderId: '223677884702', appId: '1:223677884702:web:ec5dda45af414d2e3ec10f'
  };
  var fbReady = null;
  function firebase() {
    if (!fbReady) fbReady = Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js')]).then(function (m) {
      var app = m[0].initializeApp(CONFIG);
      return { a: m[1], auth: m[1].getAuth(app) };
    });
    return fbReady;
  }
  var authEl = document.getElementById('auth'), panel = document.getElementById('authPanel');
  var form = document.getElementById('authForm'), msg = document.getElementById('authMsg'), submit = document.getElementById('authSubmit');
  var nameIn = document.getElementById('aName'), emailIn = document.getElementById('aEmail'), passIn = document.getElementById('aPass');
  var mode = 'signin', opener = null, busy = false;

  function say(key, good) { msg.textContent = t(key) || key; msg.hidden = false; msg.classList.toggle('good', !!good); }
  function quiet() { msg.hidden = true; }
  function setMode(m) {
    mode = m;
    document.querySelectorAll('.auth-tabs [role=tab]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === m)); });
    document.querySelectorAll('.auth [data-only]').forEach(function (el) { el.hidden = el.dataset.only !== m; });
    passIn.autocomplete = m === 'create' ? 'new-password' : 'current-password';
    passIn.placeholder = t(m === 'create' ? 'auth.passNew' : 'auth.passPh');
    submit.textContent = t(m === 'create' ? 'auth.create' : 'auth.signin');
    quiet();
  }
  window.__authLang = function () { if (!busy) submit.textContent = t(mode === 'create' ? 'auth.create' : 'auth.signin'); };
  function openAuth(m, from) {
    opener = from || document.activeElement;
    setMode(m);
    authEl.hidden = false;
    document.documentElement.classList.add('auth-open');
    requestAnimationFrame(function () { authEl.classList.add('on'); (m === 'create' ? nameIn : emailIn).focus({ preventScroll: true }); });
    firebase().catch(function () {}); // start loading while they type
  }
  function closeAuth() {
    if (busy) return;
    authEl.classList.remove('on');
    document.documentElement.classList.remove('auth-open');
    setTimeout(function () { authEl.hidden = true; }, reduce.matches ? 0 : 230);
    if (opener && opener.focus) opener.focus({ preventScroll: true });
  }
  // On an iPhone in Safari, signing in here wouldn't reach the Home Screen app (it keeps its own storage, so people had
  // to sign in twice). Start free and Sign in go straight to the app's install guide; the account is made in the app.
  var iPhoneSafari = (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) && !navigator.standalone;
  document.querySelectorAll('[data-auth]').forEach(function (b) { b.addEventListener('click', function () {
    if (iPhoneSafari) { location.href = '../?app&install=1'; return; }
    openAuth(b.dataset.auth, b);
  }); });
  authEl.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', closeAuth); });
  document.querySelectorAll('.auth-tabs [role=tab]').forEach(function (b) { b.addEventListener('click', function () { setMode(b.dataset.tab); }); });
  document.addEventListener('keydown', function (e) {
    if (authEl.hidden) return;
    if (e.key === 'Escape') closeAuth();
    if (e.key === 'Tab') { // keep focus inside the panel
      var f = [].slice.call(panel.querySelectorAll('button:not([hidden]):not([disabled]), input:not([hidden]), a[href]')).filter(function (x) { return x.offsetParent; });
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  function friendly(err) {
    var c = (err && err.code) || '';
    if (/wrong-password|invalid-credential|user-not-found|invalid-login/.test(c)) return 'err.wrong';
    if (/email-already-in-use/.test(c)) return 'err.exists';
    if (/weak-password/.test(c)) return 'err.weak';
    if (/invalid-email/.test(c)) return 'err.email';
    if (/network/.test(c)) return 'err.network';
    if (/popup/.test(c)) return 'err.popup';
    if (/too-many-requests/.test(c)) return 'err.many';
    return 'err.other';
  }
  function working(on, key) {
    busy = on;
    panel.classList.toggle('busy', on);
    panel.querySelectorAll('button, input').forEach(function (x) { x.disabled = on; });
    submit.textContent = on ? t(key) : t(mode === 'create' ? 'auth.create' : 'auth.signin');
  }
  /** Leave the note for the app, keep the language they read the site in, and open the app. */
  function handOff(note) {
    try {
      note.at = Date.now();
      localStorage.setItem('pockets-handoff', JSON.stringify(note));
      if (!localStorage.getItem('pockets-lang')) localStorage.setItem('pockets-lang', lang);
    } catch (e) {}
    location.href = '../';
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var email = emailIn.value.trim(), pass = passIn.value, name = nameIn.value.trim();
    if (!email) { say('auth.needEmail'); emailIn.focus(); return; }
    if (!pass) { say('auth.needPass'); passIn.focus(); return; }
    if (mode === 'create' && pass.length < 8) { say('err.weak'); passIn.focus(); return; } // same as in the app
    quiet(); working(true, mode === 'create' ? 'auth.busyCreate' : 'auth.busySignin');
    firebase().then(function (f) {
      if (mode === 'signin') return f.a.signInWithEmailAndPassword(f.auth, email, pass).then(function () { return { created: false, name: '' }; });
      return f.a.createUserWithEmailAndPassword(f.auth, email, pass).then(function (c) {
        // Friends find you by email, so the app asks to confirm it (same as signing up in the app).
        return Promise.all([name ? f.a.updateProfile(c.user, { displayName: name }).catch(function () {}) : null, f.a.sendEmailVerification(c.user).catch(function () {})])
          .then(function () { return { created: true, name: name }; });
      });
    }).then(function (r) { submit.textContent = t('auth.opening'); handOff({ kind: 'signedin', created: r.created, name: r.name }); })
      .catch(function (err) { working(false); say(friendly(err)); });
  });
  document.getElementById('authGoogle').addEventListener('click', function () {
    quiet(); working(true, 'auth.busyGoogle');
    firebase().then(function (f) { return f.a.signInWithPopup(f.auth, new f.a.GoogleAuthProvider()).then(function (c) { return { f: f, c: c }; }); })
      .then(function (r) {
        var info = r.f.a.getAdditionalUserInfo(r.c);
        var first = ((r.c.user && r.c.user.displayName) || '').split(' ')[0];
        submit.textContent = t('auth.opening');
        handOff({ kind: 'signedin', created: !!(info && info.isNewUser), name: first });
      })
      .catch(function (err) { working(false); say(friendly(err)); });
  });
  document.getElementById('authForgot').addEventListener('click', function () {
    var email = emailIn.value.trim();
    if (!email) { say('auth.needEmail'); emailIn.focus(); return; }
    firebase().then(function (f) { f.auth.languageCode = lang; return f.a.sendPasswordResetEmail(f.auth, email); })
      .then(function () { say('auth.resetSent', true); })
      .catch(function (err) { say(friendly(err)); });
  });
  document.getElementById('authSample').addEventListener('click', function () { handOff({ kind: 'sample' }); });

  /* ---------- Copy the app link ---------- */
  var copyBtn = document.getElementById('copyBtn');
  var urlEl = document.getElementById('appUrl');
  var copyT = 0;
  copyBtn.addEventListener('click', function () {
    var text = urlEl.textContent.trim();
    var done = function () {
      copyBtn.textContent = t('ins.copied') || EN['ins.copied'];
      clearTimeout(copyT);
      copyT = setTimeout(function () { copyBtn.textContent = t('ins.copy'); }, 1800);
    };
    var select = function () {
      var r = document.createRange(); r.selectNodeContents(urlEl);
      var s = getSelection(); s.removeAllRanges(); s.addRange(r);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, select);
    else select();
  });
})();
