// Da un testo qualunque (un documento, un'email, le scritte di una foto) agli appigli da cercare.
import { CODICI, coordinate, dominioRegistrabile, ipPrivato, leggiIp, nomeHost, pivaValida } from './riconosci.js';

const LETTERA = '\\p{L}[\\p{L}\\d\'’.-]*', NOME = `(?:${LETTERA}\\s+){0,5}${LETTERA}`;
const VIA = '(?:via|viale|v\\.le|piazza|p\\.za|piazzale|p\\.le|corso|c\\.so|largo|vicolo|lungomare|lungotevere|contrada|strada statale|rue|avenue|boulevard|calle|avenida|plaza|paseo|rua|praça|ul\\.|ulica|aleja|strada|bulevardul|carrer)';
const INDIRIZZO = new RegExp(`(?<![\\p{L}\\d])(${VIA}\\s+(?:${NOME}))(?:\\s*,?\\s*(?:n\\.?\\s*)?(\\d{1,4}(?:\\s?[/]?\\s?[a-zA-Z])?))?(?![\\p{L}\\d])(?:\\s*[,–-]?\\s*(\\d{5})\\s+([\\p{Lu}][\\p{L}'’ ]{2,30}))?`, 'giu');
const TEDESCO = /(?<![\p{L}])(\p{Lu}[\p{L}-]+(?:straße|strasse|str\.|platz|gasse|allee|weg|straat|laan|plein|gatan|vägen|gade|vej|gata))\s+(\d{1,4}\s?[a-z]?)?/gu;
const FORME = 'S\\.?p\\.?A\\.?|S\\.?r\\.?l\\.?s?\\.?|S\\.?n\\.?c\\.?|S\\.?a\\.?s\\.?|GmbH|Ltd\\.?|Limited|Inc\\.?|LLC|L\\.L\\.C\\.|PLC|N\\.V\\.|B\\.V\\.|AG|S\\.A\\.|SAS|SARL|Sp\\. z o\\.o\\.|Oy|AB|ApS';
const AZIENDA = new RegExp(`(?<![\\p{L}\\d])((?:[\\p{Lu}\\d][\\p{L}\\d&.'’-]*\\s+){1,5})(${FORME})(?![\\p{L}\\d])`, 'gu');
const FINTI = /^(?:example\.(?:com|org|net)|w3\.org|schema\.org|purl\.org|openxmlformats\.org|microsoft\.com|adobe\.com|localhost)$/;
const MESI = { gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6, luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12, january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
const giorno = (a, m, g) => { a = +a; m = +m; g = +g; if (a < 100) a += a > 60 ? 1900 : 2000; return a >= 1900 && a <= 2100 && m >= 1 && m <= 12 && g >= 1 && g <= 31 ? `${a}-${String(m).padStart(2, '0')}-${String(g).padStart(2, '0')}` : null; };

const LEGA = /^(?:di|del|della|dello|dei|degli|delle|dell'.*|d'.*|da|de|la|le|lo|al|alla|in|sul|sulla|san|du|des|der|von|e|y)$/i;
// Le parole dopo «via» valgono finché sembrano un nome: «via Roma nel pomeriggio» diventa «via Roma».
function nomeProprio(parole, almeno = 1) { let n = 0; for (const [i, p] of parole.entries()) { if (/^[\p{Lu}\d]/u.test(p)) n = i + 1; else if (!LEGA.test(p)) break; } return parole.slice(0, Math.max(almeno, n)).join(' '); }
export function estrai(testo, { file = false } = {}) {
  let t = (testo || '').normalize('NFC').slice(0, 2e6);
  const fuori = new Map(), mappe = [];
  const metti = (tipo, valore, o = {}) => { const k = tipo + '\n' + valore.toLowerCase(), v = fuori.get(k); if (v) v.volte++; else fuori.set(k, { tipo, valore, volte: 1, ...o }); };
  // coordinate e link di mappe
  for (const m of t.matchAll(/https?:\/\/(?:www\.)?(?:google\.[a-z.]+\/maps|maps\.google|goo\.gl\/maps|maps\.apple\.com|(?:www\.)?openstreetmap\.org|yandex\.[a-z]+\/maps)\S*/gi)) { const c = coordinate(m[0]); if (c) { metti('luogo', c.map((v) => v.toFixed(6)).join(', '), { come: 'link di una mappa' }); mappe.push(m[0]); } }
  for (const u of mappe) t = t.replaceAll(u, ' '.repeat(u.length));
  for (const m of t.matchAll(/\d{1,3}\s*[°º]\s*\d{1,2}\s*['′’]\s*(?:\d{1,2}(?:[.,]\d+)?\s*(?:"|″|”|'')\s*)?[NS][\s,;]+\d{1,3}\s*[°º]\s*\d{1,2}\s*['′’]\s*(?:\d{1,2}(?:[.,]\d+)?\s*(?:"|″|”|'')\s*)?[EWO]/gi)) { const c = coordinate(m[0]); if (c) metti('luogo', c.map((v) => v.toFixed(6)).join(', '), { come: 'coordinate' }); }
  for (const m of t.matchAll(/(?<![\d.])(-?\d{1,2}\.\d{4,8})\s*[,;\s]\s*(-?\d{1,3}\.\d{4,8})(?!\d|\.\d)/g)) { const c = coordinate(`${m[1]}, ${m[2]}`); if (c) metti('luogo', c.map((v) => v.toFixed(6)).join(', '), { come: 'coordinate' }); }
  // rete
  for (const m of t.matchAll(/(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?!\d|\.\d)/g)) { const ip = leggiIp(m[0]); if (ip && !ipPrivato(ip) && !/^(?:\d\.){3}\d$/.test(ip)) metti('ip', ip); }
  for (const m of t.matchAll(/(?<![\w:])(?:[0-9a-f]{1,4}:){3,7}(?::?[0-9a-f]{1,4}){1,4}(?![\w:])/gi)) { const ip = leggiIp(m[0]); if (ip && !ipPrivato(ip)) metti('ip', ip); }
  for (const m of t.matchAll(/(?:https?:\/\/|(?<=@)|(?<![\w@.-]))((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})(?![\w-])/gi)) {
    const h = nomeHost(m[1]), d = h && dominioRegistrabile(h), url = m[0].includes('://') || /^www\./i.test(m[1]) || t[m.index - 1] === '@';
    if (!d || FINTI.test(d)) continue;
    if (!url && /\.(?:jpe?g|png|pdf|docx?|xlsx?|pptx?|txt|zip|html?|js|css|md|py|sh|mov|mp4)$/i.test(m[1])) continue;  // un nome di file non è un sito
    if (!url && file && !/\.(?:it|com|org|net|eu|info|io|gov|edu)$/i.test(d)) continue;
    metti('dominio', d, t[m.index - 1] === '@' ? { come: 'indirizzo email' } : {});
  }
  // imprese
  for (const m of t.matchAll(/(?<!\d)(?:IT\s?)?(\d{11})(?!\d)/g)) if (pivaValida(m[1]) && (/iva|vat|c\.?\s?f\.?|fiscale|IT\s?$/i.test(t.slice(Math.max(0, m.index - 40), m.index + 3)))) metti('iva', 'IT' + m[1]);
  for (const m of t.matchAll(AZIENDA)) { const n = `${m[1].trim()} ${m[2]}`.replace(/\s+/g, ' ').replace(/^(?:Spett\.?(?:le|li)?|Ditta|Impresa|Società|Soc\.|Alla|Al|Della|Dalla)\s+/, ''); if (n.length < 70 && !/^(?:La|Il|Lo|Per|Con|Di|Da|A|E)\s/.test(n)) metti('azienda', n); else if (n.length < 70) metti('azienda', n.replace(/^\S+\s+/, '')); }
  for (const [s, nome] of CODICI) for (const m of t.matchAll(new RegExp(`(?<![A-Za-z0-9_-])${s}(?![A-Za-z0-9_-])`, 'g'))) metti('codice', m[0], { come: nome });
  // posti
  for (const m of t.matchAll(INDIRIZZO)) { const w = m[1].replace(/\s+/g, ' ').trim().split(' '), citta = m[4] && nomeProprio(m[4].trim().split(' ')), dopo = m[1].trim().length === w.join(' ').length; let v = `${w[0]} ${nomeProprio(w.slice(1))}`; const civico = v === w.join(' ') || !dopo ? m[2] : ''; if (w.length < 2 || /^(?:via|strada)\s+(?:e-?mail|pec|fax|web|mail|telefono|internet|di|da|a|con|per|che|the)\b/i.test(v)) continue; v = v.replace(/\s+(?:tel|fax|cap|p\.?iva|e-?mail|www|n)\b.*$/i, ''); metti('indirizzo', [v, civico].filter(Boolean).join(' ') + (citta && civico !== '' ? `, ${m[3]} ${citta}` : '')); }
  for (const m of t.matchAll(TEDESCO)) metti('indirizzo', m[0].trim());
  for (const m of t.matchAll(/(?<![\d+])(?:\+|00)\s?(\d[\d\s().-]{6,16}\d)/g)) if (!pivaValida(m[0].replace(/\D/g, ''))) metti('prefisso', '+' + m[1].replace(/\D/g, '').slice(0, 4));
  for (const m of t.matchAll(/(?<![A-Fa-f0-9])(?:[A-Fa-f0-9]{64}|[A-Fa-f0-9]{40}|[A-Fa-f0-9]{32})(?![A-Fa-f0-9])/g)) if (/[a-f]/i.test(m[0]) && /\d/.test(m[0])) metti('impronta', m[0].toLowerCase());
  // date
  const date = new Map(), d = (g, i) => { if (g && !date.has(g)) date.set(g, t.slice(Math.max(0, i - 50), i + 60).replace(/\s+/g, ' ').trim()); };
  for (const m of t.matchAll(/(?<!\d)(\d{4})-(\d\d)-(\d\d)(?!\d)/g)) d(giorno(m[1], m[2], m[3]), m.index);
  for (const m of t.matchAll(/(?<![\d/.-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?![\d/])/g)) d(giorno(m[3], m[2], m[1]), m.index);
  for (const m of t.matchAll(new RegExp(`(?<!\\d)(\\d{1,2})°?\\s+(${Object.keys(MESI).join('|')})\\s+(\\d{4})(?!\\d)`, 'gi'))) d(giorno(m[3], MESI[m[2].toLowerCase()], m[1]), m.index);
  return { voci: [...fuori.values()].sort((a, b) => b.volte - a.volte), date: [...date].map(([g, dove]) => ({ giorno: g, dove })).sort((a, b) => a.giorno.localeCompare(b.giorno)) };
}
// Da scritte brevi (insegne, cartelli) a nomi che vale la pena di cercare sulla mappa.
export function nomiDaCercare(righe) {
  const fuori = [];
  for (const [i, r] of righe.entries()) {
    const t = r.testo.replace(/[|•*_=<>]+/g, ' ').replace(/\s+/g, ' ').trim(), v = t.replace(/[^\p{L}]/gu, '').length;
    if ((r.lettura ?? 1) < 0.75 || v < 4 || t.length > 60) continue;
    if (/^(?:www\.|https?:|tel|fax|@)|[@]|^\+?\d[\d\s./-]+$/i.test(t)) continue;
    if (/^(?:aperto|chiuso|open|closed|stop|exit|uscita|entrata|ingresso|push|pull|tirare|spingere|vietato.*|no parking|parking|parcheggio|taxi|toilet|wc|sale|saldi|menu|affittasi|vendesi|offerta.*|sconto.*|thank you|benvenuti|welcome)$/i.test(t)) continue;
    const via = new RegExp(`^${VIA}\\s`, 'iu').test(t) || /(?:straße|strasse|str\.|gasse|platz|straat|gatan|street|road|avenue)\b/i.test(t);
    const locale = /farmaci|hotel|albergo|ristorante|trattoria|osteria|pizzeria|bar |caff|café|banca|chiesa|scuola|museo|teatro|stazione|station|pharmacy|apotheke|pharmacie|hostel|municipio|comune di|ospedale|supermer|libreria|pub|church|school|bank/i.test(t);
    fuori.push({ testo: t, voto: (via ? 5 : 0) + (locale ? 4 : 0) + Math.min(3, t.split(' ').length) + (r.h || 0) / 200, via, locale, riga: i });
  }
  return fuori.sort((a, b) => b.voto - a.voto).filter((r, i, v) => v.findIndex((q) => q.testo.toLowerCase() === r.testo.toLowerCase()) === i);
}
