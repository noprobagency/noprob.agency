// Is the site a consumer shop? A WooCommerce plugin or a Magento install is not a shop:
// the homepage, or a usual shop page, must show a cart, and B2B signals must not outweigh
// it. Same rules as Damiano's scraping (scripts/damiano-scrape.mjs), shared here for the
// Dante review of the Gojiberry agent's leads. Free, no paid call.

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/128 Safari/537.36'
export const CART = [/add[-_ ]to[-_ ]cart/i, /aggiungi al carrello/i, /\/cart\b/i, /\/carrello/i, /checkout\/cart/i, /woocommerce-cart|wc-block-mini-cart|cart-contents|mini-?cart/i, /blockcart|shopping_cart|shopping-cart/i, /data-product_id|add_to_cart_button|product-add-to-cart/i, /\/checkout\b/i, /\/basket\b/i]
export const B2B = [/\bb2b\b/i, /ingrosso/i, /area rivenditor/i, /solo (per )?professionisti/i, /listino (prezzi )?riservato/i, /\bcontract\b/i, /richiedi (un )?preventivo/i, /diventa rivenditore/i, /wholesale/i, /per aziende/i, /trade (account|only)/i]
const SHOP_PATHS = ['shop/', 'negozio/', 'store/', 'it/shop/', 'prodotti/', 'catalogo/', 'products/']

async function finalHost(domain) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 12000)
  try {
    const res = await fetch(`https://${domain}/`, { redirect: 'follow', signal: ctrl.signal, headers: { 'user-agent': UA } })
    await res.body?.cancel()
    return new URL(res.url).hostname || domain
  } catch {
    return domain
  } finally {
    clearTimeout(timer)
  }
}

/** A captcha or bot-check page is not the site: it counts as unreachable, never as a shop without a cart. */
export const isChallenge = (page) => /<title[^>]*>\s*(crowdsec captcha|just a moment|attention required|access denied|captcha|verify(ing)? you are human|un momento|security check|checking your browser)/i.test(page.slice(0, 20_000)) || (page.length < 20_000 && /captcha-delivery\.com|cf-chl-|_incapsula_resource|sgcaptcha/i.test(page))

