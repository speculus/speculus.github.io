// PrakashGosavi.com: shared page behaviour (all pages)

// First visit on this device: show the welcome note once (18+ and responsible play)
const welcome = document.querySelector('.welcome');
if (welcome && !/\/(play-responsibly|owners-advisory)\//.test(location.pathname)) {
  let seen = false;
  try { seen = localStorage.getItem('pg-welcome-ok') === '1'; } catch (e) {}
  const remember = () => { try { localStorage.setItem('pg-welcome-ok', '1'); } catch (e) {} };
  if (!seen) {
    welcome.showModal();
    welcome.querySelector('.welcome-ok').addEventListener('click', () => { remember(); welcome.close(); });
    welcome.querySelector('.welcome-more').addEventListener('click', remember);
    welcome.addEventListener('cancel', e => e.preventDefault());  // the button is the only way out
  }
}

// Today's date in the top bar
document.querySelectorAll('.today').forEach(el => {
  el.textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
});

// Clips and race videos start at a comfortable 60% volume (visitors can still change it)
document.querySelectorAll('audio, video').forEach(m => { m.volume = 0.6; });

// Only one clip or race video plays at a time; starting one stops the others
document.addEventListener('play', e => {
  document.querySelectorAll('audio, video').forEach(m => { if (m !== e.target) m.pause(); });
}, true);

// "Watch the race": show the RWITC video under the clip (loads only when asked)
document.querySelectorAll('.cbtn.watch').forEach(btn => {
  btn.addEventListener('click', () => {
    const box = btn.closest('.clip').querySelector('.clip-video');
    const vid = box.querySelector('video');
    const open = box.hidden;
    box.hidden = !open;
    btn.setAttribute('aria-expanded', open);
    btn.innerHTML = open ? '&#10005; Hide the race' : '&#9654; Watch the race';
    if (open) { if (!vid.src) vid.src = btn.dataset.video; vid.play().catch(() => {}); }
    else vid.pause();
  });
});

