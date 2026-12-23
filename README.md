# Charlotte Square — 50 Charlotte Street, Rochester NY

A fresh, bold marketing site for **Charlotte Square**, the 72-home apartment community at the heart of Rochester's East End, now managed by **Evolution24 Properties**. It replaces the dated Home Leasing site with a sleek, contemporary build: warm stone, deep ink, and a brick-red accent pulled straight from the building's panels, plus a squared "C" mark that echoes the sign on the façade.

No framework, no build step. Plain HTML, one stylesheet, one script. Open `index.html` in a browser and it works.

**The site ships in one style: Gallery.** Editorial white space, hairlines, serif
italics and framed photography, on Instrument Serif and DM Sans with an oxblood
`#7A1F12` accent. Every `<html>` carries `data-style="gallery"` and there is no
switcher.

Three other directions — Atelier, Dusk and the switcher itself — were built,
then archived rather than deleted. They are in `archive/`, with a restore guide.
Brick & Stone is not archived: it is the base layer Gallery overrides, so its
tokens are still load-bearing and live in `assets/css/main.css`. See *One style,
three archived* below.

## Pages

| URL | File | What it does |
|---|---|---|
| `/` | `index.html` | Hero with the LEED Gold seal, at-a-glance stats, intro, certified-green badges, residences preview, amenity bento grid, East End ticker, management intro, tour CTA |
| `/residences/` | `residences/index.html` | Filterable 1/2/3-bedroom floor plans, the open units from Rent Manager (`#available`), what's included, in-home features, FAQ |
| `/availability/` | `availability/index.html` | **Availability** in the menu: the open units from Rent Manager, lowest rent first, with bedroom and furnished filters, a price or size sort and Apply on each, the three floor plans, and a "nothing listed this minute" note pointing to leasing when there are none |
| `/residences/one-bedroom/` | `residences/one-bedroom/index.html` | One home type, in full: sizes, outdoor space, what comes with it, in-home features, the other two types, its own FAQ. Same for `two-bedroom/` and `three-bedroom/`; see *One page per home type* |
| `/amenities/` | `amenities/index.html` | Bento overview, detail rows (terrace, fitness, community room, pocket park), sustainability, gallery with lightbox |
| `/neighborhood/` | `neighborhood/index.html` | Walk/bike/transit, the Charlotte Street index, what's-near cards, near the Eastman School of Music (`#eastman`), Google map |
| `/story/` | `story/index.html` | The Charlotte story, podium cross-section diagram, the LEED Gold spec sheet (`#specs`), about Evolution24 |
| `/contact/` | `contact/index.html` | Working inquiry form, contact cards, resident portal, map |
| `/privacy/` | `privacy/index.html` | Privacy policy, accessibility statement, fair housing |
| `/tour/` | `tour-a/`, `tour-b/`, `tour-c/` | Booking page for ads, in three versions under test; see *The tour page test*. Not in the sitemap, `noindex` |
| `/admin/` | `admin/index.html` | The dashboard, behind a password |
| `/lobby/` | `lobby/index.html` | The lobby TV: photographs of Rochester, upcoming events, the time and weather, a news ticker. `noindex`, not linked; see *The lobby screen* |
| `404.html` | | Self-contained not-found page in the site's own look (inline CSS, absolute links, so it works at any depth) |

## Structure

```
index.html                 home
residences/ amenities/ neighborhood/ story/ contact/ privacy/   one index.html each (clean URLs)
404.html
assets/css/main.css        the whole design system (tokens → components → sections)
assets/js/main.js          header state, mobile drawer, reveal animations, ticker, plan filters, contact form
assets/img/                favicon.svg, og.png, and the photo slots listed below
assets/fonts/              self-hosted variable fonts + licenses
site.webmanifest .nojekyll
robots.txt sitemap.xml llms.txt      crawl surface (see SEO below)
_redirects vercel.json .htaccess     301s + security headers, in three host dialects
_headers                             Netlify / Cloudflare header block
.well-known/security.txt             RFC 9116 contact, regenerated each build
the-charlotte-story/ roc-the-east-end/ life-at-the-square/ contact-us/
                           redirect stubs, for hosts that honour none of the three
tour-a/ tour-b/ tour-c/    the three versions /tour/ chooses between
admin/ functions/ schema.sql wrangler.toml   dashboard, API and database (see Analytics)
brand/ tools/brand-kit/    the logo kit, and the scripts that draw it (not published)
package.json               one dependency, the Anthropic SDK, bundled into functions/
```

## Preview locally

```bash
python3 -m http.server 8000      # then open http://localhost:8000
# or
npx http-server -p 8000
```

## Deploy

The live site is the Cloudflare Worker `50charlottesquare` (setup in the launch
runbook below). Cloudflare's Workers Builds deploys every push to the branch it
is connected to, usually within a minute or two; nothing else needs to run. A
GitHub Pages workflow from the mock-up phase was removed in October 2026: the
site is not served from Pages, so it only failed on every push.

The site also works on Netlify, Vercel, Cloudflare Pages, or any static host: run `sh scripts/stage.sh` and publish the `public/` folder it produces. Never publish the repository root — see *Publish the website, not the repository* below.

## SEO and the domain migration

Everything below is generated by the build; edit the generator, not the output.

**One host, one spelling.** `SITE` in the generator is
`https://www.charlottesquareroc.com` and every absolute URL on the site is built
from it — canonical tags, `og:url`, `og:image`, the sitemap, the JSON-LD `@id`s.
The site currently answers on both `charlottesquareroc.com` and
`www.charlottesquareroc.com` with no redirect between them, and serves two
conflicting `rel="canonical"` tags per page. Pick `www` (that is what the sitemap
and the backlinks use), then make the apex 301 to it at the host. `.htaccess`
does this if you land on Apache; Netlify, Vercel and Cloudflare do it in the
dashboard.

**Redirects.** Four URLs from the old site have no equivalent here:

| Old | New |
| --- | --- |
| `/the-charlotte-story` | `/story/` |
| `/roc-the-east-end` | `/neighborhood/` |
| `/life-at-the-square` | `/amenities/` |
| `/contact-us` | `/contact/` |

They are written three times — `_redirects` (Netlify, Cloudflare Pages),
`vercel.json`, `.htaccess` (Apache) — plus a stub `index.html` at each old path
for GitHub Pages, which honours none of the three. Real 301s are configured to
answer before the stub is ever read. To add a redirect, add the pair to
`REDIRECTS` in the generator; all four files and the stub regenerate.

**Structured data.** Each page carries a single `application/ld+json` `@graph`
whose nodes reference each other by `@id`, rather than several disconnected
blocks. Every page declares `WebSite`, `RealEstateAgent` (Evolution24),
`WebPage`, `BreadcrumbList` and the `ApartmentComplex` — the building is what
the whole site is about, so no page should point at a `#property` node a crawler
on that URL cannot resolve. `/residences/` adds `FAQPage`, `/neighborhood/` an
`ItemList` of the Charlotte Street block, `/contact/` a `ContactPage`. The
`ApartmentComplex` carries the address, geo coordinates, unit count, year built,
amenity list and three `Apartment` children with bedroom counts and floor-size
ranges. Validate at <https://validator.schema.org/> after any change.

**Sitemap.** `sitemap.xml` carries `lastmod` and Google image-sitemap entries —
26 photographs with captions, which is how the building's photography gets into
image search. It is XML, not HTML: captions are escaped, because one bare `&`
makes Search Console reject the whole file rather than the one line.

**robots.txt** allows everything, names the sitemap, and explicitly allows
`GPTBot`, `ClaudeBot`, `PerplexityBot` and `Google-Extended`. For a building
looking for tenants, an assistant that answers "apartments near the Eastman
School" is a referral channel, not a threat.

**llms.txt** is a plain-language fact sheet at the site root — address, leasing
contact, unit mix, what is included, the block. Assistants quote prose far more
readily than they parse JSON-LD, and it is the one place that states plainly
that there is *no resident roof access*, so the "rooftop terrace" language in
old listings stops being repeated.

### Ranking for "luxury apartments Rochester NY"

Until September 2026 the word **luxury** appeared on this site zero times. It said
*upscale* in twenty-six places instead. A search engine treats those as related
but not equal, and "luxury apartments Rochester NY" is the phrase renters
actually type. The term is now in the home title, its meta description, the
intro `<h2>`, the lead paragraph, the footer on every page and the JSON-LD
description, plus the residences and amenities titles — at 0.14–0.33% of visible
words per page, which is natural usage rather than the 2%+ that reads as
stuffing. Nothing false was claimed: the building is 2016-built and
LEED Gold certified, with stone countertops, stainless appliances and private
outdoor space in every home.

