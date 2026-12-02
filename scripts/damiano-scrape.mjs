#!/usr/bin/env node
// Damiano: sources decision-maker emails at Italian stores NOT on Shopify, for the
// cold channels. No AI in the loop: one treg call per step, every answer cached in
// the state file, so a rerun never pays twice.
//
// Flow, in batches until --target leads: Hunter discover pages (free) -> homepage
// platform check with the same detector Ada and Dante use (free; error pages never
// count) -> every Shopify store goes to a separate list with free people searches,
// no paid calls -> other stores: people search by domain plus by role (free),
// consumer-industry filter, best decision maker by title, email find + verify (paid,
// ~$0.007 each). Only verdict "valid" becomes a contact. A lead keeps its best contact
// and, when one exists, a second verified one. Lead data stays local (docs/cold/ is gitignored).
//
// --market intl is Ada's mode: US, UK and AU stores, a decision maker with a LinkedIn
// URL, no paid email find (add --email to pay for one), the person's country must match
// the market, 5-999 employees, and every store already in a Gojiberry list is skipped.
//
// --market us (D-99, 15 Nov 2026): US stores NOT on Shopify for Ada, the same chain as
// Italy (platform checked live, real cart, decision maker, paid verified email), from
// structured Hunter filters (US, 1-200 people, consumer industries, store technology,
// WooCommerce first). Contacts must be in the US with a company mailbox. Every lead gets
// a speed figure for the email hook only with --speed (off since 25/11, us2 needs none): Google PageSpeed mobile when PAGESPEED_API_KEY is set
// (env or ~/Library/Application Support/noprob-agenti/pagespeed.env), else the DataForSEO
// page audit (HTML weight, fetch time, on-page score, $0.00015). Writes docs/cold/damiano/us.
//
// Usage: node scripts/damiano-scrape.mjs --target 500 [--budget 7] [--out docs/cold/damiano] [--crm <crm checkout>]
//        node scripts/damiano-scrape.mjs --market intl --target 200   (writes docs/cold/damiano/intl)
//        node scripts/damiano-scrape.mjs --add 50 --spend 0.65        (daily cloud run, crm-noprobagency)
//        With --add the run first counts the stock (lib/cold/supply-gate.mjs) and may pause at zero spend.
//
// leads.json holds only ready leads that no channel has yet: store check passed, company
// mailbox, in Italy. Each Italian row says its channel (hello with a LinkedIn URL, else
// diretto); Dante's review imports from it when a mailbox runs low.

import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { normaliseUrl, phpStatus, siteMatchesCompany } from '../lib/cold/detect-platform.mjs'
import { fetchPlatform, pool } from '../lib/cold/fetch-platform.mjs'
import { listContacts } from '../lib/cold/gojiberry.mjs'
import { peopleRows } from '../lib/cold/people-rows.mjs'
import { reviewYield, SUPPLY, supplyGate } from '../lib/cold/supply-gate.mjs'
import { b2cCheck } from '../lib/cold/store-check.mjs'

const run = promisify(execFile)
const args = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? fallback : args[i + 1]
}
// --add and --spend are relative to the saved state (the daily cloud run): N more ready
// leads, USD more spend. --target and --budget are totals.
let TARGET = Number(opt('target', 50))
let BUDGET_MICRO = Number(opt('budget', 5)) * 1e6
// --export rewrites the lists from the saved state, with no calls at all.
const EXPORT_ONLY = args.includes('--export')
const US = opt('market', 'it') === 'us'
// US shares Ada's intl machinery (market codes, her Gojiberry lists, her import fields).
const INTL = opt('market', 'it') === 'intl' || US
// In intl mode the email is optional: Ada is LinkedIn-first and Gojiberry finds it later.
const PAY_EMAIL = !INTL || US || args.includes('--email')
// US speed figure (PageSpeed) only with --speed: copy us2 (D-107, from 30/11) uses no site
// figure, and the shared Google key gave Dante 429s during his sends (Claudio, 25/11).
const SPEED = US && args.includes('--speed')
const OUT = opt('out', US ? 'docs/cold/damiano/us' : INTL ? 'docs/cold/damiano/intl' : 'docs/cold/damiano')
const STATE_FILE = join(OUT, 'state.json')
const PEOPLE_VERSION = 2 // bump to redo the free people searches on cached companies

