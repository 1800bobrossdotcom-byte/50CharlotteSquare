/* =============================================================================
   POST /api/inquiry — take one contact-form submission.

   The order here is the whole design: the row goes into D1 first, and the D1
   write is what decides whether the visitor is told it worked. Only then is a
   notification email attempted. An email provider that is not set up yet, is
   rate-limited, or is having a bad night costs a notification — never a lead.
   Everything is still in the table and still in /admin/.

   Secrets, on the Worker (see _lib/email.js for the full list):
     LEAD_TO          where notifications go, e.g. a leasing inbox
     LEAD_FROM        the From: address, on a domain verified with the provider
     RESEND_API_KEY   optional. With no key the endpoint still stores the lead.

   The visitor also gets a branded confirmation (_lib/confirm.js), after the
   response, with Privacy, Terms and a one-click unsubscribe.

   LEAD_TO is a secret rather than a data-email="" attribute on purpose. In the
   attribute it sat in the page source of every contact page, which is the first
   place an address harvester looks.

   With ANTHROPIC_API_KEY also set, Claude reads the enquiry after the visitor
   has their answer and leaves a summary and a draft reply in the dashboard.
   ============================================================================= */
import { json, today, visitorHash } from '../_lib/auth.js';
import { aiEnabled, triageInquiry } from '../_lib/ai.js';
import { moveInValue, moveInLabel } from '../_lib/movein.js';
import { sendEmail, leadTo, logEmail } from '../_lib/email.js';
import { confirmAndRecord } from '../_lib/confirm.js';
import { label, cameVia } from '../_lib/labels.js';
import { sheetEnabled, sheetAndRecord } from '../_lib/sheet.js';
import { checkToken, spamCheck, HOLD_DAYS } from '../_lib/spam.js';

/* Submissions per IP per window. High enough that a couple sent in earnest, or
   a shared office NAT, never trips it; low enough to be useless to a script. */
const MAX_PER_WINDOW = 5;
const WINDOW_SECONDS = 10 * 60;

/* The selects on the form. Anything not on these lists is dropped rather than
   stored, so the column cannot be used to smuggle text in through a picker. */
const INTERESTS = new Set(['tour', 'availability', 'pricing', 'question', 'employer']);   // employer: /employers/
const PLANS = new Set(['1', '2', '3']);
const SOURCES = new Set(['search', 'listing', 'social', 'walkby', 'referral']);
const FORMS = new Set(['contact', 'tour']);
const VARIANTS = new Set(['a', 'b', 'c']);

const LIMITS = {
  first_name: 80, last_name: 80, email: 160, phone: 40,
  move_in: 7, message: 4000,
};

const clean = (v, n) => {
  if (typeof v !== 'string') return null;
  // Strip control characters: they do nothing in an email body but can be used
  // to fake headers or hide text in the dashboard.
  const s = v.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, n);
  return s || null;
};

/* Deliberately permissive. This is to catch a typo, not to adjudicate RFC 5322,
   and a real address that a clever regex rejects is a lost lead. */
const looksLikeEmail = (s) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Where this visitor came from, read off their own pageviews: the first one
 *  today — or yesterday, for an enquiry sent just after midnight UTC — that
 *  carries a campaign tag or an outside referrer, else simply the first.
 *  Found by the same daily hash /api/collect writes, so it needs no cookie and
 *  stores nothing new about anyone. It finds nothing for a visitor who blocked
 *  analytics or sent Do Not Track, and that is correct. */
async function firstTouch(env, ip, ua) {
  const salt = env.VISITOR_SALT || 'unset';
  const now = new Date();
  const d0 = today(now);
  const d1 = today(new Date(now.getTime() - 86400000));
  const [v0, v1] = await Promise.all([visitorHash(ip, ua, salt, d0), visitorHash(ip, ua, salt, d1)]);
  return env.DB.prepare(
    `SELECT path, ref, utm_source, utm_medium, utm_campaign
       FROM events
      WHERE kind = 'pageview' AND ((day = ? AND visitor = ?) OR (day = ? AND visitor = ?))
      ORDER BY (utm_source IS NULL AND ref IS NULL), ts
      LIMIT 1`,
  ).bind(d0, v0, d1, v1).first();
}

/** Sliding-window throttle. Missing table or DB fails open: a throttle that
 *  cannot be read must not become an outage on the one form that earns money. */
async function overLimit(env, ip, now) {
  if (!env.DB) return false;
  try {
    const row = await env.DB.prepare(
      'SELECT count, window FROM inquiry_attempts WHERE ip = ?',
    ).bind(ip).first();

    if (!row || now - row.window >= WINDOW_SECONDS) {
      await env.DB.prepare(
        `INSERT INTO inquiry_attempts (ip, count, window) VALUES (?, 1, ?)
         ON CONFLICT(ip) DO UPDATE SET count = 1, window = excluded.window`,
      ).bind(ip, now).run();
      return false;
    }
    if (row.count >= MAX_PER_WINDOW) return true;
    await env.DB.prepare('UPDATE inquiry_attempts SET count = count + 1 WHERE ip = ?')
      .bind(ip).run();
    return false;
  } catch {
    return false;
  }
}