// "Full result": IndiaRace result in a pop-up on this page
const dlg = document.querySelector('.result-dialog');
if (dlg) {
  const frame = dlg.querySelector('iframe');
  document.querySelectorAll('.cbtn.result').forEach(btn => btn.addEventListener('click', () => {
    frame.src = btn.dataset.src;
    dlg.querySelector('.rd-title').textContent = btn.dataset.title;
    dlg.showModal();
  }));
  dlg.querySelector('.rd-close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { frame.src = 'about:blank'; });
}

// Menu bar: show the small name + picture once the big masthead has scrolled away
const navBar = document.querySelector('nav.main');
const masthead = document.querySelector('.masthead');
if (navBar && masthead) {
  new IntersectionObserver(([en]) => navBar.classList.toggle('stuck', !en.isIntersecting)).observe(masthead);
}

// Phone menu: gold "›" / "‹" buttons that slide the menu when it is wider than the screen
const navList = document.querySelector('nav.main ul');
const navInner = navBar && navBar.querySelector('.navbar');
if (navBar && navList && navInner) {
  const arrow = (side, label, dir) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'nav-arrow ' + side; b.setAttribute('aria-label', label);
    b.innerHTML = dir > 0 ? '&#8250;' : '&#8249;';
    // 14 Dec 2026: the menu is cut into PAGES that fit this screen (see paginate); a tap goes to the next / previous
    // page, so "‹" always shows exactly the page seen before and a lone item can never happen.
    b.addEventListener('click', () => {
      const sl = navList.scrollLeft;
      const to = dir > 0 ? pages.find(p => p > sl + 2) : pages.filter(p => p < sl - 2).pop();
      navList.scrollTo({ left: to === undefined ? (dir > 0 ? navList.scrollWidth : 0) : to, behavior: 'smooth' });
    });
    navInner.appendChild(b);
  };
  arrow('right', 'Show more menu items', 1);
  arrow('left', 'Show the first menu items', -1);
  const [toRight, toLeft] = [navInner.querySelector('.nav-arrow.right'), navInner.querySelector('.nav-arrow.left')];
  /* PAGES (14 Dec 2026, owner: after "›" "›" "‹" only Audio Clips showed, with green on both sides). The menu is cut
     into pages that fit THIS screen: page 1 starts at the left edge; each next page starts with the first item that did
     not fit whole between the arrows, placed just after the left arrow; the last page is the menu's right end. Arrows
     and finger swipes (snap points sit only on page starts) always stop on a page, so every view is a full page. */
  let pages = [0];
  const paginate = () => {
    const links = [...navList.querySelectorAll('a')], MIN = 44, W = navList.clientWidth, max = navList.scrollWidth - W;
    const box = navList.getBoundingClientRect(), sl = navList.scrollLeft;
    const xs = links.map(a => { const r = a.getBoundingClientRect(); return { l: r.left - box.left + sl, r: r.right - box.left + sl }; });
    const starts = new Set([0]); pages = [0];
    let view = 0;
    while (max > 1) {
      const j = xs.findIndex(x => x.r > view + W - MIN + 1);   // first item not whole before the right arrow
      if (j < 0) break;
      const next = Math.min(max, xs[j].l - MIN);
      if (next <= view + 1) break;
      starts.add(j); pages.push(next); view = next;
      if (next >= max) break;
    }
    links.forEach((a, i) => { a.style.scrollSnapAlign = max > 1 && starts.has(i) ? 'start' : 'none'; });
  };
  // widen each arrow so it covers any half-visible menu item (only whole items are seen), once the menu has stopped
  let settle = 0;
  const widen = () => {
    const more = navBar.classList.contains('more'), less = navBar.classList.contains('less');
    const box = navList.getBoundingClientRect(), MIN = 44, CAP = box.width * 0.6;
    const items = [...navList.querySelectorAll('a')].map(a => a.getBoundingClientRect());
    const lw = less ? Math.min(CAP, Math.max(MIN, Math.min(box.width, ...items.filter(r => r.left >= box.left + MIN - 1).map(r => r.left - box.left)))) : MIN;
    toLeft.style.width = lw + 'px';
    if (more) {
      const lastWhole = Math.max(lw, ...items.filter(r => r.left >= box.left + lw - 1 && r.right <= box.right - MIN + 1).map(r => r.right - box.left));
      toRight.style.width = Math.min(CAP, Math.max(MIN, box.width - lastWhole)) + 'px';
    }
  };
  const ends = () => {
    const more = navList.scrollWidth - navList.clientWidth - navList.scrollLeft > 6, less = navList.scrollLeft > 6;
    navBar.classList.toggle('more', more);
    navBar.classList.toggle('less', less);
    navInner.style.setProperty('--navul-h', navList.offsetHeight + 'px');
    toRight.style.width = toLeft.style.width = '44px';   // narrow while moving
    clearTimeout(settle); settle = setTimeout(widen, 160);
  };
  // Phones: spread the items that fit evenly across the bar (owner, 12 Dec 2026: a wide empty green gap before the
  // arrow looked off). Worked out once per screen size, not while sliding, so the menu doesn't jump.
  const fit = () => {
    navList.style.setProperty('--nav-xpad', '0px');
    const W = navList.clientWidth, MIN = 44;
    if (window.innerWidth > 600 || navList.scrollWidth <= W + 1) return;
    let x = 0, k = 0;
    for (const a of navList.querySelectorAll('a')) { const w = a.getBoundingClientRect().width; if (x + w <= W - MIN) { x += w; k++; } else break; }
    if (k) navList.style.setProperty('--nav-xpad', ((W - MIN - x) / k / 2).toFixed(2) + 'px');
  };
  const refit = () => { fit(); paginate(); ends(); };
  // the menu bar changes once the masthead scrolls away ("stuck"): work the pages out again then
  let wasStuck = navBar.classList.contains('stuck');
  new MutationObserver(() => { const s = navBar.classList.contains('stuck'); if (s !== wasStuck) { wasStuck = s; refit(); } })
    .observe(navBar, { attributes: true, attributeFilter: ['class'] });
  navList.addEventListener('scroll', ends, { passive: true });
  window.addEventListener('resize', refit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);   // item widths change once the fonts load
  refit();
}

// Menu: highlight the section on screen (home page) or the current page
const links = [...document.querySelectorAll('nav.main ul a')];
const here = links.filter(a => a.pathname === location.pathname && a.hash);
// Only the home page follows the scroll; inner pages keep their own menu item highlighted
const onHome = here.some(a => a.hash === '#raceday');
if (onHome) {
  const spy = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      links.forEach(a => a.classList.toggle('on', a.pathname === location.pathname && a.hash === '#' + en.target.id));
    });
  }, { rootMargin: '-40% 0px -55% 0px' });
  here.forEach(a => { const s = document.querySelector(a.hash); if (s) spy.observe(s); });
}

