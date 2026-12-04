/* =============================================================================
   Charlotte Square — main.js (vanilla, no dependencies)
   Header state · mobile drawer · reveal-on-scroll · ticker · plan filters
   · contact and tour forms (post to /api/inquiry) · footer year
   ============================================================================= */
(() => {
  'use strict';
  const $  = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- The intro: the C lands in the header -------------------------------
     The head script turns the intro on (the home page, on arriving from
     outside the site and on a reload); the CSS draws it and fades it on its
     own. This only works out how far, and how much smaller, the big C has to
     travel to sit exactly on the header's C, and lets a click, a key or a
     scroll skip straight to the page. If this file were slow or missing, the
     C would simply fade where it is. */
  const intro = document.documentElement.classList.contains('with-intro') && $('.intro');
  if (intro) {
    const mark = $('.intro__mark', intro);
    const target = $('.topbar .brand__mark');
    if (mark && target) {
      const a = mark.getBoundingClientRect();
      const b = target.getBoundingClientRect();
      if (a.width && b.width) {
        mark.style.setProperty('--fly-x', `${(b.left + b.width / 2) - (a.left + a.width / 2)}px`);
        mark.style.setProperty('--fly-y', `${(b.top + b.height / 2) - (a.top + a.height / 2)}px`);
        mark.style.setProperty('--fly-s', String(b.width / a.width));
      }
    }
    const SKIP = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    const done = () => {
      intro.remove();
      SKIP.forEach((t) => removeEventListener(t, skip, true));
    };
    // A key still held from the reload (Ctrl after Ctrl+R repeats on Windows)
    // is not a request to skip; a real key press is.
    const skip = (e) => {
      if (e.type === 'keydown' && (e.repeat || /^(Control|Shift|Alt|Meta|OS|CapsLock|Fn)$/.test(e.key))) return;
      done();
    };
    intro.addEventListener('animationend', (e) => { if (e.animationName === 'intro-done') done(); });
    SKIP.forEach((t) => addEventListener(t, skip, { capture: true, passive: true }));
  }

  /* ---- Missing photo -> show the labelled placeholder --------------------
     This used to be an onerror="" attribute on every <img>. Inline event
     handlers are blocked by the Content Security Policy even when the inline
     <script> hashes are allowed, so it lives here instead.
     Two halves, and both are needed: the listener catches images that fail
     after this file runs, and the sweep catches the ones that already failed
     while the parser was still working, since 'error' does not replay. It is
     registered in the capture phase because 'error' does not bubble. */
  const dropImage = (img) => {
    const fig = img.parentNode;
    if (fig && fig.classList) fig.classList.add('is-empty');
    img.remove();
  };
  document.addEventListener('error', (e) => {
    if (e.target && e.target.tagName === 'IMG') dropImage(e.target);
  }, true);
  $$('img').forEach((img) => {
    if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) dropImage(img);
  });

  /* ---- Header: solid once the page scrolls ------------------------------- */
  const topbar = $('.topbar');
  const onScroll = () => topbar && topbar.classList.toggle('is-scrolled', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---- Mobile drawer ------------------------------------------------------ */
  const drawer  = $('#drawer');
  const toggles = $$('[data-menu-toggle]');
  let lastFocus = null;
  const setMenu = (open) => {
    if (!drawer) return;
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    document.body.classList.toggle('menu-open', open);
    toggles.forEach((b) => b.setAttribute('aria-expanded', String(open)));
    if (open) {
      lastFocus = document.activeElement;
      const first = $('a, button', drawer);
      first && first.focus();
    } else if (lastFocus) {
      lastFocus.focus();
    }
  };
  toggles.forEach((b) => b.addEventListener('click', () => setMenu(!drawer.classList.contains('is-open'))));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer && drawer.classList.contains('is-open')) setMenu(false);
  });
  if (drawer) $$('a', drawer).forEach((a) => a.addEventListener('click', () => setMenu(false)));

  /* ---- Reveal on scroll --------------------------------------------------- */
  const revealEls = $$('.reveal');
  if ('IntersectionObserver' in window && revealEls.length && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-in'));
  }

  /* ---- Ticker -------------------------------------------------------------
     A marquee that cannot be stopped fails WCAG 2.2.2, and :hover is not a
     mechanism — it is unreachable by keyboard and by touch. So the motion is
     opt-in via a real button, and prefers-reduced-motion only decides what that
     button starts as. Someone who wants the movement can still have it; someone
     who asked their OS for stillness gets stillness without losing the content,
     because the stopped ticker becomes a scrollable row. */
  const ICON = {
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    play:  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
  };
  $$('.ticker').forEach((ticker) => {
    const track = $('.ticker__track', ticker);
    if (!track) return;

    // The loop works by translating the track -50%, which only reads as seamless
    // once the items appear twice. Cloned on first play, so a ticker that never
    // runs does not show every name twice in its scrollable row.
    let cloned = false;
    const cloneOnce = () => {
      if (cloned) return;
      Array.from(track.children).forEach((item) => {
        const clone = item.cloneNode(true);
        clone.setAttribute('aria-hidden', 'true');
        track.appendChild(clone);
      });
      cloned = true;
    };

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ticker__toggle';

    const setRunning = (run, remember) => {
      if (run) cloneOnce();
      ticker.classList.toggle('is-running', run);
      btn.innerHTML = run ? ICON.pause : ICON.play;
      btn.setAttribute('aria-pressed', String(run));
      btn.setAttribute('aria-label', run ? 'Stop the scrolling list' : 'Start the scrolling list');
      if (remember) { try { localStorage.setItem('cs-ticker', run ? 'run' : 'stop'); } catch (e) {} }
    };

    let stored = null;
    try { stored = localStorage.getItem('cs-ticker'); } catch (e) {}
    setRunning(stored ? stored === 'run' : !reduceMotion, false);

    btn.addEventListener('click', () => setRunning(!ticker.classList.contains('is-running'), true));
    ticker.appendChild(btn);
  });

  /* ---- Floor plan filters ------------------------------------------------- */
  const chipWrap = $('[data-filter-group]');
  if (chipWrap) {
    const scope = chipWrap.closest('section') || document;
    const empty = $('.plans__empty', scope);
    chipWrap.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      $$('.chip', chipWrap).forEach((c) => {
        const active = c === chip;
        c.classList.toggle('is-active', active);
        c.setAttribute('aria-pressed', String(active));
      });
      const f = chip.dataset.filter;
      let shown = 0;
      // Read at click time: the open units from Rent Manager arrive after load.
      $$('.plan[data-beds]', scope).forEach((p) => {
        const show = f === 'all' || p.dataset.beds === f;
        p.hidden = !show;
        if (show) shown++;
      });
      if (empty) empty.style.display = shown ? 'none' : 'block';
      const units = $('[data-units]', scope);
      if (units && !units.hidden) {
        let open = 0;
        $$('.unit[data-beds]', units).forEach((u) => {
          const show = f === 'all' || u.dataset.beds === f;
          u.hidden = !show;
          if (show) open++;
        });
        const none = $('.units__none', units);
        if (none) none.hidden = open > 0;
      }
    });
  }

  /* ---- Target move-in: the next six months, from today ------------------------
     The page ships with the two answers that need no date. The months go in
     between them here, so they always start next month, whenever the page was
     built. Values match what the old month input sent: "2026-10". */
  $$('[data-movein]').forEach((set) => {
    const later = $('input[value="later"]', set);
    const slot = later && later.closest('.movein__opt');
    if (!slot) return;
    const month = new Intl.DateTimeFormat('en-US', { month: 'long' });
    const now = new Date();
    for (let i = 1; i <= 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const opt = document.createElement('label');
      opt.className = 'movein__opt';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'move_in';
      input.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const face = document.createElement('span');
      const m = document.createElement('span');
      m.className = 'movein__m';
      m.textContent = month.format(d);
      const y = document.createElement('span');
      y.className = 'movein__y';
      y.textContent = String(d.getFullYear());
      face.append(m, y);
      opt.append(input, face);
      slot.before(opt);
    }
  });

  /* ---- Contact form ------------------------------------------------------- */
  const form = $('form[data-contact]');
  if (form) {
    const phone = form.dataset.phone || '';
    const status = $('.form__status', form);

    // The form token (functions/_lib/spam.js): fetched as the page loads and sent with the
    // enquiry, so the server knows this page was open, and for more than three seconds.
    // Refused for want of one, the post gets a new token here and goes again by itself.
    let formToken = '';
    let tokenAt = 0;
    const getToken = () => fetch('/api/form-token', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then((r) => r.json()).then((d) => { formToken = d.token || ''; tokenAt = Date.now(); }).catch(() => {});
    getToken();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - tokenAt > 6 * 3600e3) getToken(); });
    const pause = (ms) => new Promise((done) => setTimeout(done, ms));

    // Prefill from the query string, e.g. contact/?plan=2&interest=tour. Only
    // into a select, and only a value it offers: on the tour page interest is a
    // hidden field that the page itself sets.
    const prefill = (q) => {
      ['plan', 'interest'].forEach((name) => {
        const el = form.elements[name];
        const v = q.get(name);
        if (el && v && el.options && Array.from(el.options).some((o) => o.value === v)) el.value = v;
      });
    };
    prefill(new URLSearchParams(location.search));
    document.addEventListener('cs:prefill', (e) => prefill(e.detail));

    // The number as a link, so "call" is one tap on a phone.
    const phoneLink = () => {
      const a = document.createElement('a');
      a.href = 'tel:+1' + phone.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
      a.textContent = phone;
      return a;
    };
    const ICON = {
      ok: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
      err: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 6.5v7"/><path d="M12 17.5h.01"/></svg>',
    };
    // A heading and a line under it; `text` is strings and the phone link.
    const showStatus = (ok, title, ...text) => {
      if (!status) return;
      const icon = document.createElement('span');
      icon.className = 'form__status-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = ok ? ICON.ok : ICON.err;
      const head = document.createElement('p');
      head.className = 'form__status-title';
      head.textContent = title;
      const body = document.createElement('p');
      body.className = 'form__status-text';
      body.append(...text);
      status.replaceChildren(icon, head, body);
      status.className = 'form__status ' + (ok ? 'is-ok' : 'is-err');
      status.setAttribute('tabindex', '-1');
      status.focus();
    };
    const validate = () => {
      let valid = true;
      $$('.field', form).forEach((f) => {
        const input = $('input, select, textarea', f);
        if (!input) return;
        const ok = input.checkValidity();
        f.classList.toggle('is-invalid', !ok);
        if (!ok) valid = false;
      });
      return valid;
    };
    form.addEventListener('input', (e) => {
      const f = e.target.closest('.field');
      if (f && f.classList.contains('is-invalid') && e.target.checkValidity()) f.classList.remove('is-invalid');
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (form.elements['website'] && form.elements['website'].value) return; // honeypot
      if (!validate()) {
        const first = $('.field.is-invalid input, .field.is-invalid select, .field.is-invalid textarea', form);
        first && first.focus();
        return;
      }
      const btn = $('button[type="submit"]', form);
      const label = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = 'Sending…';

      const data = new FormData(form);
      data.delete('website');
      const endpoint = (form.dataset.endpoint || '').trim();
      // For the thank-you line, before the form is cleared.
      const first = String(data.get('first_name') || '').trim().split(/\s+/)[0].slice(0, 40);
      const thanks = first ? `Thanks, ${first}.` : 'Thank you.';
      const tour = data.get('form') === 'tour';

      // The old open-your-email-app fallback is gone on purpose: it needed the
      // leasing address in the page source, and /api/inquiry now stores every
      // enquiry server-side and notifies from there.
      try {
        if (endpoint) {
          const post = () => { data.set('token', formToken); return fetch(endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } }); };
          let res = await post();
          if (res.status === 400 || res.status === 425) {
            const out = await res.clone().json().catch(() => ({}));
            if (out.retry === 'token') {      // no token yet, an old one, or sent within seconds
              if (out.reason !== 'fast') await getToken();
              await pause(3200);
              res = await post();
            }
          }
          if (res.status === 429) {
            showStatus(false, 'We’ve had a few messages from you already.', 'To add anything, call ', phoneLink(), ' and we’ll take it from there.');
            return;
          }
          if (!res.ok) throw new Error('Request failed: ' + res.status);
          form.reset();
          showStatus(true,
            tour ? `${thanks} We’ve got your tour request.` : `${thanks} We’ve got your message.`,
            tour ? 'We’ll be in touch within one business day to set a time. If it can’t wait, call ' : 'We’ll reply within one business day. If it can’t wait, call ',
            phoneLink(), '.');
        } else {
          // Nowhere to deliver to: say so plainly and hand over the phone number.
          showStatus(false, 'We can’t take messages on the site just yet.', 'Please call ', phoneLink(), ' and we’ll take your details.');
        }
      } catch (err) {
        showStatus(false, 'Your message didn’t go through.', 'Please try again, or call ', phoneLink(), ' and we’ll take your details.');
      } finally {
        btn.disabled = false;
        btn.innerHTML = label;
      }
    });
  }

  /* ---- Footer year -------------------------------------------------------- */
  $$('[data-year]').forEach((el) => { el.textContent = String(new Date().getFullYear()); });
})();