// Natural-language Hunter queries: the first batch is the original test, then every
// vertical by size band. Hunter turns each into filters; pages of 100, free.
const FIRST = [
  'Fashion and apparel brands headquartered in Italy with an online store, 11-200 employees',
  'Footwear and leather goods brands headquartered in Italy selling online, 11-200 employees',
  'Cosmetics, beauty and skincare brands headquartered in Italy with an ecommerce, 11-200 employees',
  'Food, wine and gourmet ecommerce companies headquartered in Italy, 11-200 employees',
  'Home decor, furniture and design brands headquartered in Italy selling online, 11-200 employees',
  'Jewelry, watches and accessories brands headquartered in Italy with an online shop, 11-200 employees',
  'Sports, outdoor and cycling brands headquartered in Italy with an ecommerce, 11-200 employees',
  'Online retail stores headquartered in Italy using Magento, WooCommerce or PrestaShop, 11-200 employees',
]
const VERTICALS = [
  'clothing and fashion brands', 'shoe and footwear brands', 'leather bags and accessories brands',
  'jewelry brands', 'watch and eyewear brands', 'lingerie, swimwear and underwear brands',
  'children clothing and toy brands', 'cosmetics and makeup brands', 'skincare and natural cosmetics brands',
  'perfume and fragrance brands', 'hair care and barber products brands', 'wine producers and online wine shops',
  'olive oil and gourmet food producers', 'coffee roasters and coffee shops online', 'pasta, sweets and chocolate producers',
  'organic food and health food shops', 'supplements and nutrition brands', 'online pharmacies and parapharmacies',
  'home decor and design brands', 'furniture brands', 'lighting brands', 'bed linen, home textiles and bedding brands',
  'kitchenware and tableware brands', 'garden and outdoor furniture brands', 'pet food and pet products brands',
  'sporting goods brands', 'cycling and bike brands', 'outdoor, mountain and ski gear brands',
  'fitness equipment brands', 'stationery, gifts and paper goods brands', 'craft beer and spirits brands',
]
const SIZES = ['2-10', '11-50', '51-200', '201-500']
// Ada's markets: the person's country_code must be one of the codes.
const MARKETS = [
  { market: 'US', name: 'the United States', codes: ['US'] },
  { market: 'UK', name: 'the United Kingdom', codes: ['GB', 'UK'] },
  { market: 'AU', name: 'Australia', codes: ['AU'] },
]
const INTL_VERTICALS = [
  'fashion and apparel brands', 'beauty, cosmetics and skincare brands', 'food and beverage DTC brands',
  'home decor and furniture retailers', 'jewelry and watch brands', 'sports, outdoor and cycling brands',
  'shoe and footwear brands', 'pet products brands', 'supplements and wellness brands', 'wine, beer and spirits brands',
]
// Markets interleaved, so a small target still covers all three.
const INTL_QUERIES = [
  'Online retail stores headquartered in {m} using Magento, WooCommerce, PrestaShop, BigCommerce or Salesforce Commerce Cloud, 11-500 employees',
  ...INTL_VERTICALS.map((v) => `${v} headquartered in {m} selling online with an ecommerce website, 11-500 employees`),
].flatMap((q) => MARKETS.map((m) => ({ q: q.replace('{m}', m.name), market: m.market })))
// After the national queries ran dry (Oct 2026): the same verticals, grouped, by region
// and by city, so Hunter returns companies the national pages never reached.
const REGIONS = [
  'Lombardy', 'Veneto', 'Emilia-Romagna', 'Tuscany', 'Piedmont', 'Lazio', 'Campania', 'Apulia', 'Marche', 'Sicily',
  'Trentino-Alto Adige', 'Friuli-Venezia Giulia', 'Liguria', 'Umbria', 'Abruzzo', 'Sardinia', 'Calabria', 'Basilicata', 'Molise', "Valle d'Aosta",
]
const CITIES = ['Milan', 'Rome', 'Turin', 'Florence', 'Naples', 'Bologna', 'Verona', 'Padua', 'Bergamo', 'Brescia', 'Bari', 'Vicenza', 'Treviso', 'Modena', 'Parma']
// When regions and cities ran dry (7 Nov 2026): the other 92 provincial capitals, biggest
// markets first. Hunter filters by city, so the capital's name works where a province's does not.
const PROVINCES = [
  'Venice', 'Genoa', 'Monza', 'Varese', 'Como', 'Reggio Emilia', 'Ravenna', 'Rimini', 'Prato', 'Lucca', 'Pisa', 'Arezzo', 'Siena', 'Perugia',
  'Ancona', 'Pesaro', 'Macerata', 'Fermo', 'Ascoli Piceno', 'Palermo', 'Catania', 'Messina', 'Salerno', 'Caserta', 'Cagliari', 'Sassari', 'Trieste', 'Udine',
  'Pordenone', 'Trento', 'Bolzano', 'Cuneo', 'Alessandria', 'Novara', 'Asti', 'Biella', 'Vercelli', 'Verbania', 'Aosta', 'Lecco', 'Cremona', 'Mantua',
  'Pavia', 'Lodi', 'Sondrio', 'Belluno', 'Rovigo', 'Gorizia', 'La Spezia', 'Savona', 'Imperia', 'Ferrara', 'Forli', 'Piacenza', 'Livorno', 'Grosseto',
  'Massa', 'Pistoia', 'Terni', 'Latina', 'Frosinone', 'Viterbo', 'Rieti', 'Pescara', 'Chieti', 'Teramo', "L'Aquila", 'Campobasso', 'Isernia', 'Avellino',
  'Benevento', 'Lecce', 'Taranto', 'Brindisi', 'Foggia', 'Barletta', 'Matera', 'Potenza', 'Cosenza', 'Catanzaro', 'Reggio Calabria', 'Crotone', 'Vibo Valentia',
  'Agrigento', 'Caltanissetta', 'Enna', 'Ragusa', 'Syracuse', 'Trapani', 'Nuoro', 'Oristano', 'Carbonia',
]
const REGION_VERTICALS = [
  'fashion, clothing and footwear brands', 'bags, leather goods and accessories brands', 'jewelry, watches and eyewear brands',
  'cosmetics, skincare and perfume brands', 'wine, spirits and craft beer producers', 'gourmet food, coffee, pasta and sweets producers',
  'supplements, organic food and pharmacy shops', 'home decor, furniture, lighting and textiles brands', 'sports, cycling and outdoor brands',
  'toys, kids, pet products and gifts brands',
]
const LOCAL_QUERIES = [
  ...REGIONS.flatMap((r) => REGION_VERTICALS.map((v) => `Italian ${v} headquartered in ${r}, Italy, selling online with an ecommerce website`)),
  ...[...CITIES, ...PROVINCES].flatMap((c) => REGION_VERTICALS.map((v) => `${v} based in ${c}, Italy, with an online store`)),
]
// A-22, Antonio 12 Nov 2026: every query above ran dry, so a mass restart by sector, in his
// order (supplements, perfume, food, clothing), then a wide round on new consumer fronts.
// Hunter turns a query into keywords matched with "any": generic words (ecommerce, online
// store, brands) pull in Italy's biggest companies, already read. So each query is one narrow
// term, in English and in Italian, read to its last page (most have 500-1,500 companies).
// Regions come last, for terms past Hunter's 9,900 limit. Every company keeps the sector and
// the query it came from, so replies can be read by sector.
const SECTORS = [
  { sector: 'integratori', en: ['dietary supplements', 'sports nutrition', 'protein supplements', 'nutraceuticals', 'herbal products', 'herbalist shop', 'parapharmacy', 'online pharmacy', 'vitamins', 'superfood', 'probiotics', 'collagen supplements'], it: ['integratori alimentari', 'erboristeria', 'parafarmacia', 'farmacia online', 'nutrizione sportiva', 'prodotti fitoterapici'] },
  { sector: 'profumeria', en: ['perfumery', 'niche perfume', 'fragrances', 'home fragrance', 'eau de parfum', 'perfume shop', 'scented candles'], it: ['profumeria', 'profumi artistici', 'profumi per ambiente', 'candele profumate'] },
  { sector: 'food', en: ['gourmet food', 'delicatessen', 'typical regional products', 'pastry and chocolate makers', 'coffee roaster', 'winery', 'olive oil producer', 'cheese producer', 'cured meats', 'pasta maker', 'honey producer', 'truffle products', 'craft brewery', 'liqueur and spirits distillery', 'artisan bakery', 'tea shop', 'balsamic vinegar'], it: ['prodotti tipici', 'pasticceria', 'torrefazione', 'cantina vinicola', 'frantoio', 'caseificio', 'salumificio', 'pastificio', 'dolciaria', 'enoteca online', 'gastronomia'] },
  { sector: 'abbigliamento', en: ['menswear', 'womenswear', 'kidswear', 'baby clothing', 'sportswear', 'activewear', 'lingerie', 'underwear', 'swimwear', 'knitwear', 'cashmere', 'denim', 'streetwear', 'bridal wear', 'footwear', 'handbags', 'leather goods', 'fashion accessories', 'hats', 'socks and hosiery', 'ties and scarves', 'clothing boutique'], it: ['abbigliamento uomo', 'abbigliamento donna', 'abbigliamento bambino', 'intimo', 'moda mare', 'maglieria', 'calzature', 'pelletteria', 'borse', 'boutique'] },
]
const WIDE = [
  { sector: 'animali', en: ['pet shop', 'pet food', 'pet accessories'], it: ['negozio animali', 'articoli per animali'] },
  { sector: 'bambini', en: ['baby products', 'nursery products', 'toy shop'], it: ['prima infanzia', 'giocattoli'] },
  { sector: 'bici', en: ['bike shop', 'bicycle manufacturer', 'e-bike', 'cycling apparel'], it: ['biciclette', 'ciclismo'] },
  { sector: 'giardino', en: ['garden center', 'gardening tools', 'plant nursery'], it: ['giardinaggio', 'vivaio'] },
  { sector: 'ottica', en: ['optician', 'eyewear', 'sunglasses', 'contact lenses'], it: ['ottica', 'occhiali'] },
  { sector: 'artigianato', en: ['handmade products', 'artisan crafts', 'ceramics', 'glassware', 'woodworking'], it: ['artigianato', 'ceramiche', 'vetro di Murano'] },
  { sector: 'strumenti musicali', en: ['musical instruments', 'guitar shop', 'piano dealer'], it: ['strumenti musicali'] },
  { sector: 'cartoleria', en: ['stationery', 'paper goods', 'gift shop', 'fountain pens'], it: ['cartoleria', 'articoli da regalo'] },
  { sector: 'cosmetica', en: ['natural cosmetics', 'organic skincare', 'hair care products', 'makeup'], it: ['cosmetici naturali', 'cosmesi bio'] },
  { sector: 'casa', en: ['kitchenware', 'housewares', 'home textiles', 'tableware', 'mattresses'], it: ['casalinghi', 'biancheria per la casa', 'materassi'] },
  { sector: 'hobby', en: ['model making', 'hobby shop', 'craft supplies', 'board games'], it: ['modellismo', 'giochi da tavolo'] },
  { sector: 'gioielli', en: ['handmade jewelry', 'silver jewelry', 'watch shop'], it: ['gioielli artigianali', 'oreficeria'] },
  { sector: 'pesca e caccia', en: ['fishing tackle', 'hunting gear'], it: ['articoli da pesca'] },
  { sector: 'elettronica', en: ['consumer electronics shop', 'phone accessories'], it: ['elettronica di consumo'] },
]
const sectorQueries = (list, places) => list.flatMap(({ sector, en, it }) => places({ en, it }).map((q) => ({ q, sector })))
const national = ({ en, it }) => [...en.map((t) => `${t} companies in Italy`), ...it.map((t) => `${t} in Italia`)]
const regional = ({ en }) => REGIONS.flatMap((r) => en.map((t) => `${t} companies in ${r}, Italy`))
const SECTOR_QUERIES = [...sectorQueries(SECTORS, national), ...sectorQueries(WIDE, national), ...sectorQueries(SECTORS, regional)]
// US (D-99): structured filters, one query per industry and platform, WooCommerce first.
const US_INDUSTRIES = [
  'Retail', 'Retail Apparel and Fashion', 'Online and Mail Order Retail', 'Personal Care Product Manufacturing',
  'Food and Beverage Manufacturing', 'Sporting Goods Manufacturing', 'Apparel Manufacturing',
  'Furniture and Home Furnishings Manufacturing', 'Retail Luxury Goods and Jewelry', 'Cosmetics',
  'Food and Beverage Retail', 'Wellness and Fitness Services',
]
const US_QUERIES = ['woocommerce', 'bigcommerce', 'magento', 'prestashop'].flatMap((tech) =>
  US_INDUSTRIES.map((industry) => ({
    q: { headquarters_location: { include: [{ country: 'US' }] }, headcount: ['1-10', '11-50', '51-200'], industry: { include: [industry] }, technology: { include: [tech] } },
    market: 'US',
    sector: `${tech} · ${industry}`,
  })),
)
const QUERIES = US
  ? US_QUERIES
  : INTL
  ? INTL_QUERIES
  : [
      ...SECTOR_QUERIES,
      ...[
        ...FIRST,
        ...SIZES.flatMap((s) => VERTICALS.map((v) => `Italian ${v} headquartered in Italy selling online with an ecommerce website, ${s} employees`)),
        ...LOCAL_QUERIES,
      ].map((q) => ({ q })),
    ].map((r) => ({ ...r, market: 'IT' }))
