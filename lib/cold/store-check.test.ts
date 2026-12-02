import { describe, expect, it } from 'vitest'
import { b2cVerdict, buyButtons, CART_PAGE, emailOnSite, isChallenge, productOffer, shopLink } from './store-check.mjs'

const policy = '<footer><a href="/spedizioni-e-resi">Spedizioni e resi</a></footer>'
const shop = `<a href="/carrello/">Carrello</a>
  <div class="product"><span class="woocommerce-Price-amount">49,00 €</span><button class="add_to_cart_button">Aggiungi al carrello</button></div>
  <div class="product"><span class="woocommerce-Price-amount">59,00 €</span><button class="add_to_cart_button">Aggiungi al carrello</button></div>
  <div class="product"><span class="woocommerce-Price-amount">69,00 €</span></div>`

describe('b2cVerdict (D-109)', () => {
  it('passes a consumer store with cart, prices and a returns policy', () => {
    expect(b2cVerdict(`<html>${shop}${policy}</html>`)).toBeNull()
  })
  it('passes when the cart is on the shop page and not on the home', () => {
    expect(b2cVerdict(`<html><h1>Benvenuti</h1>${policy}</html>`, shop)).toBeNull()
  })
  it('drops a showcase site without add to cart', () => {
    expect(b2cVerdict(`<html><h1>La nostra storia</h1><a href="/contatti">Contatti</a>${policy}</html>`)).toBe('no add to cart')
  })
  it('drops a catalogue with add to quote and no public price', () => {
    expect(b2cVerdict(`<html><button class="add_to_cart_button">Aggiungi</button><a href="/cart/">Lista</a>${policy}</html>`)).toBe('no public price')
  })
  it('drops a store sold to VAT holders only, even with a cart', () => {
    expect(b2cVerdict(`<html>${shop}${policy}<p>Vendita riservata ai titolari di partita IVA</p></html>`)).toMatch(/^B2B/)
  })
  it('drops prices behind a login', () => {
    expect(b2cVerdict(`<html>${shop}${policy}<p>Accedi per vedere i prezzi</p></html>`)).toMatch(/^B2B: listino riservato/)
  })
  it('drops a reseller area or a B2B portal', () => {
    expect(b2cVerdict(`<html>${shop}${policy}<a href="/area-rivenditori">Area rivenditori</a></html>`)).toMatch(/^B2B/)
    expect(b2cVerdict(`<html>${shop}${policy}<a href="/b2b">Portale B2B</a></html>`)).toMatch(/^B2B/)
  })
  it('drops two B2B words on a store', () => {
    expect(b2cVerdict(`<html>${shop}${policy}<p>Vendita all'ingrosso, richiedi un preventivo</p></html>`)).toBe('B2B: ingrosso, preventivo')
  })
  it('keeps a real store with one stockist link', () => {
    expect(b2cVerdict(`<html>${shop}${policy}<a href="/wholesale">Wholesale</a></html>`)).toBeNull()
  })
  it('drops one B2B word on a weak store', () => {
    const weak = '<a href="/cart">Cart</a><span class="price">€ 10,00</span><button class="add_to_cart_button">Add to cart</button>'
    expect(b2cVerdict(`<html>${weak}${policy}<p>Distributor of fine fabrics</p></html>`)).toBe('B2B: distributor')
  })
  it('drops a store with no consumer shipping or returns policy', () => {
    expect(b2cVerdict(`<html>${shop}</html>`)).toBe('no consumer shipping or returns policy')
  })
})

describe('shopLink', () => {
  it('finds a product or collection page on the same site and skips assets', () => {
    const home = '<link href="/cdn/shop/t/1/assets/app.css"><a href="https://other.com/shop/x">x</a><a href="/collections/new-in">New</a>'
    expect(shopLink(home, 'store.it')).toBe('https://store.it/collections/new-in')
  })
  it('returns null without a shop link', () => {
    expect(shopLink('<a href="/chi-siamo">Chi siamo</a>', 'store.it')).toBeNull()
  })
})