// Contact forms -> Web3Forms (free); messages go to info@PrakashGosavi.com
// Early-interest button (Race Day box): show the small form when clicked
document.querySelectorAll('.interest-open').forEach(b => b.addEventListener('click', () => {
  const f = document.getElementById(b.getAttribute('aria-controls'));
  f.hidden = !f.hidden; b.setAttribute('aria-expanded', String(!f.hidden));
  if (!f.hidden) f.querySelector('input:not([type=hidden]):not(.hp)').focus();
}));

document.querySelectorAll('.contact-form, .interest-form').forEach(form => {
  const status = form.querySelector('.form-status');
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (form.botcheck && form.botcheck.checked) return;
    // Tick-box groups (e.g. racing centres): join all ticked choices into one hidden field
    form.querySelectorAll('[data-field]').forEach(g => {
      form.querySelector('#' + g.dataset.field).value =
        [...g.querySelectorAll('input[type=checkbox]:checked')].map(c => c.value).join(', ') || 'Not given';
    });
    status.textContent = 'Sending…';
    fetch(form.action, { method: 'POST', headers: { 'Accept': 'application/json' }, body: new FormData(form) })
      .then(r => r.json())
      .then(data => {
        if (!data.success) throw new Error(data.message || 'Error');
        form.reset();
        status.textContent = 'Thanks for writing to us. We will soon get in touch with you.';
      })
      .catch(() => {
        status.innerHTML = 'Sorry, something went wrong. Please email us at <a href="mailto:info@PrakashGosavi.com">info@PrakashGosavi.com</a>.';
      });
  });
});

// Subscriber Agreement before payment (owner, 6 Dec 2026): any link to a Classplus course or plan
// (dynamichandicapping.com/courses/<number>) first opens the agreement box. The buyer gives name, phone and email
// and ticks both boxes; the acceptance (plan, link, India time, agreement version) is emailed to info@ through
// Web3Forms as proof, and only then the buyer is sent on to Classplus to pay. The tick-boxes are never pre-ticked.
{
  const agree = document.querySelector('dialog.agree');
  const isPay = a => a && /^https:\/\/(www\.)?dynamichandicapping\.com\/courses\/\d+/.test(a.href);
  if (agree && agree.showModal) {
    const form = agree.querySelector('form');
    const status = agree.querySelector('.agree-status');
    const go = agree.querySelector('.agree-go');
    const KEY = 'pg-agree-details';
    let target = '';
    const open = a => {
      target = a.href;
      const plan = (a.textContent || '').replace(/\s+/g, ' ').trim();
      const id = (a.href.match(/\/courses\/(\d+)/) || [])[1] || '';
      form.plan.value = plan + ' (Classplus course ' + id + ')';
      form.payment_link.value = a.href.split('?')[0];
      agree.querySelector('.agree-plan').innerHTML = 'You chose: <b></b>';
      agree.querySelector('.agree-plan b').textContent = plan;
      form.querySelectorAll('input[type=checkbox]:not(.hp)').forEach(c => { c.checked = false; });
      try {
        const d = JSON.parse(localStorage.getItem(KEY) || '{}');
        ['name', 'phone', 'email'].forEach(k => { if (d[k] && !form[k].value) form[k].value = d[k]; });
      } catch (e) {}
      status.textContent = '';
      go.disabled = false;
      agree.showModal();
      agree.scrollTop = 0;
    };
    document.addEventListener('click', e => {
      const a = e.target.closest && e.target.closest('a');
      if (!isPay(a)) return;
      e.preventDefault();
      open(a);
    });
    document.addEventListener('auxclick', e => {  // middle-click ("open in new tab") also goes through the agreement
      const a = e.target.closest && e.target.closest('a');
      if (e.button === 1 && isPay(a)) { e.preventDefault(); open(a); }
    });
    agree.querySelector('.agree-cancel').addEventListener('click', () => agree.close());
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (form.botcheck && form.botcheck.checked) return;
      form.accepted_at_IST.value = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'long', timeStyle: 'medium' });
      form.page.value = location.href.split('#')[0];
      form.subject.value = 'Subscriber Agreement accepted: ' + form.name.value.trim() + ' / ' + form.plan.value;
      try { localStorage.setItem(KEY, JSON.stringify({ name: form.name.value.trim(), phone: form.phone.value.trim(), email: form.email.value.trim() })); } catch (err) {}
      go.disabled = true;
      status.textContent = 'Thank you. Recording your agreement, then taking you to the payment page…';
      const ctl = window.AbortController ? new AbortController() : null;
      const timer = setTimeout(() => ctl && ctl.abort(), 10000);
      // Go on to Classplus whether or not the record went through, so a buyer is never stuck on our page
      fetch(form.action, { method: 'POST', headers: { 'Accept': 'application/json' }, body: new FormData(form), signal: ctl ? ctl.signal : undefined })
        .catch(() => {})
        .finally(() => { clearTimeout(timer); location.href = target; });
    });
  }
}