// The sector of a company found before A-22, read from its query, else from its industry.
const SECTOR_OF = [
  [/supplement|nutrition|nutraceut|parapharm|pharmac|herbal|health food|organic food|integrator|erborist/i, 'integratori'],
  [/cosmetic|skincare|makeup|hair care|barber|beauty|personal care/i, 'cosmetica'],
  [/perfum|fragranc|profum/i, 'profumeria'],
  [/craft beer/i, 'food'],
  [/wine|winer|food|coffee|pasta|sweets|chocolate|olive|gourmet|spirits|beer|beverage|dairy|bakery|confection|farming|vino|olio|caff|dolci/i, 'food'],
  [/garden|giardin/i, 'giardino'],
  [/fashion|cloth|apparel|footwear|shoe|lingerie|swimwear|underwear|leather|bags|knitwear|textile|abbigliam|moda|intimo/i, 'abbigliamento'],
  [/jewel|watch/i, 'gioielli'],
  [/eyewear|optic|ottic/i, 'ottica'],
  [/child|kids|toy|baby|bambin/i, 'bambini'],
  [/\bpet\b|animal/i, 'animali'],
  [/sport|outdoor|fitness|ski/i, 'sport'],
  [/cycling|bike|bicycle/i, 'bici'],
  [/home|furniture|lighting|bedding|kitchen|tableware|furnish|arred/i, 'casa'],
  [/musical/i, 'strumenti musicali'],
  [/stationery|paper|gift|cartoler/i, 'cartoleria'],
  [/craft|artisan|artigian|handmade/i, 'artigianato'],
]
const sectorOf = (c) => {
  if (c.sector) return c.sector
  for (const text of [c.query, c.industry]) for (const [re, s] of SECTOR_OF) if (re.test(text || '')) return s
  return 'generico'
}
const PAGES = 10
// Hunter answers up to offset 9,900. Italy reads every query's first 10 pages, then goes back
// for the pages past the 10th (9 Nov 2026), where about a quarter of the companies are new.
const DEEP_PAGES = 100

const STORE_PLATFORMS = new Set(['magento', 'woocommerce', 'prestashop', 'shopware', 'salesforce-commerce-cloud', 'bigcommerce'])

// Title ranking: lower is better; null means not a decision maker for a migration.
const RANKS = [
  [/\b(ceo|founder|co-?founder|fondat|titolare|owner|propriet|amministratore|managing director|general manager|direttore generale|president)|(?<![-\w])socio(?![-\w])/i, 1],
  [/(e-?commerce|digital|online).*(manager|director|head|responsabile|lead|direttore)|(head|responsabile|direttore|director).*(e-?commerce|digital|online)|chief digital|\bcdo\b/i, 2],
  [/\bcmo\b|marketing.*(director|manager|head|responsabile|direttore)|(head|responsabile|direttore).*marketing|\bcoo\b|chief operating/i, 3],
  [/e-?commerce|digital/i, 4],
]
// Ada's list (2 Nov): the top of the company and the head of e-commerce, nobody else. No
// general manager, COO, marketing, digital or vice president, no "President of Sales".
const INTL_RANKS = [
  [/\b(ceo|chief executive|founder|owner|managing director)\b|(?<!vice[ -])\bpresident\b(?!.*\bof\b)/i, 1],
  [/(head|director) of e-?commerce|e-?commerce director/i, 2],
]
const ROLE_LABEL = INTL
  ? { 1: 'founder/CEO/owner', 2: 'ecommerce' }
  : { 1: 'titolare/CEO', 2: 'e-commerce/digital', 3: 'marketing/ops', 4: 'altro e-commerce' }
// Role searches run on top of the plain domain search, which lists only 25 people.
const ROLE_SEARCHES = INTL
  ? ['founder', 'CEO', 'owner', 'managing director', 'president', 'ecommerce']
  : ['founder', 'CEO', 'owner', 'amministratore', 'general manager', 'e-commerce manager']
// Consumer brands only: Hunter drifts into agencies, SaaS and B2B manufacturers whose
// WordPress has a WooCommerce plugin. The industry comes free with the people search.
// A-22 (12 Nov 2026) adds the industries of the new sectors: supplement makers are often
// filed as pharmaceutical manufacturing, wine and oil producers as farming. The store check
// still drops any site without a real cart.
const FIT_INDUSTRY = /retail|apparel|fashion|luxury|jewel|cosmetic|personal care|beauty|food|beverage|wine|winer|spirits|wellness|sporting goods|sports equipment|furniture|home furnish|consumer|footwear|toy|pet |e-?commerce|internet marketplace|textile|eyewear|leather|pharmac|nutrition|fragrance|perfum|musical instrument|arts.{1,5}crafts|stationery|garden|bicycle|optical|farming|dairy|bakery|confection|coffee/i
// Stores already worked before the industries above were added get one more look.
const FIT_VERSION = 2
// B2B industries that pass the words above (Ada's and the Fable review's discards).
// US review (16 Nov 2026): associations, brokers and services (fuel, transport, insurance) are no store.
const B2B_INDUSTRY = /office equipment|office furniture|wholesale|food production|civic|social organi|non-?profit|membership|insurance|broker|transportation|truck|freight|logistic|oil and gas|fuel|utilities|real estate|financial services/i
const NOT_STORE_NAME = /\b(association|assn|society|council|chamber|federation|brokers?|brokerage|insurance|propane|fuel|oil co|trucking|freight|logistics|transport)\b/i
// Employee bands come as "20 - 99" or "< 5"; unknown sizes pass. Intl only, Ada's 5-999.
const sizeFits = (c) => {
  if (!INTL || US || !c.employees) return true
  if (/^</.test(c.employees)) return false
  const low = parseInt(c.employees, 10)
  return Number.isNaN(low) || (low >= 5 && low < 1000)
}
const fits = (c) => FIT_INDUSTRY.test(c.industry || '') && !B2B_INDUSTRY.test(c.industry || '') && !NOT_STORE_NAME.test(`${c.name || ''} ${c.legalName || ''}`) && sizeFits(c)
// "former", "ex-", "retired": someone who left the company (US review, 16 Nov 2026).
const SKIP_TITLE = /intern|stagi|tirocin|assistant|assistente|customer (service|care)|magazzin|warehouse|student|\bformer\b|\bex-|\bretired\b|\bpast\b/i
const rankOf = (title = '') => {
  if (!title || SKIP_TITLE.test(title)) return null
  for (const [re, r] of INTL ? INTL_RANKS : RANKS) if (re.test(title)) return r
  return null
}
// Same rule as Ada and Dante: an error page (bot wall, 429, 5xx) proves nothing about the platform.
const reachable = (c) => c.status >= 200 && c.status < 400

