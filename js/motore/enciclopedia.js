// Wikidata, Wikipedia, Commons e Panoramax: che cos'è, dov'è, che faccia ha. Solo enti e luoghi: le persone si saltano.
import { ErroreRete, Rete } from './rete.js';
const rete = new Rete(null), qs = (o) => new URLSearchParams({ format: 'json', origin: '*', ...o }).toString();
const WD = 'https://www.wikidata.org/w/api.php?', aspetta = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(base, o, x, fonte) {  // «Search is currently too busy»: si aspetta e si riprova
  for (let n = 0; ; n++) {
    const d = (await (x ? x.scarica(fonte, base + qs(o)) : rete.scarica(base + qs(o)))).json();
    if (!d.error) return d;
    if (n >= 3 || !/busy|ratelimited|maxlag/.test(d.error.code)) throw new ErroreRete(/busy|ratelimited|maxlag/.test(d.error.code) ? 'È sovraccarico: riprova fra un minuto.' : `Ha risposto: ${d.error.info || d.error.code}`);
    await aspetta(900 * 2 ** n);
  }
}
export const pulito = (h) => (h || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;|\u00a0/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, '\'').replace(/\s+/g, ' ').trim();

const buoni = (e, p) => { const v = (e.claims?.[p] || []).filter((c) => c.rank !== 'deprecated' && c.mainsnak.snaktype === 'value'), scelti = v.filter((c) => c.rank === 'preferred'); return scelti.length ? scelti : v.filter((c) => !c.qualifiers?.P582).length ? v.filter((c) => !c.qualifiers?.P582) : v; };
const val = (c) => c?.mainsnak?.datavalue?.value ?? c?.datavalue?.value;
const primo = (e, p) => val(buoni(e, p)[0]);
const data = (t) => { const m = /^\+?(\d{4})-(\d\d)-(\d\d)/.exec(t?.time || ''); return m ? (t.precision >= 11 ? `${m[1]}-${m[2]}-${m[3]}` : m[1]) : ''; };
const etichetta = (e) => e?.labels?.it?.value || e?.labels?.mul?.value || e?.labels?.en?.value || Object.values(e?.labels || {})[0]?.value || e?.id || '';
const ENTE = ['P159', 'P452', 'P1454', 'P1128', 'P2139', 'P414', 'P1278', 'P3608', 'P749', 'P355'];
const commons = (f, w = 480) => f && `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(f)}?width=${w}`;

