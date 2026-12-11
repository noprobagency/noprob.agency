# Changelog and project history

Newest first. Rules live in [AGENT.md](../AGENT.md), the current architecture in
[ARCHITECTURE.md](ARCHITECTURE.md). Every entry here is history: do not update
old entries, add a new one on top.

### Changelog v1.253.0 (11 Dec 2026)

- Cold outreach, D-109 on import (Damiano, 11/12): Damiano's rows reach the direct channel only with the filters the live queue has. The store must sell to consumers (b2cCheck), and a company email must sit on the store's own domain. A row that fails leaves Damiano's queue, recorded in usati.json with the reason; a site that does not answer stays in the queue for another day. This applies to the daily review (cold-email-gjb) and to cold-email-import-damiano. The log line counts the excluded rows. The brand-to-site name check is left out because Damiano's brands are often legal names or acronyms: on the 13 rows of 10/12 it would have dropped 8, live stores included. On those 13 rows the new gate keeps out all 5 leads Damiano stopped as non-B2C.

### Changelog v1.252.0 (10 Dec 2026)

- Cold outreach, D-110 (Antonio, 10/12): with `approvedEnd` in config.json the whole queue ends by that day. The steps left of every thread must fit by then, one working day apart at least: a step whose own day is too late comes forward, 2 working days after the previous email or sooner if the rest would not fit, never on the day of the previous one. Follow-ups go out with the nearest last day first. Same caps, holidays, texts and stops. Simulated on the live queue with `approvedEnd: 2026-12-21`: the last email goes out on 21/12, 34 steps brought forward, no mailbox over 50 a day. The CRM shows no follow-up after the end date.

### Changelog v1.251.0 (10 Dec 2026)

- Cold outreach, D-110 review: `scripts/cold-email-review.mjs` writes the numbers of the direct channel by line and copy (it-cat, v3, v2, control apart; us1, us2): leads written, first emails, follow-ups, human replies, positive replies, calls booked, no, bounces, from the live queue and a hand classification of the replies kept in the CRM. Aggregates only.
- The daily log line says "coda finita" once no lead has an email left to get, so the day the queue runs out is in the log.

### Changelog v1.250.0 (8 Dec 2026)

- Cold outreach (Claudio, D-5): a Gmail 5xx on a read is tried 2 more times with a growing pause instead of stopping the run (7/12: a 503 on one thread stopped the 15:20 run before the sends). A thread still unreadable is skipped and its lead gets nothing in that run.
- A send is never repeated by itself: on a 5xx or a dropped connection `sendOnce` tries 2 more times with a growing pause, and before each new try and after the last one it looks in the Sent folder for that email (address and subject). Found: it counts as sent, never a second copy. Not found: the lead stays in the queue for the next run and the run goes on. The Message-ID of a first email is read after the send is saved. No change to limits, hours, texts or opt-outs.

### Changelog v1.248.0 (7 Dec 2026)

- Trustpilot removed from the site, Italian and English (AL-26): no stars, review count, TrustScore, badge or profile link in heroes, pricing, testimonials, founder block, Sprint landing, AI Accelerator, ambassador page, the agency-choice article and `llms.txt`; Trustpilot dropped from the organization `sameAs` JSON-LD (test updated). Since 3 Dec Trustpilot shows a guidelines notice on the profile; it stays off until Antonio reads the reason. The neutral line "Chosen by Fashion, Supplements and DTC brands" stays, without stars. `docs/dati-verificati.md` marks the figure as suspended.

### Changelog v1.247.0 (7 Dec 2026)

- Cold outreach (AL-25): Ada's Gojiberry opt-out sweep is off. The Mac job `agency.noprob.cold-optout` is unloaded (plist renamed `.disabled`) and the CRM workflow "Ada opt-out" is disabled on GitHub; nothing deleted. Gojiberry closed on 25/11 and answered 401 since; the workflow had failed every run since 9/11. Refusals come from the direct engine; a manual no goes in the CRM's `state/suppressed.txt`.

### Changelog v1.246.0 (3 Dec 2026)

- DDglobal case study, version 2 (IT and EN): B2B process from catalog to request, 301 redirects, search, client-managed reserved area, forms and antispam, Asana workflow with AI agents, stock availability in test, B2C teaser with no name. New Search Console numbers to 1 December and a new chart; the GA4 chart keeps only its own figure. Removed the PDF data sheets, no longer on the client's site since 17 October.
- `docs/dati-verificati.md`: DDglobal figures, sources and what must not be published. `public/llms.txt` aligned.

### Changelog v1.245.0 (2 Dec 2026)

- Cold outreach: the daily run also reads the mail of the last 7 days outside the sequence threads and matches it by sender address to every lead we wrote to (`lib/cold-email/inbound.mjs`). A no goes to suppressed.txt, a real reply moves the lead to `warm`. Newsletters, automatic replies and antispam robots say nothing. Read only, no change to sends.
- Cold outreach: a no written only in the subject is read, after taking out our own subject and the spam tags. Opt-out detection also reads "going to pass", "I'll pass on this", "pass for now" (not "I'll pass this along") and curly apostrophes. On 2/12 a US lead said "Going to pass for now" in the subject of a new email and the run would have missed it. Over the last 60 days it was the only one.

### Changelog v1.244.0 (2 Dec 2026)