const state = existsSync(STATE_FILE)
  ? JSON.parse(readFileSync(STATE_FILE, 'utf8'))
  : { companies: {}, queries: {}, spentMicro: 0, calls: 0 }
// Review 15 Nov 2026: the state reached 40 MB. A company that is no store (other, WordPress,
// Wix, unreachable...) keeps only what stops it being read again; the file has no indent.
const LIGHT = new Set(['domain', 'name', 'query', 'market', 'sector', 'platform', 'status', 'checkedAt'])
const compact = () => {
  for (const [d, c] of Object.entries(state.companies)) {
    if (!c.platform || c.lead || c.platform === 'shopify' || STORE_PLATFORMS.has(c.platform)) continue
    for (const k of Object.keys(c)) if (!LIGHT.has(k)) delete c[k]
    state.companies[d] = c
  }
}
const save = () => writeFileSync(STATE_FILE, JSON.stringify(state))
if (opt('spend', null) != null) BUDGET_MICRO = state.spentMicro + Number(opt('spend')) * 1e6
// Up to 6 calls run at once and each can cost ~$0.01: stop that much early so the run
// ends under the budget, not just past it.
const IN_FLIGHT_MICRO = 60000
// A run that reaches neither the target nor the budget still ends and writes its lists,
// before the workflow's 150 minute limit cuts it off.
const DEADLINE = Date.now() + Number(opt('minutes', 120)) * 60000
// Review 15 Nov 2026: stop while the treg balance is still over $1, instead of running it dry
// and losing contacts to failed calls. Read once at the start (free); the run's own spend
// counts down from it.
const BALANCE_FLOOR_MICRO = Number(opt('balance-floor', 1)) * 1e6
let balanceStartMicro = Infinity
if (!EXPORT_ONLY) {
  try {
    const { stdout } = await run('treg', ['--json', 'balance'], { timeout: 60000 })
    balanceStartMicro = JSON.parse(stdout).balance_micro ?? Infinity
  } catch (err) {
    console.error(`treg balance not read (${err.message.split('\n')[0]}), budget only`)
  }
}
const RUN_START_MICRO = state.spentMicro
const spentThisRun = () => state.spentMicro - RUN_START_MICRO
const lowBalance = () => balanceStartMicro - spentThisRun() <= BALANCE_FLOOR_MICRO + IN_FLIGHT_MICRO
const over = () => state.spentMicro >= BUDGET_MICRO - IN_FLIGHT_MICRO || Date.now() >= DEADLINE || lowBalance()

// owner: the company a paid call is for, so the spend can be read by sector.
// force: a sub-cent call (the US speed audit) that may use the reserve kept for calls in flight.
async function treg(id, body, headers = {}, owner = null, force = false) {
  if (over() && !(force && state.spentMicro < BUDGET_MICRO && !lowBalance())) throw new Error('budget reached')
  const h = Object.entries(headers).flatMap(([k, v]) => ['--header', `${k}: ${v}`])
  const { stdout } = await run('treg', ['--json', 'call', id, '--method', 'POST', '--data', JSON.stringify(body), ...h], {
    maxBuffer: 20 * 1024 * 1024,
    timeout: 240000,
  })
  const res = JSON.parse(stdout)
  state.spentMicro += res._treg?.charged_micro || 0
  if (owner) owner.spentMicro = (owner.spentMicro || 0) + (res._treg?.charged_micro || 0)
  state.calls += 1
  if (res._treg?.http_status >= 400) throw new Error(`${id} ${res._treg.http_status}`)
  return res.result
}

// Domains already in any channel (CRM, direct cold email, Dante, opt-outs): never touched.
function knownDomains() {
  const out = new Set()
  const files = [
    'cold-email/data/crm/data/leads.json',
    'cold-email/data/crm/v2/data/prospects.json',
    'cold-email/data/leads.json',
    'cold-email/data/dante.json',
    'docs/cold/suppressed.txt',
  ]
  for (const f of files) {
    if (!existsSync(f)) continue
    const text = readFileSync(f, 'utf8').toLowerCase()
    for (const m of text.matchAll(/@([a-z0-9.-]+\.[a-z]{2,})/g)) out.add(m[1].replace(/^www\./, ''))
    for (const m of text.matchAll(/"domain":\s*"([^"]+)"/g)) out.add(m[1].replace(/^www\./, ''))
  }
  return out
}

/** Next unread Hunter page; returns the new domains, or null when every query is exhausted. */
// Hunter's discovery has a rate limit (403 too_many_requests, not billed), and a lookup can
// fail for a moment under load (ConnectError, nothing reached Hunter): wait and retry instead
// of dropping the run.
async function discover(query, offset) {
  for (let attempt = 1; ; attempt++) {
    try {
      // A structured query (US) is Hunter's own filters; a string is natural language.
      return await treg('hunter.x.discover-companies', { ...(typeof query === 'string' ? { query } : query), limit: 100, offset })
    } catch (err) {
      const text = `${err.message} ${err.stdout || ''}`
      // A location Hunter does not support ("This region isn't supported", 400, not billed)
      // counts as an empty page: the query is marked done and the run goes on.
      if (/query_failed/.test(text)) {
        console.error(`hunter refused the query, skipped: ${query}`)
        return { data: [] }
      }
      const transient = /too_many_requests|rate limit| 429|ConnectError/i.test(text)
      if (!transient || attempt >= 8) throw err
      console.error(`hunter unavailable, retry ${attempt} in ${attempt} min`)
      await new Promise((r) => setTimeout(r, attempt * 60000))
    }
  }
}

async function discoverPage() {
  for (const limit of INTL ? [PAGES] : [PAGES, DEEP_PAGES]) {
    for (const { q, market, sector } of QUERIES) {
      for (let page = 0; page < limit; page++) {
        const key = `${typeof q === 'string' ? q : JSON.stringify(q)}#${page * 100}`
        if (state.queries[key] != null) {
          if (state.queries[key] < 100) break
          continue
        }
        const r = await discover(q, page * 100)
        const rows = r?.data || []
        state.queries[key] = rows.length
        const fresh = []
        for (const row of rows) {
          const domain = row.domain?.toLowerCase().replace(/^www\./, '')
          if (domain && !state.companies[domain]) {
            state.companies[domain] = { domain, name: row.organization, query: typeof q === 'string' ? q : sector, market, ...(sector && { sector }) }
            fresh.push(domain)
          }
        }
        save()
        return fresh
      }
    }
  }
  return null
}

async function checkPlatforms(domains) {
  const todo = domains.filter((d) => !state.companies[d].platform || state.companies[d].status === undefined)
  const res = await pool(todo, 16, (d) => fetchPlatform(normaliseUrl(d), { timeout: 12000 }))
  for (const [d, r] of res) Object.assign(state.companies[d], { platform: r.platform, evidence: r.evidence, php: r.php, status: r.status, checkedAt: new Date().toISOString() })
  save()
}