/** Returns {ok} or {ok:false, error} — the provider's own words, kept so the
 *  dashboard can say WHY rather than just that it failed. The likeliest failure
 *  is Resend's 403: the onboarding@resend.dev sender only delivers to the
 *  address that owns the Resend account, so a LEAD_TO that is any other address
 *  is refused until a domain is verified. "No email sent" alone would send
 *  somebody hunting; the sentence tells them what to change. */
export async function notify(env, row, origin) {
  // One address, or several separated by commas: everyone listed gets every
  // enquiry. Any address other than the Resend account's own needs a domain
  // verified in that account first.
  const to = leadTo(env);
  if (!env.RESEND_API_KEY) return { ok: false, error: 'RESEND_API_KEY is not set on this deployment.' };
  if (!to.length) return { ok: false, error: 'LEAD_TO is not set on this deployment.' };

  const who = `${row.first_name} ${row.last_name}`.trim();
  const line = (k, v) => `<tr><td style="padding:4px 14px 4px 0;color:#6b6b6b">${k}</td><td style="padding:4px 0"><strong>${esc(v)}</strong></td></tr>`;

  const html = `<div style="font:15px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#1a1a1a">
<p style="margin:0 0 4px"><strong>New inquiry from the Charlotte Square website</strong></p>
<p style="margin:0 0 16px;color:#6b6b6b">Reply to this email to answer ${esc(who)} directly.</p>
<table style="border-collapse:collapse;font-size:15px">
${line('Name', who)}
${line('Email', row.email)}
${line('Phone', row.phone || '—')}
${line('Interested in', label(row.interest))}
${line('Preferred home', label(row.plan))}
${line('Target move-in', moveInLabel(row.move_in) || '—')}
${line('Heard about us', label(row.source))}
${cameVia(row) ? line('Came via', cameVia(row)) : ''}
</table>
${row.message ? `<p style="margin:16px 0 4px;color:#6b6b6b">Message</p><p style="margin:0;white-space:pre-wrap">${esc(row.message)}</p>` : ''}
<p style="margin:20px 0 0;font-size:13px;color:#8a8a8a">Inquiry #${row.id} · also saved at ${esc(origin)}/admin/</p>
</div>`;

  return sendEmail(env, {
    to,
    // So hitting reply in Gmail answers the prospect, not the robot.
    replyTo: row.email,
    subject: `Charlotte Square inquiry — ${who}`,
    html,
  });
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ error: 'Not configured.' }, 503);

  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: 'Send the form as form data.' }, 400);
  }

  // The honeypot. main.js deletes this field before posting, so anything that
  // arrives with it filled in did not come from the form.
  if (clean(form.get('website'), 200)) return json({ ok: true }, 202);

  // Only this site's own pages may post here. Browsers say where a post came from (Origin, or
  // at least the Referer); a script posting straight to this address usually says nothing.
  let fromHost = '';
  try { fromHost = new URL(request.headers.get('Origin') || request.headers.get('Referer') || '').host; } catch { /* refused below */ }
  if (fromHost !== new URL(request.url).host) return json({ error: 'Please send the form from our website, or call us.' }, 403);

  // The form token (_lib/spam.js): a page of this site was loaded, at least three seconds ago.
  // main.js reads retry: 'token', fetches a new one and sends again, so a person never sees this.
  const token = await checkToken(form.get('token'), env.SESSION_SECRET || '');
  if (!token.ok) {
    return json({ retry: 'token', reason: token.reason, error: 'Please reload the page and send the form again, or call us.' },
      token.reason === 'fast' ? 425 : 400);
  }

  const now = Math.floor(Date.now() / 1000);
  const ip = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
  if (await overLimit(env, ip, now)) {
    return json({ error: 'Too many messages from this connection. Please call us instead.' }, 429);
  }

  const row = {
    first_name: clean(form.get('first_name'), LIMITS.first_name),
    last_name: clean(form.get('last_name'), LIMITS.last_name),
    email: clean(form.get('email'), LIMITS.email),
    phone: clean(form.get('phone'), LIMITS.phone),
    interest: INTERESTS.has(form.get('interest')) ? form.get('interest') : null,
    plan: PLANS.has(form.get('plan')) ? form.get('plan') : null,
    move_in: moveInValue(clean(form.get('move_in'), LIMITS.move_in)),
    source: SOURCES.has(form.get('source')) ? form.get('source') : null,
    message: clean(form.get('message'), LIMITS.message),
    form: FORMS.has(form.get('form')) ? form.get('form') : 'contact',
    variant: VARIANTS.has(form.get('variant')) ? form.get('variant') : null,
  };

  if (!row.first_name || !row.last_name || !looksLikeEmail(row.email)) {
    return json({ error: 'Please check your name and email address.' }, 400);
  }

  // The words: held as spam, it is kept for the dashboard and sent nowhere. The sender is
  // told it went, as a person would be, so a script learns nothing from the answer.
  const country = (request.cf && request.cf.country) || null;
  const verdict = spamCheck(row);
  if (verdict.hold) {
    await hold(env, { ...row, ts: now, country }, verdict);
    return json({ ok: true }, 202);
  }

  const out = await deliver(env, row, {
    ts: now, country, ip, ua: request.headers.get('User-Agent') || '', origin: new URL(request.url).origin, waitUntil,
  });
  // The one genuine failure: nothing was stored, so do not tell the visitor
  // it arrived. The form shows the phone number when this comes back.
  if (!out.ok) return json({ error: 'We could not save your message. Please call us.' }, 500);
  // 202 regardless: the lead is safe. notified and notify_err are what the
  // dashboard's banner reads, and they are the only place this failure shows —
  // from the visitor's side both outcomes look identical.
  return json({ ok: true, notified: out.notified }, 202);
}

