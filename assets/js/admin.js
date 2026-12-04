/* =============================================================================
   Charlotte Square — analytics dashboard.

   No charting library: two chart shapes drawn as SVG, which keeps the page
   inside script-src 'self' with nothing to pin or update.

   Traffic and enquiries are two separate charts rather than one chart with two
   y-axes. Pageviews run in the hundreds and enquiries in single digits, and any
   shared scale would either flatten the enquiries to nothing or exaggerate them
   into a lie. They share an x-range instead.
   ============================================================================= */
(() => {
  'use strict';

  const $ = (s, c = document) => c.querySelector(s);
  const el = (tag, attrs = {}) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const num = (n) => Number(n || 0).toLocaleString();
  const shortDay = (d) => {
    const [, m, day] = d.split('-');
    return `${Number(day)} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(m) - 1]}`;
  };

  const statusEl = $('#status');
  const tilesEl = $('#tiles');
  const panelsEl = $('#panels');
  let current = null;
  let days = 30;

  // Tracking links always point at the real site, whichever address the
  // dashboard happens to be open on.
  const SITE = 'https://www.charlottesquareroc.com';

  /** A rate from counts, or a dash when it would mislead: no visitors, or more
   *  enquiries than visitors (people who block analytics still send forms). */
  const pct = (part, whole) => (!whole || part > whole ? '—' : `${Math.round((part / whole) * 1000) / 10}%`);

  /* ---- Load ---------------------------------------------------------------- */
  async function load() {
    statusEl.hidden = false;
    statusEl.textContent = 'Loading…';
    try {
      const res = await fetch(`/api/stats?days=${days}`, { headers: { Accept: 'application/json' } });
      if (res.status === 401) { location.reload(); return; }   // session expired -> sign-in gate
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      current = await res.json();
      statusEl.hidden = true;
      tilesEl.hidden = false;
      panelsEl.hidden = false;
      render();
      loadInsight();
    } catch (err) {
      statusEl.hidden = false;
      statusEl.textContent = `Could not load the numbers — ${err.message}. Reload to try again.`;
    }
  }

  /* ---- Tiles --------------------------------------------------------------- */
  function renderTiles(t) {
    const tiles = [
      { k: 'Pageviews', v: num(t.pageviews) },
      { k: 'Visitors', v: num(t.visits), n: 'counted once per day' },
      { k: 'Enquiries', v: num(t.leads), cls: 'tile--lead' },
      { k: 'Enquiry rate', v: `${t.lead_rate}%`, n: 'per 100 pageviews' },
      { k: 'Phone taps', v: num(t.phone_clicks) },
      { k: 'Portal visits', v: num(t.portal_clicks) },
    ];
    tilesEl.replaceChildren(...tiles.map((d) => {
      const div = document.createElement('div');
      div.className = 'tile' + (d.cls ? ' ' + d.cls : '');
      const k = document.createElement('div'); k.className = 'tile__k'; k.textContent = d.k;
      const v = document.createElement('div'); v.className = 'tile__v'; v.textContent = d.v;
      div.append(k, v);
      if (d.n) { const n = document.createElement('div'); n.className = 'tile__n'; n.textContent = d.n; div.append(n); }
      return div;
    }));
  }

  /* ---- Shared chart frame -------------------------------------------------- */
  const PAD = { l: 42, r: 46, t: 14, b: 22 };

  function frame(host, height) {
    const width = Math.max(host.clientWidth || 640, 280);
    const svg = el('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'img' });
    return { svg, width, height, iw: width - PAD.l - PAD.r, ih: height - PAD.t - PAD.b };
  }

  // Grid lines and y labels. Recessive on purpose — the marks are the subject.
  function yAxis(f, max, ticks = 4) {
    for (let i = 0; i <= ticks; i++) {
      const v = Math.round((max / ticks) * i);
      const y = PAD.t + f.ih - (max ? (v / max) * f.ih : 0);
      f.svg.append(el('line', { class: 'grid-line', x1: PAD.l, x2: PAD.l + f.iw, y1: y, y2: y }));
      const label = el('text', { class: 'axis-text', x: PAD.l - 8, y: y + 3, 'text-anchor': 'end' });
      label.textContent = v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : v;
      f.svg.append(label);
    }
  }

  function xLabels(f, rows) {
    if (!rows.length) return;
    const step = Math.max(1, Math.ceil(rows.length / 6));
    rows.forEach((r, i) => {
      if (i % step && i !== rows.length - 1) return;
      const x = PAD.l + (rows.length === 1 ? f.iw / 2 : (i / (rows.length - 1)) * f.iw);
      const t = el('text', { class: 'axis-text', x, y: f.height - 6, 'text-anchor': 'middle' });
      t.textContent = shortDay(r.day);
      f.svg.append(t);
    });
  }

  /* ---- Tooltip ------------------------------------------------------------- */
  function tooltip(host) {
    const tip = document.createElement('div');
    tip.className = 'tip';
    tip.hidden = true;
    host.append(tip);
    return {
      show(x, y, day, rows) {
        tip.replaceChildren();
        const d = document.createElement('div'); d.className = 'day'; d.textContent = shortDay(day);
        tip.append(d);
        for (const r of rows) {
          const line = document.createElement('div'); line.className = 'row';
          if (r.sw) { const i = document.createElement('i'); i.className = r.sw; line.append(i); }
          const b = document.createElement('b'); b.textContent = num(r.value);
          line.append(b, document.createTextNode(' ' + r.label));
          tip.append(line);
        }
        tip.style.left = x + 'px';
        tip.style.top = y + 'px';
        tip.hidden = false;
      },
      hide() { tip.hidden = true; },
    };
  }

  /* ---- Traffic: two lines on one scale ------------------------------------- */
  function renderTraffic(rows) {
    const host = $('#chart-traffic');
    host.replaceChildren();
    if (!rows.length) { host.innerHTML = '<p class="empty">Nothing recorded yet.</p>'; return; }

    const f = frame(host, 210);
    const max = Math.max(4, ...rows.map((r) => Math.max(r.pageviews || 0, r.visits || 0)));
    yAxis(f, max);
    xLabels(f, rows);

    const xAt = (i) => PAD.l + (rows.length === 1 ? f.iw / 2 : (i / (rows.length - 1)) * f.iw);
    const yAt = (v) => PAD.t + f.ih - (v / max) * f.ih;

    const series = [
      { key: 'pageviews', colour: 'var(--s1)', sw: 'sw1', label: 'pageviews' },
      { key: 'visits', colour: 'var(--s2)', sw: 'sw2', label: 'visitors' },
    ];

    for (const s of series) {
      const d = rows.map((r, i) => `${i ? 'L' : 'M'}${xAt(i)} ${yAt(r[s.key] || 0)}`).join(' ');
      f.svg.append(el('path', { class: 'series-line', d, stroke: s.colour }));

      // Direct label on the final point, so identity never rests on colour alone.
      const last = rows.length - 1;
      f.svg.append(el('circle', { class: 'series-dot', cx: xAt(last), cy: yAt(rows[last][s.key] || 0), fill: s.colour }));
      const t = el('text', { class: 'end-label', x: xAt(last) + 9, y: yAt(rows[last][s.key] || 0) + 4 });
      t.setAttribute('fill', 'currentColor');   // text tokens, not the series colour
      t.textContent = num(rows[last][s.key]);
      f.svg.append(t);
    }

    const cross = el('line', { class: 'crosshair', y1: PAD.t, y2: PAD.t + f.ih, x1: 0, x2: 0, opacity: 0 });
    f.svg.append(cross);
    host.append(f.svg);
    const tip = tooltip(host);

    const hit = el('rect', { class: 'hit', x: PAD.l, y: PAD.t, width: f.iw, height: f.ih });
    f.svg.append(hit);

    const at = (evt) => {
      const box = f.svg.getBoundingClientRect();
      const rel = ((evt.clientX - box.left) / box.width) * f.width;
      const i = Math.max(0, Math.min(rows.length - 1,
        Math.round(((rel - PAD.l) / f.iw) * (rows.length - 1))));
      cross.setAttribute('x1', xAt(i)); cross.setAttribute('x2', xAt(i)); cross.setAttribute('opacity', 1);
      tip.show(xAt(i) * (box.width / f.width), yAt(max) * (box.height / f.height) + 4, rows[i].day,
        series.map((s) => ({ sw: s.sw, label: s.label, value: rows[i][s.key] || 0 })));
    };
    hit.addEventListener('pointermove', at);
    hit.addEventListener('pointerdown', at);
    hit.addEventListener('pointerleave', () => { cross.setAttribute('opacity', 0); tip.hide(); });
  }

  /* ---- Enquiries: bars on their own scale ---------------------------------- */
  function renderLeads(rows) {
    const host = $('#chart-leads');
    host.replaceChildren();
    const total = rows.reduce((a, r) => a + (r.leads || 0), 0);
    $('#lead-note').textContent = total
      ? `${num(total)} in this period`
      : 'none in this period';
    if (!rows.length) { host.innerHTML = '<p class="empty">Nothing recorded yet.</p>'; return; }

    const f = frame(host, 150);
    const max = Math.max(2, ...rows.map((r) => r.leads || 0));
    yAxis(f, max, 2);
    xLabels(f, rows);

    // 2px of surface between neighbours, and a floor so a zero day still has a
    // target to hover.
    const slot = f.iw / rows.length;
    const w = Math.max(3, slot - 2);
    const tip = tooltip(host);
    host.append(f.svg);

    rows.forEach((r, i) => {
      const v = r.leads || 0;
      const h = (v / max) * f.ih;
      const x = PAD.l + i * slot + (slot - w) / 2;
      if (v > 0) {
        f.svg.append(el('rect', {
          class: 'bar', x, y: PAD.t + f.ih - h, width: w, height: h, fill: 'var(--s1)',
        }));
      }
      const hit = el('rect', { class: 'hit', x, y: PAD.t, width: w, height: f.ih });
      f.svg.append(hit);
      const show = () => {
        const box = f.svg.getBoundingClientRect();
        tip.show((x + w / 2) * (box.width / f.width),
                 (PAD.t + f.ih - h) * (box.height / f.height),
                 r.day, [{ label: v === 1 ? 'enquiry' : 'enquiries', value: v }]);
      };
      hit.addEventListener('pointerenter', show);
      hit.addEventListener('pointerdown', show);
      hit.addEventListener('pointerleave', tip.hide);
    });
  }

  /* ---- Tables -------------------------------------------------------------- */
  /* rows are {k: label, v: value} — one shape for every table on the page. */
  function table(hostSel, rows, cols) {
    const host = $(hostSel);
    host.replaceChildren();
    if (!rows || !rows.length) {
      const p = document.createElement('p'); p.className = 'empty'; p.textContent = 'Nothing yet.';
      host.append(p); return;
    }
    const max = Math.max(...rows.map((r) => r.v || 0)) || 1;
    const t = document.createElement('table'); t.className = 'tbl';
    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    cols.forEach((c) => { const th = document.createElement('th'); th.textContent = c; hr.append(th); });
    thead.append(hr);
    const tb = document.createElement('tbody');
    rows.forEach((r) => {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      td1.className = 'meter';
      // CSSOM, not a style attribute — the CSP allows this and forbids that.
      td1.style.setProperty('--w', `${Math.round(((r.v || 0) / max) * 100)}%`);
      const span = document.createElement('span');
      span.className = 'name';
      const label = String(r.k ?? '—');
      span.textContent = label;
      span.title = label;
      td1.append(span);
      const td2 = document.createElement('td');
      td2.textContent = num(r.v);
      tr.append(td1, td2);
      tb.append(tr);
    });
    t.append(thead, tb);
    host.append(t);
  }

  /* Several number columns. rows are {k: label, w: 0..1 bar width, cells: []}. */
  function tableN(hostSel, cols, rows, empty = 'Nothing yet.') {
    const host = $(hostSel);
    host.replaceChildren();
    if (!rows.length) {
      const p = document.createElement('p'); p.className = 'empty'; p.textContent = empty;
      host.append(p); return;
    }
    const t = document.createElement('table'); t.className = 'tbl tbl--n';
    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    cols.forEach((c) => { const th = document.createElement('th'); th.textContent = c; hr.append(th); });
    thead.append(hr);
    const tb = document.createElement('tbody');
    rows.forEach((r) => {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      td1.className = 'meter';
      td1.style.setProperty('--w', `${Math.round(Math.min(1, r.w || 0) * 100)}%`);
      const span = document.createElement('span');
      span.className = 'name';
      span.textContent = r.k;
      span.title = r.k;
      td1.append(span);
      tr.append(td1);
      r.cells.forEach((c) => { const td = document.createElement('td'); td.textContent = c; tr.append(td); });
      tb.append(tr);
    });
    t.append(thead, tb);
    // Wide tables scroll inside their panel rather than widening the page.
    const wrap = document.createElement('div');
    wrap.className = 'tbl-wrap';
    wrap.append(t);
    host.append(wrap);
  }

  const channelName = (c) => (c === 'direct' ? 'Typed in or bookmarked' : String(c).replace(/_/g, ' '));

  function renderSources(rows) {
    const max = Math.max(1, ...rows.map((r) => r.visits));
    tableN('#t-sources', ['Channel', 'Visitors', 'Enquiries', 'Rate'],
      rows.map((r) => ({ k: channelName(r.channel), w: r.visits / max,
        cells: [num(r.visits), num(r.leads), pct(r.leads, r.visits)] })));
  }

  function renderCampaigns(rows) {
    const max = Math.max(1, ...rows.map((r) => r.visits));
    tableN('#t-campaigns', ['Campaign', 'Visitors', 'Enquiries', 'Rate'],
      rows.map((r) => ({ k: r.campaign, w: r.visits / max,
        cells: [num(r.visits), num(r.leads), pct(r.leads, r.visits)] })),
      'None yet. Make a tracking link below and use it in an ad or a post.');
  }

  const VERSION = { a: 'A · Book a tour', b: 'B · Price first', c: 'C · The neighborhood' };

  function renderTest(test) {
    const host = $('#t-test');
    if (!test) {
      host.replaceChildren();
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = 'Not running yet. Point ads and posts at /tour/ (the link builder below does) and results appear here.';
      host.append(p);
      return;
    }
    tableN('#t-test', ['Version', 'Visitors', 'Started form', 'Enquiries', 'Rate', 'Chance best'],
      test.arms.map((a) => ({ k: VERSION[a.variant], w: a.best,
        cells: [num(a.visitors), num(a.starts), num(a.leads), pct(a.leads, a.visitors), `${Math.round(a.best * 100)}%`] })));
    const lead = test.arms.find((a) => a.variant === test.leader);
    const verdict = document.createElement('p');
    verdict.className = 'verdict' + (test.verdict === 'winner' ? ' is-win' : '');
    verdict.textContent = test.verdict === 'winner'
      ? `Version ${test.leader.toUpperCase()} is winning: a ${Math.round(lead.best * 100)}% chance it is the best. Safe to make it the only version.`
      : test.verdict === 'none'
        ? 'No clear winner yet. Keep it running; a version needs a 95% chance of being the best before it is called.'
        : `Too early to call. It needs ${test.rule.minLeads} enquiries in all, and ${test.rule.minVisitors} visitors for each version, before the numbers mean much.`;
    host.append(verdict);
  }

  function renderFunnel(f) {
    const steps = [
      ['Visitors', f.visitors],
      ['Started the enquiry form', f.starts],
      ['Sent an enquiry', f.leads],
    ];
    const max = Math.max(1, ...steps.map((s) => s[1]));
    tableN('#t-funnel', ['Step', 'People', 'Of visitors'],
      steps.map(([k, v], i) => ({ k, w: v / max, cells: [num(v), i ? pct(v, f.visitors) : ''] })));
  }

  /* Same rows as the shared report's Emails section. Delivery counts only
     once Resend's reports are connected; before that they would read zero for
     "not told", which looks like "none arrived". */
  function renderEmails(e) {
    if (!e) { tableN('#t-emails', [], [], 'Nothing yet.'); return; }
    const c = e.confirmations;
    const rows = [['Confirmations sent', c.sent, '']];
    if (e.tracking) {
      rows.push(['Delivered', c.delivered, pct(c.delivered, c.sent)]);
      rows.push(['Bounced', c.bounced, pct(c.bounced, c.sent)]);
      rows.push(['Marked as spam', c.complained, pct(c.complained, c.sent)]);
      if (c.opened) rows.push(['Opened', c.opened, pct(c.opened, c.sent)]);
      if (c.clicked) rows.push(['Clicked a link', c.clicked, pct(c.clicked, c.sent)]);
    }
    rows.push(['Unsubscribed', e.unsubscribes, '']);
    if (c.held_unsubscribed) rows.push(['Held: unsubscribed', c.held_unsubscribed, '']);
    if (c.held_recent) rows.push(['Held: had one recently', c.held_recent, '']);
    if (c.failed) rows.push(['Refused by Resend', c.failed, '']);
    rows.push(['Enquiries to the team', e.notifications.reached, pct(e.notifications.reached, e.notifications.enquiries)]);
    if (e.tracking && e.notifications.bounced) rows.push(['Team emails bounced', e.notifications.bounced, '']);
    const max = Math.max(1, ...rows.map((r) => r[1]));
    tableN('#t-emails', ['Email', 'Count', 'Share'], rows.map(([k, v, s]) => ({ k, w: v / max, cells: [num(v), s] })));
    if (!e.tracking) {
      const p = document.createElement('p');
      p.className = 'verdict';
      p.textContent = 'Delivery, bounce and spam counts start once Resend’s delivery reports are connected (RESEND_WEBHOOK_SECRET).';
      $('#t-emails').append(p);
    }
  }

  const EVENT_NAMES = {
    tour_request: 'Enquiry sent', phone_click: 'Phone tapped', portal_click: 'Resident portal',
    plan_view: 'Floor plan filtered', gallery_open: 'Photo opened', map_click: 'Map opened',
    outbound: 'Left the site', form_start: 'Started the form',
    deal_open: 'Saw the leasing special', deal_click: 'Clicked through the leasing special',
  };

  function render() {
    const d = current;
    renderTiles(d.totals);
    renderTraffic(d.daily);
    renderLeads(d.daily);

    table('#t-pages', d.pages.map((r) => ({ k: r.path, v: r.views })), ['Page', 'Views']);
    renderSources(d.sources || []);
    renderCampaigns(d.campaigns || []);
    renderTest(d.test);
    renderFunnel(d.funnel || { visitors: 0, starts: 0, leads: 0 });
    renderEmails(d.emails);
    table('#t-plans', d.plans.map((r) => ({ k: r.plan, v: r.count })), ['Plan', 'Times']);
    table('#t-events', d.events.map((r) => ({ k: EVENT_NAMES[r.kind] || r.kind, v: r.count })), ['Action', 'Count']);
    table('#t-devices', d.devices.map((r) => ({ k: r.device, v: r.views })), ['Device', 'Views']);
    table('#t-countries', d.countries.map((r) => ({ k: r.country, v: r.views })), ['Country', 'Views']);
  }

  /* ---- Enquiries -----------------------------------------------------------
     Every value below is something a stranger typed into a form on the public
     internet, so it reaches the page through textContent and never innerHTML.
     The panel is above Traffic because this is what a leasing team opens the
     dashboard to see. */
  let leadScope = 'open';

  const INTEREST = {
    tour: 'Wants a tour', availability: 'Asking availability',
    pricing: 'Asking pricing', question: 'General question', employer: 'Employer partnership',
  };
  const PLAN = { 1: 'One bedroom', 2: 'Two bedroom', 3: 'Three bedroom' };
  // "2026-10" -> "October 2026"; "asap" and "later" as words.
  const moveInText = (v) => {
    if (v === 'asap') return 'as soon as possible';
    if (v === 'later') return 'later, or not sure yet';
    const m = /^(\d{4})-(\d{2})$/.exec(v);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : v;
  };
  const SOURCE = {
    search: 'Search', listing: 'Listing site', social: 'Social',
    walkby: 'Walked by', referral: 'Referral',
  };
  const TOPIC = {
    tour: 'Tour', availability: 'Availability', pricing: 'Pricing', parking: 'Parking',
    pets: 'Pets', amenities: 'Amenities', 'lease-terms': 'Lease terms',
    application: 'Applying', accessibility: 'Accessibility', neighborhood: 'Neighborhood',
    other: 'Other',
  };

  // Whether the server has an Anthropic key, as /api/inquiries reports it.
  let leadAi = false;
  let leadSheet = false;   // a Google Sheet is connected

  const button = (text, cls = 'ghost') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = text;
    return b;
  };

  /** "facebook / paid social · fall-lease-2026 · tour page B" */
  const cameVia = (r) => [
    r.utm_source && [r.utm_source, r.utm_medium].filter(Boolean).join(' / ').replace(/_/g, ' '),
    r.utm_campaign,
    !r.utm_source && r.referrer,
    r.variant && `tour page ${String(r.variant).toUpperCase()}`,
  ].filter(Boolean).join(' \u00b7 ');

  /* Claude's read of one enquiry. Everything in it is model output about a
     stranger's text, so it goes in through textContent like the rest. The
     draft is a textarea because it is a starting point: nothing here sends. */
  function aiBlock(r) {
    const box = document.createElement('div');
    box.className = 'lead__ai';

    const sum = document.createElement('p');
    sum.className = 'lead__sum';
    sum.textContent = r.ai.summary;
    box.append(sum);

    const tags = (r.ai.topics || []).map((t) => TOPIC[t] || t);
    if (r.ai.spam || tags.length) {
      const row = document.createElement('p');
      row.className = 'lead__topics';
      if (r.ai.spam) {
        const s = document.createElement('span');
        s.className = 'lead__topic is-spam';
        s.textContent = 'Looks like spam';
        row.append(s);
      }
      tags.forEach((t) => {
        const s = document.createElement('span');
        s.className = 'lead__topic';
        s.textContent = t;
        row.append(s);
      });
      box.append(row);
    }

    const det = document.createElement('details');
    det.className = 'lead__draft';
    const head = document.createElement('summary');
    head.textContent = 'Draft reply';
    const ta = document.createElement('textarea');
    ta.value = r.ai.reply || '';
    ta.rows = 9;
    ta.setAttribute('aria-label', `Draft reply to ${r.first_name}, editable`);

    const acts = document.createElement('div');
    acts.className = 'lead__draft-actions';
    const mail = document.createElement('a');
    mail.className = 'ghost';
    mail.textContent = 'Open in email';
    const setMail = () => {
      mail.href = `mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent('Your Charlotte Square enquiry')}&body=${encodeURIComponent(ta.value)}`;
    };
    setMail();
    ta.addEventListener('input', setMail);
    const copy = button('Copy');
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(ta.value); copy.textContent = 'Copied'; } catch { ta.select(); copy.textContent = 'Press Ctrl+C'; }
      setTimeout(() => { copy.textContent = 'Copy'; }, 1800);
    });
    const note = document.createElement('small');
    note.textContent = 'Written by Claude from their message. Check it before you send it.';
    acts.append(mail, copy, note);

    det.append(head, ta, acts);
    box.append(det);
    return box;
  }

  /** "3 minutes ago" down to the day, then a date. Leasing is a same-day game;
   *  "22 Sep" is no use when what matters is whether this came in over lunch. */
  function ago(ts) {
    const secs = Math.floor(Date.now() / 1000) - ts;
    if (secs < 90) return 'just now';
    const mins = Math.round(secs / 60);
    if (mins < 60) return `${mins} min ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
    const d = Math.round(hrs / 24);
    if (d <= 6) return `${d} day${d === 1 ? '' : 's'} ago`;
    return new Date(ts * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  /* Held as spam (functions/_lib/spam.js): what the form caught, with why, so a real person
     caught by mistake can be sent on as a normal enquiry. Their text, so textContent. */
  const mk = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  };
  function heldCard(h) {
    const card = mk('article', 'lead lead--held');
    const head = mk('div', 'lead__head');
    head.append(mk('h3', 'lead__who', `${h.first_name || ''} ${h.last_name || ''}`.trim() || 'No name given'));
    const when = mk('time', 'lead__when', ago(h.ts));
    when.dateTime = new Date(h.ts * 1000).toISOString();
    head.append(when);
    card.append(head);
    card.append(mk('p', 'lead__contact', [h.email, h.phone].filter(Boolean).join(' · ')));
    card.append(mk('p', 'lead__why', `Held: ${h.reasons || 'it looked like spam'}.`));
    if (h.message) card.append(mk('p', 'lead__msg', h.message));
    const foot = mk('div', 'lead__foot');
    const send = button('Not spam: send it on');
    const drop = button('Delete');
    const say = mk('span', 'lead__flag');
    const act = async (body, doing) => {
      send.disabled = drop.disabled = true;
      say.textContent = doing;
      try {
        const res = await fetch('/api/inquiries', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ held: h.id, ...body }),
        });
        if (res.status === 401) { location.reload(); return; }
        const out = await res.json().catch(() => ({}));
        if (res.ok) { loadLeads(); return; }
        say.textContent = out.error || 'That did not work. Try again.';
      } catch {
        say.textContent = 'That did not work. Try again.';
      }
      send.disabled = drop.disabled = false;
    };
    send.addEventListener('click', () => act({ release: true }, 'Sending…'));
    drop.addEventListener('click', () => act({ discard: true }, 'Deleting…'));
    foot.append(send, drop, say);
    card.append(foot);
    return card;
  }

  function renderHeld(list) {
    const box = $('#held');
    if (!box) return;
    box.hidden = !list.length;
    $('#held-sum').textContent = `Held as spam: ${num(list.length)} in the last 30 days`;
    $('#held-list').replaceChildren(...list.map(heldCard));
  }

  function leadCard(r) {
    const card = document.createElement('article');
    card.className = 'lead' + (r.handled ? ' lead--done' : '');

    const head = document.createElement('div');
    head.className = 'lead__head';

    const who = document.createElement('h3');
    who.className = 'lead__who';
    who.textContent = `${r.first_name} ${r.last_name}`.trim();
    head.append(who);

    if (r.interest) {
      const tag = document.createElement('span');
      tag.className = 'lead__tag';
      tag.textContent = INTEREST[r.interest] || r.interest;
      head.append(tag);
    }
    // They used the link in the site's email. A personal reply is still fine;
    // anything automated or bulk is not.
    if (r.unsubscribed_at) {
      const off = document.createElement('span');
      off.className = 'lead__tag lead__tag--off';
      off.textContent = 'Unsubscribed';
      off.title = `Asked for no more emails from the website on ${new Date(r.unsubscribed_at * 1000).toLocaleDateString()}.`;
      head.append(off);
    }

    const when = document.createElement('time');
    when.className = 'lead__when';
    when.dateTime = new Date(r.ts * 1000).toISOString();
    when.textContent = ago(r.ts);
    when.title = new Date(r.ts * 1000).toLocaleString();
    head.append(when);
    card.append(head);

    // Tappable on a phone, which is where a leasing agent reads this.
    const contact = document.createElement('p');
    contact.className = 'lead__contact';
    const mail = document.createElement('a');
    mail.href = `mailto:${encodeURIComponent(r.email)}`;
    mail.textContent = r.email;
    contact.append(mail);
    if (r.phone) {
      contact.append(document.createTextNode(' \u00b7 '));
      const tel = document.createElement('a');
      tel.href = `tel:${String(r.phone).replace(/[^0-9+]/g, '')}`;
      tel.textContent = r.phone;
      contact.append(tel);
    }
    card.append(contact);

    const facts = [
      r.plan && `Wants ${PLAN[r.plan] || r.plan}`,
      r.move_in && `Moving ${moveInText(r.move_in)}`,
      r.source && `Found us: ${SOURCE[r.source] || r.source}`,
    ].filter(Boolean);
    if (facts.length) {
      const meta = document.createElement('p');
      meta.className = 'lead__meta';
      meta.textContent = facts.join(' \u00b7 ');
      card.append(meta);
    }

    // Whether it reached the leasing team's Google Sheet, when one is connected.
    if (leadSheet) {
      const g = document.createElement('p');
      g.className = 'lead__via';
      g.textContent = r.sheet_ok === 1 ? 'In the lead sheet.'
        : r.sheet_ok === 0 ? `Not in the lead sheet: ${r.sheet_note || 'unknown'}` : 'Not in the lead sheet yet.';
      card.append(g);
    }

    // The branded "we've got it" the visitor was sent, or why not.
    if (r.confirm_ok === 1 || r.confirm_ok === 0) {
      const c = document.createElement('p');
      c.className = 'lead__via';
      c.textContent = r.confirm_ok === 1
        ? `Confirmation email sent to them${r.confirm_status ? `, ${r.confirm_status}` : ''}.`
        : `No confirmation email: ${r.confirm_note || 'not sent'}`;
      card.append(c);
    }

    const via = cameVia(r);
    if (via) {
      const v = document.createElement('p');
      v.className = 'lead__via';
      v.textContent = `Came via ${via}`;
      card.append(v);
    }

    if (r.ai) card.append(aiBlock(r));

    if (r.message) {
      const msg = document.createElement('p');
      msg.className = 'lead__msg';
      msg.textContent = r.message;      // never innerHTML: this is their text
      card.append(msg);
    }

    const foot = document.createElement('div');
    foot.className = 'lead__foot';

    const done = document.createElement('button');
    done.type = 'button';
    done.className = 'ghost';
    done.textContent = r.handled ? 'Reopen' : 'Mark handled';
    done.addEventListener('click', async () => {
      done.disabled = true;
      try {
        const res = await fetch('/api/inquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: r.id, handled: r.handled ? 0 : 1 }),
        });
        if (res.status === 401) { location.reload(); return; }
        if (!res.ok) throw new Error();
        loadLeads();
      } catch {
        done.disabled = false;
        done.textContent = 'Could not save — retry';
      }
    });
    foot.append(done);

    if (leadAi && !r.ai) {
      const ask = button(r.ai_err ? 'Try Claude again' : 'Summarise with Claude');
      ask.addEventListener('click', async () => {
        ask.disabled = true;
        ask.textContent = 'Reading…';
        try {
          const res = await fetch('/api/triage', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: r.id }),
          });
          if (res.status === 401) { location.reload(); return; }
          const d = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(d.error || `Server returned ${res.status}`);
          loadLeads();
        } catch (err) {
          ask.disabled = false;
          ask.textContent = 'Try Claude again';
          ask.title = err.message;
        }
      });
      foot.append(ask);
    }

    // Why the email did not go out, when a retry says so.
    const sendWhy = document.createElement('p');
    sendWhy.className = 'lead__aierr';
    sendWhy.hidden = true;

    // The visitor's confirmation, when they have not had one: an enquiry from
    // before it existed, a refusal, or someone who says it never came.
    if (r.confirm_ok !== 1 && !r.unsubscribed_at) {
      const again = button('Send confirmation');
      again.title = 'Email this person the branded “we’ve got your message” confirmation now.';
      again.addEventListener('click', async () => {
        again.disabled = true;
        again.textContent = 'Sending…';
        try {
          const res = await fetch('/api/inquiries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: r.id, confirm: true }),
          });
          if (res.status === 401) { location.reload(); return; }
          const d = await res.json().catch(() => ({}));
          if (!res.ok || !d.ok) throw new Error(d.error || `Server returned ${res.status}`);
          loadLeads();
        } catch (err) {
          again.disabled = false;
          again.textContent = 'Send confirmation';
          const hint = emailHint(err.message);
          sendWhy.textContent = `Confirmation not sent. ${err.message}${hint ? ' ' + hint : ''}`;
          sendWhy.hidden = false;
        }
      });
      foot.append(again);
    }

    if (leadSheet && r.sheet_ok !== 1) {
      const add = button(r.sheet_ok === 0 ? 'Try the sheet again' : 'Add to lead sheet');
      add.addEventListener('click', async () => {
        add.disabled = true;
        add.textContent = 'Adding…';
        try {
          const res = await fetch('/api/inquiries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: r.id, sheet: true }),
          });
          if (res.status === 401) { location.reload(); return; }
          const d = await res.json().catch(() => ({}));
          if (!res.ok || !d.ok) throw new Error(d.error || `Server returned ${res.status}`);
          loadLeads();
        } catch (err) {
          add.disabled = false;
          add.textContent = 'Try the sheet again';
          sendWhy.textContent = `Not added. ${err.message}`;
          sendWhy.hidden = false;
        }
      });
      foot.append(add);
    }

    if (!r.notified) {
      const flag = document.createElement('span');
      flag.className = 'lead__flag';
      flag.textContent = 'No email sent';
      flag.title = 'Saved here, but the notification email did not go out.';
      foot.append(flag);

      // Once email is set up, this sends the one that was missed. It is also
      // the quickest test that email works at all.
      const send = button('Send email');
      send.addEventListener('click', async () => {
        send.disabled = true;
        send.textContent = 'Sending…';
        try {
          const res = await fetch('/api/inquiries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: r.id, notify: true }),
          });
          if (res.status === 401) { location.reload(); return; }
          const d = await res.json().catch(() => ({}));
          if (!res.ok || !d.ok) throw new Error(d.error || `Server returned ${res.status}`);
          loadLeads();
        } catch (err) {
          send.disabled = false;
          send.textContent = 'Send again';
          const hint = emailHint(err.message);
          sendWhy.textContent = `Not sent. ${err.message}${hint ? ' ' + hint : ''}`;
          sendWhy.hidden = false;
        }
      });
      foot.append(send);
    }
    card.append(foot);
    card.append(sendWhy);

    // Why there is no summary, in Claude's or the SDK's words.
    if (leadAi && !r.ai && r.ai_err) {
      const why = document.createElement('p');
      why.className = 'lead__aierr';
      why.textContent = r.ai_err;
      card.append(why);
    }
    return card;
  }

  /* What to change, in plain words, for the email failures that actually
     happen. The provider's own sentence is shown as well; this is the fix. */
  function emailHint(error) {
    const e = String(error || '');
    if (/(RESEND_API_KEY|LEAD_TO) is not set/.test(e)) {
      return 'In Cloudflare, open the Worker, then Settings → Variables and Secrets, and add it as type Secret. A build variable will not work.';
    }
    if (/own email address|verify a domain/i.test(e)) {
      return 'Resend only sends to other people from a verified domain. Set LEAD_FROM to an address on that domain, e.g. Charlotte Square <leasing@your-domain>.';
    }
    if (/domain is not verified/i.test(e)) return 'LEAD_FROM has to use the domain that is verified in Resend.';
    if (/^401\b/.test(e)) return 'Resend did not accept the key. Make a new one in Resend → API Keys and replace RESEND_API_KEY.';
    if (/^422\b/.test(e)) return 'Check LEAD_FROM: it should look like Charlotte Square <leasing@your-domain>, with no quotes.';
    return '';
  }

  async function loadLeads() {
    const host = $('#leads');
    const warn = $('#lead-warn');
    try {
      const qs = leadScope === 'all' ? '?all=1&limit=200' : '?limit=200';
      const res = await fetch(`/api/inquiries${qs}`, { headers: { Accept: 'application/json' } });
      if (res.status === 401) { location.reload(); return; }
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const d = await res.json();
      leadAi = Boolean(d.ai);
      leadSheet = Boolean(d.sheet);
      renderHeld(Array.isArray(d.held) ? d.held : []);

      host.replaceChildren();
      if (!d.inquiries.length) {
        const p = document.createElement('p');
        p.className = 'empty';
        p.textContent = leadScope === 'all'
          ? 'No enquiries yet.'
          : 'Nothing waiting — every enquiry has been handled.';
        host.append(p);
      } else {
        const list = document.createElement('div');
        list.className = 'leads';
        d.inquiries.forEach((r) => list.append(leadCard(r)));
        host.append(list);
      }

      // The only place anyone learns that email delivery is broken: to the
      // visitor a lead that was stored but not emailed looks like success.
      if (d.unnotified > 0) {
        warn.hidden = false;
        warn.replaceChildren();
        const head = document.createElement('strong');
        head.textContent = `${d.unnotified} enquir${d.unnotified === 1 ? 'y was' : 'ies were'} saved without a notification email going out.`;
        warn.append(head);
        warn.append(document.createTextNode(' The leads are safe here. '));
        if (d.lastError) {
          warn.append(document.createTextNode('The email provider said: '));
          const why = document.createElement('code');
          why.textContent = d.lastError;      // provider text, so textContent
          warn.append(why);
          const hint = emailHint(d.lastError);
          if (hint) warn.append(document.createTextNode(' ' + hint));
        } else {
          warn.append(document.createTextNode('Check RESEND_API_KEY and LEAD_TO in the Worker’s settings in Cloudflare.'));
        }
        warn.append(document.createTextNode(' Once it is fixed, press Send email on each one.'));
      } else {
        warn.hidden = true;
      }
    } catch (err) {
      host.replaceChildren();
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = `Could not load the enquiries — ${err.message}.`;
      host.append(p);
    }
  }

  document.querySelectorAll('.seg [data-leads]').forEach((btn) => {
    btn.addEventListener('click', () => {
      leadScope = btn.dataset.leads;
      document.querySelectorAll('.seg [data-leads]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b === btn)));
      loadLeads();
    });
  });

  /* ---- In plain English ----------------------------------------------------
     Claude's read of the numbers above, for the date range on screen. The
     server keeps one per range per day, so opening the dashboard shows the
     saved one for free; asking again is a button, never automatic. */
  const insightEl = $('#insight');
  const insightAsk = $('#insight-ask');
  const insightNote = $('#insight-note');

  function renderInsight(ins) {
    insightEl.replaceChildren();
    const h = document.createElement('p');
    h.className = 'insight__headline';
    h.textContent = ins.headline;
    insightEl.append(h);

    if (ins.points && ins.points.length) {
      const ul = document.createElement('ul');
      ul.className = 'insight__points';
      ins.points.forEach((pt) => {
        const li = document.createElement('li');
        const b = document.createElement('strong');
        b.textContent = pt.title;
        li.append(b, document.createTextNode(` ${pt.detail}`));
        ul.append(li);
      });
      insightEl.append(ul);
    }
    if (ins.next && ins.next.length) {
      const k = document.createElement('p');
      k.className = 'insight__k';
      k.textContent = 'Worth trying next';
      const ol = document.createElement('ol');
      ol.className = 'insight__next';
      ins.next.forEach((t) => { const li = document.createElement('li'); li.textContent = t; ol.append(li); });
      insightEl.append(k, ol);
    }
    insightNote.textContent = ins.ts ? `Read ${ago(ins.ts)} · aggregate numbers only` : '';
  }

  function insightEmpty(text) {
    insightEl.replaceChildren();
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = text;
    insightEl.append(p);
  }

  async function loadInsight() {
    const range = days;
    try {
      const res = await fetch(`/api/insights?days=${range}`, { headers: { Accept: 'application/json' } });
      if (res.status === 401) { location.reload(); return; }
      const d = await res.json();
      if (range !== days) return;            // the range changed while this was in flight
      if (!d.ai) {
        insightAsk.hidden = true;
        insightNote.textContent = '';
        insightEmpty('Add an ANTHROPIC_API_KEY in the Worker’s settings in Cloudflare and Claude will explain these numbers here in a few sentences, and summarise each enquiry.');
        return;
      }
      insightAsk.hidden = false;
      insightAsk.disabled = false;
      if (d.insight) {
        renderInsight(d.insight);
        insightAsk.textContent = 'Ask again';
      } else {
        insightNote.textContent = '';
        insightEmpty(`Get a short written read of the last ${range} days: what changed, what is working and what to try next.`);
        insightAsk.textContent = 'Ask Claude';
      }
    } catch {
      insightEmpty('Could not load the summary.');
    }
  }

  insightAsk.addEventListener('click', async () => {
    const range = days;
    const fresh = insightAsk.textContent === 'Ask again';
    insightAsk.disabled = true;
    insightAsk.textContent = 'Reading the numbers…';
    try {
      const res = await fetch('/api/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ days: range, fresh }),
      });
      if (res.status === 401) { location.reload(); return; }
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || `Server returned ${res.status}`);
      if (range === days) renderInsight(d.insight);
      insightAsk.textContent = 'Ask again';
    } catch (err) {
      insightEmpty(`Claude could not answer: ${err.message}`);
      insightAsk.textContent = 'Ask Claude';
    } finally {
      insightAsk.disabled = false;
    }
  });

  /* ---- Reports ---------------------------------------------------------------
     A report is a page of totals for one day, week or month, frozen when it is
     made and readable by anyone with its link. The choices below follow the
     server's calendar (UTC days, weeks from Monday), and the server works the
     period out again from the day it is sent, so this list only has to be
     convenient, never authoritative. */
  const reportForm = $('#report-form');
  const reportWhen = $('#report-when');
  const reportMake = $('#report-make');
  const reportStatus = $('#report-status');
  const reportList = $('#report-list');
  let reportPeriod = 'week';

  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'];
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const isoDay = (d) => d.toISOString().slice(0, 10);
  const utcDay = (day) => new Date(`${day}T00:00:00Z`);
  const plusDays = (day, n) => isoDay(new Date(utcDay(day).getTime() + n * 86400000));
  const md = (day) => `${MON[utcDay(day).getUTCMonth()]} ${utcDay(day).getUTCDate()}`;

  /** [value, label] pairs, newest first; the value is a day inside the period. */
  function reportChoices(period) {
    const today = isoDay(new Date());
    const out = [];
    if (period === 'day') {
      for (let i = 0; i < 14; i++) {
        const d = plusDays(today, -i);
        const name = `${DOW[utcDay(d).getUTCDay()]} ${md(d)}`;
        out.push([d, i === 0 ? `Today so far (${name})` : i === 1 ? `Yesterday (${name})` : name]);
      }
    } else if (period === 'week') {
      const monday = plusDays(today, -((utcDay(today).getUTCDay() + 6) % 7));
      for (let i = 0; i < 12; i++) {
        const from = plusDays(monday, -7 * i);
        const span = `${md(from)} – ${md(i === 0 ? today : plusDays(from, 6))}`;
        out.push([from, i === 0 ? `This week so far (${span})` : i === 1 ? `Last week (${span})` : span]);
      }
    } else {
      const t = utcDay(today);
      for (let i = 0; i < 12; i++) {
        const first = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - i, 1));
        const name = `${MONTHS[first.getUTCMonth()]} ${first.getUTCFullYear()}`;
        out.push([isoDay(first), i === 0 ? `${name} so far` : name]);
      }
    }
    return out;
  }

  function fillChoices() {
    reportWhen.replaceChildren(...reportChoices(reportPeriod).map(([value, label], i) => {
      const o = document.createElement('option');
      o.value = value;
      o.textContent = label;
      // The last finished one is what "the weekly report" usually means.
      o.selected = i === 1;
      return o;
    }));
  }

  const copyText = async (btn, text) => {
    try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; } catch { btn.textContent = 'Could not copy'; }
    setTimeout(() => { btn.textContent = 'Copy link'; }, 1800);
  };

  function renderReports(rows) {
    reportList.replaceChildren();
    rows.forEach((r) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.className = 'report-name';
      const a = document.createElement('a');
      a.href = r.url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = r.label;
      const when = document.createElement('small');
      when.textContent = `made ${ago(r.ts)}`;
      name.append(a, when);

      const copy = button('Copy link');
      copy.addEventListener('click', () => copyText(copy, r.url));
      const stop = button('Stop sharing');
      stop.addEventListener('click', async () => {
        if (!window.confirm('Stop sharing this report? Its link will stop working for everyone.')) return;
        stop.disabled = true;
        try {
          const res = await fetch(`/api/reports?token=${encodeURIComponent(r.token)}`, { method: 'DELETE' });
          if (res.status === 401) { location.reload(); return; }
          if (!res.ok) throw new Error();
          loadReports();
        } catch {
          stop.disabled = false;
          stop.textContent = 'Could not stop it — retry';
        }
      });
      li.append(name, copy, stop);
      reportList.append(li);
    });
  }

  async function loadReports() {
    try {
      const res = await fetch('/api/reports', { headers: { Accept: 'application/json' } });
      if (res.status === 401) { location.reload(); return; }
      const d = await res.json();
      renderReports(d.reports || []);
    } catch { /* the list is a convenience; making a report still works */ }
  }

  reportForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    reportMake.disabled = true;
    reportStatus.className = 'report-status';
    reportStatus.textContent = leadAi ? 'Making the report. Claude is writing its summary, which takes a few seconds…' : 'Making the report…';
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period: reportPeriod, day: reportWhen.value }),
      });
      if (res.status === 401) { location.reload(); return; }
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || `Server returned ${res.status}`);
      const open = document.createElement('a');
      open.href = d.url;
      open.target = '_blank';
      open.rel = 'noopener';
      open.textContent = 'Open it';
      reportStatus.replaceChildren(
        document.createTextNode(`${d.existing ? 'Already made' : 'Ready'}: ${d.label}. `),
        open,
        document.createTextNode(' to save it as a PDF or copy its link.'),
      );
      if (d.summaryNote) {
        reportStatus.append(document.createTextNode(` It has no plain-English summary: ${d.summaryNote}`));
      }
      loadReports();
    } catch (err) {
      reportStatus.className = 'report-status is-bad';
      reportStatus.textContent = `Could not make the report: ${err.message}`;
    } finally {
      reportMake.disabled = false;
    }
  });

  document.querySelectorAll('.seg [data-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      reportPeriod = btn.dataset.period;
      document.querySelectorAll('.seg [data-period]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b === btn)));
      fillChoices();
    });
  });
  fillChoices();

  /* ---- Tracking link builder -----------------------------------------------
     Tags a link with utm_source / utm_medium / utm_campaign, the three that
     analytics.js reads. Spelled the way /api/collect stores them, so what is
     typed here is exactly what appears under Campaigns. */
  const builder = $('#builder');
  const builderOut = $('#builder-url');
  const builderCopy = $('#builder-copy');
  const slug = (v) => String(v || '').toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9._-]/g, '');

  function buildLink() {
    const f = builder.elements;
    const source = slug(f.source.value);
    const campaign = slug(f.campaign.value);
    if (!source || !campaign) {
      builderOut.value = '';
      builderCopy.disabled = true;
      return;
    }
    const u = new URL(f.page.value, SITE);
    u.searchParams.set('utm_source', source);
    u.searchParams.set('utm_medium', f.medium.value);
    u.searchParams.set('utm_campaign', campaign);
    builderOut.value = u.toString();
    builderCopy.disabled = false;
  }
  builder.addEventListener('input', buildLink);
  builder.addEventListener('change', buildLink);
  builder.addEventListener('submit', (e) => e.preventDefault());
  builderCopy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(builderOut.value);
      builderCopy.textContent = 'Copied';
    } catch {
      builderOut.select();
      builderCopy.textContent = 'Press Ctrl+C';
    }
    setTimeout(() => { builderCopy.textContent = 'Copy'; }, 1800);
  });

  /* ---- Rent Manager ------------------------------------------------------------
     The open units the website reads from Rent Manager: whether the connection
     works, a preview of the list, and the switch that puts it on the site. The
     server does the talking; nothing here ever sees the Rent Manager login. */
  const rmStatus = $('#rm-status');
  const rmCheck = $('#rm-check');
  const rmRefresh = $('#rm-refresh');
  const rmPublish = $('#rm-publish');
  const rmDetails = $('#rm-details');
  const rmFields = $('#rm-fields');
  const rmMoney = (n) => (n ? `$${Math.round(n).toLocaleString()}` : '—');
  const rmWhen = (a) => (a === 'now' ? 'Now' : a ? shortDay(a) : '—');

  function renderRM(d) {
    const st = d.status;
    const units = d.listing && Array.isArray(d.listing.units) ? d.listing.units : [];
    let line;
    if (!d.configured) {
      line = 'Not connected. Add RM_USERNAME and RM_PASSWORD as secrets in the Worker’s settings in Cloudflare, then press Check connection.';
    } else if (!st) {
      line = `Ready to connect to ${d.company}.api.rentmanager.com for property ${d.property}. Press Check connection.`;
    } else if (!st.ok) {
      line = `Last try ${ago(st.ts)} did not work: ${st.error}`;
    } else {
      line = `Connected. Updated ${ago(st.ts)}: ${st.open} open now or soon, of ${st.total} units at property ${d.property}.`;
      if (st.limited) {
        line = `Connected, but Rent Manager is sharing only unit numbers with the website’s user, so nothing can be listed. In Rent Manager, give that user the “${st.needs || 'Units'}” privilege, then press Check connection (or wait: it checks again by itself within the hour).`;
      }
      if (st.unread) line += ` For ${st.unread} of them Rent Manager’s status could not be read, so they are left off.`;
      if (st.rate && st.rate.remaining != null) line += ` Rent Manager calls left this hour: ${st.rate.remaining}${st.rate.limit ? ` of ${st.rate.limit}` : ''}.`;
    }
    if (d.note) line += ` ${d.note}`;
    if (d.error && (!st || st.error !== d.error)) line += ` ${d.error}`;
    rmStatus.textContent = line;

    rmCheck.disabled = !d.configured;
    rmRefresh.disabled = !d.configured || !d.discovery;
    rmPublish.checked = Boolean(d.published);
    rmPublish.disabled = !d.listing;

    tableN('#rm-preview', ['Unit', 'Beds', 'Baths', 'Sq ft', 'Rent', 'Available'],
      units.map((u) => ({
        k: String(u.unit), w: 0,
        cells: [u.beds ?? '—', u.baths ?? '—', u.sqft ? num(u.sqft) : '—', rmMoney(u.rent), rmWhen(u.available)],
      })),
      d.listing ? 'Nothing open right now, or nothing Rent Manager marks as open.' : 'No list yet.');

    if (d.discovery) {
      const { properties, unitCount, fields, embeds, embedded, company: co, property } = d.discovery;
      rmFields.textContent = JSON.stringify({ company: co, property, unitCount, properties, embeds, fields, embedded }, null, 1);
      rmDetails.hidden = false;
    } else {
      rmDetails.hidden = true;
    }
  }

  async function loadRM() {
    try {
      const res = await fetch('/api/rentmanager', { headers: { Accept: 'application/json' } });
      if (res.status === 401) { location.reload(); return; }
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || `Server returned ${res.status}`);
      renderRM(d);
    } catch (err) {
      rmStatus.textContent = `Could not load the Rent Manager status: ${err.message}`;
    }
  }

  async function rmAction(action, btn) {
    const was = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = action === 'check' ? 'Checking…' : action === 'refresh' ? 'Refreshing…' : was; }
    try {
      const res = await fetch('/api/rentmanager', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (res.status === 401) { location.reload(); return; }
      const d = await res.json().catch(() => ({}));
      if (d && d.configured !== undefined) renderRM(d);
      else if (!res.ok) rmStatus.textContent = d.error || `Server returned ${res.status}`;
    } catch (err) {
      rmStatus.textContent = `Rent Manager could not be reached: ${err.message}`;
    } finally {
      if (btn) { btn.textContent = was; btn.disabled = false; }
    }
  }

  rmCheck.addEventListener('click', () => rmAction('check', rmCheck));
  rmRefresh.addEventListener('click', () => rmAction('refresh', rmRefresh));
  rmPublish.addEventListener('change', () => rmAction(rmPublish.checked ? 'publish' : 'unpublish', null));
  $('#rm-copy').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try { await navigator.clipboard.writeText(rmFields.textContent); btn.textContent = 'Copied'; } catch { btn.textContent = 'Could not copy'; }
    setTimeout(() => { btn.textContent = 'Copy'; }, 1800);
  });

  /* ---- Controls ------------------------------------------------------------ */
  document.querySelectorAll('.seg [data-days]').forEach((btn) => {
    btn.addEventListener('click', () => {
      days = Number(btn.dataset.days);
      document.querySelectorAll('.seg [data-days]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b === btn)));
      load();
    });
  });

  $('#signout').addEventListener('click', async () => {
    await fetch('/api/logout', { method: 'POST' }).catch(() => {});
    location.reload();
  });

  // Charts are drawn at real pixel size rather than scaled, so they need a
  // redraw when the column width changes.
  let t = null;
  window.addEventListener('resize', () => {
    if (!current) return;
    clearTimeout(t);
    t = setTimeout(render, 150);
  });

  load();
  loadLeads();
  loadReports();
  loadRM();
})();
