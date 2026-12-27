// Confronto fra nomi: accenti, forme giuridiche, refusi, ordine delle parole.
const VUOTE = new Set(('the of and di de del della dei la le il da do dos das el al e y et und a an per for co company compagnia societa '
  + 'spa srl srls snc sas ltd limited llc inc corp corporation gmbh ag sa sarl bv nv plc oy ab jsc ojsc pjsc ooo oao zao pao ao').split(' '));
const TRASL = { ø: 'o', Ø: 'o', ł: 'l', Ł: 'l', đ: 'd', Đ: 'd', ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe' };
export const piega = (n) => (n || '').replace(/[øØłŁđĐıßæœ]/g, (c) => TRASL[c]).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
export const normale = (n) => piega(n).replace(/(?<![\p{L}\p{N}])(?:\p{L}\.\s?){2,}/gu, (m) => m.replace(/[.\s]/g, '') + ' ').replace(/[^\p{L}\p{N}_]+/gu, ' ').trim();
export function parole(n) {
  const t = normale(n).split(' ').filter(Boolean), v = t.filter((p) => !VUOTE.has(p) && p.length > 1);
  return v.length ? v : t;
}
// Ratcliff-Obershelp: quanto due parole hanno pezzi in comune, da 0 a 1.
function comune(a, b) {
  if (!a || !b) return 0;
  let m = 0, ia = 0, ib = 0, riga = new Uint16Array(b.length + 1);
  for (let i = 0; i < a.length; i++) {
    const nuova = new Uint16Array(b.length + 1);
    for (let j = 0; j < b.length; j++) if (a[i] === b[j]) { const l = nuova[j + 1] = riga[j] + 1; if (l > m) { m = l; ia = i + 1 - l; ib = j + 1 - l; } }
    riga = nuova;
  }
  return m ? m + comune(a.slice(0, ia), b.slice(0, ib)) + comune(a.slice(ia + m), b.slice(ib + m)) : 0;
}
export const vicine = (a, b) => (a === b ? 1 : 2 * comune(a, b) / (a.length + b.length));
export function somiglianza(a, b) {
  const pa = Array.isArray(a) ? a : parole(a), pb = parole(b);
  if (!pa.length || !pb.length) return 0;
  if ([...pa].sort().join(' ') === [...pb].sort().join(' ')) return 1;
  const resto = [...pb];
  let tot = 0;
  for (const p of pa) {
    if (!resto.length) break;
    let m = 0, k = -1;
    resto.forEach((r, i) => { const v = vicine(p, r); if (v > m) { m = v; k = i; } });
    if (m >= 0.8) { tot += m; resto.splice(k, 1); }
  }
  return 2 * tot / (pa.length + pb.length);
}
const FORME_S = '(s\\.?\\s?p\\.?\\s?a\\.?|s\\.?\\s?r\\.?\\s?l\\.?\\s?s?\\.?|s\\.?\\s?n\\.?\\s?c\\.?|s\\.?\\s?a\\.?\\s?s\\.?|soc(?:ieta|ietà)?\\.?\\s*coop\\p{L}*\\.?|ltd\\.?|limited|llc|inc\\.?|corp\\.?|gmbh|a\\.?g\\.?|s\\.?a\\.?r?\\.?l?\\.?|b\\.?v\\.?|n\\.?v\\.?|plc|oy|ab|a\\.?s\\.?|'
  + 'in liquidazione|a socio unico|unipersonale|societa\'? per azioni|società per azioni|societa\'? a responsabilita\'? limitata)(?=\\s|$|[,;)])';
export const haForma = (n) => new RegExp('(?<![\\p{L}\\p{N}])' + FORME_S, 'iu').test(n);
export function nomeSemplice(n) {
  const s = n.replace(new RegExp('(?<![\\p{L}\\p{N}])' + FORME_S, 'giu'), ' ').replace(/\s+/g, ' ').replace(/^[ ,.;-]+|[ ,.;-]+$/g, '');
  return s.length >= 3 ? s : n;
}
// 1 = stesso nome e stessa forma giuridica; 0,95 = stesso nome, altra forma (Eni S.p.A. ed Eni GmbH).
export function uguale(a, b) {
  const s = somiglianza(a, b), piatto = (n) => normale(n).replace(/ /g, '');
  return s < 1 || piatto(a) === piatto(b) ? s : 0.95;
}