/* =============================================================================
   Hero gallery + lightbox (appended module)
   ============================================================================= */
(() => {
  'use strict';
  const $  = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- Hero slideshow ------------------------------------------------------ */
  $$('.hero[data-gallery]').forEach((hero) => {
    const slides = $$('.hero__slide', hero);
    if (slides.length < 2) return;
    const segs = $$('.hero__seg', hero);
    const cap = $('[data-hero-caption]', hero);
    const count = $('[data-hero-count]', hero);
    const media = $('.hero__media', hero);
    const ms = parseInt(hero.dataset.interval || '6500', 10);
    hero.style.setProperty('--slide-ms', ms + 'ms');
    let i = Math.max(0, slides.findIndex((s) => s.classList.contains('is-active')));
    let timer = null;
    let paused = false;

    const restart = () => {
      clearTimeout(timer);
      if (reduceMotion || paused || document.hidden) return;
      timer = setTimeout(() => show(i + 1), ms);
    };
    const show = (n) => {
      i = (n + slides.length) % slides.length;
      slides.forEach((s, k) => s.classList.toggle('is-active', k === i));
      segs.forEach((g, k) => {
        g.classList.toggle('is-done', k < i);
        g.classList.remove('is-active');
        if (k === i) { void g.offsetWidth; g.classList.add('is-active'); }
        g.setAttribute('aria-current', k === i ? 'true' : 'false');
      });
      if (cap) cap.textContent = slides[i].dataset.caption || '';
      if (count) count.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(slides.length).padStart(2, '0');
      const next = slides[(i + 1) % slides.length].querySelector('img');
      if (next && next.loading === 'lazy') next.loading = 'eager';
      restart();
    };
    const pause = () => { paused = true; hero.classList.add('is-paused'); clearTimeout(timer); };
    const resume = () => { paused = false; hero.classList.remove('is-paused'); restart(); };

    const prev = $('.hero__btn--prev', hero), nextBtn = $('.hero__btn--next', hero);
    prev && prev.addEventListener('click', () => show(i - 1));
    nextBtn && nextBtn.addEventListener('click', () => show(i + 1));
    segs.forEach((g, k) => g.addEventListener('click', () => show(k)));
    const bar = $('.hero__bar', hero);
    if (bar) { bar.addEventListener('mouseenter', pause); bar.addEventListener('mouseleave', resume); }
    hero.addEventListener('focusin', pause);
    hero.addEventListener('focusout', (e) => { if (!hero.contains(e.relatedTarget)) resume(); });
    hero.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); show(i + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(i - 1); }
    });
    let x0 = null;
    if (media) {
      media.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
      media.addEventListener('pointerup', (e) => {
        if (x0 !== null && Math.abs(e.clientX - x0) > 40) show(i + (e.clientX < x0 ? 1 : -1));
        x0 = null;
      });
    }
    document.addEventListener('visibilitychange', () => (document.hidden ? clearTimeout(timer) : restart()));
    show(i);
  });

  /* ---- Lightbox for [data-lightbox] items ---------------------------------- */
  const items = $$('[data-lightbox]');
  if (!items.length) return;
  const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const dlg = document.createElement('dialog');
  dlg.className = 'lightbox';
  dlg.setAttribute('aria-label', 'Photo viewer');
  dlg.innerHTML = `
    <button type="button" class="lightbox__close" aria-label="Close">${icon('M6 6l12 12M18 6L6 18')}</button>
    <div class="lightbox__stage">
      <img class="lightbox__img" alt="">
      <div class="lightbox__meta"><b class="lightbox__caption"></b><span class="lightbox__count"></span></div>
      <button type="button" class="lightbox__btn lightbox__btn--prev" aria-label="Previous photo">${icon('M15 5l-7 7 7 7')}</button>
      <button type="button" class="lightbox__btn lightbox__btn--next" aria-label="Next photo">${icon('M9 5l7 7-7 7')}</button>
    </div>`;
  document.body.appendChild(dlg);
  const img = $('.lightbox__img', dlg), capEl = $('.lightbox__caption', dlg), cnt = $('.lightbox__count', dlg);
  let idx = 0;
  const openAt = (n, dx = 0) => {
    idx = (n + items.length) % items.length;
    const it = items[idx];
    const src = it.dataset.full || it.getAttribute('href') || (it.querySelector('img') || {}).src || '';
    img.style.setProperty('--lb-dx', dx + 'px');
    img.style.animation = 'none'; void img.offsetWidth; img.style.animation = '';
    img.src = src; img.alt = it.dataset.caption || '';
    capEl.textContent = it.dataset.caption || '';
    cnt.textContent = (idx + 1) + ' / ' + items.length;
    if (!dlg.open) { dlg.showModal(); document.body.classList.add('lightbox-open'); }
  };
  items.forEach((it, k) => it.addEventListener('click', (e) => { e.preventDefault(); openAt(k); }));
  $('.lightbox__btn--prev', dlg).addEventListener('click', () => openAt(idx - 1, -28));
  $('.lightbox__btn--next', dlg).addEventListener('click', () => openAt(idx + 1, 28));
  $('.lightbox__close', dlg).addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => document.body.classList.remove('lightbox-open'));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') openAt(idx + 1, 28);
    if (e.key === 'ArrowLeft') openAt(idx - 1, -28);
  });
  let lx = null;
  img.addEventListener('pointerdown', (e) => { lx = e.clientX; });
  img.addEventListener('pointerup', (e) => { if (lx !== null && Math.abs(e.clientX - lx) > 40) openAt(idx + (e.clientX < lx ? 1 : -1), e.clientX < lx ? 28 : -28); lx = null; });
})();