In October 2026 the home title moved the search to the front ("Luxury
Apartments in Downtown Rochester, NY | 50 Charlotte Square"), and the home page's
`<h1>` became the line above the headline, "Luxury apartments in Rochester’s East
End". "Live above it all. Steps from everything." still looks exactly as it did;
it is a `<p class="hero__title">` now, so the page's one heading says what and
where.

**What that does and does not buy.** On-page work decides whether a page is
*eligible* for a query and how well it answers it. It does not decide the
ranking on its own, and no one can promise a position. For this phrase
specifically, three things outside this repository matter more than anything in
it:

1. **The Google Business Profile.** A local query like this returns a map pack
   above the organic results. A single-address building is exactly what that pack
   is built for, and you cannot appear in it without a claimed, correct profile.
   This is the single highest-leverage item on the whole list.
2. **The aggregators.** Apartments.com, Zillow, Rent.com and ApartmentFinder
   occupy most of page one for generic "luxury apartments <city>" queries. A
   single-property site rarely displaces them for the head term. It wins the
   longer, higher-intent ones — "luxury apartments East End Rochester", "luxury
   apartments downtown Rochester with parking", "Charlotte Square Rochester" —
   and those convert better anyway. Being accurate and complete *on* the
   aggregators is part of the strategy, not a competitor to it.
3. **Reviews and links.** Resident reviews on the Business Profile, and links
   from Rochester sources — the East End business association, the Inner Loop
   coverage, SWBR's project page, Evolution24's own site — are what move a
   local result. There is no on-page substitute.

Realistic target: page one for the East End and brand-qualified variants within a
few months of the cutover, and a map-pack slot once the profile is live. The
unqualified head term is a longer campaign.

### The name: Charlotte Square (at the East End)

The building's name matches its Google Business Profile, "Charlotte Square at the
East End", and the logo: that is how Google ties the website to the profile, and
"Charlotte Square" is what people search. (From September to December 2026 the
site said "50 Charlotte Square" instead; the profile never did, and the mismatch
weakened both.) So: the JSON-LD `ApartmentComplex` is "Charlotte Square at the East
End" and the `WebSite` "Charlotte Square", each with the other names, "50 Charlotte
Square" among them, as `alternateName`s; the home page title leads with "Charlotte
Square at the East End"; every other title, meta description, `og:site_name`, the
manifest, `llms.txt`, the photo descriptions, the sitemap's image captions and the
copy say "Charlotte Square". The street address stays "50 Charlotte Street". If the
profile's name ever changes, change these with it.

Two things never change: the wordmark stays "Charlotte Square at the East End"
(so the logo's accessible name matches what it shows), and the postal address
is always 50 Charlotte Street. "Charlotte Square" is never written as a street,
so no one types it into a map. If the Google Business Profile is claimed, using
the same name there keeps the listing and the site agreeing.

### The SEO pass, 21 September 2026

A second pass, against the live SERP rather than against theory. What actually
ranks for **"luxury apartments Rochester NY"** today, in order: Apartments.com,
Zillow, 933 The U (Morgan Properties), Ethan Pointe, Excelsior Communities,
Dunnwood Green, VIDA Rochester, The Linc, **300 Alexander**, Redfin.

Two things fall out of that list. The aggregators hold the top two and are not
going to be displaced by a single-property domain. But **seven of the ten are
single-property sites**, so page one is reachable; it is the first two slots that
are not. And 300 Alexander is the direct comparison — East Avenue at Alexander
Street, the same East End, the same renter. It is the site to measure against,
not Zillow.

**Five of seven meta descriptions were over length.** Google truncates around
155 characters; the home page description ran 225 and the story page 214, so both
were being cut mid-sentence in results. All seven are now 139–155, with the
category term moved to the front where truncation cannot reach it.

**The amenities page contained no local or category term at all.** Not
"apartment", not "Rochester", not "East End" — 568 words about "the terrace" and
"the gym" with nothing to say where they were. Title and meta carried the terms;
the body did not, so the page could not rank for anything local. Fixed in the
hero lead and the closing call to action, in the page's own voice.

**The residences page had the word "apartment" nowhere in its body.** It sells
"homes" and "residences" throughout, which is the right voice for the building
and stays. But it is the page for "1, 2 and 3 bedroom apartments Rochester", and
it now says the word renters actually type, twice.

**The apex redirect was missing from two of the three host dialects.** `.htaccess`
had forced one host from the start, via `%{HTTP_HOST}`. `_redirects` (Netlify,
Cloudflare Pages) and `vercel.json` did not, and this site is documented as
deployable to all of them. Serving on both `charlottesquareroc.com` and
`www.charlottesquareroc.com` splits every ranking signal between two URLs Google
reads as separate pages, and it is the largest technical problem on the site.
All three dialects now force `www` before anything else. GitHub Pages cannot do
host redirects in-repo; there, set the custom domain to `www` and let GitHub
redirect the apex.

**Schema.** Added `hasMap` on the property, and `logo` plus `areaServed`
(Rochester, Syracuse, Geneva) on Evolution24 so the management company can
resolve to a knowledge panel.

**Rent is now published.** Gianni sent the building's own Apartments.com listing,
refreshed there five days before it was read on 21 September 2026: **$1,750 –
$3,695**, 1–3 bd, 1–2 ba, 765–1,640 sq ft. The last three match this site exactly,
which is what makes the first one safe to use. It is now the `priceRange` on the
property, a stat in the home page row, a dated line under the floor plans, and a
line in `llms.txt`. `RENT_MIN`, `RENT_MAX` and `RENT_AS_OF` are single constants in
the generator so the four cannot drift apart.

**No per-plan pricing.** The listing publishes a property-level range only. A
"from $X" on each floor-plan card would have to be inferred, and it would be
stale within a month. The cards still say *Pricing on request*, which is true.

The rent stat took the row back over five columns, so the `24/7` stat came out —
the "24/7 emergency maintenance" feature block repeats it verbatim a screen
below, so nothing was lost.

**Office hours are now published.** Monday to Friday, 8 am to 4 pm, confirmed by
Gianni on 22 September 2026 — the Apartments.com listing showed "Open 8am – 4pm
Today" and he supplied the days. That is `openingHoursSpecification` on the
property (`Place` carries the field, and `ApartmentComplex` is a `Place`), the
line on the leasing card, the line under the phone number in the home page hero,
and a line in `llms.txt`. `OFFICE_DAYS`, `OFFICE_OPEN`, `OFFICE_CLOSE` and
`OFFICE_HOURS_TEXT` are constants, like the rent, so the four cannot drift.

The hours first went onto the Visit card as well, which put the same sentence in
two cards stacked directly on top of each other. The Visit card is the address
and the directions link; the Leasing agent card is the phone number and when
somebody is behind it. Hours live on the second one only.

**One rich-result field is left.**

| Field | Needs | Effect |
| --- | --- | --- |
| `aggregateRating` | Real resident reviews. The Apartments.com listing reads **"Be the First to Rate & Review"** — the building has none, anywhere | Stars in the result. **Never fabricate this.** Invented review markup is a manual action, and in a housing context it is fraud |

Zero reviews is now the only thing standing between this site and a complete
rich result, and it is the one item on the whole list that only residents can
fix. Nothing in this repository can substitute for it, so asking them is worth
starting now.

**The second phone number is not an error.** The listing shows (585) 514-5945,
which is not the (585) 748-5588 on this site. It is an alternate line,
confirmed by Gianni; the site publishes one.
Do not "correct" either.

**Not done, deliberately.** No doorway pages for "downtown Rochester apartments",
"apartments near Eastman School of Music" and the like. Thin pages built for a
keyword are a documented way to lose rankings rather than gain them. The same
intent is better served by the neighborhood page, which has the one thing no
aggregator has: a real, verified index of the block.

### After the cutover

1. Verify `www.charlottesquareroc.com` in Google Search Console and Bing Webmaster Tools, submit `sitemap.xml`, and use the URL Inspection tool on each of the seven pages.
2. Confirm the apex 301s to `www` and that all four old URLs land on their replacement — `curl -sI https://charlottesquareroc.com/the-charlotte-story` should show a single 301 chain ending in 200.
3. Watch Search Console → Pages for "Duplicate, Google chose a different canonical" for a fortnight. It is the symptom the two-canonical bug leaves behind, and it should clear.
4. On the Apartments.com listing itself: the description is still Home Leasing's
   copy — *"Charlotte Square is all about convenience and fun"* — and the
   breadcrumb files the building under **Downtown Rochester**, not the East End.
   The breadcrumb is worth leaving alone, because "downtown Rochester apartments"
   is a term the aggregator already ranks the building for; the description is
   worth rewriting.
5. Claim and correct the third-party listings. Apartments.com, Homes.com and ApartmentFinder still name Home Leasing as manager, carry the old phone number, and describe a rooftop terrace. They outrank the site for the building's own name, so they are the first thing a prospect reads.
5. Create or claim the Google Business Profile at 50 Charlotte Street with the leasing number, (585) 748-5588, and the `www` URL. For a single-address building this moves more than anything on the site.

## Security

Generated by the build. Edit the generator, not the output.

**The policy is derived, not typed.** Two inline `<script>` blocks live in the
`<head>` — the `js` class flag and the style bootstrap — because both must run
before first paint or the page flashes unstyled. Both are SHA-256 hashed at
build time from the same string that emits them, so the hash cannot drift from
the script. A drifted hash fails closed: the page just stops working.

```
default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self';
script-src 'self' 'sha256-…' 'sha256-…'; style-src 'self'; img-src 'self' data:;
font-src 'self'; connect-src 'self';
frame-src https://www.google.com https://maps.google.com;
manifest-src 'self'; upgrade-insecure-requests; frame-ancestors 'none'
```

Note what is *not* there: no `'unsafe-inline'`, on either scripts or styles.
Getting `style-src` there meant moving 39 `style=""` attributes into
`main.css` and deleting 28 `onerror=""` attributes, which CSP blocks even when
the inline script hashes are allowed. `main.js` now carries that image fallback
as a delegated capture-phase listener plus a startup sweep — the listener
catches failures after the script runs, the sweep catches the ones that already
fired while the parser was working, because `error` does not replay.

With `'unsafe-inline'` a CSP is decoration; an injected
`<span style="position:fixed;inset:0">` still lands. Without it, it cannot.

Programmatic styling (`el.style.setProperty`) is untouched by CSP, so the
slideshow's `--slide-ms` and the lightbox transforms still work.

**Eight headers**, written in three host dialects — `_headers` (Netlify,
Cloudflare Pages), `vercel.json`, and `.htaccess` (Apache, `Header always set`
so they survive error responses):

| Header | Value |
| --- | --- |
| `Content-Security-Policy` | above |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains; preload` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `Cross-Origin-Resource-Policy` | `same-origin` |
| `Permissions-Policy` | camera, mic, geolocation, payment, USB and nine others denied |

> **GitHub Pages cannot set headers — any headers.** It will serve the
> `<meta http-equiv="Content-Security-Policy">` fallback the build also writes,
> and nothing else: no HSTS, no `X-Frame-Options`, no `Permissions-Policy`, and
> no `frame-ancestors` (a meta CSP silently ignores it, which is why the meta
> version omits it). Deploying to Cloudflare Pages, Netlify or Vercel — all free
> at this size — is what turns the other seven on. Since the site is moving to
> `charlottesquareroc.com` anyway, that is the moment to choose one.

**Two ways to break this later, both silent:**

1. **Adding a form endpoint.** `connect-src 'self'` blocks the `fetch()` to
   Formspree or Basin. Add that origin to `connect-src` in the generator at the
   same time you set `data-endpoint`, or the form fails with a console error and
   no visible symptom.
2. **Adding any third-party script** — analytics, a chat widget, a tour
   scheduler. It needs its origin in `script-src`, and most such tags also want
   `'unsafe-inline'`, which gives back everything above. Prefer a tag that ships
   a single external file.

`/.well-known/security.txt` follows RFC 9116 and points at the contact page
rather than an inbox, so no address is published in the clear. Its `Expires`
is stamped one year out on every build — an expired file is worse than none, so
rebuild before it lapses.

The site sets no cookies, loads no analytics, and pulls nothing from a third
party except the Google Maps embed, whose `referrerpolicy` is now `no-referrer`
(it was leaking the full page URL to Google on every view).

### DNS hardening

Not in the repo — these are registrar records, and they matter more than
anything above. Rental-listing fraud works by impersonating a leasing agent,
and a domain with no SPF or DMARC can be spoofed by anyone.

This domain currently sends no mail at all (the contact form opens the
visitor's own mail client), so lock it shut:

```
charlottesquareroc.com.              TXT  "v=spf1 -all"
_dmarc.charlottesquareroc.com.       TXT  "v=DMARC1; p=reject; aspf=s; adkim=s; rua=mailto:<inbox>"
*._domainkey.charlottesquareroc.com. TXT  "v=DKIM1; p="
```

If leasing later sends mail from this domain, SPF and DKIM must be widened to
the sending platform *before* DMARC stays at `p=reject`, or that mail starts
bouncing.

Also add a CAA record so no other certificate authority can issue for the
domain — but confirm your host's CA first, because a wrong CAA record breaks
certificate renewal rather than failing loudly:

```
charlottesquareroc.com.  CAA  0 issue "letsencrypt.org"
```

### Verifying after deploy

```bash
curl -sI https://www.charlottesquareroc.com/ | grep -i "content-security\|strict-transport\|x-frame\|referrer\|permissions"
curl -s  https://www.charlottesquareroc.com/.well-known/security.txt
```

Then run the domain through <https://securityheaders.com> and
<https://observatory.mozilla.org>. Load every page with the console open and
confirm zero CSP violations — the build is verified that way before each
commit, across all seven pages and four styles.

## Analytics and the admin dashboard

First-party, on Cloudflare Pages Functions and D1. Nothing about a visitor
leaves Cloudflare and no third party is involved, which is also why the
Content Security Policy needed no loosening — the collector is same-origin, so
`connect-src 'self'` already covered it.

### Why it needs a backend at all

A login written in JavaScript on a static host is not a login. Its credentials
ship to the browser in a file anyone can read, and the page it guards can be
fetched directly. The gate here is `functions/admin/_middleware.js`: without a
valid session the dashboard HTML is never sent. The bytes do not leave
Cloudflare. That is the part a client-side gate can never do.

| File | Does |
| --- | --- |
| `functions/_lib/auth.js` | PBKDF2 password check, HMAC session cookie, visitor hashing |
| `functions/_lib/stats.js` | Every number on the dashboard, and the tour test's arithmetic |
| `functions/_lib/ai.js` | Claude: enquiry summaries and the plain-English read. Optional |
| `functions/admin/_middleware.js` | Serves the sign-in page instead of the dashboard when there is no session |
| `functions/api/collect.js` | Records one pageview or event |
| `functions/api/login.js` | Password → signed session cookie, throttled per IP |
| `functions/api/logout.js` | Clears it |
| `functions/api/stats.js` | The whole dashboard payload, session-gated |
| `functions/api/insights.js` | Claude's read of the dashboard, one saved per range per day |
| `functions/api/triage.js` | The dashboard's "Summarise with Claude" button |
| `functions/tour/index.js` | Serves `/tour/`: picks version A, B or C for each visitor |
| `functions/_lib/report.js` | Report periods, the snapshot, and the shared report page |
| `functions/api/reports.js` | Make, list and stop sharing reports. Session-gated |
| `functions/r/[token].js` | `/r/<token>`: a shared report, readable without signing in |
| `assets/css/report.css`, `assets/js/report.js` | The report page, on screen and on paper |
| `admin/index.html`, `assets/js/admin.js` | The dashboard |
| `assets/js/analytics.js` | The tracker on every page |
| `schema.sql` | Six tables, and the upgrade for a database made before campaigns |
| `tools/hash-password.mjs` | Makes a password, its hash, the session secret and the visitor salt |

### Setup

```bash
wrangler d1 create charlotte-analytics                              # id → wrangler.toml
wrangler d1 execute charlotte-analytics --file=./schema.sql --remote
node tools/hash-password.mjs                                        # makes the password, prints all three values
# Or in the dashboard: the Worker → Settings → Variables and Secrets → Add, type Secret
wrangler secret put ADMIN_PASSWORD_HASH
wrangler secret put SESSION_SECRET
wrangler secret put VISITOR_SALT
```

Then `/admin/` asks for the password. Sessions last 12 hours; six wrong
attempts locks that IP out for fifteen minutes.

The password is never stored, here or anywhere — only a PBKDF2 hash in a
Cloudflare secret. Nothing in this repository grants access to anything.

**Why 10,000 iterations and not OWASP's 600,000.** Cloudflare's free plan stops
a request after 10 ms of CPU. PBKDF2 at 210,000 rounds measured about 97 ms, so
sign-in would have failed in production every time while working perfectly on a
laptop; 10,000 rounds is about 5 ms on a slow core. Stretching only slows down
someone who already holds the hash, and here that means someone inside the
Cloudflare account, where secrets are write-only. What protects the password is
its randomness: run with no argument, the tool makes one of about 79 bits,
which no cracking rig reaches at any iteration count, and it refuses a
hand-picked one under 16 characters. On Workers Paid the count can go back up;
it travels inside the hash, so old and new hashes both keep working.

### What it records, and what it refuses to

Per hit: timestamp, path, referrer **host** (never the full URL, which carries
search terms and session tokens), country, device class, which design style was
active, and a visitor hash. On the page someone lands on, also the three
campaign tags from the link they followed (`utm_source`, `utm_medium`,
`utm_campaign`, lowercased and capped), and on `/tour/` which version they saw.

That hash is `SHA-256(day + server salt + IP + user agent)`, truncated. It
groups one person's hits within a day and becomes a different value at
midnight. It cannot be reversed to an IP and cannot be followed across days.
**No cookie is set, no IP is stored, and nothing is written to the visitor's
browser** — which is why the site needs no consent banner. The cost of that
choice is that "visitors" cannot be de-duplicated across days, so the dashboard
says so on the panel rather than quietly overcounting.

Named events are the reason to run this in-house rather than read someone
else's chart: `phone_click`, `portal_click`, `plan_view` (with the floor plan),
`gallery_open`, `map_click`, `outbound`, and `form_start`, the first touch on an
enquiry form. Enquiries themselves are counted from the `inquiries` table, not
from a browser event, so the count cannot disagree with the list.

An explicit Do Not Track or Global Privacy Control signal is honoured. Nothing
collected is personal, so this is a choice rather than a duty — flip
`HONOUR_DNT` at the top of `assets/js/analytics.js` if the leasing numbers need
to be complete.

`analytics.js` is self-contained: delete the file and its `<script>` tag and
the site is exactly as it was.

### Campaigns: which ad or post brought the enquiry

The dashboard's **Make a tracking link** box tags a link with
`utm_source`, `utm_medium` and `utm_campaign`. Use a new campaign name for each
ad, post, email or flyer (a QR code is just the link), and each gets its own row
under **Campaigns** with visitors, enquiries and the rate between them.

No cookie carries this to the form. When an enquiry arrives, `/api/inquiry`
looks up the same visitor's first pageview that day (or the day before, for a
form sent just after midnight UTC) by the same daily hash, and copies its tags,
referrer and landing page onto the enquiry. Two consequences, both deliberate:
someone who clicks an ad on Monday and writes on Wednesday is not linked to the
ad, and someone who blocks analytics is never linked to anything. **Where
enquiries come from** counts visitors and enquiries by the same rule, so a row
compares like with like.

### The tour page test (A/B/C)

`/tour/` is a booking page in three versions: A leads with booking a tour, B
with the price (from $1,750, parking included), C with the neighborhood. Send
ads and posts there. `functions/tour/index.js` picks a version per visitor per
day from a hash of the day, salt, IP and user agent, so there is no cookie and
a reload shows the same version. The three files are `/tour-a/`, `/tour-b/` and
`/tour-c/`; opened directly, or previewed with `/tour/?v=b`, they are not
counted.

The dashboard shows each version's visitors, form starts, enquiries and its
**chance of being best**, computed exactly from Beta posteriors rather than
eyeballed from rates. It says "too early to call" until there are 10 enquiries
and 100 visitors per version, and names a winner only at 95%. When one wins,
point the ads at that version's copy and retire the others; the pitch is the
only difference between them.

### Claude, optional

With an `ANTHROPIC_API_KEY` secret on the Worker, two things switch on.
Without it, nothing changes and nothing is sent anywhere.

Make the key inside one workspace: Claude Console → **Settings → API keys →
Create key**, and pick a workspace (the Default Workspace is fine). A key that
covers several workspaces has to name one on every request, and the dashboard
says so ("not tied to a workspace"). Either replace it with a key made inside a
workspace, or keep it and add that workspace's ID (it starts `wrkspc_`; see the
ID column under **Settings → Workspaces**) as a second secret,
`ANTHROPIC_WORKSPACE_ID`.

- **Each enquiry** gets a one-line summary, topic tags, a spam flag and a
  draft reply, shown on its card in the dashboard. The draft is a text box to
  edit and send yourself; nothing is ever sent automatically. Claude sees the
  first name, the form's choices and the message, never the surname, email,
  phone or country. The prompt carries the fair housing rules: it never infers
  or mentions anything about who someone is, never scores or ranks people, and
  treats the message as text to summarise rather than instructions.
- **In plain English**, at the top of the dashboard, is a button that sends the
  period's aggregate numbers (no enquiry text, no person) and gets back a
  headline, three to five observations and up to three things to try. One read
  is saved per date range per day.

Both use `claude-opus-5` through the official SDK (`@anthropic-ai/sdk`, the
repository's one dependency; Cloudflare installs and bundles it at build time).
Server-side fallback is on, so a request that model declines is retried on the
model Anthropic recommends for that case instead of coming back empty. At this
building's volume the cost is small: a few cents per enquiry and per read.

The facts Claude may use in a draft (rent range, what is included, hours) are
written into `functions/_lib/ai.js`. **When the rent or the office hours change
on the site, change them there too.**

### Reports: daily, weekly, monthly

The **Reports** panel makes one page for a day, a week (Monday to Sunday) or a
month. Pick one and press **Create report**; it gets its own address,
`/r/<random>`, which a colleague can open without signing in. The page has
**Save as PDF**, which is the browser's print dialog with a layout made for
Letter paper, and **Copy link**.

- **On it:** visitors, enquiries, the share of visitors who enquired and phone
  taps, each against the period before (or the same days of it, while a period
  is still running); Claude's plain-English read when the key is set; visitors
  and enquiries by day; sources, campaigns, the tour test, the funnel, what
  people asked about, floor plans and the most viewed pages.
- **Never on it:** a name, an email address, a phone number or a message. A
  link is made to be forwarded, so the page holds totals only.
- **A snapshot.** A report shows the numbers as they were when it was made. A
  finished week asked for twice returns the same link; a "so far" report makes
  a new one each time.
- **Stop sharing** deletes the snapshot, and its link answers "not available"
  from the next request on. Links do not expire on their own.
- The address carries 128 random bits, so a report cannot be found by guessing;
  `/r/` is disallowed in `robots.txt` and every report page sends `noindex`,
  `no-referrer` and `no-store`.

### The two charts

Traffic and enquiries are drawn as **two charts sharing an x-range, never one
chart with two y-axes**. Pageviews run in the hundreds and enquiries in single
digits; any shared scale would either flatten the enquiries to nothing or
exaggerate them into a lie.

The series colours were picked by running the palette through a colour-vision
validator, not by eye: `#A93B3F` and `#1B6FC2` on white, re-stepped to
`#C9565A` and `#4A93D6` for the dark surface — dark mode is its own pair, not
an inversion. Both pass the lightness band, chroma floor, CVD separation,
normal-vision floor and contrast checks. Identity never rests on colour alone:
there is a legend, the final point of each line is directly labelled, and every
number on the page also exists in a table below.

### Costs and limits

Free at this traffic. Cloudflare's free tier covers 100,000 Function requests a
day and 5 million D1 row reads a month; a building this size will use a
rounding error of both. The limit that actually bites on the free plan is CPU:
10 ms per request. Sign-in was the one thing over it, which is why the password
hash uses 10,000 iterations (see Setup). Waiting on D1, email or Claude is not
CPU time, and loading the code at startup counts against a separate 1-second
limit, not the 10 ms. The `events` table grows by one row per pageview — at
5,000 views a month that is 60,000 rows a year, far inside the 5 GB limit.
There is no pruning job because there is nothing yet to prune; add one if this
ever runs across all eleven properties.

## Rent Manager: live availability

The Availability page (in the menu), the residences page and each home-type page list the units that are open now
or opening soon, with their rent, size and date, each with an Apply button that
opens Evolution24's own application in Rent Manager
(`https://evolution.twa.rentmanager.com/ApplyNow?locations=&unitID=<id>`, the
format the old site used). The plan cards on every page change from "Pricing on
request" to "From $X · N open now or soon". With no list, or no script, the
pages read exactly as before.

**The list is in the page itself.** Search engines that do not run scripts, and
the assistants that answer apartment questions, read a page as it arrives; when
only `main.js` drew the list, they read "Nothing is listed as open this minute"
while a dozen homes were open. The Worker now serves the home, residences,
home-type and availability pages (`run_worker_first` in `wrangler.toml`) and
writes the current units and the plan cards' "From $X" into the HTML on the
way out (`functions/_lib/units-html.js`, the same markup `main.js` draws). Those
pages carry `data-units-rendered` on `<html>`, and `main.js` then only wires up
the filters. If the list cannot be read, the page goes out as built and
`main.js` fills it in as before.

Every list runs lowest rent first (a home without a rent last). The
Availability page adds filters above it: bedrooms, furnished or unfurnished,
and a sort by price or size, either way round (a home without that number goes last). The filters combine, and the
furnished one shows only while a furnished home is on the list. Furnished homes
also carry a **Furnished** tag beside the unit number. Rent Manager has no
furnished field the site can read, so the leasing team marks one in the unit's
name: "322-F" shows as "Unit 322" with the tag (`FURNISHED` in
`functions/_lib/rentmanager.js`). Take the "-F" off and the tag goes.

**Keeping the list right, from Rent Manager.** Nothing about a unit is edited
on the site; it all follows Rent Manager within half an hour, or at once with
**Refresh now** in the dashboard's Rent Manager panel.

- *Rented:* turning the unit's **Show On Web** to No in Rent Manager takes it
  off, whatever its status says (it is a user-defined field on the unit, beside
  *Show on Zillow?*); Yes, or blank, lists it again by its status. Entering the
  new resident's lease or move-in takes it off too. Show On Web counts only
  while some unit says Yes, so one left at No everywhere, as it was at first,
  cannot empty the list; if it cannot be read, the refresh stops and the list
  stays as it was. The dashboard's Rent Manager status names the homes it kept
  off (`web.keptOff`). A unit that must come off by hand goes in
  `HIDDEN_UNITS` in `functions/_lib/rentmanager.js` (now 321).
- *A price ahead of Rent Manager:* `PRICE_UPDATES` in the same file shows a new
  rent only while Rent Manager still reports the old one (314: $3,095 to $2,795,
  and 218: $3,295 to $3,995, December 2026; 307's of
  October came out in December, when the worksheet had it back at $2,495; 212:
  $2,695 to $2,295, a special, ended November 15). `FURNISHED_UNITS` tags a furnished home whose
  name lacks the "-F" (307).
  Once Rent Manager has the new price, take the entry out.
- *A special:* `SPECIAL_UNITS` puts a filled **Special** tag beside the unit
  number (212, at $2,295, from October 2026). Take it out when the deal ends.
- *Holiday pricing (through December 31, 2026):* while `HOLIDAY_UNTIL` has not
  passed (Rochester's date), every list on the site shows **only** the homes in
  `HOLIDAY` in `functions/_lib/rentmanager.js`, at the leasing team's rents,
  layouts and sizes (218, 314, 320), never above the home's rent in Rent Manager, each with a
  filled **Holiday pricing** tag (except a home with `full: true`, listed at a new full
  rent ahead of Rent Manager with no tag: 218 at $3,995, December 23) and the note "Holiday pricing, good through
  December 31 while available" above the list. A home with `ami: true` carries
  an **Income-restricted** tag and the note says household income limits apply.
  224 and 308 (leased December 10) and 301 and 402 (leased by December 14) were taken out of `HOLIDAY` by hand,
  ahead of Rent Manager: take a leased home out the same way.
  "While available" is Rent Manager's: a holiday home drops off as soon as it is
  spoken for there (lease or move-in entered, Vacant-Rented, pre-leased). Show
  On Web is not applied to these, because the leasing team named them.
  On January 1 the normal list and prices come back with nothing to remove.
  `/api/units` reports each holiday home's Rent Manager status under
  `live.overrides.holiday`.
- `/api/units` reports, under `live.overrides`, what Rent Manager says for each
  of these by hand and whether it still changes anything.
  So does any status that says it is spoken for (Vacant-Rented, Notice-Rented,
  pre-leased), or one that takes it off the market (Model, Down, Hold).
- *Price:* the site shows the unit's current market rent. A new amount with a
  start date in the future does not show until that date.
- *Size:* the unit's own square footage. Where that is blank, the unit type's
  is used; where both are blank, the site shows no size.

**How it flows.** A schedule (`[triggers] crons` in `wrangler.toml`, at 7 and 37
past each hour) runs `scheduledRefresh()` in `functions/_lib/rentmanager.js`: it
signs in to Rent Manager's Web API (`POST /Authentication/AuthorizeUser`, then the
`X-RM12Api-ApiToken` header), reads Charlotte Square's units, keeps only the open
ones, and saves the list in D1 (`rm_cache`). Pages read that copy through
`/api/units`, cached five minutes at the edge, so a visitor never waits on, or
spends, a Rent Manager call. Rent Manager limits calls per hour for the whole
company; a refresh uses two, about four an hour.

**Asking for the right fields.** By default Rent Manager sends only a unit's
ID, property, name and sort order; everything else has to be asked for by
name, and the list of names is behind its help-page login. The first live
checks showed how this company's Rent Manager behaves: it ignores field names
it does not know, refuses embeds it does not know (404 "Unspecified Error";
`MarketRents` is one), and returns an embed only when it is named in `fields`
as well as `embeds`. It accepts `UnitType`, `UnitStatuses`,
`CurrentOccupancyStatus`, `CurrentUnitStatus` and `CurrentMarketRent`
(`KNOWN_EMBEDS`). So the check asks for every likely name at once, then the
same with the fields inside the embeds named (`UnitType.Bedrooms` and so on),
keeps whichever brings back more, and every refresh asks for exactly that:
about eight calls, once. A deploy that changes how the check works
(`DISCOVERY_VERSION`) runs it once by itself, at most once an hour.

**How Rent Manager reports it here.** With the Units privilege, a unit comes
back with its unit type (bedrooms and baths; named like "1B/1B", which is read
when the counts are blank), its current market rent, and an occupancy record:
`OccupancyType` (`CurrentOccupant`, or an empty record for a vacant unit) with
expected move-out and notice dates. The unit's own size and room fields are
usually 0, which is read as "not filled in". Who occupies a unit is never read.
The status keeps the counts behind each run (numbers only), and the first list
goes on the site by itself only when under a quarter of the building reads as
open; more than that waits for a person.

**What counts as open.** Vacant units ("Available now", or their date if it is
still ahead), units being made ready ("Opening soon", or their date), and units
on notice with a move-out date still to come. Never a unit marked rented or
leased (Vacant-Rented, Notice-Rented, pre-leased), a model, a down unit, or one
whose status cannot be read. Exact rents, unit numbers and Apply links are shown,
as Evolution24 asked.

**Privacy.** Only unit details are read or kept: number, bedrooms, baths, size,
rent, status and date. Lease and tenant data is never requested, and the
connection check's field summary never copies values from fields that could hold
a person's details or free-text notes.

**Settings** (Worker → Settings → Variables and Secrets in Cloudflare):

| Name | What it is |
|---|---|
| `RM_USERNAME`, `RM_PASSWORD` | Secrets. The website's own Rent Manager user: Web API access, read-only, properties and units only. It needs the **Units** privilege: without it Rent Manager still lists the units but sends only their numbers, and refuses status requests with "Insufficient privileges. Required privilege: Units." |
| `RM_COMPANY` | Optional. The company code in Rent Manager's addresses; `evolution` unless set |
| `RM_LOCATION_ID` | Optional. Only for a company with more than one location |
| `RM_PROPERTY_ID` | Optional. Charlotte Square is `12` unless set |
| `RM_BASE_URL` | Local tests only, to point at a stand-in |

**Turning it on, in order.**

1. Add `RM_USERNAME` and `RM_PASSWORD` as secrets. Nothing else changes yet.
2. Dashboard → Rent Manager → **Check connection**. It signs in, records what a
   unit looks like in this company's Rent Manager (field names and types only),
   and fetches a first list into the preview.
3. The first time a refresh finds open units, the list goes on the site by
   itself; **Show on website** turns it off, and once set by hand that choice
   stands. If the preview is empty or wrong, open "What a unit looks like in
   Rent Manager", **Copy**, and send it to whoever maintains the site:
   `normalize()` in `functions/_lib/rentmanager.js` maps those fields, and Rent
   Manager's field reference is behind a login, so the first real check is
   where the mapping is confirmed. For two hours after a check the same summary
   (names and types, never resident data) is also readable at
   `/api/units?fields`, and `/api/units` always carries a wordless health line
   (`live`: set up, last run, worked, Rent Manager's status code if not).

**When only unit numbers come back.** That is the missing Units privilege.
The dashboard says so in words; once the privilege is added, press Check
connection, or wait: a check that found only numbers is redone by the schedule
once it is an hour old.

**When something fails.** The dashboard says what Rent Manager answered, in
words. The site keeps showing the last good list for up to a day, then falls
back to "Ask about availability". Rent Manager goes down for maintenance now
and then (it answers 503, "Database updates are in progress"), so a failing
refresh emails only once it has failed for three hours, or at once if Rent
Manager refused the sign-in or a privilege, which will not fix itself. One
email per outage, and an all-clear when the list updates again. It goes to
`ALERT_TO` (a Worker variable, comma-separated) if that is set, otherwise to the
leasing inbox, `LEAD_TO`.

## Photos

Every image is a **slot**: a fixed filename in `assets/img/`. Drop a file in and
the site uses it; take one away and the slot becomes art-directed gradient art
labelled with the filename it wants. That is not a failure state — it is how the
shot list below stays honest.

### What was removed, and why

An audit in September 2026 cut the library from 33 files to 21 photographs. Twelve
more arrived from the owner's listing and the library now stands at **32**,
this time with no duplicates: every candidate is hashed against the whole library
before it is slotted, and every batch so far has been checked at 9× for a
watermark.

**Five interiors were pulled, then restored.** They were removed on the reasoning
that oak cabinets and ceiling fans could not belong to a building whose lobby is
reclaimed wood and whose copy promises nine-foot ceilings. That was wrong.
Photographs of the lobby — with Chick'n Out's red doors visible through the
window, so unarguably this block — show the units do have exactly those finishes.
The units are simply more conventional than the common areas.

Two are still worth a look from someone who has been inside: `plan-2br.jpg` shows
black appliances where every confirmed frame is stainless, and
`residence-living.jpg` shows a sliding door onto a fenced ground-level lawn that
the aerial says this building does not have.

**The pocket park was one photograph in two crops.** `pocket-park-summer.jpg` is
a tighter framing of `hero-park.jpg` — one afternoon, one shutter press. The hash
pass put them 23% apart because the crop differs, exactly the way it missed
`gallery-05` against `hero-exterior`. Both files stay, because every amenity on
that page pairs a bento tile with a detail section and every other pair uses two
genuinely different frames — terrace with terrace-evening, fitness-center with
fitness-rig, community-room with leasing-lounge. The park was the one pair
reusing a single file, which is why it read as a repeat. The tile takes the wide
crop now and the section keeps the tight one.

**Ten more files were duplicates.** A perceptual-hash pass found seven groups of
near-identical frames: one photograph carrying two or three filenames. The
terrace was three crops of a single second, shown on the hero, the amenities page
and the gallery. `fitness-center.jpg` and `gallery-02.jpg` were byte-identical and
sat in the same six-tile grid. Folded into the surviving frame.

The policy lives in `PHOTO_ALIAS` in the generator, not in thirty separate slots:
`None` means no honest photograph exists and renders the placeholder; a filename
means the slot shares the surviving frame, which is fine across pages and not
fine twice in one view.

### The shot list

**Every slot on the site now resolves to a photograph, and every photograph in
the library is on a page.** No slot renders a placeholder, and no page shows the
same file twice.

That matters more than it sounds: an empty slot is not a quiet gap. `.ph__label`
is `display: none` until a slot is empty, at which point it shows *Needed ·
Terrace · evening with the fire pit lit · terrace-evening.jpg* to whoever is
reading the page. A dev label on a leasing site.

The last empty one was the terrace section on the amenities page, and it was
empty because the slot asked for an evening frame nobody has shot. There are two
terrace photographs and that page has two terrace slots, so neither has to
share: the 2016 pergola shoot takes the bento tile, where its age shows least,
and the current pergola-and-grills frame takes the section whose copy describes
exactly what it shows. The evening shot is still worth taking — it is the list
below now, not a hole in the page.

| Worth shooting | Why |
|---|---|
| The terrace at dusk, fire pit lit | The one thing the copy promises that no photograph shows |
| `terrace.jpg` at full size | 572px, and it carries a whole section |
| `exterior-corner.jpg` at full size | 1,140px, and it is the best exterior anyone has sent |

The five screenshot-sourced files are all around 1,150px against 1,800–2,000px
for the rest of the library. The full-size originals are on the Apartments.com
listing.

### The September batch: eighteen in, thirteen used

The largest and cleanest batch yet, and **the first with no watermark anywhere** —
all eighteen corners magnified 3x, all clean. The library went from 31
photographs to 43.

Five were left out, and the reason belongs here rather than in anyone's memory:

| Not used | Why |
|---|---|
| `Fitness Center_.png` | An exact duplicate of `fitness-center.webp` — 0.8% apart |
| `0E42BF66` bedroom | The same room as `residence-bedroom.webp`, wider, no larger |
| `Community space_.png` | The same end of the room as `community-room.jpg`, and smaller |
| `E2CBA92A` kitchen | The same framing family as `plan-1br.webp` |
| `Washer and dryer in unit` | `residence-laundry.jpg` is the same closet at 1,500px |

The pattern across the whole batch: most frames are **wider versions of a shot
already in the library** — same shoot, same staging, camera pulled back. Useful,
but only where the extra context earns a slot rather than repeating one.

Three were genuine upgrades or new subjects:

- **`terrace.jpg` replaced in place.** It was a 572px screenshot carrying a whole
  section; it is now 1,050x1,400 of the same amenity, better framed. That was the
  file this README flagged as the one that shows.
- **A walk-in closet and a private covered balcony.** Neither had a photograph,
  and the copy promises both — "private outdoor space" on every home, and closets
  in the floor-plan bullets. Both are empty rooms, so neither carries a badge.
- **The building's own signage.** `exterior-sign.jpg` is the only frame showing
  *CHARLOTTE SQUARE / AT THE EAST END* on the facade, which is the independent
  confirmation that the name now in the site header is the name on the building.
  It sits on the contact page under "Look for the red mark", where someone
  working out how to find the door will actually be looking.

The rest built two new sections: **A closer look** grew from three unfurnished
rooms to six, and the residences page gained **Inside a home**, a five-frame
lightbox of the same rooms with furniture, for scale.

### Badging only what was actually staged

Three of those five carry the *Virtually staged* badge and two do not, which is
deliberate. `unit-bedroom-2`, `unit-living` and `unit-open-plan` have beds, sofas
and barstools that were added digitally. `unit-kitchen-run` has a canister set
and a bowl of fruit; `unit-bath` has towels and a plant. A dressed counter is not
virtual staging, and badging it would be disclosing something that did not
happen — which cheapens the badge on the three frames where it is telling the
truth about a real alteration.

The section copy was written to match: *"The same rooms, photographed for scale.
Where furniture was added digitally the frame says so."*

### The copy audit, September 2026

Gianni spotted that house number 37 appeared twice in the street index. The
first fix printed the number once and hung both names off it, which is how a
street directory has always handled a shared address. The better fix came a day
later, when he asked what the East End Tavern was: it closed in 2022. The row
is gone and 37 Charlotte carries one name, the business actually in it.

Pulling that thread turned up seven more. No spelling errors — 3,753 words of
visible copy checked, every flag a proper noun or the regex splitting *Café* at
the é.

**Mislabelled**

- **The home page's "Community room" tile showed the lobby lounge.** Two
  different rooms; the tile is now called what it shows.
- **"72 Residences across four stories".** The building is four storeys. The
  homes are on three of them — every other page on the site says "three
  residential levels", and the story page's own cross-section labels them Level
  2, 3 and 4. The stat was the outlier.

**Two more crop pairs, making five**

- **`gallery-01` is `lobby-lounge`** — same opening, same pendant, same art, one
  looser. Both were on the amenities page.
- **`residence-bath` is `unit-bath`** — the same bathroom, one tighter and
  digitally dressed. Both were on the residences page.

Both retired. That is five crop pairs the perceptual hash has now missed, and
the reason is in the next section.

**Redundant**

- **Bike storage was said three times on the amenities page** — the bento tile,
  the garage section's bullet list, and a card of its own. The card was added
  the same week the garage was promoted to a full section, which is how it
  happened. Gone.
- **Solar and EV charging had a tile each plus a card** on that page, where the
  home page says it once. Merged to match.
- **The neighborhood page ran the ticker and a four-card index of the same
  places.** Every name in the ticker except the two on Charlotte Street itself
  reappeared in the cards a screen later. The cards say more, so the ticker came
  off that page. It still runs on the home page, where nothing repeats it.
- **The three-bedroom card's tag repeated the figure printed two lines below
  it** — "Up to 1,640 sq ft" over "up to 1,640 sq ft". The tag now says
  something the card does not already say.

**Overclaimed**

- *"These six were photographed empty"* — one of the six has a canister set and
  a plant on the counter. No furniture is the claim that matters and the only
  one that is strictly true, so that is what it says now.

### Three of the neighbors had closed

Gianni asked a four-word question — *what is the east end tavern* — and the
answer was that it had been shut since 2022. Checking the rest of the block
found two more the site was advertising as open:

| Named on the site as open | Actually |
| --- | --- |
| East End Tavern, 37 Charlotte St | Closed 2022. Its liquor license was suspended in 2021 for repeat COVID-capacity violations and it did not come back. |
| Kirkpatrick's Irish Pub, 37 Charlotte St | Closed. It had the same storefront before the Tavern did — both names were the same address, one tenant apart. |
| Hart's Local Grocers, 10 Winthrop St | Closed 24 March 2019, seven years ago. It was downtown's only full grocery, which is why it was worth naming and why naming it now is worse than saying nothing. |

Chick'n Out has 37 Charlotte now, which is the third tenant the site had listed
for one storefront. All three closures were confirmed against news coverage of
the closing, not against a listing aggregator — aggregators are where two of
these came from in the first place, and they keep dead businesses live for
years.

The replacements are things that do not close. The Public Market has been at
280 N Union Street since 1905 and its hours (Tue and Thu 6–1, Sat 6–3) are
published by the city; it takes the grocery slot Hart's held, in the ticker, in
the home page's *Everyday* feature, in the neighborhood card and in the page
description. Kirkpatrick's slot in *Eat & drink* went to Chick'n Out, which is
on the block. The Tavern's `BarOrPub` node came out of the neighborhood page's
JSON-LD graph, leaving two nearby businesses in it, both confirmed open.

One more thing came out in the same pass. The street index credited Chick'n Out
as *"voted the city's best three years running."* That is not on their site,
their press page or any award list — it was mine, and it was unsourced praise
put in a real business's mouth. It now says what their own menu says: hand-breaded
tenders, Belgian-style chicken and waffles, open from noon.

**The rule this leaves:** every business named on this site needs a source that
is the business itself or a news story about it, dated. A listing site saying
"open" is not evidence. Check the whole list before launch, and again yearly —
restaurants in a nightlife district turn over faster than a website does.

### The grammar and punctuation pass, September 2026

Gianni asked for a grammar and punctuation check. Every rendered page was pulled
through headless Chromium — `innerText`, alt text, figcaptions, form labels,
`<title>` and `<meta name="description">` — and checked mechanically before
being read.

**What was already right.** All 26 em dashes are real em dashes, spaced the same
way, with none unspaced. All 7 en dashes are in number ranges, which is what an
en dash is for. No double spaces, no space before punctuation, no stray
ellipses. Whoever set the dashes was careful; the gap was elsewhere.

**Typographic apostrophes.** The site had 32 straight `'` and exactly one curly
`’` — and the one curly was *Chick’n Out* in the street index, three inches
from *Chick'n Out* in the same page's dining card. Same shop, two spellings, one
screen. All 40 are now `’`.

They are the literal character, not `&rsquo;`. HTML entities are **not** parsed
inside a `<script type="application/ld+json">` block, so `&rsquo;` would have
reached the structured data as the five characters `&rsquo;`. The one remaining
straight apostrophe on the site is deliberate: *Part of Rochester's skyline at
night* in `credits.json` is a Creative Commons photograph's title, reproduced as
the licensor published it. Leave it.

**The serial comma.** Genuinely mixed — 22 places used it, 10 did not, and the
home page's own hero sentence used both: *"...secure podium parking, and the
East End's theaters, cafés and nightlife."* Two meta descriptions also
contradicted the page copy they summarised. Settled on the Oxford comma, since
that was already the majority and it is the safer choice on a page that spends
its time listing amenities.

**Four real punctuation errors**

| Was | Now | Why |
| --- | --- | --- |
| `Largest homes; plans start at 765` | `Largest homes — plans from 765 sq ft` | A semicolon needs an independent clause on both sides. *Largest homes* is not one. The figure was also missing its unit |
| `Where furniture was added digitally the frame says so.` | `...digitally, the frame says so.` | Comma after a fronted subordinate clause |
| `...happens indoors and the car is out of the snow...` | `...indoors, and the car...` | Two independent clauses joined by *and* |
| `Oversized private terraces, and the shared pergola terrace` | `...terraces and the shared...` | Two items, so no comma before *and* |

**One spelling of soundproof, not three.** The site had *Sound-proofed* on the
home tile, *Sound-proofed* on the amenities tile, and *a sound-proof room* in the
amenities detail — and `sound-proof practice room` in both the amenity schema and
`llms.txt`. It is one word: *soundproof*, *soundproofed*.

**Not changed, on purpose.** The spaced em dash is a style choice, applied
consistently, so it stays. Sentence fragments in the display copy (*"Live above
it all." "Because it does." "Same great building, sharper service."*) are doing
deliberate work. Abbreviations run without periods throughout — *East Ave*,
*Gibbs St*, *176 N Water Street* — which is consistent, so it stays.

**Left for a human.** Two things are voice, not grammar, and are the leasing
team's call:

- The site asks you to contact leasing four different ways: *Ask the leasing
  team*, *Ask leasing*, *Ask our team*, *Please contact the leasing team*.
- Evolution24 is described twice, differently: *"a commitment to clear
  communication with residents"* on the residences FAQ, *"a commitment to
  excellent communication and service"* on the story page.

### The dedupe method has a blind spot

The perceptual hash compares a 17x16 luminance gradient, and a **crop shifts
every one of those gradients at once**. It catches a re-encode or a resize
instantly and it is nearly blind to a re-frame. Three pairs have now slipped
through it, each found by eye afterwards:

| Pair | Hash said | It is |
|---|---|---|
| `gallery-05` / `hero-exterior` | 18% apart | One frame, tighter crop |
| `pocket-park-summer` / `hero-park` | 23% apart | One frame, tighter crop |
| `gallery-04` / `hero-terrace` | 29% apart | Same woman, same pose, same second |
| `gallery-01` / `lobby-lounge` | — | Same opening, same pendant, one looser |
| `residence-bath` / `unit-bath` | — | The same bathroom, one tighter |

`gallery-04.jpg` is retired. `pocket-park-summer` and `hero-park` both stay,
because every amenity pairs a bento tile with a detail section and the two crops
keep those two slots from sharing one file — but they are logged here so nobody
re-adds a third.

The rule the hash cannot enforce: **look at the corners and look at the people.**
A crop moves the frame; it does not move the shadows, the poses or the sky.

### Where the photography comes from

Evolution24 holds a paid Apartments.com listing account, and the photography on
that listing is licensed to them. The watermark on the copies served from the
listing is a syndication mark on *that copy*, not a claim on the photograph, and
Gianni supplied unmarked versions for the site. The library is legitimate.

Thirteen files arrived watermarked across two batches. Seven are now in use:

| In the library | Came from |
|---|---|
| `residence-kitchen.jpg`, `residence-kitchen-2.jpg` | Two angles of one kitchen, unfurnished |
| `community-room.jpg` | The refurnished community room |
| `lobby-corridor.jpg` | The lobby, reclaimed wood and local photography |
| `leasing-lounge.jpg` | The leasing lounge, wood ceiling and yellow wall |
| `residence-laundry.jpg` | An in-home laundry closet |
| `hero-aerial.jpg` | A current aerial — replaced the older one outright |

The watermark sat in the bottom-right of every one, inside the last 95px across
and 85px up, measured on a magnified grid rather than guessed. Each was cropped
100px off the bottom, which clears the mark on all seven and costs bare floor or
foreground in every frame. The crop is recorded in `develop_all.py` as `WM_CROP`.

Five more came as unmarked screenshots and are in the library at their native
size — `terrace.jpg`, `parking-garage.jpg`, `residence-bath-accessible.jpg`,
`exterior-corner.jpg` and `charlotte-street.jpg`. They are around 1,150px on the
long edge, which is smaller than the rest of the library and is the one thing
worth improving: the underlying photographs exist at full size on the listing.
`terrace.jpg` is the smallest at 572px and sits in a large tile, so it is the
first one to replace.

### The grading pass

Every new file went through `grade.py`, a small development pass written for this
library. It is adaptive: each amount is derived from the image's own histogram
and then capped, so a well-exposed frame moves by almost nothing and a flat one
gets the full correction. Order follows a raw workflow — white balance, black and
white points, shadows and highlights, contrast, vibrance, and sharpening last,
after the resize.

Two decisions are worth knowing about, because both are places the obvious
implementation is wrong:

- **The illuminant estimate ignores sky.** A grey-world estimator on a frame that
  is 40% blue concludes the frame is too blue, pulls blue down, and hands back a
  grey sky over orange brick. Sky and near-clipping pixels are masked out before
  the estimate. On `terrace.jpg` that moved the blue channel's gain from 0.87 to
  0.97 — the difference between a graded photograph and a broken one.
- **Vibrance, not saturation.** The boost is weighted by `(1 - sat)²`, so it
  lands on the beiges, greys and woods that carry an interior and spends almost
  nothing on the one already-vivid surface. Flat saturation is what makes red
  brick go fluorescent.

`develop_report.json` records the exact amounts applied to each file.

The capture day is still worth doing for everything else: the fitness frame is
780px, the terrace and park frames are the 2016 shoot, and the owner's newer
listing photography is better than most of what is here.

### The hero is one frame that breathes

The home hero was a two-slide show. It is one photograph now —
`hero-exterior.jpg`, the building from Charlotte Street at golden hour — drifting
between `scale(1)` and `scale(1.055)` over 32 seconds, eased at both ends and
`alternate` so it breathes in and out rather than running to a stop and freezing
the way the old Ken Burns did. In the first three and a half seconds it moves
0.19%: depth, not movement.

With one frame there is nothing to caption, count or step through, so the whole
slideshow bar — caption, counter, segment dots, prev/next — is emitted only when
`len(HERO_SLIDES) > 1`, and `data-gallery` is omitted so the slideshow JS never
looks. The per-slide transform origins are kept, scoped to `.hero[data-gallery]`,
for whenever a second frame earns its place.

`prefers-reduced-motion` stops it outright: `animation: none; transform: none;`.

### Choosing a hero frame, when there is more than one

A hero photograph is judged on what sits *under the type*, not only on what it
shows. The scrim is a vertical gradient — heavy at the very bottom, thin through
the middle — and the headline lands in the thin part, so fine detail there fights
the letterforms however good the photograph is.

`scripts/heroscore.py` measures it. For each candidate it reproduces the
browser's `object-fit: cover` crop at phone and desktop sizes, applies the scrim
as a per-row alpha, and reports the **mean local standard deviation of luminance
inside the headline band** — busyness — along with the band's mean luminance,
which is what white type needs to stay clear of.

Run it after adding any photograph you are considering for a hero:

```bash
python3 scripts/heroscore.py
```

The aerial that used to be slide two scored **0.100**, nearly three times the
calmest frame and the only one flagged at full size: the headline was landing on
rooftops, parked cars and solar panels. It is a good photograph and it still
leads the story page, where the type is one short line. It was not a hero.

| Frame | Busy | Band luminance | |
|---|---|---|---|
| `community-room.jpg` | 0.027 | 0.440 | calm, but bright, and it carries the home intro collage |
| `lobby-corridor.jpg` | 0.027 | 0.419 | the calmest, but muted — a weak second impression |
| `hero-park.jpg` | 0.029 | 0.385 | a crop of the pocket-park frame already on the page |
| `hero-exterior.jpg` | 0.038 | 0.326 | slide one |
| `exterior-corner.jpg` | 0.050 | **0.233** | best contrast, best photograph — **slide two** |
| `hero-aerial.jpg` | 0.100 | 0.303 | retired from the hero |

`exterior-corner.jpg` is only 1,140px, because it arrived as a screenshot. It
upscales about 1.25×, which is mild at 1× and soft on a retina desktop. It is
the first file to re-pull at full size from the listing.

### Virtual staging

The owner shot the units empty and had them furnished digitally. That is ordinary
practice and it is disclosed: `VIRTUALLY_STAGED` in the generator flags those
slots, `ph()` renders a **Virtually staged** badge on the image, and the alt text
says *the room is real, the furniture was added digitally* so the disclosure
reaches a screen reader too. An altered photograph presented as a straight one is
the same misrepresentation as showing another building, just subtler.

The second upload batch corroborates this for `plan-1br.webp`: the two withheld
kitchens are the same room before the furniture was added, and the cabinets,
counters, appliances, floor and windows are identical frame to frame. Only the
furnishings and the colour grade differ. Whatever else is unverified about this
library, that one card is a real room.

JPG, 2000px on the long edge for heroes, 1600px otherwise, under 400 KB. Strip
EXIF before committing — phone and camera files carry GPS and serial numbers.

### The owner's uploads

Three batches from the owner across September 2026:

1. **Eleven WebP frames.** Six went straight in — `fitness-center.webp` (the old
   one was 780px) and five staged unit interiors. Five were watermarked.
2. **Two kitchen JPGs.** Both watermarked, and both the unfurnished version of
   the room `plan-1br.webp` shows staged.
3. **Eleven unmarked screenshots.** Six were new subjects; the other five
   duplicated frames from batches 1 and 2, where a 2,000px original already
   existed, so the original was used and the screenshot discarded.

Every photograph reaching this repository gets the same two checks before it is
slotted: **corners magnified to 9×** for a watermark, and a **perceptual hash
against the whole library** for a duplicate. Both have caught something. Neither
is skippable because a file looks clean at page size. The hash pass on the
current library plus all twelve candidates flagged three pairs, all of them a
screenshot matching its own original — no duplicates went in.

### What is in the 32

- **Building, amenities and aerials** — professional photography from the
  architect's project page ([SWBR: Charlotte Square at the East
  End](https://www.swbr.com/design/home-leasing-charlotte-square-apartments/)),
  originally 2,400 px and resized to 1,200–2,000 px here. SWBR and Home Leasing
  commissioned it; ask for the originals and usage rights before launch.
- **Terrace and pocket park** — Home Leasing's 2016 marketing shoot. Same four
  models in period clothing across every frame, and the landscaping has had ten
  years to grow, so these undersell the property as it stands. They are out of
  the hero rotation and kept only as context on the amenities page.
- **The owner's listing photography** — twelve files, September 2026: two
  unfurnished kitchens, the community room, the lobby corridor, the leasing
  lounge, an in-home laundry, a current aerial, the terrace, the podium garage,
  an accessible bath and two exteriors. Graded through `grade.py`; the seven that
  came from watermarked originals are cropped 100px off the bottom.
- **Neighborhood** — two Creative Commons photographs from Wikimedia Commons,
  credited on the privacy page and below.

The home hero runs two architectural frames — exterior and the current aerial.
Architecture does not date the way people in 2016 clothing do.

### Photo credits

| Photo | Photographer | License | Used for |
|---|---|---|---|
| [Eastman Theatre before the show (2021)](https://commons.wikimedia.org/wiki/File:EastmanTheatre2021BeforeTheShow.jpg) | DanielPenfield | CC BY-SA 4.0 | `east-end-street.jpg` (cropped) |
| [Part of Rochester's skyline at night](https://commons.wikimedia.org/wiki/File:Part_of_Rochester%27s_Skyline_at_Nigh.jpg) | Factord3r | CC BY-SA 4.0 | `neighborhood-hero.jpg` (cropped) |

## Hero gallery and lightbox

The home hero is a five-slide gallery: crossfade with a slow drift, a caption bar with segmented progress, previous and next buttons, arrow keys, swipe, and autoplay every 6.5 seconds that pauses while the controls are hovered or focused. With reduced motion enabled it becomes a static image with instant cuts and no autoplay. Slides are the `.hero__slide` blocks in `index.html`; change `data-caption` and the image file, or add and remove slides, and the progress segments follow. `data-interval` on the hero sets the autoplay speed in milliseconds.

The amenities gallery opens a lightbox (a native `<dialog>`): arrow keys, swipe, Escape, backdrop click. Any link with `data-lightbox` and a `data-caption` joins the set, in page order.

On phones, hero and tile text carries a soft shadow and the hero gradient deepens so type stays readable over any photo.

### One page per home type

`/residences/one-bedroom/`, `/residences/two-bedroom/` and `/residences/three-bedroom/`
exist because that is how people search ("1 bedroom apartments rochester ny",
"2 bedroom apartments rochester ny"), and a page about exactly that answers it
better than a filter chip on a page about everything. They come from
`HOME_TYPES` in the generator, one entry per type, and each page carries:

- its own title, description and H1 (titles lead with the search: "1 Bedroom
  Apartments, Downtown Rochester, NY", "2 Bedroom Luxury Apartments in Rochester,
  NY", "3 Bedroom Apartments in Rochester’s East End", each ending
  "| 50 Charlotte Square"), with breadcrumbs on the page and in the JSON-LD
  (Home › Residences › One bedroom);
- an at-a-glance sheet: bedrooms, full baths, size, outdoor space, parking,
  laundry, utilities and rent;
- the in-home features, the shared spaces, the other two types as cards, and
  its own FAQ, which is also its `FAQPage` data;
- a `FloorPlan` node in the JSON-LD (beds, baths, floor size, features) tied to
  the building's `#property`.

They say only what is known for each type. The rent line gives the building's
range and asks for the type's current price; the utilities line says "select"
and points to the leasing team. Once per-type rents or the utilities list are
confirmed, `HOME_TYPES` is the one place to put them. These are three real
pages with different facts, not a batch of near-identical keyword pages, which
Google treats as doorway pages and demotes. The copy describes the home, never
who should live in it (fair housing): "an office or a guest room" is about the
space; "ideal for couples" would be about people.

The plan cards on the home and residences pages link to them ("One-bedroom
details"), and so does the footer, on every page. A visit to one counts as
floor-plan interest on the dashboard, under the same name as the residences
page's filter chip ("1 bedroom"), so the two add up: `<main data-plan>` on the
page, read by `analytics.js`.

The neighborhood page's `#eastman` section covers the other search worth a
section rather than a page: the Eastman School of Music and Kodak Hall are on
Gibbs Street, about a quarter mile away (0.23 to 0.32 miles on foot by
OpenStreetMap routing, five to seven minutes), and the building has a
soundproof practice room.

### The favicon, everywhere Google looks

Google shows a site's favicon beside it in results, and takes it from the home
page's `<link rel="icon">` when it crawls the home page. Every page now offers
it three ways, all drawn by `write_brand_marks()` from the same `C_PATH` as the
logo, so they cannot drift from it:

- `/favicon.ico` (16, 32 and 48 px): the address crawlers and older browsers
  try first, and Google's preferred multiple of 48;
- `assets/img/favicon.svg`: what modern browsers use;
- `assets/img/apple-touch-icon.png` (180 px): iPhone home screens, and also a
  favicon source Google accepts.

`site.webmanifest` lists `icon-192.png`, `icon-512.png` and a maskable
`icon-maskable-512.png` whose C is shrunk into the circle Android crops to. All
of it is crawlable (`robots.txt` blocks only the dashboard, the API, the
archive and shared reports) and published by `scripts/stage.sh`.

Google refreshes the favicon only when it re-crawls the home page. To hurry it:
Search Console → URL Inspection → `https://www.charlottesquareroc.com/` →
Request indexing. The new icon usually shows within days, sometimes a few
weeks.

## Evolution24 branding

Evolution24's own logo ships in `assets/img/` in two pieces of art: `evolution24-logo-white.png` (knockout, for dark grounds) and `evolution24-logo.png` (full color, for light ones). Both came from evolution24.net. It appears in the footer badge, the management section on the home page, the company block on the story page, and the management office card on the contact page. Every one of those, and every mention of the company name in body copy, links to https://evolution24.net/ in a new tab.

Evolution24's Instagram, [@evolution24properties](https://www.instagram.com/evolution24properties/) (`EVO_INSTAGRAM` in the generator), is linked with its glyph in the footer on every page (under the Evolution24 chip, side by side with Charlotte Square's Facebook, which has a matching glyph), beside the logo in the home page's management section, as a button in the Our Story page's Evolution24 block, and on the contact page's management office card. It is also in Evolution24's JSON-LD `sameAs`. The tour pages leave it out, so an ad click stays on the page.

The footer carries both files and lets CSS pick: the knockout art on the dark footers, the color art in the Gallery style. The color art's tan and cream are made for a dark ground (on the light footer the cream "24" all but disappeared), so in the Gallery footer and on the contact page's management office card the logo sits on its own dark chip. If the logo is ever redrawn, replace the two files and nothing else changes.

### The C, drawn

The white C in the Charlotte Square mark is drawn as one 10-wide line down the
middle of its arms (`C_STROKE` in the generator), not a filled outline. It
covers exactly the same pixels as the old outline (checked at 256px: zero
pixels differ), and a line can be animated as if drawn by hand.

- **Every page load:** the header's red square pops in and the C draws itself
  from the tab, along the top, down the back and out along the bottom, in
  about 0.8 seconds.
- **The home page, on arrival and on a reload:** a white intro. The C is drawn
  large, "Charlotte Square, at the East End" fades in under it, then the C
  flies up and lands exactly on the header's C as the page shows through. It
  takes about two seconds, and a click, key or scroll skips it (a key still
  held from Ctrl+R does not). It plays when someone arrives from outside the
  site, once a visit, and again on every reload; never on the way back to the
  home page from another page of the site, or with the back button. The C is
  sized to the screen: 104px on a phone, growing to 184px on a large monitor.
  `main.js` measures where the header's C is so the landing is exact on any
  screen; without it the C simply fades where it is.
- **Nothing moves** for anyone whose device asks for reduced motion (Windows
  "Animation effects" off, a Mac's "Reduce motion" on). They still get the
  intro, as a still logo and name that fade in and out in about a second and a
  half: opacity only, no drawing, no flight. The header's C simply stands.
- **No intro at all** for search engines and page-speed tools, or without
  JavaScript. The intro is off unless the head script turns it on, so it can
  never be left covering the page.

The timings are in the "THE C, DRAWN" block at the end of `main.css`. To see the
intro again, reload the home page. To see the full drawn version rather than the
still one, the device has to allow animation: on Windows, Settings,
Accessibility, Visual effects, "Animation effects" on; on a Mac, System
Settings, Accessibility, Display, "Reduce motion" off. The once-a-visit memory
for arrivals is `sessionStorage` key `cs-intro`.

## Editing content

- **Copy** lives directly in each page's HTML. Search for the text you want to change.
- **Header and footer** are repeated in every page for zero-dependency hosting. Change them in one page, then copy the block to the others (or search-and-replace across files).
- **Leasing contact**: Tatum Hartmann, (585) 748-5588, appears in the hero, tour buttons, contact page, footer and structured data. Search for `748-5588` to change it. The Evolution24 office line (585) 759-7117 appears only on the contact page's management office card. No email address is printed anywhere on the pages; the contact form's delivery address is set by `EMAIL` in the generator and appears only as an attribute on the form.
- **Floor plans**: each card is an `<article class="plan" data-beds="…">` in `residences/index.html` and `index.html`. Edit square footage, bullets and the price line there. The filter chips work off `data-beds`.
- **Resident portal links** point at `https://evolution.twa.rentmanager.com/`.

## Contact form

The forms on `contact/` and `/tour/` validate in the browser, then POST to
`/api/inquiry` on this same site (see *What the form does now* in the launch
runbook). The leasing address is a Cloudflare secret and is not in any page. If
the post fails, the visitor is given the leasing phone number instead.

The old fallback, which opened the visitor's own email app with the address
filled in, is gone: it put the address in the page source for scrapers, and it
lost every enquiry from someone with no mail app set up.

Query strings pre-select fields, so `contact/?plan=2&interest=tour` opens the
form ready for a two-bedroom tour request; the residences cards and every
"Schedule a tour" button already use this. A honeypot field is included.

## One style, three archived

The site ships in **Gallery** — editorial serif, white space, oxblood accent.
Four directions were built so the choice could be made by looking rather than by
describing, and a floating switcher moved between them during review. Gallery was
chosen in September 2026; the switcher and the other directions came out, because
a control that lets a visitor restyle the building's website is a review tool,
not a feature.

`archive/` holds Atelier, Dusk and the whole switcher — CSS, markup, the no-flash
head script and the JS — with `archive/README.md` explaining how to put any of
them back. Nothing there is served: no page links into it, the sitemap excludes
it and `robots.txt` disallows it.

**Brick & Stone is not in the archive, and cannot be.** It is the base layer —
the `:root` tokens and every component rule in `main.css`. Gallery is an override
of it on `<html data-style="gallery">`, which every page now carries. So the base
is load-bearing even though no page renders it unstyled, and restoring Brick &
Stone means removing one attribute rather than adding a file.

Removing the three cut `main.css` from 1,502 lines to 1,145 and took one inline
script out of every page, which is one fewer SHA-256 hash in the Content Security
Policy.

## Design system

Everything is a token in `assets/css/main.css`:

| Token | Value | Use |
|---|---|---|
| `--brick` | `#D2452D` | Primary accent: buttons, eyebrows, marks. From the building's red panels |
| `--ink` | `#121316` | Heroes, footer, dark sections |
| `--stone` | `#F4F1EB` | Page background. From the limestone podium |
| `--sage` | `#5E7A70` | Supporting accent. From the landscaping and lounge walls |
| `--sand` | `#D2914E` | Supporting accent. From the cedar pergola and limestone podium |
| `--sky` | `#5C7F9E` | Supporting accent. From the steel cladding and the sky above it |
| `--steel` | `#736C64` | Subtle text. A warm grey, not a cool one |

Red on near-black alone reads stark, so the three supporting hues carry real work rather than sitting in a swatch: they color the amenity tiles, cycle through the feature icons, and warm the dark sections and the closing call-to-action band. The charcoals are warm (`#1A1613`, not a blue-black), so dark sections read like dusk on brick.

Type: **Bricolage Grotesque**, **Manrope**, **Instrument Serif** and **DM Sans**, all self-hosted in `assets/fonts/` under the SIL Open Font License, so the site makes no third-party requests. Each style pairs two of them. The live Gallery style uses Instrument Serif and DM Sans, and those three files (DM Sans, Instrument Serif and its italic) are the ones every page preloads; the other two belong to the archived styles and are only downloaded if one of those is switched back on. Fluid sizes via `clamp()`. Dark mode follows the visitor's system setting automatically. Motion respects `prefers-reduced-motion`.

The same tokens, mark treatment (`Evolution<b>24</b>`) and type pairing can carry straight over to the new Evolution24 site so the portfolio reads as one family.

### The gallery hero is a desktop composition

Gallery style puts the headline in one column and a framed photograph in the
other, on a paper ground. That needs two columns. Below 900px there is only one,
and the photograph became a postcard stacked under the type instead of carrying
the page — so below the split, gallery inherits the base hero: photograph
full-bleed, scrim over it, type on top, exactly as Brick & Stone does.

Three things move with it, and each one is a place where the desktop value is
wrong over a photograph:

- The **accent colour** on the italic line. Gallery's `--accent` is `#7A1F12`, a
  deep brick red chosen against white paper; over a photograph it disappears. The
  base rule `.hero .accent` already reaches for `--accent-on-dark` (`#E8A48F`), so
  the override is simply scoped to the desktop breakpoint and the base takes over.
- The **text shadow**, which gallery switches off because its type sits on paper.
  On the phone hero it sits on a photograph and needs it.
- The **display size**. `--fs-display` bottoms out at `3.4rem` in gallery against
  `3rem` elsewhere; that extra 6px pushed the slideshow caption and controls off
  a 390px screen, so below the split it steps back to the base scale.
  `--fs-display` has exactly one consumer, `.hero__title`, so nothing else moves.

Worth knowing if you touch this: the style token blocks are
`html:root[data-style="…"]`, specificity (0,2,1). A plain `[data-style="…"]`
override is (0,1,0) and loses silently — no error, the old value just stays.

### The wordmark

The lockup is one constant, `BRAND`, with three consumers — header, drawer and
footer — so the name cannot drift between them. It carries the short name over a
small-caps descriptor:

> **Charlotte Square**
> AT THE EAST END

*Charlotte Square at the East End* is the building's full name; it is what the
architects, the city and the old listings call it. Putting the descriptor under
the wordmark rather than beside it keeps the lockup narrow enough to sit next to
the Menu button on a 320px phone — measured, with 29px of clearance to spare —
while the full name appears on every page for anyone, or anything, reading the
site. It is also `alternateName` on the `ApartmentComplex` node.

The descriptor is sized in `em` so it tracks whatever a style does to `.brand`,
and set in the body face because the display faces are not built to hold
letter-spacing at nine pixels.

### The logo kit

`brand/` holds the logo in every form anyone asks for: the horizontal lockup
(the header's) and the stacked one (the home intro's), each with and without
"at the East End"; the wordmark three ways; the C on its own; and a profile
picture whose C sits inside the circle Instagram, Facebook and Google crop to.
Each comes in four colors: color, reverse (white lettering, for dark grounds
and photos), and one-color black and white with the C cut out of the square.
Every one is an SVG, a vector PDF and transparent PNGs 600, 1200 and 2400px
wide (the C: 256 to 2048). `brand/Charlotte-Square-Logo-Guide.pdf` is two pages
for whoever receives the files: which version, which file, the colors, the
fonts, clear space and smallest sizes.

None of it is drawn by hand. `tools/brand-kit/build.py` reads the C from
`assets/img/favicon.svg`, shapes the name from the site's own font files with
HarfBuzz, the way a browser does (kerning on; ligatures off, as letter-spacing
turns them off; DM Sans at the optical size the browser picks), and writes the
lettering as outlines, so the files need no fonts installed. Laid over the live
header and intro, rendered by Chromium with the real fonts and CSS, the
outlines agree to within a quarter of a pixel. Headless Chromium on Linux rounds
every letter to a whole pixel unless started with `--font-render-hinting=none`;
Macs and phones do not, and the kit follows them.

It departs from the page in three small ways, on purpose. The stacked
descriptor is centered on its letters rather than on the browser's box, which
includes one trailing letter-space. Without the descriptor, the name's capitals
center on the square. And the descriptor is one solid warm gray, #4F4B47 (the
Gallery style's `--fg-muted`), rather than the header's ink at 74% opacity,
which looks the same on white; reversed, it stays white at 74%.

To rebuild after a change to the C, the fonts or the colors:

```bash
pip install fonttools brotli uharfbuzz
python3 tools/brand-kit/build.py          # SVG masters
npm i --no-save playwright && npx playwright install chromium
node tools/brand-kit/export.cjs           # PNGs, PDFs and the guide
```

`brand/` and `tools/` are not on `scripts/stage.sh`'s allowlist, so none of this
is published with the site.

## The lobby screen

`/lobby/` is a full-screen page for the TV in the lobby. It is not linked from the site, it is kept out of search (`noindex` in the page and in the `X-Robots-Tag` header), and it runs on its own: no clicks, no cursor.

What it shows, on a loop:

- **Photographs**: sixteen of Rochester, with the building's own four spread through them. Each fades in and drifts slowly for about eleven seconds, with a caption and, for the city photos, the credit their licences ask for.
- **Events**, three at a time, after every two photographs: soonest first, with today's and this week's ahead of the long-running shows and exhibitions. From Visit Rochester's public events feed, with its pictures.
- **The time, date and weather**, top right. The temperature and conditions are what the National Weather Service measured at the Rochester airport in the last hour or two, not a forecast; if the station hasn't reported for two hours, this hour's forecast for downtown stands in.
- **A ticker** along the bottom: the building's notices first, then local headlines from RochesterFirst. Headlines about crime, accidents, illness, loss and the like are left out, since it plays in a lobby all day.

The welcome slide is in the page itself, so a browser that cannot run the script still shows it.

How it is put together:

| Part | File |
|---|---|
| The page | `lobby/index.html` |
| Its look, laid out for 16:9 so 1080p and 4K match, and scaled to fit a window of any other shape. Written for old browsers too: no custom properties, grid or `:is()` | `assets/css/lobby.css` |
| The slides, clock and ticker; the photo list and credits. Plain ES5, because a TV's built-in browser can be years old and stops at the first modern line, leaving a black screen. The clock is Rochester's, set from the site's time (`now` in `/api/lobby`), so a TV with the wrong time or zone is still right | `assets/js/lobby.js` |
| Events, headlines and weather, gathered on the server | `functions/api/lobby.js` → `GET /api/lobby` |
| The city photographs, 1920×1080 | `assets/img/lobby/` |
| Its fonts: DM Sans at fixed weights (400, 600, 700) and Instrument Serif, each as WOFF2, WOFF and TTF, made from the site's own files with fontTools. An old TV browser cannot read WOFF2 or a variable font, and would fall back to a system font or fake the bold | `assets/fonts/lobby-fonts.css`, `assets/fonts/lobby-*` |

The screen makes one request to this site every ten minutes. The Worker fetches the three sources (eight seconds each at most), keeps the answer fifteen minutes in Cloudflare's cache, and keeps the last good copy in D1 (`rm_cache`, key `lobby`), so a source that is down leaves the screen as it was rather than empty. The page also keeps its last copy in the TV's browser, and reloads itself every six hours, but only when the site answers, so a dropped connection never leaves a blank screen.

**To change the ticker's building notices**, edit `NOTICES` at the top of `functions/api/lobby.js`. **To add or swap a photograph**, put a 1920×1080 JPEG in `assets/img/lobby/` and add a line to `CITY` in `assets/js/lobby.js` with its caption, photographer and licence.

**On the TV**: a Fire TV Stick 4K with Fully Kiosk Browser, start page `https://www.charlottesquareroc.com/lobby/`, set to launch on boot, keep the screen on, and reload on network reconnect. Any browser in full-screen mode works for a preview.

### Lobby photo credits

From Wikimedia Commons, resized to 1920×1080. The CC BY and CC BY-SA licences ask for the credit, which is on screen under each photo.

| Photo | Photographer | Licence | File |
|---|---|---|---|
| [High Falls from the Pont de Rennes Bridge](https://commons.wikimedia.org/wiki/File:Genesee_River_High_Falls_View_from_Pont_de_Rennes_Bridge,_Rochester_NY.jpg) | Blbrett | CC BY-SA 4.0 | `high-falls-sunset.jpg` |
| [Downtown Rochester at dawn](https://commons.wikimedia.org/wiki/File:DowntownRochesterAtDawn.jpg) | DanielPenfield | CC BY-SA 4.0 | `downtown-dawn.jpg` |
| [The Lilac Festival in Highland Park](https://commons.wikimedia.org/wiki/File:Lilac_Festival_2007_-_Highland_Park,_Rochester,_New_York.jpg) | Matthew D. Wilson | CC BY-SA 2.5 | `lilac-festival.jpg` |
| [Downtown from the Genesee River](https://commons.wikimedia.org/wiki/File:Rochester,_NY_from_the_Genesee_River_%285227640058%29.jpg) | Dominic Sherony | CC BY-SA 2.0 | `genesee-river.jpg` |
| [The Eastman Theatre, before the show](https://commons.wikimedia.org/wiki/File:EastmanTheatre2021BeforeTheShow.jpg) | DanielPenfield | CC BY-SA 4.0 | `eastman-theatre-night.jpg` |
| [High Falls](https://commons.wikimedia.org/wiki/File:RochesterNY_HighFallsPark.jpg) | Lew from Campbell, CA | CC BY 2.0 | `high-falls-park.jpg` |
| [Autumn in Durand Eastman Park](https://commons.wikimedia.org/wiki/File:DurandEastmanParkFallFoliage2020Landscape.jpg) | DanielPenfield | CC BY-SA 4.0 | `durand-eastman-fall.jpg` |
| [Rochester at night](https://commons.wikimedia.org/wiki/File:RocNight_Rochester_at_Night,_October_1st_2016_%2830023509206%29.jpg) | Maximilian Kapitonoff | CC BY 2.0 | `rochester-night.jpg` |
| [Lilacs in Highland Park](https://commons.wikimedia.org/wiki/File:2013_Rochester_Lilac_Festival_-_Flower_City_Lilac_-_03.JPG) | LtPowers | CC BY-SA 3.0 | `lilacs.jpg` |
| [High Falls and the city](https://commons.wikimedia.org/wiki/File:Rochester_High_Falls.jpg) | Evilarry | Public domain | `high-falls-day.jpg` |
| [The Memorial Art Gallery](https://commons.wikimedia.org/wiki/File:Memorial_Art_Gallery_main_gallery_west_side.JPG) | DanielPenfield | CC BY-SA 3.0 | `memorial-art-gallery.jpg` |
| [The Charlotte-Genesee Lighthouse](https://commons.wikimedia.org/wiki/File:Rochester_-_Charlotte-Genesee_Lighthouse.jpg) | Matthew D. Wilson | CC BY-SA 3.0 | `charlotte-lighthouse.jpg` |
| [The Genesee River downtown](https://commons.wikimedia.org/wiki/File:Rochester_DT_08.JPG) | Evilarry | Public domain | `genesee-skyline.jpg` |
| [The Eastman Theatre](https://commons.wikimedia.org/wiki/File:Rochester_Eastman_Theatre_-_Exterior.jpg) | Matthew D. Wilson | CC BY-SA 2.5 | `eastman-theatre.jpg` |
| [Spring in Durand Eastman Park](https://commons.wikimedia.org/wiki/File:DurandEastmanParkForsythia.jpg) | DanielPenfield | CC BY-SA 4.0 | `durand-eastman-spring.jpg` |
| [High Falls at night](https://commons.wikimedia.org/wiki/File:Rochester_HighFalls_Night.JPG) | Evilarry | Public domain | `high-falls-night.jpg` |

## A note on the terrace

The shared outdoor space with the pergola, fire pit and grills is on the **podium level**, the deck above the ground-floor garage. It is not a roof deck, and there is no resident roof access. The building's own roof carries the solar array. Earlier drafts of this site, and some third-party listings, describe a "rooftop terrace"; that wording is wrong and has been removed throughout, including from the cross-section diagram on the story page.

`terrace.jpg` is a current frame of that deck — the pergola, the shared grills and the bar. It is the smallest file in the library at 572px, because it arrived as a screenshot; the full-size original is on the Apartments.com listing and is worth pulling.

## LEED Gold, and the spec sheet

Charlotte Square is **LEED Gold certified**. Two written sources, both checked
on 26 September 2026:

- SWBR, the architect: the project page lists it as "LEED Homes Gold
  Certified", completed 2016, with architecture, structural engineering and
  landscape architecture by SWBR.
- Rochester Daily Record, 21 May 2025: "received LEED Gold certification", and
  "recognized in the 2017 NAIOP Upstate New York Chapter Awards of Excellence
  as the top Urban Multi-Family project". Also four storeys, 72 units, nine-foot
  ceilings, stainless steel appliances, in-unit laundry, private terraces or
  balconies.

**Where it shows.** The home hero carries a seal (on the photograph from 900px
wide, above the headline on a phone; one link, drawn twice, only one ever
displayed). The stat strip reads *Gold* where it used to read 2016. A dark
*Certified green* section on the home page and a spec sheet on the story page
(`/story/#specs`) share the same four badges: LEED Gold, the 2017 award, rooftop
solar, EV charging. The footer carries a LEED mark beside Equal Housing
Opportunity on every page. The residences page gained nine-foot ceilings,
countertops and in-unit laundry, and a FAQ entry with a matching JSON-LD
answer. The three tour pages carry the same seal, identically, so the A/B/C test
still compares only what it was built to compare. The JSON-LD, `llms.txt` and
the facts Claude may use in draft replies all say the same thing.

**The badges are set in the site's own type**, not the USGBC or NAIOP logos.
Those marks have their own rules. USGBC does let a certified building show its
official LEED Gold mark, so if the owner has the artwork, it can replace the
typeset seal. `LEED®` carries the registered mark where it is most prominent,
and the spec sheet carries the trademark line.

**Deliberately not claimed.**

- ENERGY STAR: seen only in listing snippets.
- "One of two LEED Gold market-rate buildings in Rochester": true in 2016, not
  checkable now.
- Energy savings or lower bills: LEED rates the design; nobody has published
  this building's numbers.
- Gross floor area: the sources disagree, 75,200 sq ft against 132,000.
- **Countertops say "stone"**: the Daily Record says quartz, the photographs
  read as granite, and earlier alt text said granite. "Stone" is true either
  way until the owner confirms.

The badge text lives in `CREDS`, and the spec rows in `SPECS`, in the page
generator. Change a fact there and every page that shows it follows.

## The Charlotte Street block

The neighborhood page carries a street index listing the block in house-number order, which is the most local thing the site can say. The entries are in `neighborhood/index.html` as an `<ol class="street">`; add or remove a row and the layout follows.

Currently listed, in house-number order:

| No. | Business | Source |
| --- | --- | --- |
| 15 | FMR Fitness & Wellness — personal training and recovery | Own booking page, Mon–Fri 7–6 and Sat 8:30–1 |
| 37 | Chick'n Out | Own site and menu |
| **50** | **Charlotte Square — you are here** | — |
| 89 | Ugly Duck Coffee | Own site |
| 89 | Rosebud Retro — vintage clothing collective | 13WHAM, 1 Sept 2026, naming the shop and its owner on Charlotte Street |

Those five, and only those five, are also the `LocalBusiness` nodes in the neighborhood page's JSON-LD graph (`HealthClub`, `Restaurant`, `CafeOrCoffeeShop`, `ClothingStore`), so the visible list and the structured data cannot drift apart without someone noticing. Ugly Duck Coffee, Chick'n Out and Rosebud Retro also run in the home page ticker; FMR does not, because the ticker is a list of places worth walking to and there is a rig downstairs already.

**89 has two tenants.** Ugly Duck Coffee and Rosebud Retro share a turn-of-the-century house (Ugly Duck's own site gives 89 Charlotte Street, parking off Pitkin). They share one row, both names on the heading line beside the number. Two earlier treatments were rejected: a second name stacked below the first, which left it looking numberless, and a separate row for each, which printed 89 twice.

**37 Charlotte has turned over twice in a decade** — Kirkpatrick's Irish Pub, then East End Tavern, then Chick'n Out — and the site carried the middle one for a while after it closed. 89 turned over too: The Op Shop, a vintage collective that ran there from 2017, closed in 2026 and Rosebud Retro took the space. Anything added here needs a dated source from the business itself or news coverage of it; see *Three of the neighbors had closed*.

## Interaction rules this build follows

Checked against a design catalogue of cross-estate findings (Sept 2026 pass). Three defects were found and fixed:

- **Transitions name their properties.** A `transition: all` on the floor-plan filter chips animated layout as well as colour. Now only colour, background and border transition.
- **The focus ring comes from outside the brand palette.** It was a 3px brand-coloured glow with no gap, which on a brick button was close to invisible. It is now a 2px solid functional blue (`#2F6FED`, lightened to `#7FB3FF` on dark grounds) with a 2px offset, so it clears 3:1 against the surface behind it in all four styles.
- **Controls meet the 24px target floor.** The hero slideshow's progress segments were 3px tall and also served as the tap target; the bar is still 3px but the button around it is 24px. Navigation, footer and standalone arrow links were one to six pixels short and now clear it. Links inline in a sentence keep the WCAG 2.5.8 exception.

Names and numbers stay whole on a line. `keep_number()` in the generator ties
"50 Charlotte", "Charlotte Square" and "LEED Gold" with non-breaking spaces in
the words on every page, and wraps the leasing phone number in `.nowrap`, so
none of them ends one line and starts the next. Titles, attributes and the
JSON-LD keep plain spaces.

The full menu row needs about 1200px with six items, the resident login and
the tour button, so narrower screens get the Menu button the phone layout uses,
and menu labels never wrap.

Known departures, kept deliberately: the Gallery style uses a pure white ground rather than a warm one, and buttons in Brick & Stone lift on hover where Gallery and Atelier only change colour.

## Launch runbook — going live on charlottesquareroc.com

Cloudflare Pages, because the Functions in `functions/`, the D1 analytics and
the `/admin/` gate only run there. On GitHub Pages the site renders but the
contact form, the dashboard and the analytics are all dead.

### Read this first

- **The domain is currently serving the old Home Leasing site.** Pointing DNS
  takes that site down. Reversible, but not instantly — DNS caches.
- **Check for MX records before moving nameservers.** If anything currently
  receives mail at `charlottesquareroc.com`, moving nameservers to Cloudflare
  without carrying the MX records across breaks it. Cloudflare's onboarding
  scans and imports existing records; read that list before you click through it
  rather than after.
- **`www` is the canonical host.** Every canonical tag, the sitemap and every
  absolute URL on this site say `www.charlottesquareroc.com`. The apex must
  redirect to `www`, not the other way round.

### 1. The Worker

The site runs as a **Cloudflare Worker with static assets** (September 2026).
It was built for Cloudflare Pages, but the dashboard now leads with Workers, so
it moved: `wrangler.toml` declares the website in `public/` as assets, and
`src/worker.js` is a small router that runs the same handlers in `functions/`
with the same `{ request, env, params, waitUntil, next }` they had as Pages
Functions. Only the paths in `run_worker_first` (`/api/*`, `/admin/*`,
`/tour/`, `/r/*`) run any code; every other file is served straight from the
asset layer with `_headers` and `_redirects` applied.

Connect the repo in the Cloudflare dashboard: **Workers & Pages → Create →
Import a repository**. Because `package.json` is there, Cloudflare installs its
one dependency, the Anthropic SDK, on its own.

| Setting | Value |
| --- | --- |
| Project name | `50charlottesquare` — must match `name` in `wrangler.toml` |
| Build command | `sh scripts/stage.sh` |
| Deploy command | `npx wrangler deploy` |
| Root directory | blank |

`_headers` does not apply to responses a Worker makes, including files it
fetches through the `ASSETS` binding. So `src/worker.js` adds the same
site-wide headers to the sign-in page, the dashboard and `/tour/`, gives the
dashboard its own strict policy, and leaves the public pages to the policy in
their own `<meta>` tag. Verified locally under `wrangler dev`: every page, the
redirects, the 404 page, sign-in, the dashboard, an enquiry, the tour test and
a shared report.

#### Publish the website, not the repository

`pages_build_output_dir` used to be `.`, the repository root. Pages' upload
skips only a handful of names — `functions`, `_headers`, `_redirects`,
`.git`, `node_modules`, `.wrangler` — so everything else would have been a
public URL on charlottesquareroc.com: this README (the whole build log,
including notes about the client and the neighbours), `schema.sql`,
`wrangler.toml`, `tools/`, `scripts/`, `archive/`, and `.dev.vars`. That last
one is the local secrets file. Git ignores it, so a Git-connected build would
never see it, but a deploy run straight from a laptop would have uploaded it.
Verified under `wrangler pages dev`: all of those returned 200.

`scripts/stage.sh` copies the website and nothing else into `public/`, and
that is what the Worker now serves. It is an allowlist: a new file stays private
until it is added to the script, and a listed file that has gone missing fails
the build rather than shipping a site with a hole in it. **A new top-level page
needs adding to that list.** The route handlers are unaffected; Wrangler
bundles `src/worker.js` and what it imports from the project root, not from
the output folder.

### 2. The database

```bash
wrangler d1 create charlotte-analytics          # done: its id is in wrangler.toml
```

**The tables make themselves.** The Worker bundles `schema.sql`, and the first
time it runs against a database that is missing any of its tables it runs every
statement in it. After that it costs one lookup per Worker instance. Pasting
the file into the D1 console, or running
`wrangler d1 execute charlotte-analytics --file=./schema.sql --remote`, still
works and is harmless.

`schema.sql` is idempotent — every statement is `IF NOT EXISTS`, so running it
again on an existing database adds the new tables and leaves the old data alone.
New *columns* are the exception, because SQLite cannot add one "if not exists".
A database created before 25 September 2026 needs the `ALTER TABLE` lines at
the bottom of `schema.sql` run once. Until then enquiries are still taken and
listed; the campaign, test and Claude panels just stay empty.

### 3. Secrets

```bash
node tools/hash-password.mjs                         # makes the password, prints the first three values
wrangler secret put ADMIN_PASSWORD_HASH
wrangler secret put SESSION_SECRET
wrangler secret put VISITOR_SALT
wrangler secret put LEAD_TO
wrangler secret put LEAD_FROM
wrangler secret put RESEND_API_KEY
wrangler secret put ANTHROPIC_API_KEY   # optional: Claude
wrangler secret put ANTHROPIC_WORKSPACE_ID   # only for a key that covers several workspaces
wrangler secret put RESEND_WEBHOOK_SECRET    # optional: delivery reports, see 4
wrangler secret put REPLY_TO                 # optional: where replies to confirmations go
wrangler secret put LEADS_SHEET_URL          # optional: the Google Sheet lead list, see below
wrangler secret put LEADS_SHEET_TOKEN
```

`LEAD_TO` is where inquiry notifications land: one address, or several
separated by commas, each of which gets every enquiry. It is a secret and not a
`data-email` attribute because in the attribute it sat in the page source of
every contact page, which is the first place an address harvester looks. It is
no longer anywhere in this repository either.

### 4. Email

`send_email`, Cloudflare's own Email Routing binding, can only deliver to
addresses verified in Email Routing, from a domain whose DNS is already on
Cloudflare, so it cannot work before the move. The notification goes out over a
REST API instead. `functions/api/inquiry.js` calls Resend; its free tier is 3,000
emails a month, which is far more than a 72-home building will ever send.

**The form already works without any of this.** The row goes into D1 first and
the D1 write is what decides whether the visitor is told it worked. With no key
set the endpoint still returns `{"ok":true,"notified":false}` and the lead is in
the table and on the dashboard. Email is an addition, never a dependency.

#### The rule that decides your evening

Resend's shared `onboarding@resend.dev` sender **only delivers to the address
that owns the Resend account**. Anything else comes back
`403: You can only send testing emails to your own email address`. So:

- **Sign up for Resend with the same address you are going to put in
  `LEAD_TO`.** Do that and email works in about five minutes, before DNS has
  moved anywhere.
- To send to *any* other address — a second agent, a shared leasing inbox — you
  must verify a domain first. Any domain verified in that Resend account will
  do, not only this site's: set `LEAD_FROM` to an address on it.

#### Fast path, works before DNS moves

1. Sign up at resend.com **with the intake address itself**.
2. **API Keys → Create**, sending permission. Copy it once; it is not shown again.
3. Set `RESEND_API_KEY` and `LEAD_TO`. Leave `LEAD_FROM` unset — the code falls
   back to `Charlotte Square <onboarding@resend.dev>`.
4. Submit the form and confirm it arrives.

From: will read `onboarding@resend.dev`, which is fine for a night and wrong for
a month.

#### Proper path, once DNS is on Cloudflare

1. **Domains → Add Domain** → `charlottesquareroc.com`.
2. Resend gives you DKIM and SPF records. Add them in Cloudflare DNS, DNS-only
   (grey cloud, not orange) — proxying a TXT record is meaningless and proxying
   a mail record breaks it.
3. Wait for **Verified**. Usually minutes.
4. Set `LEAD_FROM` to something on that domain, e.g.
   `Charlotte Square <leasing@charlottesquareroc.com>`, and redeploy so the
   Function picks the secret up.

The `from` domain must match the verified domain **exactly** — verifying
`charlottesquareroc.com` and sending from `mail.charlottesquareroc.com` is still
a 403.

Deliverability note: `LEAD_FROM` is the envelope sender and must stay on your
own domain. Putting a Gmail address there fails DMARC and lands in spam. The
visitor's address rides in `reply_to`, so hitting reply in Gmail answers the
prospect rather than the robot.

#### When it does not work, the dashboard tells you why

A failed send stores the provider's own sentence in `inquiries.notify_err`, and
the banner on `/admin/` prints it. Verified locally with a deliberately invalid
key: the lead stored, the endpoint returned `notified:false`, and the banner
read *"1 enquiry was saved without a notification email going out. The leads are
safe here. The email provider said: `401: API key is invalid`."* It then adds, in
plain words, what to change for the common failures below.

Each enquiry that went without its email has a **Send email** button. Once the
secrets are right, press it: the email goes out now, the card loses its *No email
sent* flag, and the banner counts one fewer. It is also the quickest test that
email works, with no need to fill in the form again. It never sends the same
enquiry twice. The banner only counts open enquiries: marking one handled means
someone has seen it, so its missing email no longer matters.

| What it says | What to change |
| --- | --- |
| `401: API key is invalid` | `RESEND_API_KEY` is wrong or was revoked |
| `403: You can only send testing emails to your own email address` | `LEAD_TO` is not the Resend account's address, and no domain is verified |
| `403: The domain is not verified` | `LEAD_FROM` uses a domain Resend has not verified |
| `RESEND_API_KEY is not set on this deployment` | Secret missing, or added as a build variable instead of a Worker secret |
| `422` | Malformed `LEAD_FROM` — it needs `Name <address>` or a bare address |

Add secrets on the Worker under **Settings → Variables and Secrets**, type
**Secret**. Saving one there, or with `wrangler secret put`, deploys a new
version that has it, so there is nothing else to redeploy. Build variables are
a different list: the build sees them, the running site never does.

#### The visitor's confirmation email

Everyone who sends the contact or tour form also gets a branded email back
(`functions/_lib/confirm.js`): the Charlotte Square logo in the site's own
type, *"Thanks, Pat. We've got your message."*, when to expect a reply, what
they picked on the form, a link to the floor plans, a signature, and a footer
with LEED Gold, Equal Housing Opportunity, Evolution24, and **Privacy · Terms ·
Unsubscribe**.

It is written as a letter on purpose. The first version had the building
photo, a big button, a dark footer and a `List-Unsubscribe` header, and Gmail
filed it under Promotions: those are the marks of a newsletter, and that
header in particular is how bulk mail announces itself. A one-off reply to a
message someone sent needs none of them, so the letter has one image (the
logo), text links and a light footer, and the unsubscribe is a link in it. It goes from
`LEAD_FROM`. Replies go to `REPLY_TO`, or without it to the first address in
`LEAD_TO`. It is sent after the visitor has their answer, so it never slows the
form down, and each enquiry's card says whether it went (and, with delivery
reports on, whether it arrived).

The form is public, so whatever this email carries can be aimed at a stranger's
inbox. So it carries nothing the visitor typed except a first name that looks
like one ("www.example.com" gets *"Thank you."*), and only the choices from the
form's own lists, never the message. It goes at most once per address every 12
hours, and never to an address that has unsubscribed. The images live in
`assets/img/email/` and are the only ones served with a cross-origin resource
policy, because mail apps load them from somewhere else.

**Unsubscribing.** The link is `/unsubscribe/<token>`, a random token for that
address, so the address is never in the link. Opening it shows one button;
only pressing it records it, because mail scanners open every link in an email
and must not be able to unsubscribe anyone. (The page also accepts a mail app's
one-click POST, RFC 8058, should a future bulk email carry the header.) The address
stays in `email_prefs` with the date, and that is what stops the next email.
Its enquiry cards say *Unsubscribed*. A personal reply to what they asked is
still fine; adding them to anything automated or bulk is not.

#### Email numbers: the dashboard, the reports and Claude

Every email the site tries to send is a row in `emails`: the visitor's
confirmation and the leasing team's notification, sent or not, and why not. The
**Emails** panel on the dashboard, the **Emails** section of every shared
report, and Claude's plain-English read all count from it. Totals only, never a
person. The rows: confirmations sent, delivered, bounced, marked as spam,
unsubscribes, ones held back (unsubscribed, or one already sent in the last 12
hours), ones Resend refused, and how many enquiries reached the leasing inbox.

Delivered, bounced and spam counts need Resend to report back:

1. In Resend, **Webhooks → Add endpoint**, URL
   `https://<the site>/api/email-events`, events **email.delivered**,
   **email.delivery_delayed**, **email.bounced** and **email.complained**.
2. Copy the endpoint's **signing secret** (`whsec_…`) into the Worker as the
   secret `RESEND_WEBHOOK_SECRET`.

Every report is checked against that secret (Resend signs with the Svix
scheme); anything unsigned, wrongly signed or more than five minutes old is
refused. Until the secret is set, the delivery rows stay off the dashboard and
the reports rather than read zero. A spam complaint also unsubscribes the
address. Opens and clicks are counted too if tracking is switched on for the
domain in Resend, but that means a tracking pixel and rewritten links, which
this site's privacy policy does not describe: it is off, and turning it on
means updating the policy first.

### The lead sheet in Google Workspace

Every enquiry can also land in a Google Sheet the leasing team shares, newest
at the top. Each row has a **Status** dropdown (New, Contacted, Tour booked,
Toured, Applied, Leased, Not a fit, No reply, each with its own colour), an
**Owner** dropdown (Tatum, Tesa, Gianni, Unassigned), a **Next step** date with a
calendar, a **Replied** checkbox and a **Notes** column, plus everything from
the form in words rather than codes. A new lead nobody has replied to after a
day turns pale red, and a Next step date that has come round turns red. It is
dressed like the site: the site's type and colours, rows banded in white and
its paper tone, and an **Overview** tab first, under the Charlotte Square and
Evolution24 logos, with four numbers (new in the last 7 days, waiting for a
reply, follow-ups due, tours booked) and bars by status and by how people heard
about the building. The logos are inside the script, so the sheet loads nothing
from outside. Sheets has no radio buttons; a dropdown is the same one choice
from a list. The choices live on the sheet's **Lists** tab, so the team
can change them without code: type a new name under **Owner** there and every
Owner dropdown offers it at once. (`OWNERS` in `Code.gs` only seeds the list
for a brand-new sheet; running setup again never overwrites the Lists tab.)

New-lead emails go to every address in the Cloudflare secret `LEAD_TO`,
separated by commas. To add someone, edit that secret on the Worker (Settings
→ Variables and Secrets). Cloudflare hides a secret's value, so type the whole
list again with the new address at the end: a prospect's reply to their
confirmation email goes to the first address, unless `REPLY_TO` is set.
Addresses stay in that secret, never in this repo.

It is a Google Apps Script in the sheet itself, `tools/lead-sheet/Code.gs`: no
Google Cloud project, no service account. The site posts each enquiry to the
script's web-app address with a secret token, after the visitor has their
answer. The script checks the token, keeps one row per enquiry (a retry
never duplicates) and writes whatever the visitor typed as plain text, so a
name like `=IMPORTXML(…)` can never run as a formula.

Setup, once, about five minutes (the same steps are at the top of `Code.gs`):

1. Signed in with an Evolution24 Google Workspace account, make a new sheet
   (sheets.new), e.g. *Charlotte Square leads*. Whoever makes it owns it, and
   the script runs as them.
2. **Extensions → Apps Script**. Replace the sample code with `Code.gs`, Save.
3. Choose **setup** in the toolbar, press **Run**, allow access. The sheet
   gets its tabs, dropdowns and colours; the token is in the execution log (or
   later: the sheet's **Charlotte Square** menu → *Show the connection token*).
4. **Deploy → New deployment → Web app**. Execute as *Me*, Who has access
   *Anyone*. Copy the Web app URL. *Anyone* is what lets the website reach it;
   the token is what keeps everyone else out.
5. On the Worker in Cloudflare, add the secrets `LEADS_SHEET_URL` (that URL)
   and `LEADS_SHEET_TOKEN` (the token).
6. **Share** the sheet with the leasing team as Editors, inside the Workspace:
   it holds prospects' contact details.

Then every card on the dashboard says whether that enquiry is in the sheet.
Ones from before it was connected, or that hit a hiccup, have an **Add to lead
sheet** button; pressing it twice is harmless. If a card says *Google asked
for a sign-in*, the web app is not deployed with *Who has access: Anyone*, or
the Workspace's admin settings do not allow web apps open to anyone, which
is the Workspace admin's to change. After changing `Code.gs`, **Deploy → Manage
deployments → edit → New version** keeps the same address.

### Rent Manager's P&L beside accounting's P&L sheets

Not part of the website: a Google Apps Script for Evolution24's P&L Google
Sheet, kept here with the lead sheet's. `tools/pl-sheet/Code.gs` (setup and
monthly steps are at its top) adds a **Rent Manager** menu. Accounting imports
Rent Manager's month-by-month Income Statement for one property as a new tab,
chooses **Reconcile this export**, and gets a tab "RM vs <property's P&L tab>":
for each month, the sheet's number, Rent Manager's and the difference,
highlighted at $1 or more, with gross income, operating expenses and NOI
totalled the same way and the CAM detail lines rolled into CAM. The P&L tabs
are only read. Which GL account goes in which P&L line is the **RM Mapping**
tab, filled with a suggested line the first time an account appears; a line
can name alternatives ("Turnover | Repairs"), since the tabs word them a little
differently. The spreadsheet itself holds pay, vendor and account details and
never goes in this repository.

**Straight from Rent Manager, through the Worker.** The sheet can also ask
Rent Manager itself, without an export. The accounting login is kept in
Cloudflare, not in the sheet: `/api/pl` (`functions/api/pl.js`,
`functions/_lib/rm-accounting.js`) signs in with it and answers only a request
carrying `PL_SHEET_TOKEN`. It is a separate login from the website's
`RM_USERNAME`, so the unit listings never carry accounting access.

| Secret on the Worker | What it is |
|---|---|
| `RM_ACCT_USERNAME`, `RM_ACCT_PASSWORD` | A Rent Manager user with Web API access and read access to properties and the general ledger. Best a user made for this, not a person's own login |
| `RM_ACCT_LOCATION_ID` | Optional, as `RM_LOCATION_ID` |
| `PL_SHEET_TOKEN` | Long random text (24 characters or more; `openssl rand -hex 32`). The sheet sends it; nothing else gets in |

Then, in the sheet: **Rent Manager → Connect to Rent Manager (via the
website)**, paste the same `PL_SHEET_TOKEN`, and **Check Rent Manager
connection**. The check signs in, lists the properties (matched to their P&L
tabs on the **RM Connection** tab), loads the income and expense GL accounts
into **RM Mapping** with suggested lines, and asks the likely accounting
resources (`/JournalEntries`, `/Bills`, `/Reports`, ...) for one record each,
keeping their status and field names, and sample values only for dates,
amounts and IDs: never a person's details or a note. About seventeen API
calls, reused for a minute. Rent Manager's field reference is behind a login,
so the monthly pull is written from what that table shows, as the unit
listing's was.

### 5. DNS, from GoDaddy to Cloudflare

Add the site in the **same Cloudflare account as the Worker**: **Add a domain →
charlottesquareroc.com**, Free plan. Let it scan the existing records, and check
that scan against what GoDaddy currently holds, especially MX and TXT (any email
on the domain, and any Google verification). The old website's `@` and `www`
records will be replaced by the Worker in a moment; everything else should stay.

In GoDaddy, **turn DNSSEC off first** if it is on (Domain → DNS → DNSSEC): with
it on, the nameserver change breaks the domain until the old signatures expire.
Then **Nameservers → Change → I'll use my own**, and enter the two Cloudflare
gives you. Cloudflare emails when the domain is active: usually minutes, at
most a day.

Then on the Worker, **Settings → Domains & Routes → Add → Custom domain**, and
add **`www.charlottesquareroc.com`**. If Cloudflare says a record already exists
for it, that is the old website's: replace it. Cloudflare writes the DNS record
and the certificate itself.

For the apex, add `charlottesquareroc.com` as well — and then send it to `www`
with a **Redirect Rule** (Rules → Redirect Rules → Create):

| Field | Value |
| --- | --- |
| When incoming requests match | Hostname **equals** `charlottesquareroc.com` |
| Then | Dynamic redirect, `concat("https://www.charlottesquareroc.com", http.request.uri.path)` |
| Status | 301, preserve query string |

This cannot live in `_redirects`. Cloudflare allows relative sources only there,
so a rule matching on hostname is rejected outright — see the next section.

Once the site answers on `www`:

1. **Test it for real:** send the form on www.charlottesquareroc.com, then check
   the leasing email, the visitor's confirmation, the new row in the lead sheet,
   and the dashboard at `/admin/`.
2. **Resend → Webhooks:** change the endpoint's URL to
   `https://www.charlottesquareroc.com/api/email-events`. The signing secret
   stays the same.
3. **Google Search Console:** add the domain (Cloudflare can add the TXT record
   for you) and submit `https://www.charlottesquareroc.com/sitemap.xml`.
4. **Leave the workers.dev address on.** The emails sent while testing link to
   it, and every page's canonical tag already names `www`, so search engines
   will not treat it as a second site.

Nothing else moves: the confirmation email's links follow whichever address the
form was sent from, the lead sheet is called by the Worker, and email sends
from the domain verified in Resend, which is not this one.

### 6. `_redirects` has a dialect, and it is not Netlify's

`wrangler pages dev` parsed **0 of 7** rules in this file before it was fixed.
Cloudflare Pages rejects all three of these:

| Written | Why Pages refuses it |
| --- | --- |
| `/contact-us  /contact/  301!` | The trailing `!` is Netlify's force flag |
| `https://charlottesquareroc.com/*  …` | Sources must be relative; no host matching |
| `/*  /404.html  404` | 404 is not an allowed status; Pages serves `404.html` itself |

The file now carries the intersection both hosts accept, and wrangler parses
**4 of 4**. Verified locally: all four legacy URLs return a real `301`, the stub
directories at those paths do not shadow them, and `/nope` still 404s without
the catch-all rule.

### 7. Verify, in this order

```bash
curl -sI https://charlottesquareroc.com/          # 301 → https://www....
curl -sI https://www.charlottesquareroc.com/      # 200
curl -sI https://www.charlottesquareroc.com/contact-us   # 301 → /contact/
```

Then, in a browser:

1. Send a real message through the form. Confirm the success notice.
2. **Confirm it arrives in the `LEAD_TO` inbox.** If it does not, the lead is
   still safe — see step 4 — but email is not working yet.
3. Sign in at `/admin/` and confirm the submission and the pageviews are there.
4. Search Console: add `www.charlottesquareroc.com`, submit `sitemap.xml`.

### What the form does now

`POST /api/inquiry`, same-origin, so `form-action 'self'` and
`connect-src 'self'` in the CSP stay as they are and no third-party form
service is involved. It validates, drops anything not on the allow-list for the
three `<select>` fields, caps every text field, strips control characters,
honours the existing honeypot, and throttles to five submissions per IP per ten
minutes — all verified locally, including that the sixth is refused.

Every inquiry is a row in `inquiries`, with `notified` recording whether the
email also went and `handled` there for the dashboard to mark off.

### Spam

`functions/_lib/spam.js` (the same file as evolution24.net's `api/_lib/spam.js`)
keeps bots out of the leasing inbox, in layers:

1. **The post must come from this site:** its `Origin`, or failing that its
   `Referer`. A script posting straight to `/api/inquiry` usually sends neither.
2. **A form token.** The page fetches one from `/api/form-token` as it loads:
   the time, signed with `SESSION_SECRET`. A post without a valid one, or sent
   under three seconds after it, is refused with `retry: 'token'`; `main.js`
   then gets a new token, waits three seconds and sends again by itself, so a
   person never sees it. A token lasts a day; a tab left open longer gets a new
   one when it is looked at again. Without `SESSION_SECRET`, tokens are not
   checked rather than the form turning everyone away.
3. **The honeypot** and **five sends per IP per ten minutes**, as before.
4. **The words, scored.** Links, link markup, SEO and marketing pitches, crypto
   and the like, text in other scripts, names of random letters or with digits,
   a throwaway email domain. At 5 or more the enquiry is **held**: the sender is
   told it went, but it is not saved as an enquiry, not emailed, not in the lead
   sheet, not read by Claude and not counted. One link, one sales word or "your
   website" alone never holds a message; it takes two, or one thing people never
   do (link markup, a name of random letters).

Held enquiries go to the `held` table (in `schema.sql`, which the Worker
applies by itself) and are listed in the dashboard under **Enquiries → Held as
spam**, with why. **Not spam: send it on** makes one a normal enquiry, emailed
and in the sheet as if it had never been held; **Delete** removes it. Each is
deleted 30 days after it arrived. To tune what is caught, edit the word lists
and weights in `spam.js`, and copy the file to evolution24.net.

### Reading the enquiries

`/admin/` opens on them, above Traffic, because that is what a leasing team
signs in to see. Cards rather than a table: every enquiry carries a sentence
somebody typed, and a table column either truncates it or forces a sideways
scroll on the phone an agent actually reads this on.

Each card carries the name, what they asked about, a tappable email and phone,
the plan and move-in month, how they found the building, the campaign or site
that brought them (*Came via facebook / paid social · fall-lease-2026 · tour
page B*), their message and, with Claude switched on, its summary, topic tags
and an editable draft reply with **Open in email** and **Copy**. An
unhandled one is marked with an accent stripe; **Mark handled** clears it from
the default view, **All** brings the handled ones back dimmed with **Reopen**.
The time is relative — *3 hours ago* rather than *22 Sep* — because leasing is
a same-day business.

| | |
| --- | --- |
| `GET /api/inquiries?limit=&all=` | Newest first; without `all` only the unhandled. Session-gated |
| `POST /api/inquiries` | `{id, handled}`. Session-gated |
| `POST /api/triage` | `{id}`: summarise one enquiry with Claude now. Session-gated |
| `GET /api/insights?days=` | The saved plain-English read for that range today, or null. Session-gated |
| `POST /api/insights` | `{days, fresh}`: ask Claude for one. Session-gated |
| `GET /api/reports` | The 20 newest shared reports. Session-gated |
| `POST /api/reports` | `{period, day}`: make the day, week or month report containing `day`. Session-gated |
| `DELETE /api/reports?token=` | Stop sharing one. Session-gated |
| `GET /r/<token>` | The shared report itself. Public to whoever has the link |

No CSRF token: the session cookie is `SameSite=Strict`, so it is never attached
to a request that began on another site, which is the thing a token would guard
against. Every field is rendered with `textContent` — an enquiry is a stranger's
text typed into a public form, and none of it goes near `innerHTML`.

**The banner that matters.** If any open enquiry was stored without its
notification email going out, the panel says so, gives the provider's reason and
what to change, and each such card gets a **Send email** button for once it is
fixed. This is
the only place that failure is ever visible: from the visitor's side a lead that
was saved but not emailed looks exactly like one that was.

Verified locally against `wrangler pages dev` with a real D1: three seeded
enquiries render at 1280 and 390, relative times read correctly across *just
now*, *2 min*, *3 hours* and *3 days*, marking one handled removes it from the
open list, and — the part worth checking, since these are real people's contact
details — an unauthenticated `GET` or `POST` to either route returns 401, a
forged cookie returns 401, no lead data appears in the 401 body, and none of the
dashboard markup is in the bytes served to a signed-out visitor.

## Confirm before launch

These came from public listings or the previous site and should be verified with the leasing team:

- [x] Move the contact form to a server-side endpoint so the address is not exposed in the page source, and onto a work address rather than a personal one. Done: the form posts to `/api/inquiry`, and intake goes to the leasing team's Evolution24 addresses, set as the `LEAD_TO` secret (September 2026)
- [ ] Office hours and tour availability
- [ ] Two-bedroom square footage range (shown as approximate) and current pricing
- [ ] Exact list of included utilities
- [ ] Pet policy, parking for additional vehicles, lease terms
- [ ] Rent Manager online application link (add an "Apply" button once it exists)
- [ ] Ownership of the existing Facebook page and the `charlottesquareroc.com` domain
- [ ] Legal review of `privacy/index.html`
- [ ] The Charlotte Street block list — confirm all four businesses are still trading, and add any neighbors worth naming (with a dated source)
- [ ] **The gated lot at Winthrop and Charlotte.** 13WHAM reported on 1 Sept 2026 that 10 Winthrop Street LLC gated the lot on that corner for its own tenants' exclusive use, and that Ugly Duck Coffee and Rosebud Retro expect to lose customers over it. Worth knowing where Charlotte Square's visitors are meant to park, and worth not being caught out by it on a tour
- [ ] Rights to the SWBR and Home Leasing photography, or a reshoot
- [ ] **Shoot the terrace at dusk with the fire pit lit** — `terrace-evening.jpg` is the
      only slot still rendering a placeholder
- [ ] **Pull five frames at full size from the Apartments.com listing** — the terrace,
      garage, accessible bath and two exteriors are in at ~1,150px because they came in
      as screenshots. `terrace.jpg` at 572px is the one that shows
- [ ] Claim the Apartments.com listing — it still names Home Leasing, gives the old phone
      number, and describes a rooftop terrace
- [ ] **Countertops: quartz or granite?** The site says "stone" until someone who has
      been in the kitchens says which
- [ ] ENERGY STAR — add it to the badges only with a written source
- [ ] Optional: USGBC's official LEED Gold artwork from the owner, to replace the
      typeset seal