/* Held as spam (_lib/spam.js): never emailed, never in the lead sheet or the counts. The
   dashboard lists them, with why, and can send one on; they are deleted after 30 days. The
   held table is in schema.sql, which the Worker applies by itself. */
async function hold(env, row, verdict) {
  try {
    await env.DB.prepare('DELETE FROM held WHERE ts < ?').bind(row.ts - HOLD_DAYS * 86400).run();
    await env.DB.prepare('INSERT INTO held (ts, score, reasons, data) VALUES (?, ?, ?, ?)')
      .bind(row.ts, verdict.score, verdict.reasons.join('; '), JSON.stringify(row)).run();
  } catch (err) {
    console.error('inquiry: could not keep a held enquiry:', err && err.message);
  }
}

/** One enquiry, saved and sent on: the table, the team's email, then (after the response)
 *  the visitor's confirmation, the lead sheet and Claude's read. Also how the dashboard sends
 *  on an enquiry that was held as spam by mistake (with no ip, so no first-touch lookup). */
export async function deliver(env, row, { ts, country = null, ip = null, ua = '', origin, waitUntil }) {
  let id;
  try {
    const res = await env.DB.prepare(
      `INSERT INTO inquiries
         (ts, day, first_name, last_name, email, phone, interest, plan, move_in, source, message, country)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      ts, today(new Date(ts * 1000)),
      row.first_name, row.last_name, row.email, row.phone,
      row.interest, row.plan, row.move_in, row.source, row.message,
      country,
    ).run();
    id = res.meta && res.meta.last_row_id;
  } catch {
    return { ok: false };
  }

  /* Attribution, written in its own statement after the lead is safe. A
     database from before these columns existed then still takes the lead; it
     just arrives without the "came via" line. */
  try {
    const t = (ip ? await firstTouch(env, ip, ua) : null) || {};
    Object.assign(row, {
      utm_source: t.utm_source || null, utm_medium: t.utm_medium || null,
      utm_campaign: t.utm_campaign || null, referrer: t.ref || null, landing: t.path || null,
    });
    await env.DB.prepare(
      `UPDATE inquiries SET form = ?, variant = ?, utm_source = ?, utm_medium = ?,
                            utm_campaign = ?, referrer = ?, landing = ?
        WHERE id = ?`,
    ).bind(row.form, row.variant, row.utm_source, row.utm_medium,
      row.utm_campaign, row.referrer, row.landing, id).run();
  } catch { /* stored either way */ }

  const sent = await notify(env, { ...row, id }, origin);
  await logEmail(env, 'notification', id, sent);
  try {
    await env.DB.prepare('UPDATE inquiries SET notified = ?, notify_err = ? WHERE id = ?')
      .bind(sent.ok ? 1 : 0, sent.ok ? null : (sent.error || 'Unknown error'), id).run();
  } catch { /* stored either way; these two columns are bookkeeping */ }

  // After the response, so the visitor never waits on either; the dashboard
  // shows how each went, or why it did not, whenever someone next opens it.
  // The visitor's own branded confirmation, with its unsubscribe link:
  if (waitUntil) waitUntil(confirmAndRecord(env, { ...row, id }, origin));
  // And a row in the leasing team's Google Sheet, when one is connected.
  if (sheetEnabled(env) && waitUntil) waitUntil(sheetAndRecord(env, { ...row, id, ts }));
  if (aiEnabled(env) && waitUntil) waitUntil(triageInquiry(env, id));
  return { ok: true, id, notified: sent.ok };
}

// No generic onRequest export: in Pages Functions it takes over every method
// and the method-specific handler above stops being called.