// "Back to top" button: show it as soon as the reader starts scrolling down
const toTop = document.querySelector('.to-top');
if (toTop) {
  const onScroll = () => toTop.classList.toggle('show', window.scrollY > 150);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  toTop.addEventListener('click', e => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
}

// Announcement tickers: show each one only between its India-time "from" and "until" times, checking every
// half minute, so a page left open swaps messages at the right moment (and old copies of a page tidy themselves up)
{
  const ist = s => Date.parse(s + ':00+05:30');
  const check = () => document.querySelectorAll('.ticker[data-until]').forEach(tk => {
    const n = Date.now(), f = tk.dataset.from;
    if (n >= ist(tk.dataset.until)) tk.remove();
    else tk.hidden = !!(f && n < ist(f));
  });
  check();
  setInterval(check, 30000);
}

// "Play the key moment": start the clip at the marked second
document.querySelectorAll('.clip .seek[data-seek]').forEach(btn => btn.addEventListener('click', () => {
  const a = btn.closest('.clip').querySelector('audio');
  const go = () => { a.currentTime = +btn.dataset.seek; a.play().catch(() => {}); };
  if (a.readyState >= 1) go(); else { a.preload = 'metadata'; a.addEventListener('loadedmetadata', go, { once: true }); a.load(); }
}));

// Private clip counter (counts go to the owner's Cloudflare report at /api/stats; live site only)
// Owner's private "don't count me" switch (29 Nov 2026): opening any page once with ?me=pg2811-quiet stops this
// device being counted in the clip report (?me=pg2811-count switches counting back on). Saved on the device.
const PG_NOCOUNT = (() => {
  try {
    const m = location.search.match(/[?&]me=pg2811-(quiet|count)\b/);
    if (m) {
      if (m[1] === 'quiet') localStorage.setItem('pg-nocount', '1'); else localStorage.removeItem('pg-nocount');
      const box = document.createElement('div');
      box.className = 'nocount-msg';
      box.setAttribute('role', 'status');
      box.innerHTML = (m[1] === 'quiet' ? '&#10004; This device will no longer be counted in your clip report.' : 'This device will be counted again.')
        + ' <button type="button" aria-label="Close">&times;</button>';
      box.querySelector('button').addEventListener('click', () => box.remove());
      document.body.appendChild(box);
      history.replaceState(null, '', location.pathname + location.hash);
    }
    return localStorage.getItem('pg-nocount') === '1';
  } catch (e) { return false; }
})();

if (/^(www\.)?prakashgosavi\.com$/i.test(location.hostname) && !document.querySelector('meta[name="pg-preview"]') && !PG_NOCOUNT) {
  const sent = new Set();
  const hit = (clip, action, once) => {
    const e = clip + '.' + action;
    if (once && sent.has(e)) return;
    sent.add(e);
    try { navigator.sendBeacon('https://api.prakashgosavi.com/api/hit?e=' + e); } catch (err) {}
  };
  document.querySelectorAll('.clip').forEach(card => {
    const audio = card.querySelector('audio');
    if (!audio) return;
    const clip = (audio.getAttribute('src') || '').split('/').pop().replace(/\.[a-z0-9]+$/i, '').toLowerCase();
    if (!/^[a-z0-9-]{1,60}$/.test(clip)) return;
    audio.addEventListener('play', () => hit(clip, 'play', true));
    // how far people actually listened: past half-way, and (almost) to the end; once per visit
    audio.addEventListener('timeupdate', () => {
      const d = audio.duration; if (!d || !isFinite(d)) return;
      if (audio.currentTime >= d * 0.5) hit(clip, 'half', true);
      if (audio.currentTime >= d * 0.9) hit(clip, 'end', true);
    });
    card.querySelectorAll('.seek').forEach(b => b.addEventListener('click', () => hit(clip, 'moment')));
    card.querySelectorAll('.cbtn.watch').forEach(b => b.addEventListener('click', () => { if (b.getAttribute('aria-expanded') === 'true') hit(clip, 'video', true); }));
    card.querySelectorAll('.cbtn.result').forEach(b => b.addEventListener('click', () => hit(clip, 'result')));
  });
}

// Attractive clip player: replaces the browser's plain grey audio bar (the real <audio> stays underneath,
// so counting, "Play the key moment" and one-at-a-time playing all keep working). Without JavaScript the grey bar remains.
{
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const PLAY = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>';
  // Volume control (owner, 29 Nov 2026; reworked the same evening because the first version was barely audible).
  // The browser's own volume stops at 100% and works on a straight-line scale, so 60% -> 100% sounded the same.
  // Now the clips (our own files only) go through the browser's sound mixer: the slider follows a hearing curve
  // (gain = 2 x position squared: 55 = today's 60%, 100 = about twice as loud), with a limiter so loud bits don't
  // crackle. This also works on iPhones, which ignore a page's volume setting. If the mixer is unavailable, the
  // plain volume (up to 100%) is used instead. One setting for all clips, remembered on this device.
  const AC = window.AudioContext || window.webkitAudioContext;
  const CAN_VOL = (() => { try { const t = new Audio(); t.volume = 0.5; return Math.abs(t.volume - 0.5) < 0.01; } catch (e) { return false; } })();
  const SHOW_VOL = !!AC || CAN_VOL;
  const SPK = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path class="pl-waves" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  const toGain = v => 2 * Math.pow(v / 100, 2);
  let vpos = 55;
  try { const v = parseFloat(localStorage.getItem('pg-vol2')); if (v >= 0 && v <= 100) vpos = v; } catch (e) {}
  let muted = false, ctx = null, limiter = null;
  const gains = new Map();
  const applyVol = () => {
    const g = muted ? 0 : toGain(vpos);
    document.querySelectorAll('audio, video').forEach(m => {
      const node = gains.get(m);
      if (node) { m.volume = 1; m.muted = false; node.gain.value = g; }
      else { m.volume = Math.min(1, g); m.muted = muted || g === 0; }
    });
    document.querySelectorAll('.pl-vbar').forEach(b => { b.value = vpos; b.style.setProperty('--p', vpos + '%'); });
    document.querySelectorAll('.pl-vol').forEach(v => v.classList.toggle('muted', muted || vpos === 0));
    document.querySelectorAll('.pl-mute').forEach(b => b.setAttribute('aria-label', muted ? 'Unmute' : 'Mute'));
  };
  // the mixer may only start from a tap or click, so it is set up on the visitor's first tap anywhere
  const unlock = () => {
    if (!AC) return;
    try {
      if (!ctx) {
        ctx = new AC();
        limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20;
        limiter.attack.value = 0.003; limiter.release.value = 0.15;
        limiter.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch (e) { ctx = null; }
  };
  ['click', 'touchend', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, true));
  const wire = a => {
    if (gains.has(a) || !ctx) return;
    if (ctx.state !== 'running') { ctx.resume().then(() => { if (ctx.state === 'running') wire(a); }).catch(() => {}); return; }
    try {
      const src = ctx.createMediaElementSource(a), g = ctx.createGain();
      src.connect(g); g.connect(limiter); gains.set(a, g);
    } catch (e) {}
    applyVol();
  };
  document.querySelectorAll('.clip audio').forEach(a => {
    const name = (a.closest('.clip').querySelector('h3') || {}).textContent || 'clip';
    const p = document.createElement('div');
    p.className = 'player';
    p.innerHTML = `<button type="button" class="pl-btn" aria-label="Play ${name} audio clip">${PLAY}</button>
      <div class="pl-mid"><div class="pl-top"><span class="pl-state">Tap to listen</span><span class="pl-time">0:00 / ${a.dataset.dur ? fmt(+a.dataset.dur) : '--:--'}</span></div>
      <input class="pl-bar" type="range" min="0" max="1000" value="0" step="1" aria-label="Position in ${name} audio clip">
      ${SHOW_VOL ? `<div class="pl-vol"><button type="button" class="pl-mute" aria-label="Mute">${SPK}</button><span class="pl-vlbl">Volume</span><input class="pl-vbar" type="range" min="0" max="100" step="1" aria-label="Volume"></div>` : ''}</div>`;
    a.after(p);
    a.controls = false;
    a.hidden = true;
    const btn = p.querySelector('.pl-btn'), bar = p.querySelector('.pl-bar'), time = p.querySelector('.pl-time'), state = p.querySelector('.pl-state');
    const dur = () => (isFinite(a.duration) && a.duration > 0 ? a.duration : +a.dataset.dur || 0);
    let dragging = false;
    const paint = () => {
      const d = dur(), pos = d ? a.currentTime / d : 0;
      if (!dragging) bar.value = Math.round(pos * 1000);
      bar.style.setProperty('--p', (bar.value / 10) + '%');
      time.textContent = fmt(a.currentTime) + ' / ' + (d ? fmt(d) : '--:--');
    };
    btn.addEventListener('click', () => { a.paused ? a.play().catch(() => {}) : a.pause(); });
    a.addEventListener('play', () => { p.classList.add('on', 'used'); btn.innerHTML = PAUSE; btn.setAttribute('aria-label', 'Pause ' + name + ' audio clip'); state.textContent = 'Playing'; });
    a.addEventListener('pause', () => { p.classList.remove('on'); btn.innerHTML = PLAY; btn.setAttribute('aria-label', 'Play ' + name + ' audio clip'); state.textContent = a.ended ? 'Play again' : 'Paused'; });
    ['timeupdate', 'loadedmetadata', 'seeked'].forEach(ev => a.addEventListener(ev, paint));
    bar.addEventListener('input', () => {
      dragging = true;
      bar.style.setProperty('--p', (bar.value / 10) + '%');
      time.textContent = fmt(bar.value / 1000 * dur()) + ' / ' + fmt(dur());
    });
    bar.addEventListener('change', () => {
      dragging = false;
      const to = bar.value / 1000 * dur();
      const go = () => { a.currentTime = to; a.play().catch(() => {}); };
      if (a.readyState >= 1) go(); else { a.preload = 'metadata'; a.addEventListener('loadedmetadata', go, { once: true }); a.load(); }
    });
    paint();
    const vb = p.querySelector('.pl-vbar');
    if (vb) {
      vb.addEventListener('input', () => { vpos = +vb.value; muted = false; applyVol(); try { localStorage.setItem('pg-vol2', vpos); } catch (e) {} });
      p.querySelector('.pl-mute').addEventListener('click', () => { muted = !muted; if (!muted && vpos === 0) vpos = 55; applyVol(); });
    }
    // only our own clip files go through the mixer (other sites' files would fall silent)
    if (AC && new URL(a.currentSrc || a.src, location.href).origin === location.origin) a.addEventListener('play', () => wire(a));
  });
  if (SHOW_VOL) applyVol();
}

// Offers that close at a set time (data-hide-after, India time): remove the card, close up the gap in the
// price cards, and renumber the options that come after it (data-later-text)
document.querySelectorAll('[data-hide-after]').forEach(el => {
  if (Date.now() < Date.parse(el.dataset.hideAfter + ':00+05:30')) return;
  const grid = el.parentElement;
  el.remove();
  if (grid && grid.classList.contains('plans2')) {
    grid.classList.add('two');
    grid.querySelectorAll('[data-later-text]').forEach(t => { t.textContent = t.dataset.laterText; });
  }
});

// Wording that switches on at a set time (data-show-after, India time; the element starts hidden)
document.querySelectorAll('[data-show-after]').forEach(el => {
  if (Date.now() >= Date.parse(el.dataset.showAfter + ':00+05:30')) el.hidden = false;
});

// Single race day: remove a day's "Buy" button once that race day is over (data-until, India time)
document.querySelectorAll('.day-buy').forEach(box => {
  box.querySelectorAll('.day-opt[data-until]').forEach(opt => {
    if (Date.now() >= Date.parse(opt.dataset.until + ':00+05:30')) opt.remove();
  });
  if (!box.querySelector('.day-opt')) { const c = box.querySelector('.day-closed'); if (c) c.hidden = false; }
});

// Email links on a laptop/desktop: most computers have no email program set up, so a plain
// "mailto" link does nothing or shows a confusing Windows pop-up. Instead show a box with one-click
// buttons that open Gmail / Outlook / Yahoo in the browser with our address already in "To".
// Phones and tablets keep the normal link (it opens their mail app fine).
if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
  let box = null;
  const make = addr => {
    const d = document.createElement('dialog');
    d.className = 'mail-box';
    const enc = encodeURIComponent(addr);
    d.innerHTML = `<p class="label">Write to us</p>
      <h2>${addr}</h2>
      <p>Choose your email. A new message opens with our address already filled in.</p>
      <div class="mb-btns">
        <a class="mb-btn" target="_blank" rel="noopener" href="https://mail.google.com/mail/?view=cm&fs=1&to=${enc}">Open in Gmail</a>
        <a class="mb-btn" target="_blank" rel="noopener" href="https://outlook.live.com/mail/0/deeplink/compose?to=${enc}">Open in Outlook</a>
        <a class="mb-btn" target="_blank" rel="noopener" href="https://compose.mail.yahoo.com/?to=${enc}">Open in Yahoo Mail</a>
        <button type="button" class="mb-btn mb-copy">Copy the address</button>
      </div>
      <p class="mb-more"><a href="#" class="mb-form">Or send us a message using the form on this page</a></p>
      <p class="mb-more"><a href="mailto:${addr}" class="mb-app">Or use the email program on this computer</a></p>
      <button type="button" class="mb-close" aria-label="Close">&#10005;</button>`;
    document.body.append(d);
    const copy = d.querySelector('.mb-copy');
    copy.addEventListener('click', () => {
      const done = () => { copy.textContent = 'Copied! Paste it into your email'; copy.classList.add('done'); };
      if (navigator.clipboard) navigator.clipboard.writeText(addr).then(done, () => prompt('Copy this address:', addr));
      else prompt('Copy this address:', addr);
    });
    d.querySelector('.mb-form').addEventListener('click', e => {
      e.preventDefault();
      d.close();
      const f = document.querySelector('.contact-form');
      if (f) { f.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => (f.querySelector('input:not([type=hidden]):not(.hp)') || f).focus({ preventScroll: true }), 600); }
      else location.href = '/#contact';
    });
    d.querySelector('.mb-app').addEventListener('click', () => d.close());
    d.querySelectorAll('.mb-btn[href]').forEach(a => a.addEventListener('click', () => d.close()));
    d.querySelector('.mb-close').addEventListener('click', () => d.close());
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    return d;
  };
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="mailto:"]');
    if (!a || a.classList.contains('mb-app') || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const addr = decodeURIComponent(a.getAttribute('href').slice(7).split('?')[0]);
    if (box && box.dataset.addr !== addr) { box.remove(); box = null; }
    if (!box) { box = make(addr); box.dataset.addr = addr; }
    const copy = box.querySelector('.mb-copy');
    copy.textContent = 'Copy the address'; copy.classList.remove('done');
    box.showModal();
  });
}