export async function etichette(ids, x) {
  if (!ids.length) return {};
  const d = await api(WD, { action: 'wbgetentities', ids: [...new Set(ids)].slice(0, 50).join('|'), props: 'labels|claims', languages: 'it|mul|en' }, x, 'enciclopedia');
  return d.entities || {};
}
export async function cercaEnti(t, x, quanti = 7) {
  const s = await api(WD, { action: 'wbsearchentities', search: t, language: 'it', uselang: 'it', limit: quanti }, x, 'enciclopedia'), id = (s.search || []).map((r) => r.id);
  if (!id.length) return [];
  const e = (await api(WD, { action: 'wbgetentities', ids: id.join('|'), props: 'labels|descriptions|claims|sitelinks', languages: 'it|mul|en', sitefilter: 'itwiki|enwiki' }, x, 'enciclopedia')).entities;
  return id.map((i) => e[i]).filter((v) => v && !v.missing).map((v) => {
    const c = primo(v, 'P625');
    return { id: v.id, nome: etichetta(v), che: v.descriptions?.it?.value || v.descriptions?.en?.value || '', umano: buoni(v, 'P31').some((k) => val(k)?.id === 'Q5'), ente: ENTE.filter((p) => v.claims?.[p]).length, lat: c?.latitude, lon: c?.longitude, grezzo: v, link: 'https://www.wikidata.org/wiki/' + v.id };
  });
}
export async function scheda(v, x) {  // tutto quello che Wikidata sa di un ente, con i nomi al posto dei codici
  const e = v.grezzo, sede = buoni(e, 'P159')[0], q = (p) => sede?.qualifiers?.[p]?.[0]?.datavalue?.value, capo = buoni(e, 'P749').map(val), figlie = buoni(e, 'P355').map(val), settore = buoni(e, 'P452').map(val), forma = primo(e, 'P1454'), stato = primo(e, 'P17'), citta = val(sede), borsa = buoni(e, 'P414').map(val);
  const n = await etichette([citta, stato, forma, ...capo.slice(0, 3), ...figlie.slice(0, 14), ...settore.slice(0, 4), ...borsa.slice(0, 3)].filter(Boolean).map((r) => r.id), x);
  const nome = (r) => (r ? etichetta(n[r.id]) : ''), dip = buoni(e, 'P1128').sort((a, b) => (b.qualifiers?.P585?.[0]?.datavalue?.value.time || '').localeCompare(a.qualifiers?.P585?.[0]?.datavalue?.value.time || ''))[0], pc = citta && primo(n[citta.id] || {}, 'P625'), punto = q('P625');
  return { nome: v.nome, che: v.che, link: v.link, citta: nome(citta), paese: nome(stato), via: q('P6375')?.text || primo(e, 'P6375')?.text || '', cap: q('P281') || '', punto: punto ? { lat: punto.latitude, lon: punto.longitude } : null, puntoCitta: pc ? { lat: pc.latitude, lon: pc.longitude } : null,
    puntoProprio: Number.isFinite(v.lat) ? { lat: v.lat, lon: v.lon } : null, siti: buoni(e, 'P856').map(val).slice(0, 3), logo: commons(primo(e, 'P154'), 300), foto: commons(primo(e, 'P18'), 800), nata: data(primo(e, 'P571')), chiusa: data(primo(e, 'P576')), dipendenti: +val(dip)?.amount || 0, dipendentiAl: data(dip?.qualifiers?.P585?.[0]?.datavalue?.value),
    forma: nome(forma), settore: settore.slice(0, 4).map(nome).filter(Boolean), capogruppo: capo.slice(0, 3).map(nome).filter(Boolean), controllate: figlie.slice(0, 14).map(nome).filter(Boolean), borsa: borsa.slice(0, 3).map(nome).filter(Boolean), lei: primo(e, 'P1278') || '', iva: primo(e, 'P3608') || '',
    wiki: e.sitelinks?.itwiki ? ['it', e.sitelinks.itwiki.title] : e.sitelinks?.enwiki ? ['en', e.sitelinks.enwiki.title] : null };
}
export async function riassunto([lingua, titolo], x) {
  const d = await api(`https://${lingua}.wikipedia.org/w/api.php?`, { action: 'query', titles: titolo, prop: 'extracts', exintro: 1, explaintext: 1, exsentences: 3, redirects: 1 }, x, 'wikipedia'), p = Object.values(d.query?.pages || {})[0];
  return { testo: p?.extract?.trim() || '', link: `https://${lingua}.wikipedia.org/wiki/${encodeURIComponent(titolo.replaceAll(' ', '_'))}` };
}
export async function vociVicine(lat, lon, raggio, x) {
  const d = await api('https://it.wikipedia.org/w/api.php?', { action: 'query', generator: 'geosearch', ggscoord: `${lat}|${lon}`, ggsradius: Math.min(10000, raggio), ggslimit: 20, prop: 'coordinates|pageimages|description', piprop: 'thumbnail', pithumbsize: 240, pilimit: 20, colimit: 20 }, x, 'wikipedia');
  return Object.values(d.query?.pages || {}).filter((p) => p.coordinates).map((p) => ({ nome: p.title, che: p.description || '', lat: p.coordinates[0].lat, lon: p.coordinates[0].lon, foto: p.thumbnail?.source, link: `https://it.wikipedia.org/?curid=${p.pageid}` }));
}
// Foto con la posizione, scattate lì intorno. «grande» serve per confrontarle, «piccola» per mostrarle.
export async function fotoCommons(lat, lon, raggio, quante = 40, x) {
  const d = await api('https://commons.wikimedia.org/w/api.php?', { action: 'query', generator: 'geosearch', ggscoord: `${lat.toFixed(5)}|${lon.toFixed(5)}`, ggsradius: Math.max(10, Math.min(10000, Math.round(raggio))), ggslimit: Math.min(50, quante), ggsnamespace: 6, prop: 'imageinfo|coordinates', iiprop: 'url|mime|extmetadata', iiextmetadatafilter: 'DateTimeOriginal|Artist|LicenseShortName', iiurlwidth: 480, colimit: 50 }, x, 'commons');
  return Object.values(d.query?.pages || {}).filter((p) => p.coordinates && /jpeg|webp/.test(p.imageinfo?.[0]?.mime)).map((p) => { const i = p.imageinfo[0], m = i.extmetadata || {}; return { fonte: 'commons', nome: p.title.replace(/^File:|\.\w+$/g, ''), lat: p.coordinates[0].lat, lon: p.coordinates[0].lon, piccola: i.thumburl, grande: i.thumburl, quando: /\d{4}/.exec(pulito(m.DateTimeOriginal?.value))?.[0] || '', autore: pulito(m.Artist?.value).slice(0, 60), licenza: pulito(m.LicenseShortName?.value), link: i.descriptionurl }; });
}
export async function fotoStrada(lat, lon, metri, quante = 20, x) {
  const dy = metri / 111320, dx = dy / Math.cos(lat * Math.PI / 180), u = `https://api.panoramax.xyz/api/search?bbox=${[lon - dx, lat - dy, lon + dx, lat + dy].map((v) => v.toFixed(5)).join(',')}&limit=${quante}`;
  const d = (await (x ? x.scarica('panoramax', u) : rete.scarica(u))).json();
  return (d.features || []).map((f) => ({ fonte: 'panoramax', nome: 'Foto dalla strada', lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], piccola: f.assets?.thumb?.href, grande: f.assets?.thumb?.href, verso: f.properties['view:azimuth'], quando: (f.properties.datetime || '').slice(0, 10), autore: f.properties['geovisio:producer'] || '', licenza: f.properties.license || '', link: `https://api.panoramax.xyz/#focus=pic&pic=${f.id}` })).filter((f) => f.piccola);
}