// Store check (free, before any paid call): a WooCommerce plugin is not a shop. The
// homepage, or a usual shop page, must show a cart, and B2B signals must not outweigh it.
// From the 30 Oct batch: it dropped 63 sites with no cart and 10 B2B out of 479.
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/128 Safari/537.36'
const CART = [/add[-_ ]to[-_ ]cart/i, /aggiungi al carrello/i, /\/cart\b/i, /\/carrello/i, /checkout\/cart/i, /woocommerce-cart|wc-block-mini-cart|cart-contents|mini-?cart/i, /blockcart|shopping_cart|shopping-cart/i, /data-product_id|add_to_cart_button|product-add-to-cart/i, /\/checkout\b/i, /\/basket\b/i]
const B2B = [/\bb2b\b/i, /ingrosso/i, /area rivenditor/i, /solo (per )?professionisti/i, /listino (prezzi )?riservato/i, /\bcontract\b/i, /richiedi (un )?preventivo/i, /diventa rivenditore/i, /wholesale/i, /per aziende/i, /trade (account|only)/i]
const SHOP_PATHS = ['shop/', 'negozio/', 'store/', 'it/shop/', 'prodotti/', 'catalogo/', 'products/']
async function html(url) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 12000)
  try {
    const res = await fetch(url, { redirect: 'follow', signal: ctrl.signal, headers: { 'user-agent': UA } })
    return res.status < 400 ? (await res.text()).slice(0, 800_000) : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
// v3 (D-109, 2 Dec 2026): every store passes the B2C check too, so the cached ones are checked again.
const STORE_V = 3
const NOT_COLD_TEXT = /\b(cbd|cannabis|marijuana|thc|delta[- ]?8|kratom|firearms?|handguns?|ammunition|ammo|gun ?shop|armeria|armi da fuoco)\b/i
// Country domains other than .us; .co, .io, .ai, .me, .tv and the like are used as generic ones.
const GENERIC_CC = new Set(['us', 'co', 'io', 'ai', 'me', 'tv', 'ly', 'fm', 'gg', 'so', 'sh', 'to', 'ws'])
const FOREIGN_TLD = (d) => {
  const tld = d.toLowerCase().split('.').pop()
  return tld.length === 2 && !GENERIC_CC.has(tld)
}
const CA_ADDRESS = /\b(Ontario|British Columbia|Alberta|Qu[eé]bec|Manitoba|Saskatchewan|Nova Scotia|New Brunswick|ON|BC|AB|QC|MB|SK|NS|NB)[, ]+[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] ?\d[ABCEGHJ-NPRSTV-Z]\d\b/
const US_ADDRESS = /\b(A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]|Alabama|Arizona|California|Colorado|Florida|Georgia|Illinois|Michigan|New York|Ohio|Pennsylvania|Texas|Virginia|Washington),? \d{5}(-\d{4})?\b/
async function storeCheck(c) {
  if (c.store?.v === STORE_V) return c.store
  const home = await html(`https://${c.domain}/`)
  // Not cached: a site that blocks this run (often GitHub's IPs) is tried again next time.
  if (home === null) return { drop: 'unreachable' }
  let cart = CART.filter((re) => re.test(home)).length
  const b2b = B2B.filter((re) => re.test(home)).length
  let shopPath = null
  for (const p of cart ? [] : SHOP_PATHS) {
    const page = await html(`https://${c.domain}/${p}`)
    if (page && CART.some((re) => re.test(page))) {
      cart = 1
      shopPath = p
      break
    }
  }
  // US review (16 Nov 2026): cannabis, CBD or weapons on the homepage stay out of cold; a US
  // store must be in the US (no foreign country domain, no Canadian address without a US one).
  const notCold = NOT_COLD_TEXT.test(home)
  const foreign = US && (FOREIGN_TLD(c.domain) || (CA_ADDRESS.test(home) && !US_ADDRESS.test(home)))
  let drop = !cart ? 'no-cart' : notCold ? 'not-cold' : foreign ? 'not-us' : b2b >= 2 && cart < 3 ? 'b2b' : null
  // D-109: a B2C store only (add to cart, public price, consumer policy, no B2B-only signals).
  let b2cReason = null
  if (!drop) {
    const b2c = await b2cCheck(c.domain)
    if (!b2c.b2c) {
      // A fetch failure is not cached: the site is tried again next time.
      if (b2c.reason === 'site unreachable') return { drop: 'unreachable' }
      drop = 'not-b2c'
      b2cReason = b2c.reason
    }
  }
  // A franchise brand's site: its "owner" is often the owner of one location (see branchOwner).
  const franchise = /own a franchise|franchis(e|ing) (opportunit|inquir|info)|become a franchisee/i.test(home)
  c.store = { v: STORE_V, cart, b2b, shopPath, drop, b2cReason, franchise, at: new Date().toISOString() }
  save()
  return c.store
}

const clean = (s) => (s && s !== 'N/A' ? s : null)
const mapPerson = (p) => ({
  name: [clean(p.first_name), clean(p.last_name)].filter(Boolean).join(' '),
  first: clean(p.first_name),
  last: clean(p.last_name),
  title: p.title,
  country: clean(p.country_code),
  linkedin: p.employee_linkedin && p.employee_linkedin !== 'N/A' ? p.employee_linkedin : null,
})
const FREE = { 'X-Treg-Route-Prefer': 'quickenrich', 'X-Treg-Route-Waterfall': '0', 'X-Treg-Route-Max-Cost': '0.01' }

/** Free people searches: the domain list, then one search per role. Cached per company. */
async function people(c, { roles = true } = {}) {
  if (c.people && !c.peopleV) c.peopleV = 1 // cached before role searches existed
  if (c.peopleV >= (roles ? PEOPLE_VERSION : 1) && c.people) return c.people
  const byName = new Map((c.people || []).map((p) => [p.name.toLowerCase(), p]))
  const add = (rows) => {
    for (const row of rows || []) {
      const p = mapPerson(row)
      if (p.name && !byName.has(p.name.toLowerCase())) byName.set(p.name.toLowerCase(), p)
    }
  }
  if (!c.peopleV) {
    const r = await treg('treg.people.search', { company_domain: c.domain, limit: 25 }, FREE)
    const rows = peopleRows(r)
    add(rows)
    if (rows[0]) Object.assign(c, { legalName: rows[0].company_name, employees: rows[0].employee_count, revenue: rows[0].revenue, industry: rows[0].industry, city: rows[0].city, country: clean(rows[0].country_code), companyLinkedin: rows[0].company_linked })
    c.peopleV = 1
  }
  if (roles && c.peopleV < PEOPLE_VERSION && (c.industry === undefined || fits(c))) {
    for (const title of ROLE_SEARCHES) {
      const r = await treg('treg.people.search', { company_domain: c.domain, title, limit: 5 }, FREE)
      add(peopleRows(r))
    }
    c.peopleV = PEOPLE_VERSION
  }
  c.people = [...byName.values()]
  // No surname, no email worth paying for.
  for (const p of c.people) p.rank = p.first && p.last && p.last !== 'N/A' ? rankOf(p.title) : null
  save()
  return c.people
}

// Review 15 Nov 2026: tried only once an answer came back. A failed call (no balance, a
// timeout) leaves the person to try again next run instead of burning the contact.
async function findEmail(c, p) {
  const body = { first_name: p.first, last_name: p.last, domain: c.domain, ...(p.linkedin ? { linkedin_url: p.linkedin } : {}) }
  const r = await treg('treg.people.email.find', body, { 'X-Treg-Route-Verify': 'true', 'X-Treg-Route-Max-Cost': '0.05' }, c)
  p.tried = true
  p.email = r?.output?.email || null
  p.verdict = r?._treg?.verification?.verdict || (p.email ? 'unverified' : 'not_found')
  p.emailBy = r?._treg?.served_by || null
  save()
  return p.verdict === 'valid' ? p : null
}

