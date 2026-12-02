// Opt-out detection for the cold outreach replies (LinkedIn Unibox, email).
// Rule agreed with the lawyer: whoever says they do not want to be contacted is
// excluded at once and never written again, on any channel. When in doubt we
// exclude: a lost lead costs less than one unwanted email.
// Pure functions, no network: scripts/cold-daily.mjs does the fetching.

const PATTERNS = [
  // English
  /\bunsubscribe\b/i,
  /\bopt[ -]?out\b/i,
  /\b(remove|take) me\b/i,
  /\bstop (emailing|messaging|writing|contacting|sending)\b/i,
  /\b(don'?t|do not|please don'?t|never) (email|message|write|contact|text) (me|us)\b/i,
  /\bnot interested\b/i,
  /\bno thanks?\b/i,
  /\bno,? thank you\b/i,
  /\bleave me alone\b/i,
  // "Going to pass for now", "I'll pass on this": a no. "I'll pass this along" is not.
  /\bpass for now\b/i,
  /\b(going to|gonna|have to|i'?ll|we'?ll|i will|we will) pass(?=\s*([.,!;\n]|$)| on (this|it|that)\b| at this time\b| this time\b| thank)/i,
  /\bspam\b/i,
  // Italian
  /\bdisiscriv/i,
  /\bcancellami\b/i,
  /\b(cancella|rimuovi|togli)(mi)? (il mio|la mia|i miei|dalla|dalle|dai|dal)\b/i,
  /\bnon (mi |ci )?(scrivere|scrivermi|scriverci|scrivetemi|scriveteci|contattare|contattarmi|contattarci|contattatemi|contattateci|mandare|inviare)\b/i,
  /\bnon (mi |ci )?(interessa|interessano|siamo interessati|sono interessat)/i,
  /\bnon sono interessat/i,
  /\bno,? grazie\b/i,
  /\blascia(mo|te)? (pure )?(stare|perdere)\b/i,
  /\bbasta (email|mail|messaggi)\b/i,
  /\bsmetti(la)? di\b/i,
  /\bcancellazione\b/i,
  // Polite forms (23/11: "cancelli la mia mail" was read as a normal reply)
  /\b(cancell|rimuov|elimin|togli)(i|a|ate|ete|iate)(mi|ci)?\b.{0,25}\b(mail|email|e-mail|indirizz|contatt|nominativ|dati)/i,
  /\b(cancellatemi|cancellateci|rimuovetemi|rimuoveteci|toglietemi|eliminatemi)\b/i,
  /\b(cancell|rimuov|elimin|togli)\w*\b.*\b(database|banca dati|archivi|mailing)\b/i,
  /\b(dal|dai|dalla|dalle) (vostr|tuo|tua|tuoi|tue)\w* (database|banca dati|archivi|mailing|list)/i,
]

// Mail clients wrap lines at about 72 characters, so a refusal can be split over two lines
// (1/12: "non siamo\r\ninteressati" was read as a normal reply). Every space in a pattern
// matches any white space; `.*` still stays on one line, away from legal disclaimers.
const WRAPPED = PATTERNS.map((re) => new RegExp(re.source.replaceAll(' ', '\\s+').replaceAll('.{0,25}', '[\\s\\S]{0,25}'), re.flags))

/** A short bare refusal ("no", "No.", "stop", "nope") is an opt-out too. */
const BARE = /^\s*(no+|nope|stop|basta|no grazie|no thanks?)\s*[.!]*\s*$/i

/** True when the new part of a reply is only a bare refusal ("no", "No.", "nope"). */
export function isBareNo(text) {
  const fresh = (text || '').split(/\n\s*(On .+ wrote:|Il giorno .+ ha scritto:|From: |Da: )/i)[0].split('\n').filter((l) => !l.trim().startsWith('>')).join('\n')
  return /^\s*(no+|nope)\s*[.!]*\s*$/i.test(fresh) || /^\s*(no+|nope)\s*[.!]*\s*$/i.test(fresh.trim().split('\n')[0])
}

/** True when a reply asks not to be contacted again. */
export function isOptOut(text) {
  if (!text || typeof text !== 'string') return false
  // Only the new part of an email reply: drop quoted lines and the quoted thread.
  const fresh = text
    .split(/\n\s*(On .+ wrote:|Il giorno .+ ha scritto:|-----(Original Message|Messaggio originale)-----|From: |Da: )/i)[0]
    .split('\n')
    .filter((line) => !line.trim().startsWith('>'))
    .join('\n')
    .replace(/[\u2018\u2019]/g, "'") // phones write don’t
  // A refusal followed by a signature: "No" on its own first line is enough.
  const firstLine = fresh.trim().split('\n')[0]
  return BARE.test(fresh) || BARE.test(firstLine) || WRAPPED.some((re) => re.test(fresh))
}

/** Subject without reply/forward prefixes and [tags]. */
const bareSubject = (s) =>
  String(s || '')
    .replace(/^(\s*((re|r|i|fw|fwd|aw|sv|rif)(\[\d+\])?\s*:|\[[^\]]*\]|\*+\s*spam\s*\*+))+/i, '')
    .trim()

/**
 * True when a reply says no in its subject ("Going to pass for now", with an empty body). Only
 * the words they added count: our subject (or the store's name, which is in all of ours) and
 * the spam tags of mail filters are taken out first.
 * @param {string} subject
 * @param {(string | null | undefined)[]} ours our subjects in that conversation, or the store's name
 */
export function isSubjectOptOut(subject, ours = []) {
  let theirs = bareSubject(subject).toLowerCase()
  for (const o of ours.map((x) => bareSubject(x).toLowerCase()).filter(Boolean)) theirs = theirs.replaceAll(o, ' ')
  return isOptOut(theirs.replace(/\W*\bspam\b\W*/g, ' ').trim())
}