/* =============================================================================
   Open units, from Rent Manager through /api/units. Where a page has a place
   for them (the residences, availability and home-type pages) they are listed
   lowest rent first with an Apply link, and the plan cards on any page swap
   "Pricing on request" for the lowest current rent. The availability page adds
   filters (bedrooms, furnished or not) and a price sort. With no list, or no
   script, the pages read as before.
   ============================================================================= */
(() => {
  'use strict';
  const host = document.querySelector('[data-units]');
  const cards = Array.from(document.querySelectorAll('.plan[data-beds]'));
  if (!host && !cards.length) return;

  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const when = (a) => {
    if (a === 'now') return 'Available now';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(a || '');
    return m ? `Available ${MON[Number(m[2]) - 1]} ${Number(m[3])}` : 'Opening soon';
  };
  const label = (u) => (/^\d/.test(u.unit) ? `Unit ${u.unit}` : String(u.unit));
  const facts = (u) => [
    u.beds != null ? `${u.beds} bed${u.den ? ' + den' : ''}` : null,
    u.baths != null ? `${u.baths} bath` : null,
    u.sqft ? `${Math.round(u.sqft).toLocaleString('en-US')} sq ft` : null,
  ].filter(Boolean).join(' · ');
  const node = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  // The Worker usually writes the list and the prices into the page itself
  // (functions/_lib/units-html.js); then there is only the filters to wire up.
  if (document.documentElement.hasAttribute('data-units-rendered')) {
    const box = host && host.querySelector('[data-units-list]');
    if (box && box.children.length) tools(box);
    return;
  }

  fetch('/api/units', { headers: { Accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      const units = d && Array.isArray(d.units) ? d.units : [];
      if (!units.length) return;
      // Lowest rent first; a home without a rent goes last; ties by unit number.
      units.sort((a, b) => (!(a.rent > 0) - !(b.rent > 0)) || (a.rent - b.rent)
        || String(a.unit).localeCompare(String(b.unit), 'en', { numeric: true }));

      // Plan cards: the lowest current rent for that many bedrooms, and how many.
      cards.forEach((card) => {
        const mine = units.filter((u) => String(u.beds) === card.dataset.beds);
        const price = card.querySelector('.plan__price');
        if (!mine.length || !price || !price.firstChild) return;
        const rents = mine.map((u) => u.rent).filter((r) => r > 0);
        if (rents.length) price.firstChild.textContent = `From ${money(Math.min(...rents))}`;
        const small = price.querySelector('small');
        if (small) small.textContent = `${mine.length} open now or soon`;
      });

      if (!host) return;
      const want = host.dataset.unitsBeds;
      const list = want && want !== 'all' ? units.filter((u) => String(u.beds) === want) : units;
      if (!list.length) return;
      const box = host.querySelector('[data-units-list]');
      list.forEach((u, i) => {
        const row = node('article', 'unit');
        if (u.beds != null) row.dataset.beds = String(u.beds);
        row.dataset.furnished = u.furnished ? 'yes' : 'no';
        if (u.rent > 0) row.dataset.rent = String(u.rent);
        if (u.sqft > 0) row.dataset.sqft = String(Math.round(u.sqft));
        row.dataset.order = String(i);
        const head = node('div', 'unit__head');
        const name = node('h3', 'unit__name', label(u));
        if (u.holiday) name.append(' ', node('span', 'unit__tag unit__tag--special', 'Holiday pricing'));
        if (u.special) name.append(' ', node('span', 'unit__tag unit__tag--special', 'Special'));
        if (u.ami) name.append(' ', node('span', 'unit__tag', 'Income-restricted'));
        if (u.furnished) name.append(' ', node('span', 'unit__tag', 'Furnished'));
        head.append(name, node('p', 'unit__meta', facts(u)));
        const rent = node('p', 'unit__rent', u.rent ? money(u.rent) : 'Rent on request');
        if (u.rent) rent.append(node('span', null, ' a month'));
        const avail = node('p', 'unit__when' + (u.available === 'now' ? ' is-now' : ''), when(u.available));
        row.append(head, rent, avail);
        if (/^https:\/\//.test(u.apply || '')) {
          const apply = node('a', 'btn btn--sm btn--primary unit__apply', 'Apply');
          apply.href = u.apply;
          apply.rel = 'noopener';
          apply.setAttribute('aria-label', `Apply for ${label(u).toLowerCase()}`);
          row.append(apply);
        }
        box.append(row);
      });
      // Holiday pricing: the end date, and the AMI homes' income limits, above the list
      // (the same words as functions/_lib/units-html.js).
      const hol = list.find((u) => u.holiday);
      if (hol) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(hol.holiday);
        const end = m ? `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(m[2]) - 1]} ${Number(m[3])}` : 'December 31';
        const ami = list.filter((u) => u.ami).map((u) => `Unit ${u.unit}`);
        const note = node('p', 'units__holiday');
        note.append(node('strong', null, 'Holiday pricing'), `, good through ${end} while available.`
          + ` Plus $500 off your first month and a $100 Visa gift card on new leases signed by ${end}.`
          + (ami.length ? ` ${ami.join(' and ')} ${ami.length > 1 ? 'are' : 'is an'} income-restricted (AMI) home${ami.length > 1 ? 's' : ''}: household income limits apply.` : ''));
        box.before(note);
      }
      host.hidden = false;
      // The availability page: swap its "nothing listed" note for the list.
      document.querySelectorAll('[data-units-empty]').forEach((n) => { n.hidden = true; });
      tools(box);
    })
    .catch(() => { /* the page already says "Ask about availability" */ });

  // The availability page's filters and sort. The filters combine; the
  // furnished one shows only when a furnished home is on the list.
  function tools(box) {
    const bar = host.querySelector('[data-units-tools]');
    if (!bar) return;
    bar.hidden = false;   // shown only once it works
    const rows = Array.from(box.querySelectorAll('.unit'));
    const want = { beds: 'all', furnished: 'all' };
    const sort = bar.querySelector('[data-units-sort]');
    const none = host.querySelector('.units__none');
    const furnished = bar.querySelector('[data-units-filter="furnished"]');
    if (furnished) furnished.hidden = !rows.some((r) => r.dataset.furnished === 'yes');
    // Sort by rent or by size; a home without that number goes last either way.
    const value = (r, key) => Number(key === 'size' ? r.dataset.sqft : r.dataset.rent) || 0;

    const update = () => {
      const [key, way] = (sort && sort.value ? sort.value : 'price-asc').split('-');
      const dir = way === 'desc' ? -1 : 1;
      rows.sort((a, b) => (!value(a, key) - !value(b, key)) || dir * (value(a, key) - value(b, key))
        || a.dataset.order - b.dataset.order)
        .forEach((r) => box.append(r));
      let shown = 0;
      rows.forEach((r) => {
        const show = Object.keys(want).every((k) => want[k] === 'all' || r.dataset[k] === want[k]);
        r.hidden = !show;
        if (show) shown++;
      });
      if (none) none.hidden = shown > 0;
    };

    bar.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      const group = chip && chip.closest('[data-units-filter]');
      if (!group) return;
      group.querySelectorAll('.chip').forEach((c) => {
        c.classList.toggle('is-active', c === chip);
        c.setAttribute('aria-pressed', String(c === chip));
      });
      want[group.dataset.unitsFilter] = chip.dataset.value;
      update();
    });
    if (sort) sort.addEventListener('change', update);
    update();   // a browser may have restored the sort from the last visit
  }
})();