// Speed figure for the email hook (US): Google PageSpeed mobile with Antonio's key, free;
// without it the DataForSEO audit, which measures the HTML only (no rendering, $0.00015).
const SPEED_ENV = join(process.env.HOME || '', 'Library/Application Support/noprob-agenti/pagespeed.env')
const PSI_KEY =
  process.env.PAGESPEED_API_KEY ||
  (existsSync(SPEED_ENV) ? readFileSync(SPEED_ENV, 'utf8').match(/^\s*PAGESPEED_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1] : null) ||
  null
async function speedCheck(c) {
  if (c.speed?.source === 'pagespeed' || (c.speed && !PSI_KEY)) return c.speed
  const url = `https://${c.domain}/`
  if (PSI_KEY) {
    try {
      const q = new URLSearchParams({ url, strategy: 'mobile', category: 'performance', key: PSI_KEY })
      const res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`, { signal: AbortSignal.timeout(90000) })
      const lh = res.ok ? (await res.json()).lighthouseResult : null
      if (lh?.categories?.performance) {
        c.speed = {
          source: 'pagespeed',
          mobileScore: Math.round(lh.categories.performance.score * 100),
          lcpSeconds: +((lh.audits?.['largest-contentful-paint']?.numericValue || 0) / 1000).toFixed(1),
          at: new Date().toISOString().slice(0, 10),
        }
        save()
        return c.speed
      }
    } catch {}
  }
  if (c.speed) return c.speed
  try {
    const r = await treg('dataforseo.web.page.audit', [{ url }], {}, c, true)
    const it = r?.tasks?.[0]?.result?.[0]?.items?.[0]
    if (it?.status_code === 200)
      c.speed = { source: 'dataforseo', htmlKb: Math.round((it.size || 0) / 1024), fetchMs: it.page_timing?.duration_time ?? null, onpageScore: it.onpage_score ?? null, at: new Date().toISOString().slice(0, 10) }
    save()
  } catch (err) {
    console.error(`${c.domain} speed: ${err.message.split('\n')[0]}`)
  }
  return c.speed
}

const contact = (p) => ({ name: p.name, first: p.first, last: p.last, title: p.title, email: p.email || null, linkedin: p.linkedin, country: p.country || null, rank: p.rank })

/** Best verified contact plus a second one: upgrades an older lead when a higher role turns up. */
// US review (16 Nov 2026): the owner of one franchise location is not the brand's decision
// maker ("Co-Owner Pinspiration Jacksonville", "Franchisee", "Store owner").
const branchOwner = (c, title = '') => {
  if (/franchis|area developer|\blocation\b|\bbranch\b|store #/i.test(title)) return true
  if (!c.store?.franchise) return false
  const brand = (c.name || '').trim().toLowerCase()
  const t = title.toLowerCase()
  const at = brand.length >= 4 ? t.indexOf(brand) : -1
  if (at === -1) return false
  const rest = t.slice(at + brand.length).replace(/\b(inc|llc|ltd|co|corp|corporation|company|group|brands?|usa|america|international|the|and|of)\b/g, '')
  return /[a-z]{3,}/.test(rest)
}
async function work(c, { second = true } = {}) {
  const found = await people(c)
  // Marked tried by a call that failed before 15 Nov 2026 (no verdict): try again.
  for (const p of found) if (p.tried && p.verdict === undefined) p.tried = false
  if (!fits(c)) return
  if ((await storeCheck(c)).drop) return
  let ranked = found.filter((p) => p.rank != null && !(US && branchOwner(c, p.title))).sort((a, b) => a.rank - b.rank)
  if (INTL) {
    // Ada needs the profile URL, someone in the store's market, and nobody she already has.
    const codes = MARKETS.find((m) => m.market === c.market)?.codes || []
    ranked = ranked.filter((p) => (US || p.linkedin) && codes.includes(p.country || c.country) && !(p.linkedin && knownProfiles.has(profileKey(p.linkedin))))
    if (!PAY_EMAIL) {
      const [primary, backup] = ranked
      c.lead = primary ? { ...contact(primary), second: backup ? contact(backup) : null, bestRankFound: primary.rank } : null
      return
    }
  }
  const valid = () => ranked.filter((p) => p.verdict === 'valid')
  const bestRank = ranked[0]?.rank
  // Primary: try the best ranks first, up to 3 paid attempts, until one is valid.
  let attempts = 0
  for (const p of ranked) {
    if (valid().some((v) => v.rank <= p.rank) || attempts >= 3) break
    if (p.tried) continue
    attempts++
    await findEmail(c, p)
  }
  // Second contact: one more attempt on the next best role, only if the brand already has a valid one.
  if (second && valid().length === 1) {
    const next = ranked.find((p) => !p.tried && p.rank <= 3)
    if (next) await findEmail(c, next)
  }
  const [primary, backup] = valid()
  c.lead = primary ? { ...contact(primary), second: backup ? contact(backup) : null, bestRankFound: bestRank } : null
}

// Quality score 0-100 for sorting the list: role, contact depth, size, platform age.
function score(c) {
  const l = c.lead
  let s = { 1: 50, 2: 40, 3: 30, 4: 20 }[l.rank] || 10
  if (l.second) s += 15
  if (l.linkedin) s += 5
  const emp = parseInt(c.employees, 10) || 0
  if (emp >= 20 && emp <= 249) s += 15
  else if (emp >= 5) s += 8
  const php = c.php ? phpStatus(c.php) : null
  if (php === 'eol' || php === 'vulnerable') s += 10
  if (siteMatchesCompany(c.name, normaliseUrl(c.domain))) s += 5
  return Math.min(100, s)
}

mkdirSync(OUT, { recursive: true })
const known = knownDomains()
// Gojiberry lists, read only: Ada 63200, ex Leonardo 64866, Dante 65682, DIRETTO 66757, Shopify reserve 64769.
// Their stores and LinkedIn profiles are never handed out again.
const profileKey = (url) => String(url).toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '')
const knownProfiles = new Set()
// Review 15 Nov 2026: the CRM keeps the stores of those lists in state/gojiberry-domains.json
// (Gojiberry closes on 25 Nov), read here instead of calling Gojiberry; the call is the fallback.
const GJB_FILE = 'cold-email/data/gojiberry-domains.json'
const gjbFile = existsSync(GJB_FILE) ? JSON.parse(readFileSync(GJB_FILE, 'utf8')) : null
for (const w of gjbFile?.domains || []) {
  const host = String(w).toLowerCase().replace(/^(https?:\/+)+/, '').replace(/^www\./, '').split(/[/?#]/)[0]
  if (host.includes('.')) known.add(host)
}
if (!gjbFile) try {
  for (const id of [63200, 64866, 65682, 66757, 64769]) {
    for (const c of await listContacts(id)) {
      if (c.website) {
        try {
          known.add(new URL(normaliseUrl(c.website)).hostname.replace(/^www\./, '').toLowerCase())
        } catch {}
      }
      for (const k of ['linkedinUrl', 'linkedin_url', 'linkedin', 'profileUrl']) if (c[k]) knownProfiles.add(profileKey(c[k]))
    }
  }
} catch (err) {
  // Ada's mode must never hand her a store she already has; Italy can run on the local files.
  if (INTL) throw err
  console.error(`Gojiberry lists not read (${err.message.split('\n')[0]}), local files only`)
}
// Intl never repeats an Italian lead's store, and vice versa through the CRM files.
if (INTL && existsSync('docs/cold/damiano/leads.json')) {
  for (const l of JSON.parse(readFileSync('docs/cold/damiano/leads.json', 'utf8'))) known.add(l.domain)
}
// usati.json is Dante's (lib/cold-email/damiano.mjs): the stores his review already took.
const USED_FILE = join(OUT, 'usati.json')
if (existsSync(USED_FILE)) for (const d of Object.keys(JSON.parse(readFileSync(USED_FILE, 'utf8')))) known.add(d.replace(/^www\./, '').toLowerCase())
// esclusi.json { domain: reason }: stores held back by hand, such as those waiting for a decision.
const HELD_FILE = join(OUT, 'esclusi.json')
if (existsSync(HELD_FILE)) for (const d of Object.keys(JSON.parse(readFileSync(HELD_FILE, 'utf8')))) known.add(d.replace(/^www\./, '').toLowerCase())
const fresh = (d) => !known.has(d)
// Ready to hand out: store check passed, a company address (not gmail and the like) for
// Italy, and the company in Italy when the people search says where it is.
const PRIVATE_MAILBOX = /@(gmail|googlemail|hotmail|yahoo|libero|outlook|icloud|tiscali|alice|virgilio|live|msn|email)\./i
// CBD and cannabis stay out of cold (Claudio, 2 Nov): on Shopify they need a third-party gateway.
const NOT_COLD = /cbd|cannabi|canapa/i
// Review 15 Nov 2026: no certified mail (PEC), and the address must be on the store's own
// domain (or a subdomain of it): an address at another company is not this store's lead.
const PEC = /@([a-z0-9-]+\.)*(pec|legalmail|postacert|arubapec|pecimprese|cert)\.|@pec[a-z0-9-]*\./i
const onDomain = (c) => {
  const host = (c.lead.email || '').split('@')[1]?.toLowerCase()
  const dom = c.domain.toLowerCase()
  return Boolean(host) && (host === dom || host.endsWith(`.${dom}`))
}
const mailOk = (c) => !PEC.test(c.lead.email || '') && (!c.lead.email ? INTL && !US : onDomain(c))
const ready = (c) => mailOk(c) && !(US && branchOwner(c, c.lead.title)) && c.store && !c.store.drop && !NOT_COLD.test(`${c.domain} ${c.name || ''}`) && (US ? !PRIVATE_MAILBOX.test(c.lead.email || '') && (!c.country || c.country === 'US') : INTL || (!PRIVATE_MAILBOX.test(c.lead.email || '') && (!c.country || c.country === 'IT')))
// The saved lead is checked against the current ranks: a role Ada stopped taking drops out.
const candidates = () => Object.values(state.companies).filter((c) => c.lead && (!INTL || rankOf(c.lead.title)) && fits(c) && reachable(c) && fresh(c.domain))
const leads = () => candidates().filter(ready)
const isStore = (c) => STORE_PLATFORMS.has(c.platform) && reachable(c) && fresh(c.domain)
const isShopify = (c) => c.platform === 'shopify' && reachable(c) && fresh(c.domain)

compact()
// Pass 0: store check on leads found before it existed (free).
if (!EXPORT_ONLY) await pool(candidates().filter((c) => c.store?.v !== STORE_V), 10, storeCheck)

// D-61: the daily run (--add) pauses at zero spend while Italy has stock. One stock since
// 15 Nov 2026: every lead goes to Dante's direct engine, at most 55 first emails a day.
const readRows = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).leads || [] : [])
const checkSupply = () => {
  const directLeads = readRows('cold-email/data/leads.json')
  const gate = supplyGate({
    leads: leads().length,
    readyFirst: directLeads.filter((l) => l.segment === 'target' && !l.sequence?.sent?.length && !l.sequence?.stoppedAt).length,
    yield: reviewYield({ directLeads }),
    wasPaused: Boolean(state.supplyPaused),
    limits: { pauseDays: Number(opt('pause-days', SUPPLY.pauseDays)), resumeDays: Number(opt('resume-days', SUPPLY.resumeDays)) },
  })
  state.supplyPaused = gate.paused
  save()
  console.error(`supply · ${gate.days} days at ${gate.perDay} a day · ${gate.paused ? 'paused, no spend' : 'running'}`)
  return gate
}
// US (Claudio, 15 Nov 2026): the same gate. The stock is every US store handed to Ada or
// ready to hand, less those whose first email is out; days at --us-per-day first emails
// (15, up to ~27 when Italy slows). A run only below 10 days, so the balance lasts.
const checkUsSupply = () => {
  const sent = new Set(
    readRows('cold-email/data/leads.json')
      .filter((l) => l.line === 'us' && l.sequence?.sent?.some((x) => x.step === 'e1'))
      .map((l) => l.domain),
  )
  const used = existsSync(USED_FILE) ? JSON.parse(readFileSync(USED_FILE, 'utf8')) : {}
  const stock = new Set([...Object.keys(used).filter((d) => used[d].channel === 'ada-us'), ...leads().map((c) => c.domain)].filter((d) => !sent.has(d)))
  const days = Number(opt('us-days', 10))
  const gate = supplyGate({ leads: stock.size, readyFirst: 0, yield: 1, limits: { perDay: Number(opt('us-per-day', 15)), pauseDays: days, resumeDays: days } })
  console.error(`US supply · ${gate.days} days at ${gate.perDay} a day · ${gate.paused ? 'paused, no spend' : 'running'}`)
  return gate
}
const supply = EXPORT_ONLY || opt('add', null) == null ? null : US ? checkUsSupply() : !INTL ? checkSupply() : null

if (!EXPORT_ONLY && !supply?.paused) {
  if (opt('add', null) != null) TARGET = leads().length + Number(opt('add'))
  // Pass 1: re-work the stores already done with the role searches (upgrades, second contacts).
  const log = (msg) => console.error(`${leads().length}/${TARGET} leads · $${(state.spentMicro / 1e6).toFixed(3)} · ${msg}`)
  await checkPlatforms(Object.keys(state.companies).filter(fresh))
  const pass = async (list, opts) =>
    pool(list, 6, async (d) => {
      const c = state.companies[d]
      if (over() || (leads().length >= TARGET && !c.lead && !opts?.seconds)) return
      try {
        if (isShopify(c)) await people(c)
        else await work(c, opts)
        c.done = true
        c.workV = PEOPLE_VERSION
        c.fitV = FIT_VERSION
      } catch (err) {
        console.error(`${d}: ${err.message.split('\n')[0]}`)
      }
      save()
    })
  const noVerdict = (c) => !c.lead && (c.people || []).some((p) => p.tried && p.verdict === undefined)
  const rework = (c) => c.workV !== PEOPLE_VERSION || (!c.lead && c.fitV !== FIT_VERSION && fits(c)) || noVerdict(c)
  await pass(Object.keys(state.companies).filter((d) => (isStore(state.companies[d]) || isShopify(state.companies[d])) && rework(state.companies[d])))
  log('existing stores re-worked')

  // Pass 2: new Hunter pages until the target or the budget.
  while (leads().length < TARGET && !over()) {
    // A Hunter wait that runs past the deadline throws here: stop discovering, still write the lists.
    let batch
    try {
      batch = await discoverPage()
    } catch (err) {
      console.error(`discovery stopped: ${err.message.split('\n')[0]}`)
      break
    }
    if (batch === null) {
      console.error('every Hunter query exhausted')
      break
    }
    const todo = batch.filter(fresh)
    await checkPlatforms(todo)
    await pass(todo.filter((d) => isStore(state.companies[d]) || isShopify(state.companies[d])), { second: false })
    log(`page done, ${Object.keys(state.companies).length} companies`)
  }

  // US with --speed: the speed figure on every ready lead (the reserve kept for calls in flight covers it).
  if (SPEED) {
    await pool(leads().filter((c) => !c.speed || (PSI_KEY && c.speed.source !== 'pagespeed')).map((c) => c.domain), 4, (d) => speedCheck(state.companies[d]))
    log('speed figures added')
  }

  // Pass 3: second verified contact for leads that have one person only, while the budget lasts.
  if (PAY_EMAIL && !US) {
    await pass(leads().filter((c) => !c.lead.second).map((c) => c.domain), { second: true, seconds: true })
    log('second contacts added')
  }
}

const company = (c) => ({
  brand: c.name,
  domain: c.domain,
  platform: c.platform,
  evidence: c.evidence,
  php: c.php,
  phpStatus: c.php ? phpStatus(c.php) : null,
  employees: c.employees || null,
  revenue: c.revenue && c.revenue !== 'Not Available' ? c.revenue : null,
  industry: c.industry || null,
  city: c.city || null,
  companyLinkedin: c.companyLinkedin || null,
  nameMatches: siteMatchesCompany(c.name, normaliseUrl(c.domain)),
  consumerBrand: fits(c),
  sector: sectorOf(c),
  query: c.query || null,
  ...(US && { speed: c.speed || null }),
})
const others = (c, skip) =>
  (c.people || [])
    .filter((p) => p.rank != null && !skip.includes(p.name))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 3)
    .map((p) => ({ name: p.name, title: p.title, linkedin: p.linkedin }))
const leadRows = leads()
  .map((c) => ({
    ...company(c),
    name: c.lead.name,
    title: c.lead.title,
    email: c.lead.email || null,
    linkedin: c.lead.linkedin,
    second: c.lead.second,
    others: others(c, [c.lead.name, c.lead.second?.name]),
    score: score(c),
    verdict: c.lead.email ? 'valid' : null,
    shopPath: c.store?.shopPath || null,
    source: 'damiano',
    // Where Dante's review imports it: Gojiberry (hello@) needs a LinkedIn profile.
    ...(!INTL && { channel: c.lead.linkedin ? 'hello' : 'diretto' }),
    // Ada's import fields
    ...(INTL && {
      firstName: c.lead.first,
      lastName: c.lead.last,
      role: ROLE_LABEL[c.lead.rank],
      company: c.legalName || c.name,
      website: `https://${c.domain}`,
      market: c.market,
      country: c.lead.country || c.country || null,
      platformCheckedAt: (c.checkedAt || '').slice(0, 10) || null,
    }),
  }))
  .sort((a, b) => b.score - a.score)