describe('b2cVerdict title (D-109, US review)', () => {
  const store = `${shop}${policy}`
  it('drops a manufacturer or a custom shop by its homepage title', () => {
    expect(b2cVerdict(`<title>Dye Sublimation Apparel Manufacturer | Ram Group</title>${store}`)).toBe('B2B: titolo "manufacturer"')
    expect(b2cVerdict(`<title>Custom Embroidery, Screen Printing and More</title>${store}`)).toMatch(/^B2B: titolo/)
    expect(b2cVerdict(`<title>Home | Anchor Uniform</title>${store}`)).toMatch(/^B2B: titolo/)
    expect(b2cVerdict(`<title>Home - RD Construction</title>${store}`)).toBe('B2B: titolo "construction"')
  })
  it('keeps a store whose title only names what it sells', () => {
    expect(b2cVerdict(`<title>Top Brands of BBQ Equipment and Supplies</title>${store}`)).toBeNull()
    expect(b2cVerdict(`<title>Apparel to Gifts Embroidery – Personalized Apparel and Gifts</title>${store}`)).toBeNull()
  })
})

describe('b2cVerdict services for ecommerce (D-109 addendum)', () => {
  const store = `${shop}${policy}`
  it('drops SaaS and agencies that talk about shops', () => {
    expect(b2cVerdict(`${store}<a href="/demo">Richiedi una demo</a>`)).toBe('B2B: servizi per ecommerce')
    expect(b2cVerdict(`${store}<h2>La spedizione perfetta per il tuo e-commerce</h2>`)).toBe('B2B: servizi per ecommerce')
    expect(b2cVerdict(`<title>Agenzia a Milano</title>${store}`)).toMatch(/^B2B: titolo "agenzia"/)
    expect(b2cVerdict(`${store}<footer><a href="https://x.it">Web Agency Modena</a><img alt="agenzia di comunicazione"></footer>`)).toBeNull()
  })
  it('drops a supplier to the industry by its title', () => {
    expect(b2cVerdict(`<title>Trapper srl - Pellicce per l&#039;industria della moda</title>${store}`)).toMatch(/^B2B: titolo "per l'industria"/)
  })
})

describe('emailOnSite', () => {
  it('accepts the store domain, a subdomain and the same name on another extension', () => {
    expect(emailOnSite('anna@brand.it', 'brand.it')).toBe(true)
    expect(emailOnSite('anna@shop.brand.it', 'brand.it')).toBe(true)
    expect(emailOnSite('anna@brand.com', 'www.brand.it')).toBe(true)
    expect(emailOnSite('anna@brand.co.uk', 'brand.com')).toBe(true)
    expect(emailOnSite('anna@damiani.com', 'damianigroup.com')).toBe(true)
  })
  it('refuses a company with a similar name on another domain', () => {
    expect(emailOnSite('info@greatescapescypress.com', 'greatescapes.it')).toBe(false)
  })
})

describe('b2cVerdict with the store API', () => {
  it('passes a store whose theme draws products in script when the API sells them', () => {
    const home = `<a href="/cart/">Cart</a>${policy}`
    expect(b2cVerdict(home)).toBe('no add to cart')
    expect(b2cVerdict(home, null, 12)).toBeNull()
  })
  it('still drops a B2B site that sells through its API', () => {
    expect(b2cVerdict(`<p>Vendita riservata ai titolari di partita IVA</p>${policy}`, null, 12)).toMatch(/^B2B/)
  })
})

describe('b2cVerdict store locator', () => {
  it('does not count "trova un rivenditore" as a B2B word', () => {
    const weak = '<a href="/cart">Cart</a><span class="price">€ 10,00</span><button class="add_to_cart_button">Add to cart</button>'
    expect(b2cVerdict(`${weak}${policy}<a href="/store-locator">Trova un rivenditore</a>`)).toBeNull()
  })
})

describe('b2cVerdict manufacturing', () => {
  it('drops a site that talks about manufacturing again and again', () => {
    expect(b2cVerdict(`${shop}${policy}<p>Manufacturing for brands. Our manufacturing team. Small batch manufacturing.</p>`)).toBe('B2B: produttore')
  })
})