// Opening-day clips page: floating "I have made up my mind" bar (owner, 29 Nov 2026).
// Shows once the clips are on screen, hides when the Subscribe box itself is in view.
// Each button is counted privately (opening-day.yes / opening-day.no), once per visit, on the live site only.
{
  const bar = document.querySelector('.od-float');
  const clips = document.querySelector('.clips.od');
  const cta = document.getElementById('od-subscribe');
  if (bar && clips && cta) {
    const live = /^(www\.)?prakashgosavi\.com$/i.test(location.hostname) && !document.querySelector('meta[name="pg-preview"]') && !PG_NOCOUNT;
    const counted = new Set();
    const count = a => { if (!live || counted.has(a)) return; counted.add(a); try { navigator.sendBeacon('https://api.prakashgosavi.com/api/hit?e=opening-day.' + a); } catch (e) {} };
    let closed = false;
    const update = () => {
      const c = clips.getBoundingClientRect(), s = cta.getBoundingClientRect(), h = innerHeight;
      const show = !closed && c.top < h * 0.8 && s.top > h - 40;
      bar.hidden = !show;
      document.body.classList.toggle('od-bar-on', show);
    };
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    update();
    bar.querySelector('.od-yes').addEventListener('click', () => {
      count('yes');
      cta.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    // the thank-you message stays until the visitor closes it with the X
    bar.querySelector('.od-float-x').addEventListener('click', () => { closed = true; update(); });
    bar.querySelector('.od-no').addEventListener('click', () => {
      count('no');
      bar.querySelector('.od-float-q').hidden = true;
      bar.querySelector('.od-float-btns').hidden = true;
      bar.querySelector('.od-float-thanks').hidden = false;
      bar.querySelector('.od-float-x').hidden = false;
    });
  }
}