// The Shopify reserve only grows: Antonio keeps every Shopify contact for later. A store the
// state no longer lists (contacted since, found by a side batch like Friuli) keeps its last row;
// one the state still lists is refreshed.
const previousRows = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null)
const freshShopify = Object.values(state.companies)
  .filter(isShopify)
  .map((c) => {
    const ranked = (c.people || []).filter((p) => p.rank != null).sort((a, b) => a.rank - b.rank)
    return { ...company(c), contact: ranked[0]?.name || null, title: ranked[0]?.title || null, linkedin: ranked[0]?.linkedin || null, others: ranked.slice(1, 4).map((p) => ({ name: p.name, title: p.title, linkedin: p.linkedin })) }
  })
const shopifyRows = Object.values(
  Object.fromEntries([...(previousRows(join(OUT, 'shopify.json')) || []), ...freshShopify].map((r) => [r.domain, r])),
)
// The cloud review reads the stock from the summary: an export or a run without --add keeps the last one.
const lastSupply = supply || previousRows(join(OUT, 'summary.json'))?.supply
const all = Object.values(state.companies)
const leadDomains = new Set(leadRows.map((l) => l.domain))
const tried = all.flatMap((c) => c.people || []).filter((p) => p.tried)
const summary = {
  date: new Date().toISOString(),
  discovered: all.length,
  alreadyKnown: all.filter((c) => !fresh(c.domain)).length,
  hunterPages: Object.keys(state.queries).length,
  platforms: Object.fromEntries(
    Object.entries(all.reduce((m, c) => ((m[c.platform || 'unchecked'] = (m[c.platform || 'unchecked'] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]),
  ),
  storesWorked: all.filter((c) => c.done && isStore(c)).length,
  storesNotConsumer: all.filter((c) => c.done && isStore(c) && c.industry !== undefined && !fits(c)).length,
  emailsTried: tried.length,
  verdicts: tried.reduce((m, p) => ((m[p.verdict] = (m[p.verdict] || 0) + 1), m), {}),
  leads: leadRows.length,
  leadsWithSecondContact: leadRows.filter((l) => l.second).length,
  leadsByRole: leadRows.reduce((m, l) => ((m[ROLE_LABEL[rankOf(l.title)]] = (m[ROLE_LABEL[rankOf(l.title)]] || 0) + 1), m), {}),
  shopify: shopifyRows.length,
  spentUsd: +(state.spentMicro / 1e6).toFixed(4),
  costPerLeadUsd: leadRows.length ? +(state.spentMicro / 1e6 / leadRows.length).toFixed(4) : null,
  tregCalls: state.calls,
  // Per sector: leads ready, Shopify stores in the reserve, spend tracked since 12 Nov 2026.
  bySector: Object.entries(
    all.reduce((m, c) => {
      const s = (m[sectorOf(c)] ||= { leads: 0, shopify: 0, spentUsd: 0 })
      if (leadDomains.has(c.domain)) s.leads++
      if (isShopify(c)) s.shopify++
      s.spentUsd = +(s.spentUsd + (c.spentMicro || 0) / 1e6).toFixed(4)
      return m
    }, {}),
  )
    .filter(([, v]) => v.leads || v.shopify || v.spentUsd)
    .sort((a, b) => b[1].leads - a[1].leads)
    .reduce((m, [k, v]) => ((m[k] = v), m), {}),
  ...(lastSupply && { supply: lastSupply }),
}
writeFileSync(join(OUT, 'leads.json'), JSON.stringify(leadRows, null, 2))
// The queue Dante's 8:00 review reads; Damiano is its only writer.
if (!INTL) writeFileSync(join(OUT, 'coda.json'), JSON.stringify({ updatedAt: new Date().toISOString(), leads: leadRows }, null, 1))
writeFileSync(join(OUT, 'shopify.json'), JSON.stringify(shopifyRows, null, 2))
writeFileSync(join(OUT, 'summary.json'), JSON.stringify(summary, null, 2))
// Sector and query of every store that got a lead, a paid try or a Shopify row: replies are
// matched to it by domain (Dante's used list, Gojiberry, the direct channel).
if (!INTL) {
  const tags = Object.fromEntries(
    all.filter((c) => c.lead || c.platform === 'shopify' || (c.people || []).some((p) => p.tried)).map((c) => [c.domain, { sector: sectorOf(c), query: c.query || null }]),
  )
  writeFileSync(join(OUT, 'settori.json'), JSON.stringify(tags, null, 1))
}
// US (D-99): every run hands Ada its new ready leads as a batch, lotti/<day>-<n>.json, and
// records them in usati.json, so no store reaches her twice (the next run skips them).
if (US && !EXPORT_ONLY && leadRows.length) {
  const day = new Date().toISOString().slice(0, 10)
  const dir = join(OUT, 'lotti')
  mkdirSync(dir, { recursive: true })
  const n = readdirSync(dir).filter((f) => f.startsWith(day)).length + 1
  const name = `${day}-${n}`
  writeFileSync(join(dir, `${name}.json`), JSON.stringify({ createdAt: new Date().toISOString(), for: 'ada', market: 'US', count: leadRows.length, leads: leadRows }, null, 1))
  const used = existsSync(USED_FILE) ? JSON.parse(readFileSync(USED_FILE, 'utf8')) : {}
  for (const l of leadRows) used[l.domain] = { channel: 'ada-us', date: day, lotto: name }
  writeFileSync(USED_FILE, JSON.stringify(used, null, 1))
  console.error(`batch ${name}: ${leadRows.length} leads for Ada`)
}
// The CRM section damiano/ reads data/damiano.json from the crm-noprobagency checkout.
const crm = opt('crm', null)
if (crm && !INTL) writeFileSync(join(crm, 'data/damiano.json'), JSON.stringify({ summary, leads: leadRows, shopify: shopifyRows }))
console.log(JSON.stringify(summary, null, 2))