- Cold outreach, D-109, two filter defects found with Dante's valdibella.com: WooCommerce "read more" links of products that cannot be bought (and plugin file names) counted as add to cart, and the store API counted products out of stock. Now only real buttons count, and the API only products purchasable, in stock and priced. A shop that takes orders by email or has suspended online sales is out.
- A captcha or bot-check page counts as "site unreachable", not as a shop without a cart. With one B2B word the store API, or a product page that sells plus a working cart, can prove a real shop.
- Real stores the check missed (Ada's positive controls): the shop is looked for where the domain redirects (appareltogifts.com), product sitemaps of any name are read (BigCommerce), and a product page with a real add to cart and a visible price is evidence even without JSON-LD. Offers out of stock and affiliate products do not count.
- Buttons are counted one by one (`buyButtons`: what a link, button or input does or says), so theme classes, modal titles and widget settings no longer pass a showcase site. A shop for wholesale partners only is out; a holiday notice with dates does not put a shop out.
- `scripts/requalify-b2c.mjs --recheck`: checks the queue again without dropping a lead only because its site does not answer today.

### Changelog v1.243.0 (2 Dec 2026)

- Cold outreach: no sends on holidays, and follow-up day counts skip them. Italy 8/12, 25/12, 1/1, 6/1; USA 25/12 and 1/1. Thanksgiving stays as it was (no US sends, counts unchanged).
- Cold outreach, it-cat test: a control store whose homepage could not be measured waits for the next runs in its arm, instead of going out as v2 or drifting to it-cat. Stores that keep failing are tried last. The v2 first email is the fallback only in the last run of the last day of Italian first emails. A store measured with no problem to name still gets v2 (6 of the first 86 control emails; 2 came from a missing measure).

### Changelog v1.241.0 (2 Dec 2026)

- Cold outreach, D-109: the daily run still reads the threads of the stores excluded as non-B2C that we had already written to. A no goes to suppressed.txt (email and store domain), a real reply moves the lead to `warm` with the reason it was excluded, and nothing is ever sent to them again. The outcome logic moved to `lib/cold-email/replies.mjs`, with tests. Since the exclusion on 2/12 these threads were skipped, and one no had to be recorded by hand.
- Cold outreach: opt-out detection reads a refusal split over two lines by the mail client. On 1/12 "non siamo" / "interessati" was read as a normal reply.

### Changelog v1.240.0 (2 Dec 2026)

- Cold outreach, D-109: a construction or remodeling company is out by its homepage title too (construction, costruzioni, impresa edile, remodeling); found in the second pass, where a builder's merch shop showed a priced product and a cart.

### Changelog v1.239.0 (2 Dec 2026)

- Cold outreach, D-109 second pass: a store whose theme draws the cart in script passes the B2C check only with clear evidence, plain fetch: a product page (linked from the home or from the product sitemap, robots.txt first) whose JSON-LD offers a price, and an add to cart in that page or a working cart page (empty cart, subtotal, proceed to checkout; not a soft 404). The verdict runs again on that page, so B2B, title, services and email-domain rules still apply.
- `scripts/requalify-b2c.mjs --recover`: rechecks only the leads excluded for "no add to cart" and puts back the ones that now pass.

### Changelog v1.238.0 (2 Dec 2026)

- Cold outreach, D-109: a lead is valid only if the site is a B2C store selling to consumers with a real cart. New `b2cCheck` in `lib/cold/store-check.mjs` (plain fetch, free): add to cart, a public price, a cart and a consumer shipping or returns policy on the home or on one shop or product page; out with any B2B-only signal (VAT holders or professionals only, prices behind a login, reseller area, B2B portal, trade account), with two B2B words, or with one on a weak shop; out too when the homepage title says manufacturer, supplier, wholesale, distributor, custom embroidery, apparel, patches or flags, uniforms or shop tools (tested on Ada's 9 US cases: all out), or supplies the industry; SaaS, agencies and services for ecommerce are out too (demo, plans and pricing, "per il tuo e-commerce", web agency, consulting, integrations; agency, software or consulting in the title). Dante's Italian cases with a domain: all out but one, a real outdoor store. Signals are read in the markup without scripts and styles; a store whose theme draws products in script passes when its own public API (WooCommerce Store API or Shopify products.json, free) sells products with a price. When unsure, out.
- Damiano: every store passes the B2C check before any paid call (store check v3, cached stores checked again); failures are dropped as `not-b2c` with the reason.
- `scripts/requalify-b2c.mjs`: requalifies the live queue. Leads still to be written to that fail go to review as `non-B2C: <reason>` with the sequence stopped; warm leads are not touched. A company email on another domain than the store is out too (`emailOnSite`: same domain, a subdomain, the same name on another extension, or the brand plus a group or shop word). A US batch refresh no longer puts them back.

### Changelog v1.237.0 (1 Dec 2026)

- Cold outreach, Mac runner: the git calls of the node scripts (CRM export, registry, opt-out sync, Damiano's used leads, US batch save) have a 60 s cap, and their pushes go through `lib/cold/git-sync.mjs`: up to 3 tries of pull --rebase and push, a half rebase aborted between tries, never an error of the run; what is not pushed stays committed and agenti-mac.sh publishes it on the next run. On 1/12 a "Connection reset by peer" on the CRM push stopped the morning review.

### Changelog v1.236.0 (30 Nov 2026)

- Mac runner: every network git operation in `agenti-mac.sh` (fetch, pull, push) has a hard 60 s cap (clone 300 s) through perl's alarm, on top of the low-speed limit of v1.235.0; a timed-out operation counts as an error and the state is published on the next run. Git lock files older than 5 minutes, left by an interrupted git, are removed before the run. On 30/11 a push hung for 2h24 and the 11:20 run stopped halfway; its 5 sends were already in the state and were saved by hand.

### Changelog v1.235.0 (30 Nov 2026)

- Mac runner: git transfers abort when under 1 KB/s for 60 s (`GIT_HTTP_LOW_SPEED_LIMIT`/`TIME` in `scripts/mac/agenti-mac.sh`, inherited by the node scripts). On 30/11 a push hung 2h24 after a connection reset, kept the cold job alive and launchd skipped the 9:20 and 10:20 send runs.

### Changelog v1.234.0 (28 Nov 2026)

- SEO internal links: 5 high-impression articles (Shopify Plus migration, migration cost, choosing an agency, SEO checklist, PrestaShop) now link the home page or `/about` with descriptive "Shopify experts" anchors (Italian: "esperti Shopify" to `/it` and `/it/chi-siamo`). Before, only 1 or 2 articles linked those pages.

### Changelog v1.233.0 (28 Nov 2026)

- SEO, second reinforcement of `/blog/ai-agents-for-shopify` on "shopify ai agent" (US): title with cost, "AI agents on Shopify" in the intro, a Shopify AI agent implementation checklist, 3 new FAQ (what actions it can take and whether it is safe, AI sales agent, how to connect one, with a link to the Shopify MCP article). Italian aligned. Only facts already in the article.

### Changelog v1.232.0 (27 Nov 2026)

- Cold outreach: the morning review imports Damiano's Italian queue when the Italian first emails ready drop under 50 (fills up to 60 as before). Before, the count added the US leads too (154 on 27/11, paused for Thanksgiving), so Italy could run dry with 339 Italian leads still waiting in the queue.

### Changelog v1.231.0 (26 Nov 2026)

- SEO, EN reinforcements in the overtaking zone (US priority): `/blog/prestashop-to-shopify-migration` (title on "PrestaShop to Shopify Migration", step-by-step H2, checklist H2, FAQ on choosing an agency) and `/blog/shopify-mcp` (title on "Shopify MCP Servers", "What is Shopify MCP?" definition, servers-at-a-glance list, 2 new FAQ, "connector" wording). Italian versions aligned in the same files. Only facts already in the articles or in `dati-verificati.md`.
- SEO calendar: item 31 (AI answer citations, month 2) done: 7 of 30 answers cite noprob.agency (0 of 30 on 29 Oct), $0.11.

### Changelog v1.230.0 (25 Nov 2026)

- Cold outreach, US line (D-107): with `approvedUs: "us2"` a US batch is imported without waiting for the site finding, new US leads without one stay in the queue, and leads held only for a missing finding ("senza aggancio") go back to target. They start when us2 starts (30/11, dueStep). Dry run on the live queue: 25 leads back in the queue, the 25/11 batch imported (58 new).

### Changelog v1.229.0 (25 Nov 2026)

- Mac runner: the versioned `scripts/mac/agenti-mac.sh` now starts from the runner's live copy (Damiano's D-108 changes of 25/11: no stock gates, treg balance stop under $1) plus the D-107 publishing rules. The installer keeps the previous copy and refuses to overwrite a runner file edited by hand after the last install (`--forza` to override): hand edits go through a PR first.

### Changelog v1.228.0 (25 Nov 2026)

- Cold outreach, D-107 Italy: new `it-cat` copy (Catarina's message: Antonio as a person, eCommerce manager living in Lisbon, stores up to €20M a year, 15-minute video call), with follow-ups on working days 3 and 7 in the same thread. With `approvedItCat: "it-cat"` in config.json, half of the new Italian first emails of each mailbox get it and half keep the current copy as control (`sequence.arm`); the log line counts both. Off until the seed test.
- Cold outreach: `scripts/cold-email-seed.mjs` sends one email of a new copy (it-cat, us2) from antonio@ or hello@ to a seed address (example store, never a lead), only with `--send`.
- Mac runner: `agenti-mac.sh` is now versioned in `scripts/mac/` with an installer. Sends never wait for publishing the state (D-107): local commits that cannot be pushed after 3 `pull --rebase` tries are published on the next run and the run starts from the local copy; state left uncommitted by an interrupted run is committed, never thrown away by a reset; the heartbeat before sends gets a single try. On 24/11 an unpushed commit stopped the 9:20 and 10:20 runs ("clone CRM non riuscito").

### Changelog v1.227.0 (25 Nov 2026)

- Cold outreach, Damiano US: no PageSpeed figure on new US leads (opt in with `--speed`). Copy us2 (D-107, from 30/11) uses no site figure, and the shared Google key was returning 429s to Dante's first-email hook during his sends. Platform check (never Shopify) and verified email unchanged.

### Changelog v1.226.0 (25 Nov 2026)

- Cold outreach, US line (D-107): copy us2 in Catarina's style (Antonio as a person, eCommerce manager, "some up to €20M a year", a quick call, no link) on every new US first email from 30/11; days before still send us1. A thread keeps the copy of its first email, so open us1 threads get the us1 follow-up. us2 needs no site finding, so from 30/11 a US lead without one can start. Live with `approvedUs: "us2"` in the runner config.
- Cold outreach: in New York hours US follow-ups go before Italian ones. Italian follow-ups also have the morning runs, but the older Italian backlog was filling the follow-up half of every afternoon run: by 25/11 only 4 US follow-ups had gone out, against 65 overdue.

### Changelog v1.225.0 (25 Nov 2026)

- SEO: the founder's `Person` JSON-LD (site-wide, `/about`, `/it/chi-siamo`) now carries `sameAs` with Antonio's LinkedIn profile, so Google and the AI answers can tie the author to his profile.

### Changelog v1.224.0 (25 Nov 2026)

- Cold outreach: the homepage measure of the Italian v3 first emails no longer waits out PageSpeed 429s in a send run (one try, 60 s timeout) and stops after 5 minutes per run; past that the run sends the v2 first email and measures on a later run. On 25/11 a 429 from the PageSpeed quota, shared with Damiano USA, held the 10:20 run over an hour and the 11:20 run was skipped.

### Changelog v1.223.0 (24 Nov 2026)

- Cold outreach: opt-out detection reads the polite Italian forms too ("cancelli la mia mail", "rimuovete il mio indirizzo", "rimuovetemi", "non scrivetemi più"). On 23/11 one of them was read as a normal reply; the store was added to the opt-out list by hand.

### Changelog v1.222.0 (24 Nov 2026)

- Cold email: the US finding started by the review now saves its finished batch in the CRM (commit and push, retried). On 24/11 the finished batch stayed an uncommitted change in the runner's CRM clone and the 9:20 and 10:20 send runs stopped on it ("clone CRM non riuscito").

### Changelog v1.221.0 (21 Nov 2026)

- Ada US finding: when most homepages fail at once (at least 5), the script writes nothing and exits with code 2, so a network fault on our side no longer marks a whole batch "unreachable" (19/11: 77 of 77, recomputed by hand on 21/11, 71 with a finding).

### Changelog v1.220.0 (18 Nov 2026)

- Cold email: no newsletter-style opt-out line (Antonio, 18/11). Italy v3 first email ends with "Se non è il momento, dimmelo pure 🙂" before the signature instead of the PS; the US footer keeps only the postal address (CAN-SPAM) and "if you'd rather not hear from me, just say so", without the company name in capitals. A "no" is still caught and suppressed as before. Copy versions unchanged, so threads in progress keep their follow-ups.

### Changelog v1.219.0 (17 Nov 2026)

- **SEO, articles in striking distance** (Francesca, package B of `SEO/data/strategia-2026-11-17.md`, from Search Console 28 days): 12 articles reworked in EN and IT, written by Fable and Sonnet subagents, humanizer pass, reviewer pass.
  - Shopify Plus migration and Shopify Plus split by intent: the migration article keeps the migration queries (new checklist, services section, 2 FAQ); Shopify Plus becomes pricing, Plus vs Advanced and when it pays off.
  - Magento to Shopify: cost section, Magento 2 and Adobe Commerce, services H2, 2 FAQ; Adobe lifecycle and B2B sources added to `docs/dati-verificati.md`.
  - Shopify AI agent: definition first, cost section, 3 FAQ, link to the AI agents landing.
  - Migration checklist: title and H1 on "Shopify migration checklist", checklist at a glance, FAQ.
  - Migration agency: "experts" in description and H2, how to vet an agency's SEO track record, FAQ.
  - GEO vs SEO: SEO, GEO and AEO table. Shopify CRO: fashion and beauty section and FAQ.
  - Internal links to `/shopify-seo-agency`, `/shopify-development`, `/ai-agents-for-ecommerce`, `/blog/shopify-plus-migration` and `/it/migrazione-shopify`; `llms.txt` titles updated.
  - SEO titles kept within 48 characters (the template adds the brand).
  - 11 internal links to the three new articles (Shopify vs Magento, hire a Shopify expert, Shopify data migration), from 8 articles, the migration guide and the development FAQ.
  - `SEO/calendario.md`: items 60 and 61 done (PR #284), 62 dropped, new items 68 to 70.

### Changelog v1.218.0 (17 Nov 2026)

- **SEO package C, three new articles** (strategy of 17 Nov 2026, C1-C3), IT and EN in one file each, written in Antonio's voice, humanizer pass, reviewed until pass. `/blog/shopify-vs-magento` (IT `/it/blog/shopify-o-magento`): the comparison decided on what does not map one to one (product types, store views, extensions, B2B), Adobe's support dates for every 2.4 version, the stack a merchant runs, Shopify Plus vs Adobe Commerce, when to stay on Magento; no license figure for Adobe Commerce. `/blog/hire-shopify-expert` (IT `/it/blog/esperto-shopify`): freelancer, agency or dedicated team, our public prices as a yardstick, eight tests, a one-week trial task, what goes in writing, links to home, about, development, SEO agency and data team. `/blog/shopify-data-migration` (IT `/it/blog/migrazione-dati-shopify`): what moves by CSV, app or API, the official import order, passwords and gift cards, and the reconciliation table behind the Data Migration Report. Dotted covers, `data/articles/index.ts`, clusters (two in "Migrate to Shopify", one in "Shopify guides"), table and cluster tests, `llms.txt`. `docs/dati-verificati.md`: new sections "Migrazione dei dati a Shopify" and "Shopify vs Magento" with the official Shopify and Adobe pages read on 17 Nov 2026 (Francesca).

### Changelog v1.217.0 (17 Nov 2026)

- **SEO package A, commercial pages** (strategy of 17 Nov 2026, calendar items 60 and 61), IT and EN. Home: title "Shopify Experts for Migration and Development", H1 "Your brand is premium. Your Shopify experts should be too.", hero opens with "We are a team of Shopify experts", new "Our services" row of descriptive links under the pricing cards (Sprint, development, SEO agency, AI agents). About: title "Shopify Experts for Hire: Antonio and the Team", H1 "Shopify experts who make eCommerce simple", citable who-we-are copy from verified data (founded 2022, Partner Program, 7+ years of eCommerce projects, 7 years as an eCommerce manager leading a team, 10 five-star Trustpilot reviews), links to development and case studies. Sprint: "Shopify migration services" description and hero, two new FAQs (what the services include, who the migration experts are), "replatforming" in the platforms FAQ; title, H1 and offer unchanged. Migration guide: title "Shopify Migration: How to Migrate to Shopify", new H1, "replatforming" in the opening, checklist H2 renamed with a link to the checklist article, new short "Shopify migration services" section, links to Plus migration, 301 redirects, AI agents migration, SEO agency and development. Development: title, H2 and FAQ on "Shopify development services/agency", links to Sprint and SEO agency. SEO agency: title, defining sentence, new reporting FAQ, links to GEO articles and the checklist. AI agents: description, H2 "AI agent development", new FAQ, links to the integration and build articles; AI agents category retitled "AI agent guides for Shopify stores" with a link to the landing; IT `migrate` category retitled toward platforms with a "migrare a Shopify" link to the guide. Titles fit the 65-character test with the brand suffix. `docs/dati-verificati.md`: "7 years as an eCommerce manager leading a team" allowed on the site, without the team size (Francesca).

### Changelog v1.216.0 (17 Nov 2026)

- **Humanizer pass on the whole site**: 19 parallel passes with the humanizer skill over every public text (home and global copy, migration guide, Sprint landing, AI Accelerator, development and SEO pages, AI agents, data team, blocks, ambassador, `llms.txt`, the three case studies and all 37 blog articles, IT and EN), in Antonio's voice (`SEO/data/interviste/voce-di-antonio.md`). Targeted edits only: "not X but Y" contrasts roughly halved (80 to 39), dramatic closers and fragments, aphorisms, staged openers, self-describing sentences removed. One bold rule everywhere in articles and case studies (`SEO/strumenti/grassetti.py`, written in `seo-voce`): the first sentence of the first paragraph under each heading stays bold as the citable answer, short list labels stay bold only when every item has one, no bold anywhere else. Facts, numbers, links, slugs, SEO titles, FAQ questions, the Sprint offer and the mandatory closing line unchanged (checked file by file against main); legal pages untouched (Francesca).

### Changelog v1.215.0 (16 Nov 2026)

- Verified data: Antonio's statement that he runs online stores up to €20M a year as eCommerce manager, for Catarina's cold emails to Portuguese eCommerce only (D-103), not for the site.

### Changelog v1.214.0 (16 Nov 2026)

- Cold email (D-102): when first emails are waiting, follow-ups take at most half of each mailbox's share in a run; the rest goes to first emails, and follow-ups over the half go after them, so no slot is lost. In New York hours US first emails go before Italy. dailyCap 55 and 50 per mailbox unchanged.

### Changelog v1.213.0 (16 Nov 2026)

- Cold email: the v3 fact is measured again (`fetchHome` now returns the page and its final URL, and the second LCP run follows Ada's rule). On 16/11 the old call failed on every store, so no v3 first email went out. A PageSpeed or code error no longer blocks the day: after 3 in a row the run sends the v2 first email and measures later.

### Changelog v1.212.0 (16 Nov 2026)

- Ada, US finding: every row gets `findingAt`, also when the site does not answer, is on Shopify or is opted out, so the engine sees the batch as finished (two unreachable rows had kept batch 2 out).

### Changelog v1.211.0 (15 Nov 2026)

- Cold email: the runner reads Damiano's US batches in docs/cold/damiano/us/lotti whatever their name (<day>-<n>.json). The old shared folder still needs the us- prefix.

### Changelog v1.210.0 (15 Nov 2026)

- Docs: changelog entry for v1.209.0, which went in without one.

### Changelog v1.209.0 (15 Nov 2026)

- Cold email, US batches in the runner (D-99).
  - The morning review starts Ada's finding script in the background on every unfinished batch in docs/cold/damiano/us/lotti.
  - The daily run then imports every finished batch into leads.json, and imports it again when a new finding pass changes the file.
  - Opt-outs, known stores, stores in Gojiberry and Damiano's out-of-target lists stay out.
  - LCP facts wait in review until `usLcpApproved`.

### Changelog v1.207.0 (15 Nov 2026)

- US line, from Claudio's review: the second PageSpeed run waits at least 60 s and counts only with a new `fetchTime` (Google answered 20 of 32 second runs from cache); both runs use the final URL after redirects, with a 90 s timeout and two retries on 429. The script works in two phases, four stores at a time.
- `cold-email-import-damiano.mjs --direct` refuses to write outside the live queue (CRM `state/leads.json`): it needs `COLD_CRM_PATH` or `cold-email/data` as the runner's symlink. Batch 1 had landed in the old copy of a plain checkout.
- US store names lose Inc/LLC/Ltd/Co/Corp and ALL CAPS ("R A DAFFER CHURCH ORGANS INC" becomes "R A Daffer Church Organs"). No US emails on 26 and 27 November (Thanksgiving).
- Cold email, engine review of 15/11:
  - The platform is checked live before every email, and a store now on Shopify goes to the reserve.
  - The speed is capped at "oltre 20 secondi".
  - A temporary site or PageSpeed error is retried up to 3 runs instead of being fixed on the lead.
  - "Lasciamo stare" and "lasciate perdere" count as a no. A bare "no" after the v3 e4 question goes to Antonio and is not an opt-out.
  - A v1/v2 thread's first v3 follow-up is the one that offers the document.
  - First emails and Damiano's imports use the company name as a person writes it.

### Changelog v1.206.0 (16 Nov 2026)

- Damiano, Claudio's US review. Titles with "former", "ex-", "retired" or "past" are out. A homepage that mentions cannabis, CBD, THC, delta-8, kratom or weapons stays out of cold. A US store needs no foreign country domain (`.ca`) and no Canadian address without a US one. Associations, brokers and services (fuel, transport, insurance) are no store. The owner of one franchise location is not the brand's decision maker. Stores checked before are checked again, for free. On batches 1 and 2 the rules flag 20 of 178.

### Changelog v1.205.0 (15 Nov 2026)

- Cold email, US line: a Damiano US row with no `finding` lands in `review` with reason "senza aggancio" instead of `target`, so it does not count as stock and Damiano's run restarts when needed (Claudio, 15/11).

### Changelog v1.204.0 (15 Nov 2026)

- CRM, from the review of 15/11. The registry puts each direct lead on its own mailbox (antonio@ or hello@), in the store rows and in the daily sent counts. Gojiberry contacts with any campaign step count as in sequence even when imported. On hello@ a no or a bounce is never warm. Tests and comments use made-up stores instead of real leads.

### Changelog v1.203.0 (15 Nov 2026)

- Damiano: the US run has the same stock gate as Italy. The stock is the US stores handed to Ada or ready to hand, less those whose first email is out, at 15 first emails a day (`--us-per-day`). A run spends only below 10 days (`--us-days`), so the treg balance lasts until the top-up.

### Changelog v1.202.0 (15 Nov 2026)

- CRM registry: `scripts/crm-registry.mjs` runs again (the local `stepsOf` clashed with the imported one, renamed `gjbStepsOf`) and tags Damiano's leads as `damiano` on antonio@ (`source`), on hello@ and in Ada's list (note "Lotto Damiano" or "fonte: Damiano") instead of `crm-v2` or the Gojiberry agent.

### Changelog v1.201.0 (15 Nov 2026)

- Cold email: the v2 e3 named two clients, against the rule, so it waits. It goes out only once the rewritten v3 follow-ups, which have no names, are on with `approvedV3`. A dry run for 17/11 confirms that none of the 12 e3 due that day goes out.

### Changelog v1.200.0 (15 Nov 2026)

- Damiano, Claudio's review of 15/11. An email find is marked tried only once it answers, and people tried by a failed call get another go. The run stops while the treg balance is still over $1. A ready lead needs an address on the store's own domain and no PEC (36 left the Italian queue). The supply gate counts one Italian stock at 55 first emails a day, so Italy runs slow and the spend goes to the US. With `helloImport` false the direct channel keeps no LinkedIn reserve. Duplicates come from `state/gojiberry-domains.json` instead of Gojiberry. The state file is compacted, with no indent and only the platform kept for sites that are not stores. US runs hand Ada a batch in `lotti/` and record it in `usati.json`.

### Changelog v1.199.0 (15 Nov 2026)

- Ada, US finding: the speed sentence says "to show its main content" instead of "to load its main image", because the largest element on a page is not always an image (Claudio's review).

### Changelog v1.198.0 (15 Nov 2026)

- Cold email: Gojiberry can no longer stop the direct engine. After `gojiberryUntil` in the config (25/11, D-93), no script calls it and no mailbox keeps room for its campaigns. Before that date a failing call is skipped. The daily run holds 25 emails instead of the whole mailbox, and the review still moves Damiano's leads to the direct channel. The last list of Gojiberry stores is saved, so those stores stay blocked.

### Changelog v1.197.0 (15 Nov 2026)

- Verified data: Antonio's statements of 15 Nov (7 years as eCommerce manager leading a team of 7, the two sentences he wrote in the Italian v3 email) and the PageSpeed method for the cold email finding, in `docs/dati-verificati.md`.

### Changelog v1.196.0 (15 Nov 2026)

- Cold email, Italy v3 follow-ups (D-100). A v3 thread gets 2 short follow-ups, on days 3 and 7. Threads opened with v1 or v2 get Antonio's rewritten e2-e5, on the same days and with the same subject. They switch on with `approvedV3`, together with the v3 first email.

### Changelog v1.195.0 (15 Nov 2026)

- Cold email, Italy v3 first email (D-100), in Antonio's own words. It opens with one fact about the store's homepage from five rules. LCP counts only with two PageSpeed runs over 4 s, and a lead with no fact keeps the v2 email. The fact is measured once and saved on the lead. Follow-ups stay v2 and keep the v3 subject in v3 threads. It stays off until `approvedV3` is set in the CRM config.

### Changelog v1.194.0 (15 Nov 2026)

- Ada, US finding: `scripts/ada-us-finding.mjs` also reads Damiano's batch files (`{ createdAt, market, count, leads }`) and writes the batch back whole.

### Changelog v1.193.0 (15 Nov 2026)

- Ada, US finding: the speed rule needs two PageSpeed runs in a row over 4 s and quotes the lower one (`stableLcp`); otherwise it falls through to image weight, description or H1, which are stable. Rule decided by Claudio after Dante saw the same store at 20 s and then 3 s.

### Changelog v1.192.0 (15 Nov 2026)

- Cold email, US line: `fromDamiano` keeps Ada's `finding` (with rule, source and date) when it imports a US row, so the batch can go through `scripts/ada-us-finding.mjs` first and then `cold-email-import-damiano.mjs --direct`. Italian rows never carry it.

### Changelog v1.191.0 (15 Nov 2026)

- Ada, US finding: the speed rule now names its source and caps the figure ("Google's mobile speed test shows your homepage taking about N seconds to load its main image", "over 20 seconds" above 20). PageSpeed simulates a slow mobile connection, so a bare "on a phone, about 54 seconds" read as absurd to an owner on a fast phone.

### Changelog v1.190.0 (15 Nov 2026)

- Cold email, US line: Ada's copy (email 1 and follow-up) and the CAN-SPAM footer of the LLC are in `sequence-us.mjs`. Nothing is sent until `approvedUs` is set in the CRM config, on Antonio's direct ok.

### Changelog v1.189.0 (15 Nov 2026)

- Ada, US stores not on Shopify (D-99): `scripts/ada-us-finding.mjs` writes on each lead the one fact that opens the email (`finding`, `findingRule`, `findingSource`, `findingAt`). Five rules in order: mobile LCP over 4 s, homepage images over 3 MB, no meta description, no H1, mobile CLS over 0.25. A lead with no rule gets no automatic email; Shopify stores and opt-outs are skipped. The lab rules use the PageSpeed key (env `PAGESPEED_API_KEY`, the same `pagespeed.env` Damiano reads, or Keychain `pagespeed-api`); without it only the HTML rules run. Rules in `lib/cold/us-finding.mjs`, with tests.

### Changelog v1.188.0 (15 Nov 2026)

- Cold email, US line: a lead starts only with `finding` (written by Ada), and US emails go out only from 8:00 to 18:00 New York time, in the Mac's afternoon runs. `--until-zone us` spreads `--until` on New York time.

### Changelog v1.187.0 (15 Nov 2026)

- Cold email: second line in the direct engine for US stores not on Shopify (D-99), in `lib/cold-email/sequence-us.mjs`. It has 1 email and 1 follow-up in English, with a CAN-SPAM footer. It stays off until Ada's copy and the footer are filled in and `approvedUs` matches. Follow-ups still go first, then first emails of Italy and USA in turns, on the same mailboxes and limits. Damiano's rows with country US land on the US line.

### Changelog v1.186.0 (15 Nov 2026)

- Damiano: `--market us` (D-99), US stores not on Shopify for Ada, same chain as Italy. Structured Hunter filters (US, 1-200 people, consumer industries, WooCommerce first, then BigCommerce, Magento, PrestaShop), contact in the US with a company mailbox, Shopify stores to the reserve only. Every lead carries a speed figure: Google PageSpeed mobile with `PAGESPEED_API_KEY` (env or `~/Library/Application Support/noprob-agenti/pagespeed.env`), else the DataForSEO page audit. Writes `docs/cold/damiano/us`.

### Changelog v1.185.0 (15 Nov 2026)

- Docs: the cold email README states the direction of 15/11. Damiano's leads only, the direct engine on two mailboxes, no Gojiberry after 25/11.

### Changelog v1.184.0 (15 Nov 2026)

- Cold email: the direct engine sends from several mailboxes. `config.mailboxes` adds hello@ next to antonio@ with its own Keychain token. A lead keeps the mailbox of its first email for follow-ups and replies, and new first emails go to the mailbox with most room. Each mailbox sends its share in every hourly run. A Gojiberry campaign still running on the same mailbox keeps today's queue free. Our own emails from any noprob.agency mailbox are ignored when reading a thread.

### Changelog v1.183.0 (15 Nov 2026)

- Cold email: `helloImport: false` in the CRM config.json stops the review from importing Damiano's leads into hello@ (D-86). They go to the direct channel instead.

### Changelog v1.182.0 (13 Nov 2026)

- **CRM registry shows every opt-out**: the registry read `suppressed.txt` lines with their `# comment` and treated `@domain` lines as single emails, so stores with a comment line or more than one contact kept "caldo" or "nuovo" on the CRM page. It now parses the file like the senders do and an `@domain` line marks the whole store as opt-out. Display only: the sending engines already read the file correctly.

### Changelog v1.181.0 (12 Nov 2026)

- **Damiano restarts by sector (A-22, Antonio 12 Nov)**: new Hunter searches in Antonio's order (supplements and nutrition, perfume, food, clothing), then a wide round (pets, kids, bikes, garden, optics, crafts, musical instruments, stationery, natural cosmetics, housewares, hobby, jewelry, fishing, electronics). Each query is one narrow term in English or Italian, because Hunter matches keywords with "any" and generic words only returned big companies already read; regions follow for the four priority sectors. Non-Shopify stores only, same filters, same $0.65 per run.
- Every lead and Shopify row now carries `sector` and `query`; `settori.json` maps every worked store to them, so replies can be read by sector, and `summary.json` has `bySector` (leads, Shopify stores, spend since today). Supplement makers filed as pharmaceutical manufacturing and producers filed as farming now count as consumer, and stores dropped before for that get one more look. The Shopify reserve still buys no emails.

### Changelog v1.180.0 (12 Nov 2026)

- **Damiano, the Shopify reserve only grows and the export keeps the stock**: `--export` rebuilt `shopify.json` from the state alone, so stores found by a side batch (15 of the 55 Shopify stores of the Friuli batch) or contacted since dropped out of the reserve, and it rewrote `summary.json` without the `supply` block the cloud review reads. The reserve now merges the previous rows (state rows refresh them, nothing is removed) and a run without `--add` keeps the last `supply`.

### Changelog v1.179.0 (12 Nov 2026)

- Cold email: Damiano's leads go to hello@ only when hello@ has room today. When follow-ups fill the day, the review imports nothing, instead of parking 49 leads a day in Gojiberry review and draining Damiano's stock.

### Changelog v1.178.0 (11 Nov 2026)

- Social (Gabri): Antonio's tone rule in `social/voce-antonio.md` and the skill: a real question in every post to generate replies, humble and friendly, never aggressive; one post a day; mix 60% AI and work, 20% running, 20% other; double-check every text before proposing or queueing it.
- Social (Gabri): real posts from his Strava runs, with privacy limits on maps and locations; the old calendar in `social/piano.md` points to the live queue in the CRM repo.
- Social (Gabri): the publishing script retries a network error (no DNS when the Mac wakes) up to 3 times, 3 minutes apart, re-reading the queue first so a post is never published twice.

### Changelog v1.177.0 (11 Nov 2026)

- **Damiano, a run always writes its lists**: when a Hunter rate-limit wait ran past the deadline, the discovery call threw and the run crashed before writing the queue and the summary. Two Mac runs on 10 Nov saved the state but left their new leads out of the queue. Discovery now stops cleanly and the lists are written.

### Changelog v1.176.0 (10 Nov 2026)

- Cold email: a lead marked `sequence.oneShot` gets no follow-ups, while its replies and opt-outs are still read by the daily run. For single hand-approved emails.

### Changelog v1.175.0 (10 Nov 2026)

- SEO: two articles for agencies (Shopify Partner Program, White Label Shopify) with a reusable partner banner that says partners earn from €1,000 per project; the CRO guide grows to 21 peer-reviewed studies and a new ad creative article covers 11, each checked against the primary source, with the figures that could not be confirmed removed.

### Changelog v1.174.0 (10 Nov 2026)

- New service page Shopify SEO Agency (/shopify-seo-agency, /it/agenzia-seo-shopify) for stores already on Shopify, no price, call to action to a call. Added to the Services menu, footer, sitemap and llms.txt.

### Changelog v1.173.0 (10 Nov 2026)

- New article AI Agent Integration for Ecommerce (what to connect, what to approve, what to test), English first and Italian derived, supporting the AI Agents for eCommerce page with three descriptive links.

### Changelog v1.172.0 (10 Nov 2026)

- New service page AI Agents for eCommerce (/ai-agents-for-ecommerce, /it/agenti-ai-per-ecommerce), no price, call to action to a call: an agent integrated into the store, or the store set up so agents can watch sales, ads, stock, customer care and SEO. Added to the Services menu, footer, sitemap and llms.txt. The Shopify AI agent article is retitled so it does not compete with the page.

### Changelog v1.171.0 (10 Nov 2026)

- SEO: the United States become the first priority. New US section in SEO/piano.md and calendar reordered on buyer keywords from treg and Search Console; the Shopify development page H1 now names Shopify development services, IT and EN.

### Changelog v1.170.0 (10 Nov 2026)

- SEO: the Sprint hero H1 now says Your Shopify migration in 14 days, IT and EN, so the page's main heading carries the term its buyers search. Offer, price and guarantees unchanged.

### Changelog v1.169.0 (10 Nov 2026)

- SEO: the Shopify CRO guide now answers what a CRO service should deliver (four questions before hiring one, one FAQ), IT and EN, and the Data-Driven Team link uses a descriptive anchor. No new figures.

### Changelog v1.168.0 (9 Nov 2026)

- **Ambassador page: White Label for agencies.** The playbook at `/ambassador` and `/it/ambassador` now covers two programs: Ambassador (refer) and White Label (an agency resells the Shopify Launch Sprint under its own brand and we deliver it behind the scenes). New sections: the two programs compared, the full White Label offer (who it's for, what the agency gets, 6 steps, partner prices and minimum margin per tier, who does what, brand and confidentiality, the 4 guarantees quoted word for word, agency FAQ, email/WhatsApp CTA), IT and EN.
- The ambassador commission is now a fixed amount per tier starting from €1.000: €1.000 / €1.500 / €2.200 (17.5% of the Sprint price rounded down to the hundred, derived from `ZL_TIERS`), instead of 20%. White label partner price = Sprint price minus that amount (€4.800 / €7.300 / €10.600 in 4 installments). Sprint prices unchanged. Hero, meta, footer label, `docs/dati-verificati.md` and `docs/ARCHITECTURE.md` updated, new tests in `lib/i18n/ambassador.test.ts`.

### Changelog v1.167.0 (9 Nov 2026)

- **Damiano, new searches after the old ones ran out**: the other 92 Italian provincial capitals for the 10 verticals (920 searches), then the pages past the 10th of the searches that stopped there. Finding companies is free on Hunter, the target and the spend cap per run stay as they were; the international round keeps its 10 pages.

### Changelog v1.166.0 (9 Nov 2026)

- SEO: the Magento to Shopify article now answers how to import products (CSV, app or API, with Shopify's bulk options per data type), covers Magento 1 and adds two FAQs, IT and EN, from Search Console queries of the last 28 days. Sources in docs/dati-verificati.md.

### Changelog v1.165.0 (6 Nov 2026)

- Cold outreach opt-outs: whoever says no on the direct channel (antonio@) now blocks the whole store in the shared opt-out list (email and @domain, never a private mailbox domain), so Ada's LinkedIn lists, which often have only the website, stop that store too. The 3-hourly opt-out sweep in the cloud now covers Dante's list (hello@) as well, not only at the 8:30 review.

### Changelog v1.164.0 (6 Nov 2026)

- Social (Gabri): the post queue moves to the private CRM repo (`gabri/coda.json`), so Claudio can send Antonio today's and tomorrow's posts on Telegram even with the Mac off; the publishing script pulls it before posting and commits it with the diary entry.

### Changelog v1.163.0 (6 Nov 2026)

- Social (Gabri): automatic publishing. `social/scripts/pubblica.py` posts today's approved item from a private queue, X at 9:30 through treg and Threads at 18:30 through the Meta API (token in the Keychain, refreshed by the script), both run by launchd; posts with placeholders wait for Antonio; every outcome goes in the CRM diary.

### Changelog v1.162.0 (6 Nov 2026)

- Social (Gabri): by Antonio's order Gabri now publishes the approved calendar posts on X (treg, account connected by Antonio) and Threads (Meta API, token kept by Antonio in the Keychain). Still no replies, DMs, account creation or profile changes.

### Changelog v1.161.0 (6 Nov 2026)

- Social (Gabri): Antonio's insights. Humble and genuine, never showing off; reflections and the pain people recognise themselves in, no advice; never client names in posts, his own projects only once he confirms them. Voice, plan (weekly mix and 4-week calendar rewritten), project inventory and `/gabri` skill updated.

### Changelog v1.160.0 (6 Nov 2026)

- Social (Gabri): Antonio's evening direction. No launch post, full speed from the first post, the whole person (running, Muay Thai, music, Lisbon, his own e-commerce and SaaS, the US LLC paperwork as personal experience only). `social/piano.md` gets the direction, the weekly topic mix, a 4-week calendar (9 Nov to 4 Dec) and the proposal for a personal "now" page; voice updated; research kept as reference only.

### Changelog v1.159.0 (6 Nov 2026)

- Social (Gabri): new direction from Antonio, X and Threads first, LinkedIn later as a derivative. New `social/` folder: research on how 15 builders started on X (first 90 days, first traction, what the audience answers) and how Threads differs, inventory of projects with what can be shown and what stays private, voice for X and Threads, plan with account and bio proposals, series, formats, the first two weeks, screenshot checklist and LinkedIn reuse rule. `linkedin/` files marked as archive, `/gabri` skill rewritten for the new channels, `social/private/` gitignored.

### Changelog v1.158.0 (6 Nov 2026)

- SEO: six more articles (CRO, MCP, 301 redirects, Shopify vs WooCommerce, migration with AI agents, how Shopify works) get one body link to the Shopify Launch Sprint with a descriptive anchor, IT and EN. Calendar rows 52 and 53.

### Changelog v1.157.0 (6 Nov 2026)

- **Links inside bold text**: the inline parser of the article renderer did not parse a bold span again, so a link inside **bold** showed as raw markdown. Found in production on GEO vs SEO, GEO for Shopify, AI for eCommerce and AI agents for Shopify (IT and EN, 8 links, 4 of them to the Sprint). The bold span is now parsed again.

### Changelog v1.156.0 (6 Nov 2026)

- **GEO vs SEO for eCommerce**: the article sits at position 8 for "geo vs seo for ecommerce". Title, H1 and lede now carry the query (IT "GEO vs SEO per l'eCommerce"), and the body link to the Sprint has a descriptive anchor. Calendar rows 48-51 for today's work (indexing via the Search Console API, Sprint anchors, Magento, GEO).

### Changelog v1.155.0 (6 Nov 2026)

- **Damiano, Hunter messages on stderr**: the two Hunter messages (query refused, retry after a rate limit) went to stdout, mixed into the JSON summary. In the cloud job the summary line failed to parse and the `hunter retries` count was always 0, because it reads the progress log. They now go to stderr with the other progress lines.

### Changelog v1.154.0 (6 Nov 2026)

- **Magento to Shopify migration**: the article ranks around position 21-39 for "magento to shopify migration", "magento shopify migration" and "magento to shopify migration checklist". Title now opens with the query (EN "Magento to Shopify Migration: What Changes", IT "Migrazione da Magento a Shopify: cosa cambia"), a new 8-point checklist section built from the article's own content, and a descriptive link to the Sprint, IT and EN.

### Changelog v1.153.0 (6 Nov 2026)

- **Descriptive anchors toward the Sprint**: every one of the 160 internal links to the Sprint used the anchor "Shopify Launch Sprint", while Search Console sends service queries ("shopify migration services", "shopify migration agency", "shopify migration cost") to the articles and the Sprint page gets almost no impressions. One body link per article now says what the Sprint is ("Shopify migration service", "WooCommerce to Shopify migration service", IT "servizio di migrazione a Shopify") in the agency, Shopify Plus, cost, WooCommerce, BigCommerce and SEO checklist articles and in the migration guide, IT and EN. New rule in the blog post runbook of `AGENT.md`.

### Changelog v1.152.0 (6 Nov 2026)

- **Marco, texts for PR platforms, Storetasker and the Shopify Community**: `backlink/scheda.md` gets Antonio's expert profile for Qwoted, Featured and podcasts (bio IT and EN, topics, resources to offer journalists such as the 301 redirect template and the migration SEO checklist), the Storetasker application text and the rules for answers in the Shopify Community (no promotion, one link at most, only when it answers the question).

### Changelog v1.151.0 (6 Nov 2026)

- **Gabri's voice, no advice and always pro AI**: after Antonio's second feedback, `linkedin/voce-antonio.md` and `linkedin/piano.md` ask for his own thought said straight in the first person, playful and never arrogant, with no advice or imperatives to the reader, and always on the side of AI.

### Changelog v1.150.0 (6 Nov 2026)

- **Gabri's voice, calmer tone**: after Antonio's feedback on the first draft, `linkedin/voce-antonio.md` and `linkedin/piano.md` ask for posts that take a side calmly ("in my experience"), read like a chat, avoid strings of imperatives and one-line sentences, and always give the context (what moves the numbers now, what matters in the long run).

### Changelog v1.149.0 (5 Nov 2026)

- **Gabri, the agent for Antonio's personal LinkedIn posts**: `linkedin/voce-antonio.md` (his voice from his emails, replies, sequence, interviews and LinkedIn posts), `linkedin/riferimenti.md` (analysis of the three Fletch profiles, what to take and what not), `linkedin/piano.md` (2-3 short posts a week in English, 4-week calendar, formats, personal prompts, checklist) and the `/gabri` skill. Raw material stays in `linkedin/private/`, gitignored. Gabri only drafts: Antonio publishes.

### Changelog v1.148.0 (5 Nov 2026)

- **Damiano's queue fills a full day on both cold channels**: hello@ tops up to 50 and the direct channel tops up under 50, instead of only under 25 and 30. The direct channel takes LinkedIn rows only beyond hello@'s reserve of 100, so D-58 holds.

### Changelog v1.147.0 (5 Nov 2026)

- **Direct cold email sequence v2, in Antonio's voice and approved by him**: first email with a concrete reason (AI on Shopify) and the offer of a preview, a neutral opt-out line instead of the PS, a direct question instead of the scarcity email. Threads opened by v1 keep their subject. Follow-ups now go out oldest first.

### Changelog v1.146.0 (5 Nov 2026)

- **Damiano's stock check counts LinkedIn surplus for the direct channel (D-62)**: LinkedIn leads beyond hello@'s 10 days also count as direct stock, as Dante's import can send them there. The pause arrives with about 1,000 leads instead of 2,800.

### Changelog v1.145.0 (5 Nov 2026)

- **Damiano pauses by himself when stock is high (D-61)**: at the start of each daily run he counts ready leads after the real share Dante's review keeps. With at least 10 working days on both channels, at 50 a day, the run exits at zero spend and says so in the summary. It restarts by itself as soon as a channel drops under 5 days.

### Changelog v1.143.0 (5 Nov 2026)

- **No account email in agent commands**: agents commit with the identity already in git config, so sessions stop halting on an approval prompt.

### Changelog v1.142.0 (5 Nov 2026)

- **Damiano reads the people again**: `treg.people.search` now returns a short row in `output.people`, so `damiano-scrape.mjs` found no names, paid for no email and ran into the 150 minute workflow limit with 0 leads. It now reads the provider's row in `raw.data` (`lib/cold/people-rows.mjs`). A run also stops by itself after 120 minutes (`--minutes`) and still writes its lists.
### Changelog v1.144.0 (5 Nov 2026)

- **The direct channel reads replies in full before calling them interested**: a written request to be removed from the databases stayed "warm" because only the preview was read and only the first reply. `threadOutcome` now reads the whole text of every reply, warm threads stay under watch, and `isOptOut` knows "cancellazione", removal from a database, a bare "no" above a signature and Italian Outlook quotes.

### Changelog v1.141.0 (4 Nov 2026)

- **Sprint guarantees word for word**: the articles on ChatGPT shopping, agency choice, migration cost, Shopify Plus, BigCommerce, Magento, PrestaShop and the SEO checklist, and the ambassador page, now use the exact text of the guarantee cards in `content/zero-loss-migration.*.ts`. The text is also recorded in `docs/dati-verificati.md`. The ChatGPT shopping article also stops saying "converts at least as well", which was not the guarantee.

### Changelog v1.140.0 (4 Nov 2026)

- **New article on Shopify Plus migration** (`/blog/shopify-plus-migration`, `/it/blog/migrazione-shopify-plus`): plan change or replatform, checkout dates, what is really Plus only and the three bills to budget, with its dotted cover, its row in the Shopify guides cluster and its line in `public/llms.txt`.
- **Shopify Plus article refocused** (`/blog/shopify-plus`, `/it/blog/shopify-plus`) on when Plus pays off and what it adds, with a new title; the migration part now points to the new article.
- **Links to the new article** from the cost, agency and Magento articles. The Magento article now ties expansion stores to the same brand and sends several brands to a multi-brand agreement. Plus prices and facts read on 4 Nov 2026 are in `docs/dati-verificati.md`.

### Changelog v1.139.0 (4 Nov 2026)

- **Exact-anchor internal links from the two IT articles (and EN counterparts) to the migration guide** (`/it/blog/costo-migrazione-shopify`, `/it/blog/scegliere-agenzia-migrazione-shopify` and their EN versions).

### Changelog v1.138.0 (4 Nov 2026)

- **CRO guide refocused on Shopify CRO** (`/blog/shopify-cro-guide`, `/it/blog/cro-ecommerce`): new title and H1, a service section with the Sprint, the guarantee worded to the letter, unverified figures removed.

### Changelog v1.137.0 (4 Nov 2026)

- **Ada approves only shops with a consumer cart**: `scripts/cold-daily.mjs` now runs `storeCheck` (`lib/cold/store-check.mjs`, the check Dante already uses) on each lead just before approving it. No cart or a B2B site stays held for a human look; a blocked site is never approved, and in the cloud it stays for the Mac job. The Gojiberry industry tag alone was letting software companies and distributors through.

### Changelog v1.136.0 (4 Nov 2026)

- **Dante's email moves to the cloud**: the private CRM repo now runs the review and the hourly sends, so `.github/workflows/cold-dante.yml` is gone from this repo.
- **The opt-out list stays one**: the cloud works on `state/suppressed.txt`, Ada's Mac routines on `docs/cold/suppressed.txt`. `syncSuppressed` copies what each side lacks, at the start of `cold-daily` and at every hourly `cold-optout`.

### Changelog v1.135.0 (3 Nov 2026)

- **Replies from the private CRM**: `scripts/cold-email-auth.mjs --account <mailbox> --send` lets hello@ send too, for Antonio's replies from the CRM's new replies page; Claudio reads his comments there and only writes drafts. The CRM address is no longer written in this public repo: the private CRM is now behind a password.

### Changelog v1.134.0 (3 Nov 2026)

- **Marco prepares magazine pitches**: Antonio asked for pitch emails and editorial contacts to propose articles. Marco's email rule now allows them as drafts in the gitignored `backlink/data/outreach/`, sent only after Antonio's explicit ok. The ban on client and review emails stays. Client link analyses and outreach drafts stay out of committed files because the repo is public.

### Changelog v1.133.0 (3 Nov 2026)

- **Damiano follows Ada's filters**: the intl mode of `damiano-scrape.mjs` keeps only founder, co-founder, owner, president, CEO, managing director, head of e-commerce and e-commerce director, and no longer drops a store for its sector tag: what counts is a real consumer cart (D-50). `esclusi.json` next to the state holds back stores waiting for a decision. CBD and cannabis stores stay out in both markets. Saved leads are checked against the new ranks too, so the ones she discarded do not come back. Italy is unchanged. `siteMatchesCompany` now accepts a domain holding the whole company name: 3B International on 3binternational.com came out as a mismatch.

### Changelog v1.132.0 (3 Nov 2026)

- **A Gmail minute quota no longer stops the direct send**: the thread check grows with every lead in sequence and hit the `Units per minute per user` limit before the first send, so antonio@ sent nothing on the morning of 3 Nov. The Gmail client now waits 65 seconds and retries, up to 10 times; daily limits and other 403s still stop the run.

### Changelog v1.131.0 (2 Nov 2026)

- **CBD and cannabis stay out of Ada's cold outreach**: `cold-daily` now holds leads whose company, site or industry points to CBD, cannabis, hemp, THC or kratom. On Shopify these stores cannot use Shopify Payments and need a third-party gateway, so the Sprint promise would need a separate check. One queued lead came out of the queue (still in the list, not rejected).

### Changelog v1.130.0 (2 Nov 2026)

- **Ada's routine no longer takes a vice president for a president**: the top-role rule matched "president" inside "Vice President" and "President of Sales", so `cold-daily` now holds both. The 6 queued leads with those titles came out of the queue (readyForCampaign off, still in the list, not rejected).

### Changelog v1.129.0 (2 Nov 2026)

- **Damiano survives a network blip**: Hunter discovery in `damiano-scrape.mjs` waits and retries on a connection error, as it does on the rate limit, instead of stopping the run. A lookup failing for a moment under load had stopped Ada's Monday run three times.

### Changelog v1.128.0 (2 Nov 2026)

- **Gmail connection without the client file**: `cold-email-auth.mjs` uses the OAuth client already in the Keychain when no `client_secret.json` is passed, so connecting hello@ needs only `node scripts/cold-email-auth.mjs --account hello@noprob.agency`.

### Changelog v1.127.0 (2 Nov 2026)

- **hello@ can be connected to the Gmail API too**: `cold-email-auth.mjs --account hello@noprob.agency` asks for read-only access and keeps the refresh token in its own Keychain entry (`cold-email-gmail-token-hello`), so antonio@'s connection is untouched. It lets Dante read the replies to the Gojiberry emails.

### Changelog v1.126.0 (2 Nov 2026)

- **Damiano's leads reach hello@ again**: the hello@ top-up counted Gojiberry's own review backlog too (237 waiting on 2 Nov), so Damiano's verified leads never went in; now only approved, not yet sent leads count. On the Mac the queue is read from `state/damiano` of the private CRM checkout (pulled first, `usati.json` pushed back), where Damiano's cloud job writes it; the local copy stays as fallback.

### Changelog v1.124.0 (1 Nov 2026)

- **Ada's routine approves top roles only (D-45)**: `cold-daily` now holds any lead whose job title is not founder, co-founder, owner, president, CEO, managing director, head of ecommerce or ecommerce director, the same roles agent 40211 asks Gojiberry for. Leads imported by hand go through the same rule. The 23 queued leads with other roles (marketing, general manager, ecommerce manager, COO) came out of the queue (readyForCampaign off, still in the list, not rejected): queue 103 to 80. Without this rule the routine would have approved 19 of them again, since only 4 were already in its state.

### Changelog v1.123.0 (1 Nov 2026)

- **Ada's platform check sees Shopify behind its bot wall**: a lead on Shopify reached Ada's LinkedIn sequence because the store answered with Shopify's 423 bot page, which has no theme markers. `detectPlatform` now also reads `powered-by: Shopify`, the `_shopify_` cookies, `shopify-complexity-score` and `<meta name="shopify-…">`, and `cold-daily` moves a Shopify store before the blocked-site rule, so even a cloud run catches it. A rescan of Ada's 253 approved leads found 2 (one paused, one had already replied). The routine also holds leads whose industry is software, SaaS, IT, cloud, payments or wholesale, the exclusions Gojiberry's customer success suggested and that agent 40211's free-text criteria cannot take through the API.

### Changelog v1.122.0 (30 Oct 2026)

- **Dante follow-ups shorter (1, 5, 7)**: Gojiberry's customer success shortened campaign 46398 in the call with Antonio, who accepted it. Follow-ups now go out 5 and 12 days after the first email instead of 7 and 21; texts unchanged. `DANTE_DELAYS` and the README follow, so the CRM registry computes the right next dates. Applies to every send from 30 Oct 17:40 UTC; results before and after are compared on 13 Nov.

### Changelog v1.121.0 (30 Oct 2026)

- **Repository renamed to noprob.agency and public again**: Marco's image URLs point at the new name; the repo had briefly become private with the rename, which dropped the branch protection of main (restored) and would have counted Actions minutes.

### Changelog v1.120.0 (30 Oct 2026)

- **Every agent reports to Claudio's diary**: AGENT.md and the `/cold`, `/backlink`, `/seo` skills now say that any change (batch, reply, fix, block, an order Antonio gives an agent directly) is appended to `manager/data/diario/<today>.md` in the private repo and announced to the "CLAUDIO manager" session; `/claudio giro` hands Telegram orders to the right session and asks Dante, Ada and Damiano for their daily update (Mac task `claudio-mac`, weekdays 10:30).

### Changelog v1.119.0 (30 Oct 2026)

- **Dante approves only consumer shops** (D-31, Claudio): the review holds agent leads whose LinkedIn industry is tech, software, IT, marketing, agency or consulting (a tracking SaaS and a review platform answered on 30 Oct), and before approving an agent lead it checks the site like Damiano does (`lib/cold/store-check.mjs`: a cart on the homepage or a shop page, B2B signals not outweighing it); a company over 200 people with B2B signals is held too. 4 of 59 agent leads started this week were in those sectors.

### Changelog v1.118.0 (30 Oct 2026)

- **Damiano's queue matches Dante's agreement**: every row of `coda.json` now says `source: "damiano"`, and the dedup also reads the Gojiberry list 64866 (ex Leonardo), next to 63200, 65682, 66757 and 64769.

### Changelog v1.117.0 (30 Oct 2026)

- **Damiano ready for the cloud**: `scripts/damiano-scrape.mjs` gains `--add N --spend USD`, which are relative to the saved state, for the daily run in crm-noprobagency (`damiano.yml`). The free store check now runs inside the script, before any paid call: the homepage or a usual shop page must show a cart, and B2B signals must not outweigh it. Before, this check was a separate step on the 30 Oct batch. The script now writes `coda.json`, the queue Dante's review reads (v1.116.0). The queue holds only ready leads: a company mailbox in Italy, not in any channel and not in `usati.json`. Each row has `channel` (`hello` with a LinkedIn URL, otherwise `diretto`). The run also stops 6 calls short of the budget, so it ends under it.

### Changelog v1.116.0 (30 Oct 2026)

- **Damiano's nightly queue feeds both channels on its own**: the 8:00 Dante review reads `docs/cold/damiano/coda.json` (in the cloud `state/damiano/coda.json`, written by Damiano's job) and, after the usual dedup, creates contacts in list 65682 for hello@ when fewer than 25 are approved or waiting (up to 50, with a LinkedIn profile, no credit) and adds leads to the direct channel when fewer than 30 first emails are ready (up to 60, platform re-checked live). What it takes goes to `usati.json`, so each file has one writer. `lib/cold-email/damiano.mjs`.

### Changelog v1.115.0 (30 Oct 2026)

- **Main requires an up-to-date branch**: branch protection now needs the `check` status on a branch that includes the latest main, so the version check compares against the real main; before merging run `gh pr update-branch <n>`, wait for green, then merge. Restored from PR #172 (lost in a merge): **cold email scripts ready to run in the private CRM repo** (Dante's review and the direct sends as hourly jobs, state in `state/`, secrets for Gojiberry and Gmail, `COLD_LIVE` switch, trial in parallel with the Mac on 2 Nov).

### Changelog v1.114.0 (30 Oct 2026)

- **Claudio's memory lives in the private CRM repo**: `manager/data` is now a symlink to `manager/` in crm-noprobagency (so the cloud routine can read and write it), the registry push also commits that folder, and the symlink is gitignored.

### Changelog v1.113.0 (30 Oct 2026)

- **CI blocks a PR whose version is not above main**: three times today two PRs took the same number and a CHANGELOG entry was lost in the merge. Restored here: **the CRM registry is rebuilt after every export** (`crm-registry.mjs --gojiberry --push` at the end of `cold-email-gjb.mjs` at 8:30 and `cold-email-daily.mjs` at 17:30; a failure logs one line and the run goes on), from PR #169.

### Changelog v1.112.0 (30 Oct 2026)

- **Damiano skips locations Hunter refuses**: some Italian regions return a 400 `query_failed` ("This region isn't supported in Discover yet", not billed). The query now counts as an empty page instead of stopping the run.

### Changelog v1.111.0 (30 Oct 2026)

- **CRM registry counts hello@ emails and Ada's LinkedIn actions from the Gojiberry steps** (type and state with a timestamp), so the emails-per-day chart is live instead of the 8:30 export; a contact whose step is `answered` becomes `risposto`.

### Changelog v1.110.0 (30 Oct 2026)

- **Damiano searches Italy by region and city**: the national Hunter queries ran dry after 502 leads, so `scripts/damiano-scrape.mjs` now follows them with 10 grouped verticals for each of the 20 regions and 15 cities (350 new queries, all free). Old queries are cached and skip at once. A first test of 50 leads, at a cap of $0.75, measures the yield before the daily run for hello@.

### Changelog v1.107.0 (30 Oct 2026)

- **CRM registry keeps a daily history**: `scripts/crm-registry.mjs` now writes emails sent per working day for the last 15 days and appends one line per day to `data/storia.json` in the CRM, so the trend survives every rebuild. The CRM home is reduced to four numbers (emails today, hot and replies, in progress, ready to contact), one chart and six views.

### Changelog v1.106.0 (30 Oct 2026)

- **Damiano supplies Ada too**: `scripts/damiano-scrape.mjs --market intl` sources US, UK and AU non-Shopify stores for Ada, with the filters she asked for after the first 100-lead test (75 imported, 25 dropped). Each lead is a decision maker with a LinkedIn URL. Accepted titles are founder, CEO, owner, MD, GM, COO and president, but never "president of sales"; also head or director of ecommerce/digital, CMO, and VP marketing or IT. The person must be in the store's market and the company must have 5-999 employees. There is no paid email find unless `--email` is passed. Output goes to `docs/cold/damiano/intl` (gitignored) with Ada's import fields. Both modes now skip the stores and profiles already in the Gojiberry lists 63200, 65682, 66757 and 64769 (read only), and drop the office equipment, office furniture, wholesale and food production industries.

### Changelog v1.105.0 (30 Oct 2026)

- **Single store registry for the CRM**: `scripts/crm-registry.mjs` builds `data/registry.json` in the private CRM (one row per store domain, whatever the source: Damiano, Gojiberry agents 40211 and 41228, the 2026 CRM), with the channel that works it (antonio@, hello@, Ada, none, Shopify reserve), status, contacts, last and next action, and Antonio's lead evaluations from `cold-email/data/crm-note.json`. Gojiberry lists are cached locally so a rebuild needs no API call. The CRM home is now the registry; the cold email page moved to `/email`. Claudio owns the CRM.

### Changelog v1.104.0 (30 Oct 2026)

- **Marco reads Francesca's link opportunities and drops the phone number**: `/backlink` now reads `SEO/data/per-marco.md` at every start and turns each new opportunity into a tracker entry; the +39 number is no longer published on any platform (Antonio's decision of 30 Oct, in line with the "never Italy-based" rule) and `backlink/scheda.md` says so. Marco reports to Claudio.

### Changelog v1.103.0 (30 Oct 2026)

- **Claudio, the team manager**: new skill `/claudio` and folder `manager/` (README versioned, `manager/data/` gitignored) where the manager keeps one short file per purpose: agent cards with check cadences and alert thresholds (`team.md`), last known numbers and open alerts (`stato.json`), open and taken decisions (`decisioni.md`), one diary file per day. Claudio reads the agents' state files, asks their sessions for aggregates, and reports to Antonio in a few lines; it never does the agents' work, sends nothing and spends nothing.

### Changelog v1.102.0 (29 Oct 2026)

- **Damiano, richer leads and a resumable 500 run**: the query set grows to company size × 31 consumer verticals, the free people search adds role searches (founder, CEO, owner, amministratore, general manager, e-commerce manager), non-consumer companies are filtered out before any paid call, and each lead gets a 0-100 score (role, second verified contact, LinkedIn, company size, outdated PHP), a second verified contact while the budget lasts, other decision makers, revenue and company LinkedIn. Hunter's rate limit (403, not billed) now waits and retries instead of stopping the run, and `--export` rewrites the lists from the saved state with no calls. Run so far: 282 leads (226 with the owner or CEO first), 693 Shopify stores set aside, $3.87 on treg.

### Changelog v1.101.0 (29 Oct 2026)

- **Damiano, lead sourcing for non-Shopify stores**: `scripts/damiano-scrape.mjs` finds Italian consumer brands with Hunter Discover (free), checks each homepage with the same detector Ada and Dante use (`lib/cold/fetch-platform.mjs`, error pages never count), keeps Shopify stores in a separate list with a free people search only, and for the rest picks the best decision maker by title (free people search) and pays only for email find + verify through treg. Only verdict `valid` becomes a lead; every answer is cached in `docs/cold/damiano/state.json` (gitignored), so a rerun never pays twice. `--crm` writes the CRM page data (`damiano.html` in the CRM repo). First test: 50 leads, 138 Shopify stores set aside, $0.60 on treg. `.claude/launch.json` gains a `crm` static preview.

### Changelog v1.100.0 (29 Oct 2026)

- **Ada's routine, blocked sites and queue cap**: a store site that answers with an error page (bot wall, 429, 5xx) is never approved; in the cloud those leads stay unprocessed and the Mac job checks them from a home IP. Approvals now top the campaign queue up to 50 approved-not-started leads (`--queue`, at most `--cap` per run), so the cloud job and the Mac job can both run without approving twice.

### Changelog v1.95.0 (29 Oct 2026)

- **Veronica, Antonio's interviewer**: new skill `/veronica` (`.claude/skills/veronica/SKILL.md`), an endless conversation with Antonio, one question at a time, on eCommerce, AI, Shopify and his projects. She keeps her archive in `SEO/data/interviste/` (question queue, daily log, notes by topic, a living "voce di Antonio" style guide) and hands the key points to Francesca in `per-francesca.md`. Francesca integrates them with the new `/seo allinea` (voice skill, content alignment, verified declarations, calendar ideas); the writer reads Antonio's voice guide before writing; the interviewer subagent now feeds Veronica's queue. No change to the site (Francesca).

### Changelog v1.94.0 (29 Oct 2026)

- **Ada's cold routine in the cloud**: `.github/workflows/cold-routine.yml` runs `scripts/cold-daily.mjs` on GitHub Actions every 2 hours, day and night, so the Shopify filter and approvals no longer need the Mac on. State in the Actions cache (env `COLD_STATE`, `COLD_LOG`), the cap is now a daily total (25, Monday to Friday, Lisbon time), the opt-out sweep stays on the Mac (`COLD_NO_SWEEP`), and API errors hide response bodies in CI because run logs are public.

### Changelog v1.93.0 (29 Oct 2026)

- **AI agents series, 13 new articles (IT and EN)**, each with its own treg keyword research, written in Antonio's voice and reviewed: GEO vs SEO, Shopify MCP, AI agents for Shopify (pillar of the AI agents category), building an AI agent for a store and its cost, migrating to Shopify with AI agents, Shopify 301 redirects with a downloadable CSV template (`/downloads/`), Claude and Claude Code on Shopify, Claude Duet for a Shopify eCommerce, Shopify Flow with AI, AI agent security (prompt injection), an AI assistant for orders and returns, how to evaluate an AI assistant, BigCommerce vs Shopify. `agentic-commerce-shopify` and `chatgpt-shopping-shopify` updated (AI shopping agents, UCP vs ACP, Agentic Storefronts, what happened to Instant Checkout). New `table` article section with a semantic, mobile-safe `<table>`; eight articles use it. Covers, categories, `llms.txt`, third-party sources in `docs/dati-verificati.md`; `/shop` redirect note corrected in the WooCommerce guide; AI agents category copy rewritten (Francesca).

### Changelog v1.88.0 (29 Oct 2026)

- **Learn menu and blog categories**: "Blog" in the navbar becomes "Learn" (EN) / "Risorse" (IT), a dropdown with five categories (Migrate to Shopify, Shopify guides, AI agents, AI search and GEO, eCommerce growth) and "All articles"; same links in a new footer column. Ten new indexable category pages (`/blog/category/<slug>`, `/it/blog/categoria/<slug>`) with intro, cards, breadcrumbs and `CollectionPage` + `ItemList` JSON-LD, in the sitemap and `llms.txt`. The blog index is repositioned on Shopify, AI and eCommerce with one section per category. Article breadcrumbs go Home > Learn > category > article. Publication dates of the articles written on 27 and 28 Oct are spread over the previous weeks, never before a fact they cite; `dateModified` stays real. Article and `/blog` URLs unchanged (Francesca).

### Changelog v1.85.0 (29 Oct 2026)

- **Home guides carousel**: the home "guides" block becomes an app-style carousel (native CSS scroll-snap, server-rendered cards with cover, category pill, reading time; 12 most recent articles plus an "All guides" card). A tiny client island adds category chips and prev/next arrows after hydration (about +1 kB First Load JS); without JS it scrolls and links work. Categories and articles come from `data/articles` (Francesca).

### Changelog v1.84.0 (28 Oct 2026)

- **SEO roadmap for AI and agents**: `SEO/piano.md` gets the AI and agents roadmap (treg research of 28 Oct: Shopify MCP, AI agents for ecommerce, Italian "agenti ai" queries, Claude and Shopify, searches inside AI tools, zero citations in AI answers today) and `SEO/calendario.md` is reordered from November (items 30 and 32-42: GEO vs SEO, Shopify MCP, AI agents pillar, building an AI agent, migrating with AI agents, redirect map, Claude and Shopify, agentic commerce refresh, Shopify Flow, agent security, order and returns assistant, assistant evaluation, future lead magnet). `seo-voce` skill: how to use Antonio's book on AI agents as a source. No change to the site (Francesca).

### Changelog v1.83.0 (28 Oct 2026)

- **GoodFirms in Organization sameAs**: the GoodFirms profile is approved and online, so it joins LinkedIn, Trustpilot, Clutch and Contra in the `Organization` JSON-LD (Marco).

### Changelog v1.82.0 (28 Oct 2026)

- **Site review implemented** (`SEO/revisioni/2026-10-28.md`, Antonio's decisions of 28 Oct recorded in `docs/dati-verificati.md`): home hero with Shopify and the Sprint as primary CTA, "Guides for migrating to Shopify" block, footer with Services and Guides columns, Services dropdown always in the DOM, founder block on the Sprint and About, case and blog indexes with intro, cluster sections and pills, "Read next" on every article (`data/articles/clusters.ts`), RSS feed, IndexNow script (`pnpm indexnow`), JSON-LD `@id`, `areaServed`, breadcrumbs. Copy: "10 five-star reviews on Trustpilot" with link instead of "5/5", "several migrations", team of Shopify, marketing, advertising and SEO specialists, maintenance included forever after the 90 days as eCommerce manager, Sprint covers any platform, "videochiamata" everywhere in IT. Articles: third-party numbers sourced or removed, Shopify prices checked on the official page, visible FAQ, sibling links, closing line and public price, new titles and descriptions. New article "Shopify Plus: When It Pays Off and How to Migrate" (Francesca).

### Changelog v1.81.0 (28 Oct 2026)

- **Never negative about us, second pass and full site review**: about 220 more sentences in 17 articles, the Sprint landing, the migration guide, service pages, case studies, the Sprint email and `llms.txt` no longer admit gaps or sound defensive (the choose-an-agency article title drops "Our Own Weak Spots"; slugs unchanged). Added `SEO/revisioni/2026-10-28.md`: the merged report of four reviewers (pages, articles, SEO strategy and link building) with 70 prioritized actions and 13 decisions for Antonio (Francesca).

### Changelog v1.80.0 (28 Oct 2026)

- **Never negative about us**: about 95 sentences in 15 articles, the Nazzi and Cumini case studies, the migration guide, the Sprint copy and `llms.txt` no longer admit gaps ("we have no Magento case study", "no one can promise", "not everything went smoothly"); they now speak about the Sprint method, Antonio's 7+ years of eCommerce projects and the written 90-day SEO guarantee, worded exactly as on the Sprint page. The rule is now in the `seo-voce` skill, check 3b of `seo-revisione` and `SEO/README.md` (Francesca).

### Changelog v1.79.0 (28 Oct 2026)

- **llms.txt lists every article**: the Blog Articles section now has all 18 articles with title, summary and EN and IT URLs, newest first, so AI assistants can find and cite them; `SEO/piano.md` records the calendar run of 27 and 28 October (Francesca).

### Changelog v1.78.0 (27 Oct 2026)

- **New article: BigCommerce to Shopify migration** (`/blog/bigcommerce-to-shopify-migration`, `/it/blog/migrazione-bigcommerce-shopify`): moving between two SaaS platforms as seven translation points between their data models (options and modifiers, custom fields, categories, price lists and B2B, URLs, Stencil and apps, customers), honest that we have no BigCommerce case; standard dotted cover (Francesca, calendar item 24).

### Changelog v1.77.0 (27 Oct 2026)

- **New article: Shopify migration cost** (`/blog/shopify-migration-cost`, `/it/blog/costo-migrazione-shopify`): the components and hidden costs of a migration, the three ways to buy it, how to read a quote, and the Sprint's public price by revenue as the worked example; standard dotted cover (Francesca, calendar item 22).

### Changelog v1.76.0 (27 Oct 2026)

- **New article: How to choose a Shopify migration agency** (`/blog/choose-shopify-migration-agency`, `/it/blog/scegliere-agenzia-migrazione-shopify`): provider types compared without naming competitors, nine criteria with our own answer to each, questions for the first video call, red flags and when we are not the right choice; standard dotted cover (Francesca, calendar item 23).

### Changelog v1.75.0 (27 Oct 2026)

- **New article: Shopify Magic and Sidekick** (`/blog/shopify-magic-sidekick`, `/it/blog/shopify-magic-sidekick`): what Shopify's built-in AI does as of October 2026 (Magic now redirects to Sidekick), what it can do for a merchant, its limits and how it fits with our Custom AI System and the AI Accelerator; standard dotted cover (Francesca, calendar item 19).

### Changelog v1.74.0 (27 Oct 2026)

- **New article: Magento to Shopify migration** (`/blog/magento-to-shopify-migration`, `/it/blog/migrazione-magento-shopify`): why stores leave Magento and Adobe Commerce, what is specific to the move (product types, attribute sets, store views vs Markets, customer groups and B2B, extensions, URL rewrites), Shopify or Shopify Plus, honest that we have no Magento case; standard dotted cover (Francesca, calendar item 16).

### Changelog v1.73.0 (27 Oct 2026)

- **New article: PrestaShop to Shopify migration** (`/blog/prestashop-to-shopify-migration`, `/it/blog/migrazione-prestashop-shopify`): why European merchants leave PrestaShop and what is specific to moving it (combinations, groups and specific prices, modules, carriers, EU invoicing, URLs with IDs and the redirect map), honest that we have no PrestaShop case; standard dotted cover (Francesca, calendar item 21).

### Changelog v1.72.0 (27 Oct 2026)

- **New article: Squarespace or Shopify** (`/blog/squarespace-vs-shopify`, `/it/blog/squarespace-o-shopify`): who should stay on Squarespace, seven questions to ask your own admin, how to keep the design on Shopify, what leaves with you and what stays, URLs and domain; standard dotted cover (Francesca, calendar item 20).

### Changelog v1.71.0 (27 Oct 2026)

- **New article: Wix or Shopify** (`/blog/wix-vs-shopify`, `/it/blog/wix-o-shopify`): when Wix is enough, nine concrete signs a store has outgrown it, and the move to Shopify as four jobs (exports, URLs and redirects, blog and SEO settings, order of the switch), with every Wix and Shopify fact checked on the official help pages; standard dotted cover (Francesca, calendar item 17).

### Changelog v1.70.0 (27 Oct 2026)

- **New article: ChatGPT shopping for Shopify** (`/blog/chatgpt-shopping-shopify`, `/it/blog/chatgpt-shopping-shopify`): how products from a Shopify store can show up when people shop in ChatGPT and what a merchant can do today, with every OpenAI and Shopify claim sourced and dated October 2026; standard dotted cover (Francesca, calendar item 15).

### Changelog v1.69.0 (27 Oct 2026)

- **New article: AI for eCommerce** (`/blog/ai-for-ecommerce`, `/it/blog/ai-per-ecommerce`): where AI pays off in an online store today, where it fails, how to start in 30 days and how to measure it, linked to the AI Accelerator; standard dotted cover (Francesca, calendar item 18).

### Changelog v1.68.0 (27 Oct 2026)

- **New article: Agentic commerce on Shopify** (`/blog/agentic-commerce-shopify`, `/it/blog/agentic-commerce-shopify`): what AI shopping agents change for a Shopify store and a five-step plan centred on an agent that buys (checkout readiness, catalog and stock accuracy, order flow and support, fraud and refunds), with Shopify's Agentic Storefronts and Catalog explained; standard dotted cover (Francesca, calendar item 12).

### Changelog v1.67.0 (27 Oct 2026)

- **New article: WooCommerce to Shopify migration** (`/blog/woocommerce-to-shopify-migration`, `/it/blog/migrazione-woocommerce-shopify`): the hands-on, WooCommerce-specific guide (where each WordPress object lands, migrating jobs instead of plugins, the WordPress redirect map, cutover order), with what the Nazzi migration taught us; standard dotted cover (Francesca, calendar item 13).

### Changelog v1.66.0 (27 Oct 2026)

- **New article: Shopify migration SEO checklist** (`/blog/shopify-migration-seo-checklist`, `/it/blog/migrazione-shopify-seo-checklist`): the before, launch-day and 90-days-after checklist for moving to Shopify without losing rankings (URL inventory, redirect map, Shopify URL patterns, canonical and hreflang, Search Console), with the Nazzi pre and post go-live comparison; the linkable asset for Marco; standard dotted cover (Francesca, calendar item 11).

### Changelog v1.65.0 (27 Oct 2026)

- **Home, the Sprint first**: in the services section the migration service becomes a full-width Shopify Launch Sprint card in the landing's visual language (dark gradient, AI badge): "Your store on Shopify in 14 days", built with our Custom AI System, the 4 key facts, price from €5.800 in 4 installments, CTAs to the Sprint and to the migration guide (new tracking ids `pricing_sprint_primary`, `pricing_sprint_guide`); Data-Driven Team and Shopify Development follow, unchanged (Francesca, calendar item 8).

### Changelog v1.64.0 (27 Oct 2026)

- **New article: Shopify vs WooCommerce** (`/blog/shopify-vs-woocommerce`, `/it/blog/shopify-o-woocommerce`): organised around the five decisions a founder faces (who maintains the store, what breaks, speed of change, cost of growth, ease of leaving), fair about when WooCommerce wins, with the Nazzi case; standard dotted cover (Francesca, calendar item 9).

### Changelog v1.63.0 (27 Oct 2026)

- **New article: GEO for Shopify** (`/blog/geo-for-shopify`, `/it/blog/geo-seo-shopify`): how a Shopify store gets found and cited by ChatGPT, Perplexity and Google's AI answers, with our own `llms.txt` and robots rules as the worked example; standard dotted cover. `robots.txt` now names `OAI-SearchBot` explicitly; the AI traffic row in `docs/dati-verificati.md` now says "AI-driven" as its source does (Francesca, calendar item 10).

### Changelog v1.62.0 (27 Oct 2026)

- **Standard blog covers**: `scripts/blog-cover.mjs` (`pnpm cover <slug>`, `--all`) generates a 1200x630 SVG and PNG per article from its slug, a background colour from a palette of 13 and one of 6 dot patterns, no text; the 3 existing covers are regenerated with the same file names (the long-term one goes from 3.7 MB to 96 KB). Articles now live one per file in `data/articles/posts/`. The migration guide appears as a featured card at the top of the blog (EN and IT) (Francesca, calendar item 7).

### Changelog v1.61.0 (27 Oct 2026)

- **llms.txt and search-led meta**: `public/llms.txt` gets Guides (the migration guide), Case Studies (each with its source platform) and every blog article with EN and IT URLs; Nazzi and Cumini case studies get titles and descriptions built on how people search ("WooCommerce to Shopify migration case study", "custom platform to Shopify"); the EN Sprint title now says "Shopify Migration Services" (Francesca, calendar item 6).

### Changelog v1.60.0 (27 Oct 2026)

- **Francesca, Antonio's new content rules**: new subagent `seo-intervistatrice` (Sonnet) that prepares 3-5 questions for Antonio before a piece and turns his answers into notes (`SEO/data/interviste/`, local); originality rule in `seo-voce` and a blocking check in `seo-revisione` (every guide and article is unique, never modelled on other sites, carries Antonio's experience); every piece is published in the blog with a standard cover (colour and dot pattern, no text). `SEO/calendario.md` grows to 25 items: blog covers, a new home services order with migration first, Magento and PrestaShop guides unblocked, and an AI cluster (GEO for Shopify, agentic commerce, ChatGPT shopping, AI for eCommerce, Shopify Magic and Sidekick) from the keyword research of 27 October, summarised in `SEO/piano.md`. No site change.

### Changelog v1.59.0 (27 Oct 2026)

- **The migration page becomes the guide to migrating to Shopify** (`/shopify-migration`, `/it/migrazione-shopify`): "How to Migrate to Shopify: The Complete Guide" / "Migrazione a Shopify: la guida completa", about 1,900 words per language (platforms, what gets migrated, SEO and 301 redirects, tracking, timeline, risks, cost, checklist, Nazzi and Cumini), rendered with the article renderer (`MigrazioneGuide`). Prices and the application form are gone (they live on the Sprint landing, the page's CTA); JSON-LD is `Article` + `FAQPage` + `BreadcrumbList` instead of `Service` + `AggregateOffer`, so the page no longer competes with the Sprint. Unused sections and copy removed (`MigrazioneProblem`, `MigrazioneSolution`, `MigrazioneSprintPricing`); the floating contact pill is hidden on the guide. Written, reviewed and wired by Francesca's team (calendar item 5).

### Changelog v1.58.0 (27 Oct 2026)

- **Breadcrumbs everywhere**: shared `breadcrumbJsonLd` helper (`lib/seo/breadcrumbs.ts`, names from the navbar labels, new `navbar.homeLabel`) on the service pages, case studies and blog articles; AI Accelerator now uses it too.
- **Service JSON-LD on `/it/team-ecommerce-dedicato`**, as on the EN page.
- **Article closing CTA goes to the Sprint**: `RelatedCTA` gets a `sprint` variant (the AGENT.md runbook puts the Sprint first); the Data-Driven Team variant stays available.
- **SEO length tests**: `lib/seo/seo-lengths.test.ts` fails CI when a rendered title passes 65 characters or a description passes 160 (pages, articles, case studies, Sprint), and checks every route has an EN and IT path.
- **SEO calendar after Phase 2**: comparisons and "migration without losing SEO" move up (most volume at low difficulty in the US), findings in `SEO/piano.md` (Francesca, calendar items 1 and 4).

### Changelog v1.57.0 (27 Oct 2026)

- **"Shopify Migration" goes to the Sprint**: the services menu item (navbar and footer) and the migration card on the home page now link to the Sprint landing (`/shopify-migration-sprint`, `/it/sprint-migrazione-shopify`) instead of the migration page, which will become the guide to migrating to Shopify (Francesca, calendar item 3).

### Changelog v1.56.0 (27 Oct 2026)

- **Francesca, SEO team and calendar**: four subagents in `.claude/agents/`, each with its own model (`seo-analista` on Haiku for treg and Search Console data, `seo-scrittrice`, `seo-revisore` and `seo-tecnico` on Sonnet), two new skills (`seo-voce` for the site voice, `seo-revisione` for the review checklist), `SEO/calendario.md` (ordered list, indicative dates, each item launched by Antonio with `/seo prossima`), `SEO/piano.md` rewritten on Antonio's decisions (site and offer unchanged, "Shopify Migration" to the Sprint, the migration page becomes a guide), crawler in `SEO/strumenti/crawl.py`. No site change.

### Changelog v1.55.0 (27 Oct 2026)

- **SEO plan, first audit**: `SEO/piano.md` records the audit of 27 October (technical base sound, visibility near zero on migration searches, no per-platform pages, possible overlap between the migration page and the Sprint landing, search demand mostly in English) and the first priorities. No site change.

### Changelog v1.54.0 (27 Oct 2026)

- **Meta descriptions under 160 characters**: the Sprint landing (EN 165, IT 169) and the Italian CRO article (168) were cut off in Google results. The Sprint descriptions now open with the target query ("Shopify migration", "Migrazione a Shopify"); the CRO article gets its own `seoDescriptionIt`, the listing excerpt is unchanged (Francesca, audit of 27 October).

### Changelog v1.53.0 (27 Oct 2026)

- **robots.txt, `/_next/` crawlable again**: the rule blocked Googlebot from the JS, CSS and `/_next/image` URLs every page loads, so Google could not render pages fully or index their images. `/api/` and `/admin/` stay blocked (Francesca, audit of 27 October).

### Changelog v1.52.0 (27 Oct 2026)

- **Marco, backlink gap analysis**: `backlink/analisi/2026-10-27-backlink-gap.md` compares noprob.agency with the Italian sites that rank for the migration keywords (referring domains, where their quality links come from), ranks what to recover and where it is worth spending, with insights for Francesca. Data from treg. No site change.
- **ESLint**: ignores `.claude/worktrees/**`, so the worktrees of parallel agent sessions no longer break `pnpm lint` locally.

### Changelog v1.51.0 (27 Oct 2026)

- **SEO agent, Francesca**: new `SEO/` folder with the rules and scope (`README.md`: on page, technical, content, keywords and site structure; links and profiles stay with Marco), the roadmap (`piano.md`), the founding prompt (`FRANCESCA-PROMPT.md`) and the `/seo` skill (stato, audit, keyword, opportunita, scrivi, monitora). Working state in `SEO/data/` (gitignored). No site change.

### Changelog v1.50.0 (27 Oct 2026)

- **Marco, no emails**: Marco never sends emails and never asks clients for reviews, including the automatic review requests of Clutch and GoodFirms; the work is platform visibility only (README rule 4 and skill). No site change.

### Changelog v1.49.0 (27 Oct 2026)

- **Organization JSON-LD, sameAs**: added the live Clutch and Contra profiles, so search engines link them to noprob agency (Marco, README rule 7).

### Changelog v1.48.0 (27 Oct 2026)

- **Marco, assets and monitoring**: `backlink/assets/` holds Antonio's square profile photo and the square logo, loaded by the built-in browser from the public repo when filling platforms; the `/backlink monitora` command checks every live platform (review status, views, messages, orders) and reports one line each. No site change.

### Changelog v1.47.0 (27 Oct 2026)

- **Marco, two rules**: replies to Antonio stay short and concrete; the founder is presented as resident in Lisbon working remotely for the US LLC, never as based in Italy (skill and `backlink/scheda.md`). No site change.

### Changelog v1.46.0 (27 Oct 2026)

- **`/cold` skill, short recaps**: status and recap answers stay within 5-6 lines, numbers first, minimum tokens (Antonio's rule for Ada and Dante).

### Changelog v1.45.0 (27 Oct 2026)

- **Dante, clean company names**: the subject is "[Company] su Shopify?", so the review routine now writes the company as a person would ("UNOAERRE INDUSTRIES SPA" becomes "Unoaerre Industries", legal suffixes and domain endings dropped) when it approves a lead. Tests.

### Changelog v1.44.0 (27 Oct 2026)

- **Direct cold email, network retry**: Gmail calls (and the token refresh) retry network errors up to 5 times with a growing pause; the 9:30 run of 27 October stopped on an ECONNRESET while the Mac's network was waking up. Test.
- **Dante finds hello@ by address**: Gojiberry gave the mailbox a new seat id when it was reconnected on 26 October, so the review routine now looks the seat up by email address.

### Changelog v1.43.0 (26 Oct 2026)

- **Marco, Sprint gig and style**: `backlink/scheda.md` gets the full migration gig at the tier 1 price (€5,800, 4 milestones, tier 1 limits stated in the FAQ), with titles, long descriptions in Antonio's voice (IT and EN), Fiverr versions under 1,200 characters, FAQ and order questions, all matching the Sprint page. New style rule for published texts: Antonio's voice, no dashes, no colons; the agency descriptions are rewritten to follow it. First live profile: Clutch (submitted, under review). No site change.

### Changelog v1.42.0 (26 Oct 2026)

- **Marco, entry offer**: the Shopify Migration Check becomes the **Shopify Migration Blueprint** (€290, 3 working days): the store's bottleneck with its fix, the full migration project (apps, redirect map, data mapping, tracking, SEO risks), go-live date and fixed Sprint tier, a 30-minute video call. Fully credited to the first Sprint installment within 30 days, money back if not useful, the plan stays with the client. "Listino" in `docs/dati-verificati.md` updated. No site change.

### Changelog v1.41.0 (26 Oct 2026)

- **Marco, platform research**: `backlink/README.md` now lists the platforms to open by type, the ones set aside and why, and the main finding: almost every profile link is nofollow or redirected (checked on live profiles), so profiles are for visibility and dofollow links come from press quotes, guest posts and podcasts. No site change.

### Changelog v1.40.0 (26 Oct 2026)

- **Marco, decisions**: public contacts for every platform (hello@noprob.agency, the Italian mobile, the LLC address from the footer, area served where the address can be hidden), how the Sprint fits marketplace packages, milestones and price caps without changing its terms, the other listino products as extra gigs, and a marketplace-only entry product, the Shopify Migration Check at €290 (added to the "Listino" in `docs/dati-verificati.md`). Marco now publishes and maintains profiles on its own; Antonio only creates accounts, signs terms and pays. Live profiles go into `sameAs`. No site change.

### Changelog v1.39.0 (26 Oct 2026)

- **Backlink agent, Marco**: new `backlink/` folder with the rules (`README.md`: one offer, verified numbers, no dirty links, accounts and payments by Antonio), the canonical company profile with every text to paste on platforms (`scheda.md`, IT and EN) and the `/backlink` skill (stato, cerca, valuta, prepara, verifica). Working tracker in `backlink/data/` (gitignored). No site change.

### Changelog v1.38.0 (26 Oct 2026)

- **Dante review, waiting leads**: approved leads count as waiting until they start in Dante's campaign (not another campaign's history), so the daily cap is not exceeded when leads carry an old profile visit.

### Changelog v1.37.0 (26 Oct 2026)

- **Opt-outs on Dante's list**: `optoutSweep` (lib/cold/sweep.mjs) takes the lists to check (default unchanged: Ada's 63200 and 64866); `scripts/cold-email-gjb.mjs` runs it on Dante's list 65682 before every review, so a "no" or an unsubscribe there is excluded in Gojiberry and added to `docs/cold/suppressed.txt`.
- **Direct channel, a "no" is an opt-out**: a reply recognised by `isOptOut` (lib/cold/optout.mjs) now suppresses the lead, stops its store and goes to the shared file, instead of becoming a warm lead. Tests.

### Changelog v1.36.0 (26 Oct 2026)

- **Dante review, Italy check**: the person's location decides (the company's only as a fallback), with an explicit veto for US, UK, Canada and Australia, so "Florence, Alabama" no longer passes as Firenze. Tests.

### Changelog v1.35.0 (26 Oct 2026)

- **Dante review, two more checks**: a lead is approved only if based in Italy (the campaign copy is Italian) and its website matches the company name (`siteMatchesCompany`); otherwise it waits for a human (`hold`). Tests.

### Changelog v1.34.0 (26 Oct 2026)

- **Dante takes over the 95 Italians of the paused ex-Leonardo list**: moved into list 65682 with approvals reset; `scripts/cold-email-gjb.mjs` now counts a lead as started only in Dante's campaign (46398), so leads carrying another campaign's history still go through the review.

### Changelog v1.33.0 (26 Oct 2026)

- **Cold outreach, Ada and Dante**: two Gojiberry agents on the same plan, each with its own Claude session. Ada (this flow) runs LinkedIn plus the spread email sequence from antonio@ for the US, UK and Australia; Dante runs aggressive cold email from hello@ for Italy. Leonardo's Italian campaign is paused (the plan allows 2 active campaigns). `scripts/cold-daily.mjs` now works on Ada's list only (leads outside US, UK, AU are held, nothing moves to the IT list) and checks the email limit of antonio@ only. Skill, guide and shared test log `docs/cold/test-log.md` updated.

### Changelog v1.32.0 (26 Oct 2026)

- **Dante sequence v2 (Cannonball)**: observation (the first email that got a reply), value (PHP flaw "in October", offer to check exposure), proposal (14 days, public price, 4 written guarantees, landing link) on days 0, 7 and 21 from hello@ at 30 a day; the review routine now approves a third of hello@'s daily capacity (3 emails per lead) so follow-ups always fit. Copy in `cold-email/README.md`.
- **Short link** `noprob.agency/shopify-sprint` (EN, `utm_campaign=email-only-en`) for the English version.

### Changelog v1.31.0 (26 Oct 2026)

- **Gojiberry email-only agent (Dante)**: agent 41228 (ex Leonardo) now feeds list 65682 for campaign 46398, three fixed emails from hello@noprob.agency, Review Mode on. `scripts/cold-email-gjb.mjs` (launchd `agency.noprob.cold-email-gjb`, Mon-Fri 8:30) reviews its new leads with `lib/cold-email/approve.mjs`: Shopify stores to the side list 64769, stores already in the LinkedIn lists, the direct channel or the opt-out list rejected, one person per store, approvals capped at what hello@ can send that day. Tests.
- **No store gets two channels**: the direct channel also skips the domains of Dante's list.
- **Short link** `noprob.agency/it/shopify-sprint` (307 to the Italian Sprint landing, `utm_source=gojiberry&utm_medium=email&utm_campaign=email-only-it`).

### Changelog v1.30.0 (26 Oct 2026)

- **One LinkedIn agent for four markets**: Ada's agent now targets the United States, United Kingdom, Australia and Italy with English and Italian titles and keywords; Leonardo's agent is paused and its slot goes to the email-only agent. `scripts/cold-daily.mjs` approves English-language leads only from US, UK and Australia (others stay held), Italians keep moving to Leonardo's list. Docs and `/cold` skill updated.

### Changelog v1.29.0 (26 Oct 2026)

- **Direct cold email, launchd log**: the job still failed to spawn (exit 78) because launchd could not open its log in `~/Documents` (a file created without the macOS access grant). Output and errors now go to `~/Library/Logs/agency.noprob.cold-email.log`; the job runs.

### Changelog v1.28.0 (26 Oct 2026)

- **Direct cold email, launchd fix**: the job failed to spawn on its first scheduled run (exit 78) because its program was `/usr/bin/caffeinate`. launchd now starts node directly, like the Gojiberry jobs, and `scripts/cold-email-daily.mjs` keeps the Mac awake itself with `caffeinate -w <pid>` for as long as the run lives.

### Changelog v1.27.0 (24 Oct 2026)

- **Cold outreach sequence v2 ("Cannonball")**: Ada and Leonardo now run LinkedIn first (days 1, 4, 10: observation, value, proposal) and only then 5 emails (days 17, 21, 28, 35, 45). All copy talks about the lead's company and the value for it, never about noprob. Documented in `docs/COLD-OUTREACH.md` §5 and the `/cold` skill.

### Changelog v1.26.0 (23 Oct 2026)

- **Direct cold email, follow-ups keep their day**: `dailyCap` now limits only new first emails; follow-ups (E2 to E5) go out on their day within the antonio@ mailbox budget (55 a day minus the manual reserve and what was already sent), so a batch of 50 first emails gets its 50 E2s on the same day.
- **Daily run spread over the day**: the launchd job runs with `--until 17:30` (recipients' clock) under `caffeinate`, so the sends are spaced from 9:30 to 17:30 and the Mac does not sleep mid-run.

### Changelog v1.25.0 (23 Oct 2026)

- **Opt-out sweep reads the shared file correctly**: `docs/cold/suppressed.txt` lines like `email # reason` (written by the direct channel) were ignored by the Gojiberry sweep, which only skipped whole-line comments. New `parseSuppressed` strips comments anywhere, with a test. Leads excluded by the sweep now also add their store `@domain` (most Gojiberry leads have no email yet), with a dated comment.
- **`/cold` skill** points to the direct email channel: its log, the shared opt-out file and the 55 a day ceiling on antonio@.

### Changelog v1.24.0 (23 Oct 2026)

- **Direct cold email, Gmail token refresh**: access tokens last one hour; the Gmail client now gets a fresh one on a 401 and retries once (the first run stopped after 13 of 50 sends). Test.
- **Direct cold email, mass per store**: private mailboxes stay in the sequence (flagged `privateMailbox`) and several people of the same store can be in it; a store gets at most one first email a day, and a reply from anyone stops the sequence of everyone else of that store (`stopStore`). Replaces the one-lead-per-domain rule.

### Changelog v1.23.0 (23 Oct 2026)

- **Direct cold email, shared opt-out list**: `lib/cold-email/suppression.mjs` reads `docs/cold/suppressed.txt` (shared with the Gojiberry routine, one email or `@domain` per line): listed leads leave any sequence or list of this channel before every run, and leads who said no or opted out here are appended. Tests.
- **Lead hygiene**: private mailboxes (gmail, yahoo, hotmail...) leave the sequence (`review`), no-reply and ticketing addresses are suppressed, brands are cleaned ("Motivi (Miroglio)" -> "Motivi", broken accents fixed), foreign store domains get the English copy, and a first email never goes to a store Antonio wrote to by hand in the last 60 days (Gmail search before each E1).
- **PHP hook accuracy**: stores whose server already runs a patched PHP get the non-PHP first email; custom sites that expose an old PHP version get the PHP hook with their version.
- **Spread sends over the day**: `--until 18:30` spaces the run's sends evenly until that time on the recipients' clock (Europe/Rome), each gap varied by ±40%.
- **Mailbox budget**: `scripts/cold-email-daily.mjs` counts the emails antonio@ already sent today and sends at most `min(dailyCap, 55 - manual reserve - already sent)`; `dailyCap` now defaults to 10 for the first two weeks of warm-up.

### Changelog v1.22.0 (23 Oct 2026)

- **Cold outreach, opt-out sweep**: `lib/cold/sweep.mjs` excludes at once (`state: excluded`) every Sprint lead who replied with a refusal on LinkedIn (EN and IT patterns in `lib/cold/optout.mjs`, a bare "no" included), is marked unsubscribed in Gojiberry, or matches an email or store domain in `docs/cold/suppressed.txt`, the suppression file shared with the direct email channel. It runs hourly on its own (`scripts/cold-optout.mjs`, launchd `agency.noprob.cold-optout`) and at the start of the daily routine. Tests for both.
- **Shared Gojiberry client**: `lib/cold/gojiberry.mjs` (REST calls, list paging, API key read on the first request so tests need none).
- **Email volume guard**: the daily log line shows the Gojiberry email limit per day and flags it above 25; antonio@noprob.agency stays within 55 emails a day across all channels.
- **Docs**: live 11-step sequence (5 emails, 3 LinkedIn messages), compliance line validated by the lawyer (up to 5 emails, opt-out by reply, immediate exclusion), CERT-EU 2026-018 in `docs/dati-verificati.md`, `/cold` skill updated.

### Changelog v1.21.0 (23 Oct 2026)

- **Direct cold email channel** (`cold-email/README.md`): email only, from antonio@noprob.agency, in parallel with Gojiberry and never on the same store domains (read-only check of the Sprint lists). Five emails in one Gmail thread on working days 0, 3, 7, 12, 18, stopped for good by a human reply or a bounce (out of office does not stop it). First email for stores on PHP platforms uses the CERT-EU advisory 2026-018 (PHP2Shell, 21 Oct 2026) and names the PHP version only when the store's server exposes it. Copy in `lib/cold-email/sequence.mjs`, sent only when its version is approved in the local config.
- **Engine, no AI**: `scripts/cold-email-import.mjs` (old CRM leads, fresh platform and PHP check, segments target / warm / shopify / review / suppressed, one lead per domain), `scripts/cold-email-daily.mjs` (replies and bounces, sends due steps with a daily cap and random gaps, Gmail API with Keychain credentials, launchd Mon-Fri 9:30 via `cold-email/agency.noprob.cold-email.plist`), `scripts/cold-email-auth.mjs` (one-time OAuth), `scripts/cold-email-crm.mjs` (export to the private CRM repo, which now shows a single simple page; the old CRM moved to `/v2`). Lead data in `cold-email/data/` (gitignored).
- **Platform detector reads PHP**: `phpVersion` (X-Powered-By) and `phpStatus` against the first fixed release per branch, with tests.
- **Short links for the direct channel**: `noprob.agency/it/migra` and `/migrate` (307 to the Sprint landings with `utm_source=cold-email`).

### Changelog v1.20.0 (23 Oct 2026)

- **Cold routine, one person per company**: `scripts/cold-daily.mjs` now groups leads by the LinkedIn company page (fallback: the company name without domain suffix), so "Semprefarmacia" and "Semprefarmacia.it" count as the same company and only one person enters the sequence.

### Changelog v1.19.0 (22 Oct 2026)

- **`/cold` skill**: campaigns named Ada (Sprint Global, EN) and Leonardo (Sprint Italia), full sequence with the two email steps and the 7-day email fallback, pointer to the local LIA draft.

### Changelog v1.18.0 (22 Oct 2026)

- **Daily cold outreach routine, no AI**: `scripts/cold-daily.mjs` runs Monday to Friday at 8:00 (macOS launchd, before Gojiberry's 9:00 launch) against the Gojiberry REST API. For new leads in the Sprint lists it moves stores already on Shopify to the side-project segment, moves Italian leads found by the EN agent to the IT list, and approves up to 10 leads per campaign with fixed rules (not Shopify, reachable site matching the company, decision-maker title, total score 2.0 or more, one person per company). One line per run in `docs/cold/daily-log.md`; leads left for a human in `docs/cold/daily-state.json` (gitignored). API key from the env or the macOS Keychain item `gojiberry-api`. `--dry` previews without writing.
- **Shared helpers**: `lib/cold/fetch-platform.mjs` (fetch + detect, concurrency pool), `isPersonalSite` and `siteMatchesCompany` in `lib/cold/detect-platform.mjs`, with tests.

### Changelog v1.17.0 (22 Oct 2026)

- **`/cold` skill, live campaigns**: the skill now lists the live Gojiberry objects (EN and IT campaigns, lists, agents, Shopify side-project segment, LinkedIn seat), the short links, the rule that agent signals are edited only via MCP, and the daily approval routine under Review Mode (non Shopify, decision makers, one person per company, Italian leads to the IT list, weekly batches by score).

### Changelog v1.16.0 (22 Oct 2026)

- **Italian short links for cold outreach**: `noprob.agency/it/sprint` (LinkedIn) and `noprob.agency/it/ai-ready` (email) redirect (307) to the Italian Sprint landing with `utm_source=gojiberry`, `utm_medium=linkedin|email`, `utm_campaign=sprint-it`.

### Changelog v1.15.0 (22 Oct 2026)

- **Curiosity short link for cold emails**: `noprob.agency/ai-ready` replaces `/sprint-mail` (never used in a message): same 307 to the Shopify Launch Sprint landing with `utm_source=gojiberry&utm_medium=email&utm_campaign=sprint-en`. `/sprint` stays for LinkedIn.

### Changelog v1.14.0 (22 Oct 2026)

- **Short links for cold outreach**: `noprob.agency/sprint` and `noprob.agency/sprint-mail` redirect (307, temporary) to the Shopify Launch Sprint landing with the Gojiberry UTMs (`utm_source=gojiberry`, `utm_medium=linkedin` or `email`, `utm_campaign=sprint-en`), so LinkedIn messages and emails carry a short, readable link and the form still receives the UTMs. Defined in `next.config.ts`.

### Changelog v1.13.0 (22 Oct 2026)

- **Cold outreach platform detector**: `scripts/detect-platform.mjs` reads Gojiberry contact exports, fetches each store homepage once (16 in parallel, 10 s timeout) and detects the platform from HTML and headers (`lib/cold/detect-platform.mjs`, tested in `lib/cold/detect-platform.test.ts`): Shopify, Salesforce Commerce Cloud, Magento, WooCommerce, PrestaShop, BigCommerce, Shopware, Wix, Squarespace, Webflow, WordPress. Flags personal sites (domain contains the lead's last name) and unreachable ones. `--ids shopify` prints the contact ids to move out of the Sprint campaign. First run: 301 leads, 271 domains, 56 seconds, 149 already on Shopify.
- **`/cold` skill** (`.claude/skills/cold/SKILL.md`): the session's outbound operator for Gojiberry (setup, daily review, replies, Friday report), with the platform filter as step 0 of the daily routine. Operating state lives in `docs/cold/` (gitignored, never lead data in the repo).
- **Docs**: `docs/COLD-OUTREACH.md` daily routine starts with the platform filter; LinkedIn proxy is Portugal, where Antonio logs in from.

### Changelog v1.12.0 (18 Oct 2026)

- **Custom AI theme renamed Custom AI System, everywhere**: Sprint landing IT and EN (meta description, hero description, overview, deliverable badge and detail, blue section label, scope, FAQ, application page), migration page banner (`lib/i18n/migrazione.ts`), ambassador playbook (`lib/i18n/ambassador.ts`), `llms.txt`, Gojiberry setup kit. Prepositions follow the new name ("con il nostro Custom AI System" / "with our Custom AI System"). The blue section paragraph now ends "Compatto e forte, con sei superpoteri." / "Compact and powerful, with six superpowers." to avoid "System... un sistema".
- **Code**: `ZlAiTheme` is now `ZlAiSystem` (`components/sections/zero-loss/ZlAiSystem.tsx`), copy key `aiTheme` is now `aiSystem`.
- **Docs**: offer source of truth and wording rules in `docs/ARCHITECTURE.md` (always "Custom AI System", never the old name), article closing pattern in `AGENT.md` and `docs/ARCHITECTURE.md`, outreach pitch, verified-claims log, article idea "Cos'è un Custom AI System per Shopify".

### Changelog v1.11.0 (18 Oct 2026)

- **Custom AI theme as the Sprint's "secret"**: new blue section `ZlAiTheme` before the deliverables ("Non un semplice redesign. Il tuo store, con i superpoteri dell'AI." / "Not just a redesign. Your store, with AI superpowers."), same dark card as `ZlResultsFirst` in the electric blue of the AI badge, with six superpowers: ultra fast, ready for AI agents, automatic GEO, development with AI agents, purchase flow under the X-ray, data mapped in detail. Copy in `aiTheme` of `content/zero-loss-migration.{it,en}.ts`. The word "tema"/"theme" is gone from the landing copy: only the name "Custom AI theme" stays.
- **Hero**: H1 claim "Più posizioni su Google, più vendite, più AI." / "Higher on Google, more sales, more AI." with "AI" in animated electric blue (`.np-ai-electric` in `app/globals.css`, static under `prefers-reduced-motion`). From 810px the claim is one line (font size scales with the viewport). The proof note is now "Caso studio: +105% di vendite in 85 giorni 😉" / "Case study: +105% sales in 85 days 😉": under the H1 on phones, top right with the arrow pointing down on desktop. Shorter hero description built around the Custom AI theme.
- **Offer card**: five Trustpilot-green stars on the result cards under the pricing; "Inclusi nel prezzo" now lists the results dashboard from day 1 first (it was wrongly listed "after the sprint").
- **Checklist**: six shorter pains in plain buyer language, one per superpower; reactions green "Tutto verde? Allora non hai bisogno di noprob." / orange "Già solo con questo potremmo migliorare i tuoi risultati." / red unchanged. Solution heading "La soluzione in uno sprint di 2 settimane", sub "andiamo a tappeto, punto per punto".
- **Copy alignment**: Custom AI theme in the meta description, overview, FAQ ("Il sito sarà uguale a prima?"), application page, migration page banner (`lib/i18n/migrazione.ts`) and `llms.txt`.
- **Fix**: the "Guarda la dashboard demo" button in the calendar no longer overflows its column at tablet width.
- **Docs**: offer source of truth in `docs/ARCHITECTURE.md` (Sprint landing section), new article closing pattern in `AGENT.md` and `docs/ARCHITECTURE.md`, outreach pitch in `docs/COLD-OUTREACH.md`, superpowers logged in `docs/dati-verificati.md`, article idea in `docs/articoli-da-scrivere.md`.

### Changelog v1.10.0 (18 Oct 2026)

- **Custom AI theme instead of premium theme**: the Sprint never uses premium or off-the-shelf themes, only custom Shopify themes built from scratch and connected to AI. "Store Shopify pronto a pubblicare" / "Shopify store ready to publish" now reads "Replica 1:1 su un Custom AI theme sviluppato su misura..." / "1:1 replica on a Custom AI theme built from scratch..." on the Sprint landing (deliverable, deliverable detail, scope) and in the ambassador playbook; `docs/research/gojiberry-setup-kit.md` aligned.
- **External costs**: since the theme is ours and included, the theme is no longer listed among the client's external costs (pricing note, payment FAQ, ambassador commission and costs copy): only the Shopify plan and apps.
- **AI badge**: new `ZlAiBadge` (electric-blue pill with a pulsing sparkle and a slow shimmer, `.np-ai-badge` in `app/globals.css`, static under `prefers-reduced-motion`, lighter variant inside `[data-header-theme="dark"]` sections) next to the first deliverable title on both Sprint landings, driven by the optional `badge` field of `overview.deliverables`.

### Changelog v1.9.0 (18 Oct 2026)

- **Cold outreach docs**: new `docs/COLD-OUTREACH.md`, the instruction file for anyone running cold email and LinkedIn outreach with Gojiberry (non-negotiable rules, how the tool works, MCP and REST tools, strategy for the Shopify Launch Sprint, sequences, daily and weekly workflow, LinkedIn limits, email deliverability, compliance, open checks). Linked from `AGENT.md`.
- **Research**: `docs/research/gojiberry-ai-deep-research.md` (full study of Gojiberry.ai: product, signals, pricing, MCP and API, reviews, GDPR in Italy, pre-account plan) and `docs/research/gojiberry-setup-kit.md` (Workspace copy, ICP, signals, AI templates and prompts in Italian, sequences, sender limits, API payloads, day-0 checklist). No site change.

### Changelog v1.8.1 (17 Oct 2026)

- **Sprint hero description**: the paragraph under the H1 now explains the offer in five short sentences (14 days, full team, what moves, checkout and visibility, support after launch on SEO, conversion, AOV and processes, results in 3 months with a custom dashboard, no surprises on costs) instead of quoting the two client results, which stay in the proof section. `hero.paragraph` in `content/zero-loss-migration.{it,en}.ts`.

### Changelog v1.8.0 (17 Oct 2026)

- **Demo dashboard rebuilt on data** (`lib/demo-dashboard.ts`, tests in `lib/demo-dashboard.test.ts`): invented daily series for 2025 and 2026 (to 17 Oct) generated from the monthly bases with a seeded generator, so Day / Week / Month / Year really change the columns, the KPI cards (current period) and the totals; ratios (ROAS, MER, MER €, AOV, CAC, NCAC, retention, CPA break even) are derived from the totals of the period shown. The Quiz AstrumDonna tab is gone; Customers and Email are frozen (disabled, ✕ on hover). The year selector is removed (the Year view compares 2025 and 2026). AOV, CAC and retention are now consistent with sales, orders and customers (the previous hardcoded values were not).
- **Sprint landing**: the dashboard is the third point of "Dopo lo sprint" / "After the sprint" (`calendar.after.dashboard`, with the demo link); the standalone link under the results charts is removed.

### Changelog v1.7.7 (17 Oct 2026)

- **Cumini case study chart**: sales and orders index since 2023 (same series and KPIs as the Sprint landing chart, `cuminiMonthly` in `data/zero-loss/seo-charts.ts`), as PNG `public/images/use-case-cumini/cumini-sales-{it,en}.png` generated by `scripts/generate-cumini-sales-chart.mjs`, placed after the 12-month comparison list with a short caption. Re-run the script when `cuminiMonthly` is updated.

### Changelog v1.7.6 (17 Oct 2026)

- **No absolute traffic volumes online**: the Nazzi Search Console series (landing chart, case study chart PNG, `data/use-cases/nazzi-gsc-daily.json` shipped to the browser) is an index, 100 = daily average of the 28 days before go-live, on one axis; KPIs are +41% clicks and 2.2x impressions (28 days after vs before), 2.7x clicks vs 2025 and +21% average position (9.0 → 7.1, no longer published). Case study text, landing results line and `llms.txt` aligned. Cumini was already indexed; DDglobal shows no axis values. Rule added to AGENT.md and `docs/dati-verificati.md`, which keeps the raw totals and the index baseline.

### Changelog v1.7.5 (17 Oct 2026)

- **Sprint hero note, final form**: the proof strip of v1.7.4 is gone. The note "Lo possiamo dimostrare 😉" / "We can prove it 😉" (serif italic, green, inline SVG arrow pointing back at the word) is glued to the last word of the H1 claim ("vendite." / "sales.") with `whitespace-nowrap`, so it sits right after it at every width and wraps together with it. No positioned elements, no SVG assets; sizes in em of the headline. `ZlHero` splits the H1 at the first sentence end (`splitHeadline`); copy keys `proofStats` / `proofCta` removed.

### Changelog v1.7.4 (17 Oct 2026)

- **Sprint hero proof strip**: the hand-drawn arrow and scribble under the H1 (two positioned SVGs that broke at some widths) are replaced by a plain flex card linking to `#prove`: green dot + "Lo possiamo dimostrare" / "We can prove it", two verified stat chips (+105% Nazzi, +67,7% Cumini) and "Vedi i dati" / "See the data". One line on desktop, stacked card on phones. Copy keys `hero.proofStats` and `hero.proofCta` in `content/zero-loss-migration.*.ts`.

### Changelog v1.7.3 (17 Oct 2026)

- **Sprint landing**: the two result charts sit side by side from 810px (`ZlSeoCharts` `sideBySide`, used by the landing only; the migration page keeps them stacked in its narrower container), Cumini first, Nazzi second. Order comes from `proof.charts.items` in the copy files, so the migration page also shows Cumini first. Mobile behavior unchanged (swipe rail).
- **Brand name**: "Integratori Nazzi DTC" becomes "Integratori DTC Nazzi" in Italian and "Supplement DTC Nazzi" in English everywhere (copy, alts, carousel, ambassador, articles, `llms.txt`, docs); the cover and Search Console chart PNGs are regenerated (the shared cover says "Nazzi DTC, case study"). URL slugs are unchanged.

### Changelog v1.7.2 (17 Oct 2026)

- **DDglobal case study**: the Google position is shown as a percentage (+16%, derived from the verified 9.4 → 7.9) and impressions as 2.7x the same period of 2025, in the copy (IT+EN), the sources, the regenerated GA4 chart PNGs (`node scripts/generate-ddglobal-ga4-chart.mjs`), `llms.txt` and `docs/dati-verificati.md`. The detailed positions are no longer published.

### Changelog v1.7.1 (16 Oct 2026)

- **Fix broken images** (introduced in v1.6.0): the CTA orbit above the footer (24 avatars on every page that ends with the CTA) loaded 18 images from `framerusercontent.com`, and v1.6.0 had removed that host from `images.remotePatterns` and deleted the matching local copies as "unused" (the code referenced the remote URL, not the local path). The 16 deleted files are restored under `public/images/originals` and `CTA.tsx` now points to the local files, so the site has no remote image host. A crawl of the 48 public pages checking every image asset is now part of the release check (see AGENT.md).

### Changelog v1.7.0 (16 Oct 2026)

- **Lighthouse pass** (mobile, production, 16 Oct): home IT 76 / EN 77, Sprint landing 81, migration page 78 on performance, 96-97 accessibility, 100 best practices and SEO. Fixes: the route templates (`app/(en)/template.tsx`, `app/it/template.tsx`) are gone, so the page is in the first paint instead of hidden at `opacity: 0` until hydration; the hero chart (LCP image on the EN home) loads with `priority`; `np-green-trust` is `rgb(31,122,83)` and `np-grey` is `#6b6b6b` so 12-13px labels pass the 4.5:1 contrast ratio on `#f0f0f0`; light-background muted text uses `noprob-grey`; the Sprint chart legends use darker text variants of the brand colors.
- **Alt text**: the results carousel names every brand (Madotto and Sfogliate&Sfogliatelle added) and describes the store screenshots; logos no longer say "Client logo".

### Changelog v1.6.0 (16 Oct 2026)

- **Repository cleanup**: removed the unused Sanity stack (`sanity`, `next-sanity`, `@sanity/*`, `@portabletext/sanity-bridge`, config files and env vars), `styled-components`, `next-sitemap`, `geist`, `@fontsource/*`, `react-intersection-observer`, `@vercel/analytics` and `@vercel/speed-insights` (never mounted), the stale `package-lock.json` (Vercel builds with pnpm), the duplicate `components/tracking/{MetaPixel,GoogleAnalytics}.tsx`, `components/ui/Button.tsx`, the client logo wall assets, scaffold SVGs, `public/icons` and 45 unused Framer originals.
- **Tests and CI**: Vitest with unit tests on the Sprint tier logic, the locale route map and the form schemas (`pnpm test`); GitHub Actions runs lint, typecheck, em-dash check, tests and build on every push and pull request.
- **One version**: `package.json#version` is the source of truth, `siteConfig.version` reads it; `packageManager` pinned to pnpm.
- **Docs split**: AGENT.md keeps only the rules and runbooks; architecture moved to `docs/ARCHITECTURE.md`, history to this file; README rewritten.

### Changelog v1.5.0 (16 Oct 2026)

- **Root `app/template.tsx` moved to `app/(en)/template.tsx`**: at the root it wrapped the route-group root layouts, putting `<html>` inside a `<div>` (invalid HTML, and the real reason every in-layout not-found went blank after hydration). Each root layout now has its own template (`(en)`, `it`); the Sprint and funnel groups have none.
- **Preloader moved into the two homepages** (`app/(en)/page.tsx`, `app/it/page.tsx`), no longer in `BaseLayout`; `Navbar` and `StickyContact` take the `locale` from the layout. Reason: on a not-found render the server-side pathname is not the requested URL, and anything deriving text from `usePathname()` in the layout caused a hydration mismatch that unmounted the 404 page.
- **Custom 404** in both locales: `app/global-not-found.tsx` (`experimental.globalNotFound`, own document, locale picked on the client from the URL by `NotFoundLocale`) for unmatched URLs, plus `app/(en)/not-found.tsx` and `app/it/not-found.tsx` for explicit `notFound()` calls (blog, case studies). Shared UI `NotFoundSection`, copy `notFound` in the dictionary. A catch-all page calling `notFound()` was tried first and went blank after hydration with the multiple root layouts.
- **Organization JSON-LD** also in the IT layout.
- **Security**: user input escaped in every admin email (`/api/contact`, `/api/ai-accelerator-lead`, classic branch of `/api/migrazione-lead`, welcome email) and subjects stripped of line breaks; `/api/meta-capi` accepts only same-origin requests (Origin/Referer host must match the request host), a fixed list of event names, and is rate-limited per IP.
- **Sitemap**: `lastmod` comes from `CONTENT_LAST_MODIFIED` in `lib/sitemap/routes.ts` (bump it when page copy changes) instead of the build time; the Sprint landing is always listed.
- Home CTA orbit renders integer offsets with an explicit sign (no hydration mismatch). `/trustpilot` and `/it/trustpilot` 308 to the Trustpilot profile (page removed).

### Changelog v1.4.0 (16 Oct 2026)

- **Sprint confirmation flow**: dedicated thank-you pages in both locales (`ZeroLossThankYouPage`) and a confirmation email to the lead with the estimated tier (`buildSprintWelcomeEmail`). The generic `/thank-you` and `/it/grazie` stay for the other forms.
- **Copy coherence**: "nei mesi di supporto" instead of "due mesi" (support is 90 days) on the Sprint landing and migration page; home FAQ aligned with the service pages (who we work with, guarantees per product, photography coordinated with partners); nav and footer labels "Data-Driven Team" / "Use Cases"; `llms.txt` target, sectors and model aligned with the pages; Sviluppo tier tags logical.
- **Unsourced claims removed or softened**: Cumini ("primo mese a sei cifre", "migliori di sempre", "record assoluto", "decine di migliaia di euro", "prodotto da 400€"), articles ("Stape score" is the tracking audit score, "competitor ogni 12-18 mesi"). Client facts and founder statements that stay are now listed in `docs/dati-verificati.md`, together with a public price list.
- Articles carry `dateModifiedIso` (BlogPosting `dateModified`); legal pages dated 16 Oct 2026.

### Changelog v1.3.0 (15 Oct 2026)

- **Ambassador on the Sprint**: playbook rewritten on the Shopify Launch Sprint (see §17), linked from the footer in both locales, still noindex. Pricing section shows the 3 revenue tiers with the ambassador commission per tier.
- **Demo dashboard anonymized**: `components/dashboard/DemoDashboard.tsx` no longer names a client or a real domain; every amount and count is rescaled and the footnote states the data is invented. Never put real client figures on this page.
- **Preloader only on the homepages**: `components/ui/Preloader.tsx` renders only on `/` and `/it`, skips with `prefers-reduced-motion` and has a 2.2 s hard timeout so the page can never stay covered.
- **Blog**: Sprint conclusions say 14 days (was "10 giorni"), the CRO conclusion addresses stores not yet on Shopify, em dashes removed from IT and EN; `scripts/check-em-dash.mjs` now scans all public copy.
- AGENT.md: stale slugs (`/ecommerce-rebuild`, `/it/rifacimento-ecommerce`) and the §14 pattern updated.

### Changelog v1.2.0 (13 Oct 2026)

- **Dashboard Demo Giorno 1**: `/it/demo-dashboard` + `/demo-dashboard` (EN), noindex, dati inventati stile Nazzi. Link da `ZlProof` e dalla schermata successo del form Sprint. `ZL_DEMO_DASHBOARD_URL` settato in `content/zero-loss-migration.shared.ts`.
- **Form Sprint → thank-you redirect**: dopo submit del form ZeroLoss/Sprint, `router.push` rimanda a `/it/grazie` (IT) o `/thank-you` (EN) che ha già TidyCal embed (`components/thank-you/TidyCalEmbed.tsx`).
- **Warning soft <300k**: il band `under300k` non blocca più il form; mostra un amber warning box ma lascia proseguire. La dichiarazione di ineleggibilità è rimossa dall'API handler; il tier stimato è Tier 1.
- **SEO internal linking**: aggiunti link allo Sprint nelle conclusioni di tutti gli articoli del blog (CRO IT/EN, Cos'è Shopify IT/EN, Strategia eCommerce IT/EN). Regola link building codificata in §14.
- **FAQ Dashboard**: aggiunta FAQ "Cos'è la dashboard che ricevo il Giorno 1?" in IT e EN (`content/zero-loss-migration.it.ts` / `.en.ts`).

## Launch status history


- Live on `https://noprob.agency`, 36 URLs in `/sitemap.xml` (IT + EN), `robots.txt` and `llms.txt` served.
- Audit script (pre-launch): crawl of the sitemap checking status, title, description, canonical, hreflang, H1, OG image, JSON-LD and every internal link. Result: 0 issues.
- Case studies and blog posts have short Google titles/descriptions via optional `seoTitle`/`seoDescription` fields (`data/use-cases`, `data/articles`), the H1 keeps the long title.
- Verified data: every public number is in `docs/dati-verificati.md`.
- Open (owner): Madotto and Sfogliate metrics once their results are visible.

## AI Accelerator copy versions

### AI Accelerator v2 (B2B repositioning)

- Copy v2 in `lib/i18n/aiAccelerator.ts`: B2B one-to-one positioning ("aziende ed eCommerce già avviati"), IT rules: no "business", "call" -> "videochiamate" (except "pre-call"), "noi" voice; "Chi ti segue" in third person (the MRR claim placeholder was left out pending Antonio's confirmation).
- Section order v2: hero (2-line H1 + lead line), problema, soluzione, per chi è, come si accede, timeline (+ "L'obiettivo del mese" electric box), chi ti segue, case study, **form standalone** (`AiFormSection`), cosa ricevi, incluso, confronto, e dopo, prezzo (tiers only, no embedded form), testimonianze, FAQ (12), CTA finale (`AiFinalCta`).
- Prices v2: tiers €750 / €1.100 (current) / €2.500 / €4.000; card €1.100 una tantum, €550 + €550; JSON-LD Offer 1100; sticky bar and form subtitle carry the price.
- Success state has no TidyCal link (pre-call link is sent manually by email after review); admin email starts with a fit-summary line (tipo attività · ruolo · uso AI · azienda). Navbar "Prenota una call" points to #candidatura on the AI pages.

### AI Accelerator v3 (revenue qualification + fiscal data)

- Threshold copy "almeno €30.000 di fatturato al mese" / "at least €30,000 in monthly revenue" (never "30k") in hero note, "Non fa per te", "Come si accede", form subtitle + helper, pricing card, FAQ #1 (+ FAQPage JSON-LD), final CTA.
- Form step 1 opens with the monthly-revenue question; picking the first option ("Meno di €30.000") shows the under-threshold block (no API call, no Lead, custom event `ai_form_disqualified`), with "Ho sbagliato risposta" resetting only that answer.
- Step 3 asks `legalName` + `vatNumber`: IT normalizes to `IT` + 11 digits (`normalizeItalianVat` in `lib/schemas/aiAccelerator.ts`), EN accepts min 5 alphanumerics. Payload keeps `company` = `legalName`. Admin email summary line starts with monthly revenue and shows the VAT with a registroimprese.it link for IT numbers.
- All landing CTAs (header on this page, sticky, pricing card, final) read "Candida la tua azienda" / "Apply with your company".

### AI Accelerator v3.1 (section order)

- Standalone form section removed (`AiFormSection` deleted). The black pricing section now sits right after the case study and embeds the multi-step form (`#candidatura`) in an electric `.ai-form-card` inside the offer card; testimonials stay under it. Then "E dopo?", cosa ricevi, incluso, confronto, FAQ, CTA finale.

### AI Accelerator v4 (compressed copy)

- Copy cut by ~38% (IT 2,790 -> 1,725 words) keeping the same message; hero has one supporting paragraph (`leadLine`), the duplicated subtitle is gone and the H1 carries two outcomes (time, sales).
- Solution H2: "Un partner AI, non un guru" / "An AI partner, not a guru". FAQ reduced to 9 per locale.
- Qualification is qualitative everywhere ("già avviati, con fatturato consolidato"), no revenue figure. The form no longer asks monthly revenue and has no under-threshold block: the qualification sits in red under "Che tipo di attività è?" (`qBusiness.notice`). `monthlyRevenue` removed from schema, payload and admin email.

### AI Accelerator v5 (booking flow)

- Step 2 open question is now the goal/context ("Cosa vorresti ottenere integrando l'AI…" + helper); payload key stays `mainPain`, admin email labels it "Obiettivo / contesto".
- Step 3: VAT removed; `phone` optional (≥6 digits if filled), `website` required (bare domains accepted). Admin email shows site + tel links under the summary line.
- After a successful submit the form fires Lead (Pixel+GA4+CAPI) and redirects client-side to the dedicated noindex booking page: `/it/ai-accelerator/grazie` · `/ai-accelerator/thank-you` (`ROUTE_PATHS.aiThankYou`, `AiThankYou` component). It embeds TidyCal `noprobagency/ai-call` (`AI_TIDYCAL_PATH`), fires custom `AiAcceleratorApplication` (Pixel) / `ai_accelerator_thank_you` (GA4), has no WhatsApp and hides the floating contact pill. The generic `/it/grazie` / `/thank-you` pages are unchanged for the other forms.
- SEO titles shortened to fit 60 chars (superseded by v6).

### AI Accelerator v6 (eCommerce + opportunities, 13 Oct 2026)

- eCommerce only; positioning on finding growth opportunities and joining the project as a partner, for brands that want to grow but do not know where to start. No "collo di bottiglia / bottleneck" anywhere.
- H1 restored: "Smetti di rincorrere tool. In 30 giorni portiamo l'AI dove il tuo eCommerce può risparmiare tempo e vendere di più." Home card: "Vuoi far crescere il tuo eCommerce ma non sai da dove partire?", CTA "Trova le tue opportunità".
- Form `qBusiness` options are eCommerce types (solo online, online + negozio, online + B2B, marketplace). FAQ "funziona senza eCommerce?" answers no.
- SEO: "AI Accelerator per eCommerce: cresci con l'AI" / "AI Accelerator for eCommerce: Growth with AI"; OG images regenerated with the new H1.

---

## Early build history (Framer replica, March to April 2026)

## Session Checklist

- [x] Bootstrap the Next.js project
- [x] Install core dependencies
- [x] Install dev dependencies
- [x] Initialize Sanity Studio scaffold
- [x] Align base config files
- [x] Build shared UI primitives
- [x] Build layout shell
- [x] Implement homepage sections
- [x] Wire SEO helpers and metadata
- [x] Wire tracking foundations
- [x] Add sitemap and robots
- [x] Add `.env.example`
- [x] Run `pnpm tsc --noEmit`
- [x] Run `pnpm build`
- [x] Remap the design system to the light theme
- [x] Switch the homepage to local assets instead of Framer-hosted dependencies
- [x] Rebuild the hero, pricing, proof sections, and footer around the live light-theme structure
- [x] Replace the homepage tokens with the exact Framer-extracted light design system
- [x] Rebuild navbar and hero from the Framer layout and asset mapping
- [x] Add results carousel, revised problem/solution sections, and case study card
- [x] Rebuild black pricing section with embedded testimonials
- [x] Rebuild logo wall, FAQ card, final orbit CTA, and black footer
- [x] Run a screenshot-based fidelity pass on hero and results carousel details
- [x] Import the original hero chart SVG as a local asset and wire it into the hero card
- [x] Remap the above-the-fold desktop and mobile variants directly from the Framer export
- [x] Remove the temporary static-export / legacy Framer renderer from the Next app
- [x] Restore homepage and supporting routes to pure React/Tailwind components only
- [x] Remove Framer CDN dependencies and serve local assets/fonts only
- [x] Add `lib/design-tokens.ts` as a centralized design-source file
- [x] Rebuild the navbar with semantic HTML, text logo, and responsive drawer behavior
- [x] Add the desktop `Services` dropdown and expand service links in the mobile drawer
- [x] Reduce navbar menu typography to `16px / 400` on both desktop and mobile
- [x] Stabilize the desktop `Services` dropdown hover so it does not close while moving into the panel
- [x] Refine hero CTA sizing, replace the broken Trustpilot icon with an inline star, and normalize partner logo sizing/alignment
- [x] Standardize CTA styling site-wide around a shared black/white responsive pattern
- [x] Increase hero partner logo scale on desktop for better readability

## Decisions

- A local `pnpm` shim was added because `pnpm` was not installed in PATH on this machine. It forwards to `corepack pnpm`.
- The initial `create-next-app@latest` scaffold produced a Next 16 + Tailwind 4 template. The project is being realigned to Next 15 and Tailwind 3 to match the requested config shape.
- The project is now pinned to Next.js `15.5.14`, which is the current maintained Next 15 backport line published on the npm registry.
- Live copy and structure are being taken from the published `https://noprob.agency` homepage and not from invented placeholder content.
- The exact “PARTE 2” source for this file was not included in the prompt, so this document is a working equivalent synthesized from the task brief.
- The homepage now uses locally downloaded assets from `public/images`, including renamed hero partner logos for Shopify, WooCommerce, Google Partner, Meta Business Partner, and Klaviyo Partners.
- The earlier dark-theme draft was intentionally replaced with a light system based on the live site’s warm off-white backgrounds and dark text.
- Footer versioning is now sourced from `siteConfig.version` in `lib/site.ts`; future edits must bump that value before shipping.
- GA4 and Meta are wired behind GDPR consent via `vanilla-cookieconsent`; IDs remain environment-driven through `.env.example`.
- The current homepage refactor is aligned to Framer-export tokens and structure: `#f0f0f0` page background, black pricing/footer blocks, Inter-led typography, and Source Serif 4 italic emphasis.
- The homepage footer is not rendered in `app/layout.tsx`; it remains part of the homepage composition to match the live landing structure.
- The latest polish pass focuses on screenshot fidelity: hero headline breaks, integrated chart/quote card, partner logo scale, and results-carousel badge placement.
- The hero chart now uses the imported original SVG asset `public/images/originals/hero-profit-chart.svg` instead of a hand-drawn approximation.
- The above-the-fold now follows the pasted Framer DOM more literally, including the mobile `Menu` pill, centered mobile hero copy, and the graphic card rendered below the partner logos on phone.
- The temporary static-export fallback has now been removed; the app is back to pure React/Tailwind rendering with local assets only.
- Framer-hosted runtime dependencies are no longer used in the app code or image configuration.
- Local `@font-face` declarations are used from `public/fonts` to avoid shipping Google Fonts or Framer-hosted font dependencies.
- `lib/design-tokens.ts` is now the canonical token reference for palette, type scale, spacing, radius, and reusable component values; new UI work should pull from it instead of hardcoding raw values first.
- The navbar now uses semantic HTML, a text-based `noprob®` logo, responsive desktop/mobile visibility helpers, ESC-to-close mobile behavior, and no HTTP logo asset dependency.
- The navbar logo size has been nudged up to `1.625rem`, and the desktop `Services` item now opens a token-driven hover/click dropdown with direct links to the key service pages.
- Menu typography has been softened to `16px / 400` for desktop links, dropdown items, and mobile drawer links to better match the latest visual direction.
- The `Services` dropdown now keeps a small hover buffer and delayed close behavior so the panel remains stable while moving the cursor from the trigger into the menu.
- The hero CTA pair now uses the larger `14px` radius / `14x28` padding treatment, the Trustpilot badge no longer depends on the broken external SVG icon, and the partner logo row is normalized to a constrained `480px` grid with fixed visual heights.
- CTA buttons now share a unified responsive system: black/white variants, `10px` radius, `16px / 400` desktop typography, and proportionally reduced mobile padding/text sizing defined once in the global button utilities.
- The hero partner logos now step up in size on desktop breakpoints only, so the brand marks read more clearly without crowding the mobile layout.

## Notes

- The Sanity CLI syntax has changed from the one in the brief, so a local Sanity scaffold was created manually with `sanity.config.ts`, `sanity.cli.ts`, and an empty schema entrypoint to keep the codebase ready without blocking the homepage sprint.
- Visual reference for this redesign was taken from the live `https://noprob.agency` homepage plus the Framer-extracted CSS/HTML values provided in the brief.
- The temporary zip-export mounting phase has been fully rolled back in favor of a local pure-component build, so future work should extend the React sections/routes directly rather than reintroducing static Framer exports.

---