/* =============================================================================
   The leasing special: half off the first month on leases signed by its last
   day, and unit 212 at a special rent (not combined). A dialog once a visit, a
   little after the page (and the intro) has settled; the header's "½ off"
   brings it back. It counts down by Rochester's date and is gone the day after,
   with nothing to remove; 212 is offered only while /api/units lists it, which
   stops on the same day (SPECIALS_UNTIL in functions/_lib/rentmanager.js).
   ============================================================================= */
(() => {
  'use strict';
  const DEAL = { until: '2026-11-15', unit: '212', who: 'Tatum', phone: '(585) 748-5588', tel: '+15857485588' };
  if (typeof HTMLDialogElement !== 'function') return;
  if (/^\/(privacy|terms)\//.test(location.pathname)) return;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  if (today > DEAL.until) return;
  const $ = (s, r = document) => r.querySelector(s);
  const last = new Date(`${DEAL.until}T12:00:00`);
  const day = last.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const days = Math.round((Date.parse(DEAL.until) - Date.parse(today)) / 864e5);
  const left = days === 0 ? 'Last day: ends tonight' : days === 1 ? 'Ends tomorrow' : `${days} days left`;
  const track = (kind) => { if (window.cstrack) window.cstrack(kind); };
  const arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  const dlg = document.createElement('dialog');
  dlg.className = 'deal';
  dlg.setAttribute('aria-labelledby', 'deal-title');
  dlg.innerHTML = `<div class="deal__box">
    <button type="button" class="deal__close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <p class="eyebrow">Limited time · Charlotte Square</p>
    <h2 class="deal__title" id="deal-title">Half off your first month.</h2>
    <p class="deal__lead">Sign a lease by <b>${day}</b> and your first month’s rent is half off.</p>
    <p class="deal__clock"><span>${left}</span></p>
    <div class="deal__special" hidden></div>
    <div class="deal__actions">
      <a class="btn btn--primary" href="/contact/?interest=tour">Schedule a tour ${arrow}</a>
      <a class="btn btn--ghost" href="tel:${DEAL.tel}">Call ${DEAL.who} ${DEAL.phone}</a>
    </div>
    <p class="deal__small">Half off the first month’s rent on leases signed by ${day}, ${last.getFullYear()}. Unit ${DEAL.unit}’s special rent while available; not combined with half off. Equal Housing Opportunity.</p>
  </div>`;
  document.body.appendChild(dlg);

  // 212, while it is still open: its size and rent from the site's own list.
  fetch('/api/units', { headers: { Accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const u = data && (data.units || []).find((x) => String(x.unit) === DEAL.unit && x.special);
      if (!u) return;
      const box = $('.deal__special', dlg);
      const head = document.createElement('p');
      head.className = 'deal__special-head';
      head.textContent = `Or take unit ${DEAL.unit} at a special rent`;
      const a = document.createElement('a');
      a.className = 'deal__home';
      a.href = '/availability/';
      const where = document.createElement('span');
      const b = document.createElement('b');
      b.textContent = `Unit ${u.unit}`;
      const bits = [u.beds ? `${u.beds} bed` : 'Studio', u.baths ? `${u.baths} bath` : '', u.sqft ? `${Number(u.sqft).toLocaleString('en-US')} sq ft` : ''].filter(Boolean);
      where.append(b, ` ${bits.join(' · ')}`);
      const rent = document.createElement('span');
      rent.className = 'deal__rent';
      rent.textContent = `$${Number(u.rent).toLocaleString('en-US')}`;
      const mo = document.createElement('small');
      mo.textContent = '/mo';
      rent.append(mo);
      a.append(where, rent);
      a.insertAdjacentHTML('beforeend', arrow);
      box.append(head, a);
      box.hidden = false;
    })
    .catch(() => { /* the dialog reads as it is */ });

  // The header's way back to it, on every size of screen.
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'deal-chip';
  chip.setAttribute('aria-controls', 'deal');
  chip.setAttribute('aria-label', 'Half off your first month: see the deal');
  chip.innerHTML = '<b>½ off</b><span> first month</span>';
  const inner = $('.topbar__inner');
  if (inner) inner.insertBefore(chip, $('.topbar__actions', inner) || $('.menu-btn', inner));
  dlg.id = 'deal';

  const open = () => { if (dlg.open) return; dlg.showModal(); track('deal_open'); };
  const KEY = 'cs-deal';
  dlg.addEventListener('close', () => { try { sessionStorage.setItem(KEY, '1'); } catch (e) { /* fine */ } });
  $('.deal__close', dlg).addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();                       // the backdrop
    else if (e.target.closest('a')) { track('deal_click'); dlg.close(); }
  });
  chip.addEventListener('click', open);

  let seen = true;
  try { seen = sessionStorage.getItem(KEY) === '1'; } catch (e) { /* no storage: never nag; the header's button stays */ }
  if (seen) return;
  const later = () => setTimeout(() => {
    if (!$('.intro') && !document.body.classList.contains('menu-open') && !$('dialog[open]')) open();
    else later();
  }, 2500);
  if (document.prerendering) document.addEventListener('prerenderingchange', later, { once: true });
  else later();
})();
