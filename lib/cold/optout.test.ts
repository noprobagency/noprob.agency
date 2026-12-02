import { describe, expect, it } from 'vitest'
import { isOptOut, isSubjectOptOut } from './optout.mjs'
import { isSuppressed, parseSuppressed } from './sweep.mjs'

describe('isOptOut', () => {
  it('catches English refusals', () => {
    expect(isOptOut('Please unsubscribe me')).toBe(true)
    expect(isOptOut('Not interested, thanks')).toBe(true)
    expect(isOptOut("Don't email me again")).toBe(true)
    expect(isOptOut('Please remove me from your list')).toBe(true)
    expect(isOptOut('No.')).toBe(true)
    expect(isOptOut('stop')).toBe(true)
  })

  it('catches Italian refusals', () => {
    expect(isOptOut('Non mi interessa, grazie')).toBe(true)
    expect(isOptOut('Non scrivermi più per favore')).toBe(true)
    expect(isOptOut('Cancellami dalla lista')).toBe(true)
    expect(isOptOut('No grazie')).toBe(true)
    expect(isOptOut('Non siamo interessati al momento')).toBe(true)
    expect(isOptOut('Per cortesia cancelli la mia mail\n\nGrazie')).toBe(true)
    expect(isOptOut('Cancellate la mia email dalla lista')).toBe(true)
    expect(isOptOut('Rimuovete il mio indirizzo')).toBe(true)
    expect(isOptOut('Rimuovetemi, grazie')).toBe(true)
    expect(isOptOut('Non scrivetemi più')).toBe(true)
  })

  it('reads a refusal the mail client split over two lines', () => {
    expect(isOptOut('Buongiorno,\r\n\r\nLa ringrazio per l\'interesse dimostrato, ma Le comunico che non siamo\r\ninteressati alla Sua proposta.\r\n\r\nCordiali saluti')).toBe(true)
    expect(isOptOut('Thanks for writing but we are not\ninterested at this time')).toBe(true)
    expect(isOptOut('La prego di cancellare, anzi cancelli la mia\r\nmail')).toBe(true)
    // A legal disclaimer under a real question is not a refusal.
    expect(isOptOut('Buongiorno, quanto costa?\n\nSe ricevuto per errore La preghiamo di eliminare il messaggio.\nI dati sono nel nostro archivio.')).toBe(false)
  })

  it('leaves real conversations alone', () => {
    expect(isOptOut('Sure, how much is the sprint?')).toBe(false)
    expect(isOptOut('Ciao, si ci stiamo pensando. Quanto tempo serve?')).toBe(false)
    expect(isOptOut('No problem, send me the list of issues')).toBe(false)
    expect(isOptOut('Mi manda i dati del preventivo via mail?')).toBe(false)
    expect(isOptOut('')).toBe(false)
  })

  it('reads only the new part of an email reply', () => {
    expect(isOptOut('Tell me more\n\nOn Mon, Antonio wrote:\n> not interested? reply no')).toBe(false)
    expect(isOptOut('Interesting\n> unsubscribe')).toBe(false)
  })
})

describe('polite English passes and subjects (2/12)', () => {
  it('reads "pass" as a no, not "pass it along"', () => {
    for (const t of ['Going to pass for now', "I'll pass, thanks", 'I\u2019ll pass on this', "We'll pass.", 'We will have to pass at this time', "I'm going to pass\n\nMary"]) expect(isOptOut(t), t).toBe(true)
    for (const t of ["I'll pass this along to our web team", 'I will pass it on to my partner', "We'll pass your email to Anna", 'How do customers pass the checkout?']) expect(isOptOut(t), t).toBe(false)
    expect(isOptOut('Please don\u2019t email me again')).toBe(true)
  })
  it('reads a no written in the subject', () => {
    expect(isSubjectOptOut('Going to pass for now')).toBe(true)
    expect(isSubjectOptOut('Re: Acme - not interested', ['Acme'])).toBe(true)
    expect(isSubjectOptOut('R: no grazie', ['Acme, due cose sulle vendite'])).toBe(true)
  })
  it('does not read our own subject, a store name or a spam tag as a no', () => {
    expect(isSubjectOptOut('Re: Acme, due cose sulle vendite', ['Acme, due cose sulle vendite'])).toBe(false)
    expect(isSubjectOptOut('Re: Stop', ['Stop'])).toBe(false)
    expect(isSubjectOptOut('R: [SPAM] Acme e l\u2019AI', ['Acme'])).toBe(false)
    expect(isSubjectOptOut('Re: ***SPAM*** Acme', ['Acme'])).toBe(false)
    expect(isSubjectOptOut('Re: {Spam?} Acme', ['Acme'])).toBe(false)
    expect(isSubjectOptOut('')).toBe(false)
  })
})

describe('isSuppressed', () => {
  const lead = { website: 'https://www.acme-store.com/shop', email: 'Anna@Acme-Store.com' }
  it('matches an email or the store domain', () => {
    expect(isSuppressed(lead, ['anna@acme-store.com'])).toBe(true)
    expect(isSuppressed(lead, ['@acme-store.com'])).toBe(true)
    expect(isSuppressed({ website: 'acme-store.com' }, ['@acme-store.com'])).toBe(true)
  })
  it('ignores other leads', () => {
    expect(isSuppressed(lead, ['@other.com', 'bob@acme-store.com'])).toBe(false)
    expect(isSuppressed({ website: '' }, ['@acme-store.com'])).toBe(false)
  })
})

describe('parseSuppressed', () => {
  it('drops comments, also after an entry', () => {
    const text = '# header\nAnna@Acme.com # no, cold email diretta 2026-10-23\n\n@shop.it\n'
    expect(parseSuppressed(text)).toEqual(['anna@acme.com', '@shop.it'])
  })
})

describe('review of 15/11', () => {
  it('reads "lasciamo stare" as a no and tells a bare no apart', async () => {
    const { isOptOut, isBareNo } = await import('./optout.mjs')
    expect(isOptOut('Lasciamo stare, grazie')).toBe(true)
    expect(isOptOut('lasciate perdere')).toBe(true)
    expect(isBareNo('No.')).toBe(true)
    expect(isBareNo('No, non lo sappiamo. Ci mandi il documento?')).toBe(false)
  })
})