describe('second pass for carts drawn in script', () => {
  it('reads the price of a product offer in JSON-LD', () => {
    const page = '<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Product","name":"Ivy","offers":{"@type":"Offer","price":"170.00","priceCurrency":"EUR"}}]}</script>'
    expect(productOffer(page)).toEqual({ price: 170, currency: 'EUR' })
  })
  it('ignores JSON-LD without a priced product', () => {
    expect(productOffer('<script type="application/ld+json">{"@type":"Organization","name":"X"}</script>')).toBeNull()
    expect(productOffer('<script type="application/ld+json">{"@type":"Product","offers":{"price":"0"}}</script>')).toBeNull()
    expect(productOffer('<script type="application/ld+json">{"@type":"Product","offers":{"price":"12","availability":"https://schema.org/OutOfStock"}}</script>')).toBeNull()
  })
  it('knows a cart page from a soft 404', () => {
    expect(CART_PAGE.test('<h1>Carrello</h1><p>Il tuo carrello è vuoto.</p>')).toBe(true)
    expect(CART_PAGE.test('<p>Your cart is currently empty.</p>')).toBe(true)
    expect(CART_PAGE.test('<h1>Benvenuti nella nostra azienda</h1>')).toBe(false)
  })
})

describe('b2cVerdict, shops where nothing can be bought (Dante, valdibella.com)', () => {
  const readMore = (id: number) => `<span class="woocommerce-Price-amount">12,00 €</span><a href="/prodotto/x/" aria-describedby="woocommerce_loop_add_to_cart_link_describedby_${id}" class="button product_type_simple" data-product_id="${id}">Leggi tutto</a>`
  it('does not count WooCommerce "read more" links as add to cart', () => {
    expect(b2cVerdict(`${readMore(1)}${readMore(2)}${readMore(3)}${policy}`)).toBe('no add to cart')
  })
  it('does not count a plugin file name as add to cart', () => {
    const css = '<link rel="stylesheet" href="/wp-content/plugins/hide-price-add-to-cart-button/front.css">'
    expect(b2cVerdict(`${css}<span class="price">€ 10,00</span>${policy}`)).toBe('no add to cart')
  })
  it('drops a shop that takes orders by email or has suspended online sales', () => {
    expect(b2cVerdict(`${shop}${policy}<p>Per effettuare un ordine, scrivi a info@x.it</p>`)).toBe('B2B: vendita online ferma')
    expect(b2cVerdict(`${shop}${policy}<p>Vendita online momentaneamente sospesa</p>`)).toBe('B2B: vendita online ferma')
  })
})

describe('isChallenge', () => {
  it('knows a captcha page from a store', () => {
    expect(isChallenge('<html><head> <title>CrowdSec Captcha</title></head></html>')).toBe(true)
    expect(isChallenge('<title>Just a moment...</title>')).toBe(true)
    expect(isChallenge(`<title>Gigolè Store - Abbigliamento</title>${shop}`)).toBe(false)
  })
})

describe('buyButtons', () => {
  it('counts what buys', () => {
    expect(buyButtons('<a href="/shop/?add-to-cart=12" class="button">Scegli</a><button name="add" type="submit">Add to bag</button><input type="submit" value="Add to Cart"><button><span>Aggiungi al carrello</span></button>')).toBe(4)
  })
  it('does not count theme classes, modal titles, widget settings or read more links', () => {
    expect(buyButtons('<body class="theme cs-ajax-add-to-cart"><h5>add to cart</h5><div data-settings="show_add_to_cart"></div><a aria-describedby="woocommerce_loop_add_to_cart_link_describedby_1" class="button" data-product_id="1">Leggi tutto</a>')).toBe(0)
  })
  it('drops a wholesale-only shop and keeps one closed for holidays', () => {
    expect(b2cVerdict(`${shop}${policy}<p>This store is for wholesale partners only.</p>`)).toBe('B2B: solo rivenditori')
    expect(b2cVerdict(`${shop}${policy}<p>Le vendite online sono sospese dal 14 al 20 luglio</p>`)).toBeNull()
  })
})