async function html(url) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 12000)
  try {
    const res = await fetch(url, { redirect: 'follow', signal: ctrl.signal, headers: { 'user-agent': UA } })
    const page = res.status < 400 ? (await res.text()).slice(0, 800_000) : null
    return page && isChallenge(page) ? null : page
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Cart and B2B signals in a page. */
export const storeSignals = (page) => ({ cart: CART.filter((re) => re.test(page)).length, b2b: B2B.filter((re) => re.test(page)).length })

/**
 * @param {string} domain
 * @returns {Promise<{ cart: number, b2b: number, drop: 'unreachable' | 'no-cart' | 'b2b' | null }>}
 */
export async function storeCheck(domain) {
  const home = await html(`https://${domain}/`)
  if (home === null) return { cart: 0, b2b: 0, drop: 'unreachable' }
  let { cart, b2b } = storeSignals(home)
  for (const p of cart ? [] : SHOP_PATHS) {
    const page = await html(`https://${domain}/${p}`)
    if (page && CART.some((re) => re.test(page))) {
      cart = 1
      break
    }
  }
  return { cart, b2b, drop: !cart ? 'no-cart' : b2b >= 2 && cart < 3 ? 'b2b' : null }
}

// D-109 (Antonio, 2 Dec 2026): a lead is valid only if the site is a B2C online store that
// sells to the consumer with a real cart: add to cart, a public price, a consumer shipping or
// returns policy. Suppliers, wholesale, B2B, catalogue or quote-only sites, reserved reseller
// areas, services and showcase sites are out. When unsure, the site is out. Plain fetch, free.
export const B2C_POSITIVE = {
  addToCart: /add[-_ ]to[-_ ](cart|bag|basket)|aggiungi al carrello|aggiungi alla borsa|acquista ora|compra ora|buy now|in den warenkorb|ajouter au panier|añadir al carrito|adicionar ao carrinho|add_to_cart_button|single_add_to_cart|product-add-to-cart|ajax_add_to_cart|ProductSubmitButton|name="add"[^>]*type="submit"|btn-cart|addtocart/i,
  cartUrl: /href="[^"]*\/(cart|carrello|basket|checkout|cassa|bag)(\/|"|\?|\.php|\.html)/i,
  price: /woocommerce-Price-amount|itemprop="price"|"price"\s*:\s*"?\d|data-price(-amount)?="\d|class="[^"]*\b(price|prezzo|product-price|money)\b[^"]*"[^>]*>\s*[^<]{0,20}\d|(€|&euro;|\$|£)\s?\d{1,5}([.,]\d{2})?\b|\b\d{1,5}[.,]\d{2}\s?(€|&euro;|EUR)/i,
  policy: /spedizion|\bresi\b|\breso\b|recesso|\breturns?\b|shipping|\brefund|\/policies\/(refund|shipping)|envio|envío|devolu[cç]|livraison|retours?\b|versand|r[üu]ckgabe/i,
}
// Any one of these says the site sells to businesses only.
export const B2C_BLOCK = {
  'solo partita IVA': /solo (a |per |con )?(titolari di |possessori di )?partita iva|riservat[oa] (ai |a )?(titolari di )?partita iva|vendita riservata (ai |a )?(professionisti|operatori)/i,
  'solo professionisti': /solo (per )?(professionisti|operatori del settore|rivenditori)|riservat[oa] (ai |agli )?(professionisti|operatori|rivenditori)|for (trade|professionals?) only|trade only/i,
  'listino riservato': /listino (prezzi )?riservat|prezzi riservati|accedi per (vedere|visualizzare) i prezzi|login to see prices|log in to see prices|registrati per vedere i prezzi/i,
  'area riservata': /area riservata (rivenditori|clienti business|b2b|professionisti)|area rivenditori|reseller area|dealer (login|area|portal)/i,
  // The shop is there but nothing can be bought on it.
  'vendita online ferma': /per (effettuare|fare|inviare) (un |il tuo )?ordine,? (scriv|contatt|chiam|telefon)|(vendita|vendite|shop|negozio|e-?commerce) (online )?(è |e' |sono )?(momentaneamente |temporaneamente |attualmente )?(sospes[aoe](?! (dal|fino|per ferie))|chius[oa] temporaneamente(?! dal)|non attiv[oa])|to place an order,? (please )?(email|call|contact|write)|online (store|shop|sales) (is |are )?(temporarily |currently )?(closed|suspended)/i,
  'solo rivenditori': /(store|shop|site|website) is for (wholesale|trade|business|retail) (partners|customers|accounts|buyers)( only)?|wholesale (partners|customers|buyers|accounts) only|(sito|negozio|shop) (riservato|dedicato) (ai|a) (soli )?(rivenditori|negozianti)/i,
  'trade account': /trade account|apply for (a )?wholesale|wholesale (account|login|portal)|b2b (login|portal|shop|store)|portale b2b|shop b2b/i,
  // SaaS and services for ecommerce: they talk about shop and checkout, sell no product. Agency
  // and consulting count in the title only: a store's footer often credits its web agency.
  'servizi per ecommerce': /richiedi (una )?demo|prenota (una )?demo|book a demo|request a demo|get a demo|prova gratuita di \d+ giorni|free \d+-day trial|start (your )?free trial|piani e prezzi|pricing plans|scegli il (tuo )?piano|per il tuo (e-?commerce|negozio online|shop)|for your (e-?commerce|online store|shopify store)|integrazione con (shopify|woocommerce|magento|prestashop)|integrates with (shopify|woocommerce|magento)/i,
}
// The homepage title of a business that makes or customises for other businesses (Ada's US
// review, 2 Dec 2026: apparel manufacturers, custom embroidery, uniforms, shop tools).
export const B2C_TITLE_BLOCK = /\bmanufactur(er|ers|ing)\b|private label|white label|conto terzi|\bfornitor[ei]\b|\bingrosso\b|\bwholesale\b|\bsuppl(ier|iers)\b|\bdistribut(or|ors|ore|ori)\b|custom (embroidery|apparel|patches|flags|uniforms?|screen printing|printing)|\buniforms?\b|\bdivise\b|abbigliamento da lavoro|workwear|diagnostic tools|auto body|\bconstruction\b|\bcostruzioni\b|impresa edile|remodel(ing)?|per (l')?industria|for the (trade|industry)|\bagenzia\b|\bagency\b|\bsoftware\b|\bsaas\b|\bconsulenza\b|\bconsulting\b|piattaforma (per|e-?commerce)|platform for/i
const titleOf = (page) => ((page.match(/<title[^>]*>([^<]*)/i) || [])[1] || '').replace(/&#0?39;|&rsquo;|&#8217;|’/g, "'").replace(/&amp;/g, '&')

// Words a consumer store can also have (a "become a stockist" page): two of them, or one
// with a weak shop, put the site out.
export const B2C_WARN = {
  // "Trova un rivenditore" is a store locator, not a reseller area.
  rivenditori: /(?<!trova (?:il |un |i |il tuo )?)rivenditor(?!i? (?:vicin|più vicin))/i,
  ingrosso: /ingrosso|grossist/i,
  b2b: /\bb2b\b/i,
  preventivo: /richied[ia] (un |il )?preventivo|richiesta (di )?preventivo|preventivo gratuito|request a quote|get a quote/i,
  wholesale: /wholesale/i,
  distributor: /\bdistribut(or|ors|ore|ori)\b/i,
  catalogo: /scarica (il )?catalogo|richiedi (il )?catalogo|download (our |the )?catalog/i,
  produttore: /\bmanufactur(er|ers|ing) (of|for)\b|private label|white label|conto terzi|cut (and|&) sew/i,
}
const count = (re, page) => (page.match(new RegExp(re.source, 'gi')) || []).length

// Links, buttons and inputs that buy: by what they do (class, name, href) or by what they say.
// A theme class on <body>, a modal title, a widget's settings or a "read more" link are not one.
const BUY_ATTR = /\b(add_to_cart_button|single_add_to_cart_button|ajax_add_to_cart|product-add-to-cart|btn-cart|tocart|add-to-cart|addtocart|addtcart|form-action-addToCart|ProductSubmitButton)\b|[?&]add-to-cart=|\bname="add"|data-button-action="add-to-cart"/i
const BUY_TEXT = /^\W*(add (it )?to (my |your )?(cart|bag|basket)|aggiungi (al carrello|alla borsa|al cestino)|acquista( ora)?|compra( ora)?|buy( it)? now|in den warenkorb|ajouter au panier|añadir al carrito|adicionar ao carrinho)\b/i
/** @param {string} markup a page without scripts and styles */
export function buyButtons(markup) {
  let n = 0
  for (const m of markup.matchAll(/<(a|button|input)\b([^>]*)>(?=([\s\S]{0,160}))/gi)) {
    // The id WooCommerce points its labels to names add_to_cart on every product link.
    const attrs = m[2].replace(/aria-describedby="[^"]*"|\bdata-(settings|product_attributes|options)="[^"]*"/gi, '')
    const label = m[1].toLowerCase() === 'input' ? (attrs.match(/\bvalue="([^"]*)"/i) || [])[1] || '' : m[3].split(/<\/(?:a|button)>/i)[0].replace(/<[^>]*>/g, ' ')
    // An affiliate product (WooCommerce "external") is sold by another shop.
    if (/product_type_external/i.test(attrs)) continue
    if (BUY_ATTR.test(attrs) || BUY_TEXT.test(label.replace(/\s+/g, ' ').trim())) n++
  }
  return n
}

/** B2C signals of one page. */
export function b2cSignals(page) {
  // Markup without scripts and styles (theme code names add-to-cart and price everywhere),
  // but with the product data (JSON-LD); text is what a visitor reads.
  const markup = page.replace(/<script(?![^>]*ld\+json)[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
  const text = markup.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->|<[^>]+>/g, ' ')
  return {
    addToCart: buyButtons(markup),
    cartUrl: count(B2C_POSITIVE.cartUrl, markup),
    price: count(B2C_POSITIVE.price, markup),
    policy: count(B2C_POSITIVE.policy, markup.replace(/<script[\s\S]*?<\/script>/gi, ' ')),
    // A site that talks about manufacturing again and again makes for other brands.
    block: [...Object.keys(B2C_BLOCK).filter((k) => B2C_BLOCK[k].test(text)), ...(count(/\bmanufactur/, text) >= 3 ? ['produttore'] : [])],
    warn: Object.keys(B2C_WARN).filter((k) => B2C_WARN[k].test(text)),
  }
}

/**
 * Verdict on the homepage and, when found, one shop or product page: null when the site is
 * a B2C store, else the reason it is out. `sellable` is the number of products the store's own
 * API lists as purchasable with a price (WooCommerce or Shopify), for themes drawn in script.
 * @param {string} home
 * @param {string | null} [shop]
 * @param {number} [sellable]
 * @returns {string | null}
 */
export function b2cVerdict(home, shop = null, sellable = 0) {
  const h = b2cSignals(home)
  const s = shop ? b2cSignals(shop) : null
  const block = [...new Set([...h.block, ...(s?.block || [])])]
  if (block.length) return `B2B: ${block.join(', ')}`
  const title = titleOf(home).match(B2C_TITLE_BLOCK)
  if (title) return `B2B: titolo "${title[0].toLowerCase()}"`
  const warn = [...new Set([...h.warn, ...(s?.warn || [])])]
  const price = h.price + (s?.price || 0) + sellable
  const cartUrl = h.cartUrl + (s?.cartUrl || 0)
  // A cart link with prices on the page, or products the store API sells, is a shop whose
  // buttons the theme draws in script.
  const addToCart = h.addToCart + (s?.addToCart || 0) || (cartUrl && price >= 5 ? 1 : 0) || sellable
  const cart = cartUrl + addToCart
  if (!addToCart) return 'no add to cart'
  if (!price) return 'no public price'
  if (!cart) return 'no cart'
  // Products the store's own API sells are enough when the theme loads its footer in script.
  if (!h.policy && !s?.policy && sellable < 3) return 'no consumer shipping or returns policy'
  if (warn.length >= 2) return `B2B: ${warn.join(', ')}`
  // One B2B word is fine on a real shop: add to cart and prices more than once.
  if (warn.length === 1 && (Math.max(addToCart, sellable) < 2 || price < 3)) return `B2B: ${warn[0]}`
  return null
}

// A product or shop page linked from the homepage, same site.
const PRODUCT_LINK = /\/(products?|prodott[oi]|shop|negozio|store|collections?|categor(y|ia|ie)|catalog\/product)\/[^"'#?\s]+/i
const ITEM_LINK = /\/(products?|prodott[oi]|item|p)\/[^/"'#?\s]+\/?$|\/[a-z0-9-]{8,}\.html$/i
/** @param {string} home @param {string} domain @param {boolean} [item] a single product page only */
export function shopLink(home, domain, item = false) {
  const host = domain.replace(/^www\./, '')
  for (const m of home.matchAll(/href="([^"]+)"/gi)) {
    let url
    try {
      url = new URL(m[1], `https://${domain}/`)
    } catch {
      continue
    }
    if (url.hostname.replace(/^www\./, '') !== host) continue
    if (/\/(cdn|wp-content|wp-includes|static|assets?|media|cart|carrello|checkout|account|login)\//i.test(url.pathname) || /\.(css|js|png|jpe?g|webp|gif|svg|ico|pdf|xml|json|woff2?)$/i.test(url.pathname)) continue
    if (item ? ITEM_LINK.test(url.pathname) : PRODUCT_LINK.test(url.pathname) || /\/[a-z0-9-]{8,}\.html$/i.test(url.pathname)) return url.href
  }
  return null
}

async function json(url) {
  const page = await html(url)
  try {
    return page ? JSON.parse(page) : null
  } catch {
    return null
  }
}
/**
 * Products the store's public API sells with a price: WooCommerce Store API or Shopify's
 * products.json. Plain fetch, free; 0 when neither answers.
 * @param {string} domain
 */
export async function sellableProducts(domain) {
  const woo = await json(`https://${domain}/wp-json/wc/store/v1/products?per_page=20`)
  if (Array.isArray(woo)) return woo.filter((p) => p.is_purchasable === true && p.is_in_stock === true && Number(p.prices?.price) > 0).length
  const shopify = await json(`https://${domain}/products.json?limit=20`)
  if (Array.isArray(shopify?.products)) return shopify.products.filter((p) => (p.variants || []).some((v) => v.available !== false && Number(v.price) > 0)).length
  return 0
}

/**
 * @param {string} domain
 * @returns {Promise<{ b2c: boolean, reason: string | null, shopUrl: string | null }>}
 */
export async function b2cCheck(domain) {
  const home = await html(`https://${domain}/`)
  if (home === null) return { b2c: false, reason: 'site unreachable', shopUrl: null }
  // The shop may live where the domain redirects (appareltogifts.com): look for it there.
  domain = await finalHost(domain)
  let shopUrl = shopLink(home, domain)
  let shop = shopUrl ? await html(shopUrl) : null
  for (const p of shop ? [] : SHOP_PATHS) {
    shop = await html(`https://${domain}/${p}`)
    if (shop) {
      shopUrl = `https://${domain}/${p}`
      break
    }
  }
  // A product linked from the shop page shows the add to cart when a listing does not.
  if (!shop || !b2cSignals(shop).addToCart) {
    const product = shopLink(shop || home, domain, true) || (shop ? shopLink(shop, domain) : null)
    const page = product && product !== shopUrl ? await html(product) : null
    if (page) shop = (shop || '') + page
  }
  let reason = b2cVerdict(home, shop)
  // One B2B word on a page with few buttons: the store API says whether the shop really sells.
  const oneWord = Object.keys(B2C_WARN).some((k) => reason === `B2B: ${k}`)
  if (reason === 'no add to cart' || reason === 'no public price' || oneWord) {
    const sellable = await sellableProducts(domain)
    if (sellable) reason = b2cVerdict(home, shop, sellable)
  }
  // Second pass: a product page offering a price and a working cart page. The verdict runs
  // again on that product page, so B2B, title and services signals still apply.
  if (reason === 'no add to cart' || oneWord) {
    const ev = await cartEvidence(domain, home)
    if (ev.offer && ev.cart) reason = b2cVerdict(home, `${shop || ''}${ev.page}`, 3)
  }
  return { b2c: !reason, reason, shopUrl: shop ? shopUrl : null }
}

// The contact's email must be on the store's own domain (Dante, 2 Dec 2026: a reply came from a
// US pool company with a similar name). Same domain, a subdomain, the same name on another
// extension (brand.it and brand.com) or a group name (damianigroup.com, damiani.com) are fine.
const GROUP_WORD = /^(group|gruppo|shop|store|srl|spa|italia|italy|official|online|collection|boutique|brand|world|us|usa)$/
const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'gov', 'ac', 'edu'])
export const domainStem = (host) => {
  const parts = host.toLowerCase().replace(/^www\./, '').split('.')
  const i = parts.length >= 3 && SECOND_LEVEL.has(parts[parts.length - 2]) ? parts.length - 3 : parts.length - 2
  return parts[Math.max(0, i)]
}
/** @param {string} email @param {string} domain */
export function emailOnSite(email, domain) {
  const host = (email.split('@')[1] || '').toLowerCase()
  const d = domain.toLowerCase().replace(/^www\./, '')
  if (!host) return false
  if (host === d || host.endsWith(`.${d}`) || d.endsWith(`.${host}`)) return true
  // Same brand name, or the brand plus a group or shop word (damianigroup.com and damiani.com);
  // any other extra word is another company (greatescapescypress.com is not greatescapes.it).
  const [a, b] = [domainStem(host).replace(/-/g, ''), domainStem(d).replace(/-/g, '')]
  if (a === b) return true
  const [short, long] = a.length < b.length ? [a, b] : [b, a]
  if (short.length < 4) return false
  const extra = long.startsWith(short) ? long.slice(short.length) : long.endsWith(short) ? long.slice(0, -short.length) : null
  return extra !== null && GROUP_WORD.test(extra)
}

// Second pass (Claudio, 2 Dec 2026): stores whose theme draws the cart in script. Clear evidence
// only, plain fetch: a product page whose JSON-LD offers a price, and a working cart page (or an
// add to cart in that product page's HTML).
/**
 * The first product offer with a price in a page's JSON-LD.
 * @param {string} page
 * @returns {{ price: number, currency: string | null } | null}
 */
export function productOffer(page) {
  for (const m of page.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data
    try {
      data = JSON.parse(m[1].trim())
    } catch {
      continue
    }
    const stack = [data]
    while (stack.length) {
      const node = stack.pop()
      if (!node || typeof node !== 'object') continue
      if (Array.isArray(node)) {
        stack.push(...node)
        continue
      }
      const type = [].concat(node['@type'] || [])
      if (type.some((t) => /^(Product|ProductGroup)$/i.test(String(t)))) {
        for (const o of [].concat(node.offers || [], node.hasVariant || [])) {
          const offer = o?.offers ? [].concat(o.offers)[0] : o
          const price = Number(String(offer?.price ?? offer?.lowPrice ?? '').replace(',', '.'))
          // Out of stock or discontinued is not something a consumer can buy.
          if (price > 0 && !/OutOfStock|SoldOut|Discontinued/i.test(String(offer?.availability || ''))) return { price, currency: offer.priceCurrency || null }
        }
      }
      stack.push(...Object.values(node))
    }
  }
  return null
}

// A cart page that says what a cart says, not a soft 404 showing the homepage.
export const CART_PAGE = /(il tuo )?carrello (è |e' )?vuoto|nessun (prodotto|articolo) nel (tuo )?carrello|non ci sono (prodotti|articoli) nel (tuo )?carrello|your (shopping )?(cart|bag|basket) is (currently )?empty|no items in your (shopping )?(cart|bag)|cart is empty|cart-empty|cart__empty|empty-cart|subtotale|subtotal|totale carrello|cart totals|procedi (al|con il) checkout|proceed to checkout|votre panier est vide/i
const CART_PATHS = ['cart', 'carrello', 'cart.php', 'checkout/cart/', 'it/carrello', 'it/cart', 'en/cart', 'carrello/', 'cart/', 'index.php?controller=cart']

/** Product pages linked from the homepage (up to 3). */
function homeProducts(domain, home) {
  const found = new Set()
  for (const m of home.matchAll(/href="([^"]+)"/gi)) {
    try {
      const url = new URL(m[1], `https://${domain}/`)
      if (url.hostname.replace(/^www\./, '') === domain.replace(/^www\./, '') && ITEM_LINK.test(url.pathname)) found.add(url.href)
    } catch {
      // not a URL
    }
    if (found.size >= 3) break
  }
  return [...found]
}

/** Product pages from the sitemaps (robots.txt first), the product sitemap when there is one. */
async function sitemapProducts(domain) {
  const found = new Set()
  // Sitemaps: the product one first (WooCommerce, Shopify, Yoast, WordPress, PrestaShop, Magento).
  const robots = (await html(`https://${domain}/robots.txt`)) || ''
  const listed = [...robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((x) => x[1]).slice(0, 2)
  for (const map of [...listed, 'sitemap.xml', 'sitemap_index.xml', 'wp-sitemap.xml', 'product-sitemap.xml']) {
    const xml = await html(/^https?:/.test(map) ? map : `https://${domain}/${map}`)
    if (!xml || !/<(urlset|sitemapindex)/i.test(xml)) continue
    const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((x) => x[1].replace(/&amp;/g, '&'))
    const sub = locs.find((l) => /product|prodott/i.test(l) && /\.xml|sitemap/i.test(l))
    const urls = sub ? [...((await html(sub)) || '').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((x) => x[1].replace(/&amp;/g, '&')) : locs
    for (const u of urls.filter((l) => !/\.xml|sitemap/i.test(l) && (sub || /product|prodott|\/p\/|\.html$/i.test(l))).slice(1, 4)) found.add(u)
    if (found.size) break
  }
  return [...found].slice(0, 3)
}

/**
 * Clear evidence of a consumer cart for a store drawn in script.
 * @param {string} domain
 * @param {string} home
 * @returns {Promise<{ offer: { price: number | null, currency: string | null } | null, cart: string | null, product: string | null, page: string | null }>}
 */
export async function cartEvidence(domain, home) {
  let offer = null
  let product = null
  let page = null
  for (const list of [() => homeProducts(domain, home), () => sitemapProducts(domain)]) {
    for (const url of await list()) {
      const p = await html(url)
      if (p && /\bproduct-type-external\b/i.test(p)) continue
      const sig = p ? b2cSignals(p) : null
      const o = p && (productOffer(p) || (sig.addToCart && sig.price ? { price: null, currency: null } : null))
      if (o) {
        ;[offer, product, page] = [o, url, p]
        break
      }
    }
    if (offer) break
  }
  if (!offer) return { offer: null, cart: null, product: null, page: null }
  if (b2cSignals(page).addToCart) return { offer, cart: 'add to cart on the product page', product, page }
  for (const p of CART_PATHS) {
    const c = await html(`https://${domain}/${p}`)
    if (c && CART_PAGE.test(c.replace(/<script(?![^>]*ld\+json)[\s\S]*?<\/script>/gi, ' '))) return { offer, cart: `/${p}`, product, page }
  }
  return { offer, cart: null, product, page }
}
