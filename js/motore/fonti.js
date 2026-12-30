// I collegamenti ai siti. Ogni funzione interroga una fonte e consegna fatti alla ricerca (x).
// Ritorna 'ok', 'vuoto', 'link' (da aprire a mano), 'prepara', 'salta', oppure [stato, nota].
import { cercaEnti, fotoCommons, fotoStrada, riassunto, scheda, vociVicine } from './enciclopedia.js';
import * as luoghi from './luoghi.js';
import { cercaNellIndice, daProvare, indirizzoPezzo, scompatta } from './commoncrawl.js';
import { haForma, nomeSemplice, uguale } from './nomi.js';
import { ErroreRete } from './rete.js';
import { CODICI, dominioRegistrabile, inverso as nomeInverso, nomeHost, pivaValida } from './riconosci.js';
import * as sanzioni from './sanzioni.js';

// chiave: 'diretta' funziona dal browser, 'ponte' solo passando dal ponte.
export const SITI = {
  lens: { nome: 'Google Lens', sito: 'https://lens.google.com', ambito: 'foto' }, yandex: { nome: 'Yandex Images', sito: 'https://yandex.com/images/', ambito: 'foto' },
  geohints: { nome: 'GeoHints', sito: 'https://geohints.com', ambito: 'indizi' }, suncalc: { nome: 'SunCalc', sito: 'https://www.suncalc.org', ambito: 'luogo' },
  wayback: { nome: 'Wayback Machine', sito: 'https://web.archive.org', ambito: 'rete' }, overpass: { nome: 'Overpass Turbo', sito: 'https://overpass-turbo.eu', ambito: 'luogo' },
  shodan: { nome: 'Shodan', sito: 'https://www.shodan.io', ambito: 'rete', chiave: 'diretta' }, censys: { nome: 'Censys', sito: 'https://platform.censys.io', ambito: 'rete', chiave: 'ponte' },
  urlscan: { nome: 'urlscan.io', sito: 'https://urlscan.io', ambito: 'rete', chiave: 'ponte' }, publicwww: { nome: 'PublicWWW', sito: 'https://publicwww.com', ambito: 'rete', chiave: 'ponte' },
  whoxy: { nome: 'Whoxy', sito: 'https://www.whoxy.com', ambito: 'rete', chiave: 'diretta' }, opencorporates: { nome: 'OpenCorporates', sito: 'https://opencorporates.com', ambito: 'rete', chiave: 'ponte' },
  opensanctions: { nome: 'OpenSanctions', sito: 'https://www.opensanctions.org', ambito: 'rete' },
};
export const AIUTI = { registro: { nome: 'Registro domini' }, dns: { nome: 'DNS' }, certificati: { nome: 'Certificati' }, pagina: { nome: 'Pagina archiviata' }, vies: { nome: 'VIES' }, gleif: { nome: 'GLEIF' },
  enciclopedia: { nome: 'Wikidata' }, wikipedia: { nome: 'Wikipedia' }, commons: { nome: 'Wikimedia Commons' }, panoramax: { nome: 'Panoramax' }, geoip: { nome: 'Posizione dei server' }, satellite: { nome: 'Satellite negli anni' }, testo: { nome: 'Lettura delle scritte' }, vista: { nome: 'Stima del luogo' }, ritratto: { nome: 'Microlink' }, documento: { nome: 'Lettura del documento' },
  mappa: { nome: 'OpenStreetMap' }, meteo: { nome: 'Open-Meteo' }, calcolo: { nome: 'Calcolo di Setaccio' }, file: { nome: 'File' } };
export const nomeFonte = (id) => (SITI[id] || AIUTI[id] || {}).nome || id;

// Le fonti rispondono quando vogliono: questo è l'ordine in cui si leggono i fatti.
const ORDINE = ['In breve', 'Ragione', 'Intestatario', 'Partita', 'Che cosa', 'Sede', 'Codice LEI', 'Gruppo', 'Registrar', 'Sanzioni', 'Fondata', 'Registrato', 'Ultima modifica', 'Scade', 'Passaggi', 'Prima', 'Ultima copia', 'Ospitato', 'Indirizzi', 'Rete', 'Nome inverso', 'Nomi', 'Posizione', 'Porte', 'Servizi su',
  'Falle', 'Sito', 'Altri siti', 'Manda', 'Ci arrivano', 'Siti visti', 'Sottodomini', 'Profili', 'Google', 'Pixel', 'Hotjar', 'Microsoft', 'Yandex', 'Posta', 'Server dei', 'Servizi verificati', 'Titolo', 'Costruito', 'Programma', 'Certificati', 'Indirizzo', 'Edificio', 'Uso', 'Piani', 'Altezza', 'Anno di', 'Architetto', 'Gestito', 'Nello stesso', 'Quota', 'Coordinate', 'Meteo', 'La macchina', 'Tipo', 'Scattata', 'Registrato', 'Creato', 'Modificato', 'Autore', 'Ultima', 'Azienda', 'Oggetto', 'Da', 'A', 'Data', 'Macchina', 'Dimensioni', 'Durata', 'Programma', 'Scritto', 'Impronta'];
export const posto = (k) => { const i = ORDINE.findIndex((o) => k === o || (o.length > 2 && k.startsWith(o))); return i < 0 ? 99 : i; };

const COPERTURA = /redact|privacy|proxy|whoisguard|withheld|not disclosed|data protected|gdpr|hidden|identity protect|statutory masking|registration private|n\/a|^-+$|^none$/i;
const CDN = /cloudflare|akamai|fastly|cloudfront|incapsula|imperva|sucuri|bunny|stackpath|edgecast|gcore|cdn77/i;
const qs = (o) => new URLSearchParams(o).toString();
const conta = (v) => { const m = new Map(); for (const x of v) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(([k]) => k); };
const unici = (v) => [...new Set(v.filter(Boolean))];
const it = (d) => d.split('-').reverse().join('/');

export function data(t) {
  t = (t || '').trim();
  let m = /^(\d{4})[-/.](\d\d)[-/.](\d\d)/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d\d)[/.](\d\d)[/.](\d{4})/.exec(t);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{1,2})-([a-z]{3})-(\d{4})/i.exec(t);
  const k = m ? 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[2].toLowerCase()) : -1;
  return k >= 0 ? `${m[3]}-${String(k + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}
const giorni = (d) => Math.floor((Date.now() - Date.parse(d)) / 86400000);
// HETZNER-AS Hetzner Online GmbH, DE diventa Hetzner Online GmbH
export function retePulita(n) { n = (n || '').replace(/,\s*[A-Z]{2}$/, '').trim(); const m = /^[A-Z0-9][A-Z0-9_.-]*(?:\s+-\s+|\s+)(?=\S*[a-z])(.+)$/.exec(n); return m ? m[1] : n; }

function dateDominio(x, reg, mod, sca, fonte, link) {
  if (reg) {
    x.fatto('quando', 'Registrato il', reg, fonte, link); x.memoria.registrato = reg;
    const g = giorni(reg);
    if (g >= 0 && g < 180) x.nota('attenzione', `Dominio giovane: registrato ${g} giorni fa.`, fonte);
  }
  if (mod) x.fatto('quando', 'Ultima modifica', mod, fonte, link);
  if (sca) {
    x.fatto('quando', 'Scade il', sca, fonte, link);
    const g = giorni(sca);
    if (g > 0) x.nota('attenzione', `La registrazione risulta scaduta il ${it(sca)}.`, fonte);
    else if (g > -30) x.nota('info', `La registrazione scade fra ${-g} giorni.`, fonte);
  }
}
// Solo organizzazioni: i privati che registrano un dominio non finiscono nella scheda.
function intestatario(x, org, paese, citta, fonte, link) {
  org = (org || '').trim();
  if (!org || COPERTURA.test(org)) return x.fatto('chi', 'Intestatario', 'Nascosto o non pubblicato', fonte, link);
  x.fatto('chi', 'Intestatario', org, fonte, link, [citta, paese].filter(Boolean).join(', '));
  x.trova('azienda', org, 'intestatario del dominio');
}

// ---------------------------------------------------------------- domini
function vcard(e) { const f = {}; for (const v of e.vcardArray?.[1] || []) if (v.length >= 4 && !(v[0] in f)) f[v[0]] = v[3]; return f; }
const RDAP = { Accept: 'application/rdap+json, application/json' };

async function registro(x, dom) {
  const tld = dom.split('.').at(-1), elenco = (await x.scarica('registro', 'https://data.iana.org/rdap/dns.json', { prova: false })).json().services;
  const base = elenco.find(([t]) => t.includes(tld))?.[1];
  if (!base) return whois(x, dom, tld);
  const link = 'https://lookup.icann.org/en/lookup?name=' + dom;
  let d;
  try { d = (await x.scarica('registro', (base.find((u) => u.startsWith('https')) || base[0]).replace(/\/$/, '') + '/domain/' + dom, { testate: RDAP })).json(); } catch (e) {
    if (e.stato !== 404) throw e;
    x.nota('attenzione', `Il dominio ${dom} non risulta registrato.`, 'registro');
    return ['vuoto', 'Dominio non registrato.'];
  }
  const ev = Object.fromEntries((d.events || []).map((e) => [e.eventAction, data(e.eventDate)])), schede = [d];
  dateDominio(x, ev.registration, ev['last changed'], ev.expiration, 'registro', link);
  const altro = (d.links || []).find((l) => l.rel === 'related' && /rdap/.test(l.type || ''))?.href;  // il registro .com rimanda al rivenditore, che ha l'intestatario
  if (altro) try { schede.push((await x.scarica('registro', altro, { testate: RDAP })).json()); } catch { /* il rivenditore non risponde: resta il registro */ }
  let org = '', citta = '', paese = '';
  for (const s of schede) for (const e of s.entities || []) {
    const v = vcard(e);
    if (e.roles?.includes('registrar') && v.fn) x.fatto('chi', 'Registrar', v.fn, 'registro', link);
    if (e.roles?.includes('registrant')) {
      org ||= [v.org].flat()[0] || (v.kind === 'org' ? v.fn : '');
      if (Array.isArray(v.adr)) { citta ||= typeof v.adr[3] === 'string' ? v.adr[3] : ''; paese ||= typeof v.adr[6] === 'string' ? v.adr[6] : ''; }
    }
  }
  intestatario(x, org, paese, citta, 'registro', link);
  const ns = unici((d.nameservers || []).map((n) => (n.ldhName || '').toLowerCase().replace(/\.$/, ''))).sort();
  if (ns.length) x.fatto('collegati', 'Server dei nomi', ns.join(', '), 'registro', link);
  return 'ok';
}
const WHOIS = { it: 'whois.nic.it', eu: 'whois.eu', de: 'whois.denic.de', io: 'whois.nic.io', co: 'whois.registry.co', me: 'whois.nic.me', ch: 'whois.nic.ch', at: 'whois.nic.at' };
async function whois(x, dom, tld) {
  const pagina = 'https://www.whoxy.com/whois/' + dom;
  if (!x.ponte || !WHOIS[tld]) { x.apri('whoxy', pagina, `Intestatario e date di ${dom}`); return ['link', `Il registro .${tld} non risponde alle pagine web: la scheda si apre su Whoxy.`]; }
  const t = (await x.whois('registro', WHOIS[tld], (tld === 'de' ? '-T dn ' : '') + dom)).testo().replace(/\r/g, '');
  if (/status:\s*(available|free)|no match|not found|no entries|no data found|nothing found/i.test(t.slice(0, 1500))) { x.nota('attenzione', `Il dominio ${dom} risulta libero: nessuno lo ha registrato.`, 'registro'); return ['vuoto', 'Dominio non registrato.']; }
  const campo = (...n) => { for (const k of n) { const m = new RegExp(`^\\s*${k}\\s*:[ \\t]*(\\S.*)$`, 'im').exec(t); if (m) return m[1].trim(); } return ''; };
  const sezione = (k) => { const r = t.split('\n'), i = r.findIndex((l) => l.trimEnd() === k); if (i < 0) return ''; const f = []; for (let j = i + 1; j < r.length && (/^\s+\S/.test(r[j]) || !r[j].trim()); j++) { if (!r[j].trim()) break; f.push(r[j]); } return f.join('\n'); };
  const link = tld === 'it' ? 'https://web-whois.nic.it/' : null;
  dateDominio(x, data(campo('Created', 'Creation Date', 'registered')), data(campo('Last Update', 'Updated Date', 'changed')), data(campo('Expire Date', 'Registry Expiry Date', 'Expiry Date', 'expires?')), 'registro', link);
  let ns;
  if (tld === 'it') {
    const s = sezione('Registrant'), ind = [];
    let dentro = false;
    for (const l of s.split('\n')) { const m = /^\s+Address:\s*(.*)$/.exec(l); if (m) { dentro = true; ind.push(m[1].trim()); } else if (/^\s+[A-Z][\w ]*:/.test(l)) dentro = false; else if (dentro) ind.push(l.trim()); }
    const cap = ind.findIndex((l) => /^\d{5}$/.test(l));
    intestatario(x, /Organization:\s*(.+)/.exec(s)?.[1], /^[A-Z]{2}$/.test(ind.at(-1) || '') ? ind.at(-1) : '', cap > 0 ? ind[cap - 1] : '', 'registro', link);
    const r = /Organization:\s*(.+)/.exec(sezione('Registrar'));
    if (r) x.fatto('chi', 'Registrar', r[1].trim(), 'registro', link);
    ns = [...sezione('Nameservers').matchAll(/^\s+([a-z0-9.-]+\.[a-z]{2,})/gim)].map((m) => m[1]);
  } else {
    intestatario(x, campo('Registrant Organi[sz]ation', 'org'), campo('Registrant Country'), '', 'registro', link);
    if (campo('Registrar')) x.fatto('chi', 'Registrar', campo('Registrar'), 'registro', link);
    ns = [...t.matchAll(/^\s*(?:Name Server|nserver)\s*:\s*(\S+)/gim)].map((m) => m[1]);
  }
  if (ns.length) x.fatto('collegati', 'Server dei nomi', unici(ns.map((n) => n.toLowerCase().replace(/\.$/, ''))).sort().join(', '), 'registro', link);
  return 'ok';
}
async function whoxy(x, dom) {
  const pagina = 'https://www.whoxy.com/whois/' + dom, k = x.chiave('whoxy');
  if (!k) { x.apri('whoxy', pagina, `Storico degli intestatari di ${dom}`); return ['link', 'Lo storico si vede sul sito, oppure qui con una chiave.']; }
  const d = (await x.scarica('whoxy', 'https://api.whoxy.com/?' + qs({ key: k, history: dom }))).json();
  if (d.status !== 1) throw new ErroreRete(`Whoxy: ${d.status_reason || 'richiesta rifiutata'}`);
  const visti = [];
  for (const r of d.whois_records || []) {
    const org = r.registrant_contact?.company_name || '', chi = org && !COPERTURA.test(org) ? org : 'nascosto o privato', reg = r.domain_registrar?.registrar_name || '';
    if (!visti.length || visti.at(-1).chi !== chi || visti.at(-1).reg !== reg) visti.push({ g: data(r.update_date || r.query_time || r.create_date), chi, reg });
  }
  if (!visti.length) { x.apri('whoxy', pagina, `Scheda di ${dom}`); return 'vuoto'; }
  x.fatto('quando', 'Passaggi di mano', visti.map((v) => `${v.g ? it(v.g) : '?'}: ${v.chi}${v.reg ? ` (${v.reg})` : ''}`), 'whoxy', pagina);
  for (const v of visti.slice(-3)) if (v.chi !== 'nascosto o privato') x.trova('azienda', v.chi, 'storico degli intestatari');
  return 'ok';
}
const POSTA = [['google', 'Google Workspace'], ['outlook.com', 'Microsoft 365'], ['aruba', 'Aruba'], ['register.it', 'Register.it'], ['zoho', 'Zoho'], ['protonmail', 'Proton'], ['ovh', 'OVH'], ['pphosted', 'Proofpoint'], ['mimecast', 'Mimecast'], ['secureserver', 'GoDaddy'], ['yandex', 'Yandex'], ['ionos', 'IONOS'], ['icloud', 'iCloud']];
const SERVIZI = [['google-site-verification', 'Google'], ['facebook-domain-verification', 'Meta'], ['ms=', 'Microsoft'], ['apple-domain', 'Apple'], ['atlassian-domain', 'Atlassian'], ['stripe-verification', 'Stripe'], ['docusign', 'DocuSign'], ['adobe-', 'Adobe'], ['yandex-verification', 'Yandex'],
  ['zoom', 'Zoom'], ['openai-domain', 'OpenAI'], ['hubspot', 'HubSpot'], ['mailchimp', 'Mailchimp'], ['sendgrid', 'SendGrid'], ['shopify', 'Shopify'], ['dropbox', 'Dropbox'], ['canva', 'Canva']];
const NUMERI = { A: 1, NS: 2, CNAME: 5, PTR: 12, MX: 15, TXT: 16, AAAA: 28 };
async function chiedi(x, nome, tipo) { return ((await x.scarica('dns', 'https://dns.google/resolve?' + qs({ name: nome, type: tipo }))).json().Answer || []).filter((a) => a.type === NUMERI[tipo]).map((a) => a.data); }
async function dns(x, dom) {
  const host = x.memoria.host || dom;
  let ip = await chiedi(x, host, 'A');
  if (!ip.length && host === dom) ip = await chiedi(x, 'www.' + dom, 'A');
  const ip6 = await chiedi(x, host, 'AAAA');
  for (const i of ip.length ? ip.slice(0, 3) : ip6.slice(0, 1)) x.trova('ip', i, `${host} punta qui`);
  if (ip.length + ip6.length) x.fatto('dove', 'Indirizzi IP', [...ip, ...ip6].join(', '), 'dns');
  else x.nota('info', `${host} non punta a nessun indirizzo: oggi non c'è un sito acceso.`, 'dns');
  const mx = unici((await chiedi(x, dom, 'MX')).map((m) => m.trim().split(/\s+/).at(-1).replace(/\.$/, '').toLowerCase())).sort();
  if (mx.length) { const chi = POSTA.find(([k]) => mx.some((m) => m.includes(k)))?.[1]; x.fatto('collegati', 'Posta gestita da', chi || mx.slice(0, 4).join(', '), 'dns', null, chi ? mx.slice(0, 4).join(', ') : ''); }
  const txt = (await chiedi(x, dom, 'TXT')).map((t) => t.replace(/^"|"$/g, '')), serv = unici(txt.map((t) => SERVIZI.find(([k]) => t.toLowerCase().startsWith(k))?.[1])).sort();
  if (serv.length) x.fatto('collegati', 'Servizi verificati', serv.join(', '), 'dns');
  if (mx.length) {
    const manca = [];
    if (!txt.some((t) => /^v=spf1/i.test(t))) manca.push('SPF');
    if (!(await chiedi(x, '_dmarc.' + dom, 'TXT')).some((t) => /v=dmarc1/i.test(t))) manca.push('DMARC');
    if (manca.length) x.nota('info', `Manca ${manca.join(' e ')}: è più facile spedire email false a nome di ${dom}.`, 'dns');
  }
  return ip.length + ip6.length + mx.length + txt.length ? 'ok' : 'vuoto';
}
async function certificati(x, dom) {
  let nomi, enti, link = 'https://crt.sh/?q=' + dom;
  try {
    const c = (await x.scarica('certificati', 'https://crt.sh/?' + qs({ q: dom, output: 'json', exclude: 'expired', deduplicate: 'Y' }), { attesa: 30 })).json();
    nomi = c.flatMap((v) => (v.name_value || '').split('\n')); enti = c.map((v) => /(?:^|, )O=("[^"]+"|[^,]+)/.exec(v.issuer_name || '')?.[1].replace(/"/g, ''));
  } catch {  // crt.sh cade spesso: Cert Spotter legge gli stessi registri pubblici
    link = null;
    const c = (await x.scarica('certificati', 'https://api.certspotter.com/v1/issuances?' + qs({ domain: dom, include_subdomains: 'true' }) + '&expand=dns_names&expand=issuer')).json();
    nomi = c.flatMap((v) => v.dns_names || []); enti = c.map((v) => v.issuer?.friendly_name);
  }
  nomi = unici(nomi.map((n) => n.trim().toLowerCase().replace(/^\*\./, ''))).filter((n) => n === dom || n.endsWith('.' + dom)).sort();
  if (!nomi.length) return 'vuoto';
  const altri = nomi.filter((n) => n !== dom && n !== 'www.' + dom);
  if (altri.length) x.fatto('collegati', 'Sottodomini', altri, 'certificati', link);
  x.fatto('aspetto', 'Certificati emessi da', conta(enti).slice(0, 3).join(', '), 'certificati', link);
  return 'ok';
}
const sparse = (v, n) => (v.length <= n ? v : Array.from({ length: n }, (_, i) => v[Math.round(i * (v.length - 1) / (n - 1))]));
async function urlscan(x, valore, campo = 'page.apexDomain') {
  const ip = campo === 'page.ip', link = `https://urlscan.io/${ip ? 'ip' : 'domain'}/${valore}`;
  if (!x.ponte) { x.apri('urlscan', link, `Scansioni e schermate di ${valore}`); return ['link', 'Non risponde alle pagine web: si apre sul sito.']; }
  const k = x.chiave('urlscan'), d = (await x.scarica('urlscan', 'https://urlscan.io/api/v1/search/?' + qs({ q: ip ? `${campo}:"${valore}"` : `${campo}:${valore}`, size: 100 }), { testate: k ? { 'API-Key': k } : {} })).json();
  const ris = d.results || [], lim = d.search_date_limit_days;
  if (!ris.length) { x.apri('urlscan', link, `Controlla ${valore} su urlscan`); return ['vuoto', lim ? `Nessuna scansione negli ultimi ${lim} giorni.` : 'Nessuna scansione.']; }
  if (ip) { x.fatto('collegati', `Siti visti su ${valore}`, conta(ris.map((r) => r.page?.apexDomain)).slice(0, 60), 'urlscan', link); return 'ok'; }
  const p = ris[0].page || {};
  if (p.title) x.fatto('aspetto', 'Titolo della pagina', p.title, 'urlscan', `https://urlscan.io/result/${ris[0]._id}/`);
  if (p.server) x.fatto('aspetto', 'Programma del server', p.server, 'urlscan', link);
  if (p.asnname) x.fatto('dove', 'Ospitato da', retePulita(p.asnname), 'urlscan', link, p.country || '');
  const verso = unici(ris.map((r) => r.page?.apexDomain)).filter((v) => v !== valore).sort(), da = unici(ris.map((r) => r.task?.apexDomain)).filter((v) => v !== valore).sort();
  if (verso.length) x.fatto('collegati', 'Manda verso', verso, 'urlscan', link);
  if (da.length) x.fatto('collegati', 'Ci arrivano da', da.slice(0, 60), 'urlscan', link);
  x.blocco('schermate', sparse(ris, 4).filter((r) => r.screenshot).map((r) => ({ id: r._id, quando: r.task.time.slice(0, 10), url: r.page.url || '', link: `https://urlscan.io/result/${r._id}/` })), 'urlscan');
  x.notaFonte('urlscan', `${d.total ?? ris.length} scansioni${lim ? ` negli ultimi ${lim} giorni` : ''}`);
  return 'ok';
}
const giornoTs = (t) => `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`;
async function wayback(x, dom) {
  const link = 'https://web.archive.org/web/*/' + dom;
  if (!x.ponte) {  // l'elenco completo risponde solo ai server, ma la prima e l'ultima copia si possono chiedere
    x.trova('pagina', dom, ''); x.apriDopo('wayback', link, `Tutte le copie archiviate di ${dom}`);
    const una = async (ts) => (await x.scarica('wayback', 'https://archive.org/wayback/available?' + qs({ url: dom, timestamp: ts }), { attesa: 45 })).json().archived_snapshots?.closest, p = await una('19960101'), u = await una(new Date().toISOString().slice(0, 10).replaceAll('-', ''));
    if (!p) return ['vuoto', 'Nessuna copia trovata.'];
    const via = (c) => c.url.replace(/^http:/, 'https:');
    x.fatto('quando', 'Prima copia archiviata', giornoTs(p.timestamp), 'wayback', via(p)); x.memoria.primaCopia = giornoTs(p.timestamp);
    if (u) x.fatto('quando', 'Ultima copia archiviata', giornoTs(u.timestamp), 'wayback', via(u));
    return 'ok';
  }
  x.apriDopo('wayback', link, `Tutte le copie archiviate di ${dom}`);
  let righe;
  try { righe = (await x.scarica('wayback', 'https://web.archive.org/cdx/search/cdx?' + qs({ url: dom, output: 'json', fl: 'timestamp,original,digest', filter: 'statuscode:200', collapse: 'timestamp:6', limit: 2000 }), { attesa: 60 })).json().slice(1); } finally { if (!righe?.length) x.trova('pagina', dom, ''); }
  if (!righe.length) return ['vuoto', 'Nessuna copia della pagina iniziale.'];
  const copia = (r) => `https://web.archive.org/web/${r[0]}/${r[1]}`, prima = righe[0], ultima = righe.at(-1), anni = new Map();
  x.fatto('quando', 'Prima copia archiviata', giornoTs(prima[0]), 'wayback', copia(prima));
  x.fatto('quando', 'Ultima copia archiviata', giornoTs(ultima[0]), 'wayback', copia(ultima));
  for (const r of righe) { const y = r[0].slice(0, 4); if (!anni.has(y)) anni.set(y, { anno: +y, mesi: 0, v: new Set(), link: copia(r) }); const a = anni.get(y); a.mesi++; a.v.add(r[2]); }
  x.blocco('archivio', [...anni.values()].map(({ v, ...a }) => ({ ...a, versioni: v.size })), 'wayback');
  Object.assign(x.memoria, { primaCopia: giornoTs(prima[0]), copia: ultima });
  x.trova('pagina', dom, '');
  return 'ok';
}

// ---------------------------------------------------------------- la pagina del sito, letta da un archivio
const SOCIAL = /https?:\/\/(?:www\.)?((?:facebook|instagram|x|twitter|tiktok|youtube)\.com\/(?!sharer|share|intent|tr\b|plugins|embed|watch|dialog|hashtag|policies|legal)@?[A-Za-z0-9_.\-/]{3,60}|linkedin\.com\/company\/[A-Za-z0-9_\-%]{2,60}|t\.me\/[A-Za-z0-9_]{4,40})/gi;
export function leggiPagina(html) {
  const codici = new Map();
  for (const [s, nome] of CODICI) for (const m of html.matchAll(new RegExp(`(?<![A-Za-z0-9_-])${s}(?![A-Za-z0-9_-])`, 'g'))) if (!codici.has(m[0])) codici.set(m[0], nome);
  for (const [s, nome] of [[/fbq\(\s*['"]init['"]\s*,\s*['"](\d{10,17})['"]/g, 'Pixel di Meta'], [/hjid\s*:\s*(\d{5,9})/g, 'Hotjar'], [/clarity\.ms\/tag\/([a-z0-9]{8,12})/g, 'Microsoft Clarity'], [/\bym\(\s*(\d{6,10})\s*,\s*['"]init/g, 'Yandex Metrica']])
    for (const m of html.matchAll(s)) if (!codici.has(m[1])) codici.set(m[1], nome);
  const testo = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]{0,2000}>/g, ' ').replace(/&nbsp;|&#160;/g, ' ');
  const iva = unici([...testo.matchAll(/(?:p\s*\.?\s*i(?:va|\.v\.a\.?|\.)|partita\s+iva|vat(?:\s*(?:no|n|number|id))?|c\.?f\.?\s*(?:\/|e)\s*p\.?\s*iva)[^0-9]{0,40}?(\d{11})(?!\d)/gi)].map((m) => m[1]));
  const pulito = (s) => (s || '').replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;|&apos;/g, '\'').replace(/&quot;/g, '"').replace(/&egrave;/g, 'è').replace(/&agrave;/g, 'à').replace(/\s+/g, ' ').trim().slice(0, 200);
  return { codici, iva, titolo: pulito(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]), generatore: pulito(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']{2,80})/i.exec(html)?.[1]),
    social: unici([...html.matchAll(SOCIAL)].map((m) => m[1].replace(/[/.]+$/, ''))).slice(0, 12) };
}
const legge = (byte, tipo) => { let c = /charset=["']?([\w-]+)/i.exec(tipo || '')?.[1]; if (!c) c = /<meta[^>]+charset=["']?([\w-]+)/i.exec(new TextDecoder('latin1').decode(byte.slice(0, 3000)))?.[1]; try { return new TextDecoder(c || 'utf-8').decode(byte); } catch { return new TextDecoder().decode(byte); } };
export async function leggiWarc(gz) {
  const b = await scompatta(gz);
  const fine = (da) => { for (let i = da; i < b.length - 3; i++) if (b[i] === 13 && b[i + 1] === 10 && b[i + 2] === 13 && b[i + 3] === 10) return i + 4; return -1; };
  const http = fine(0), corpo = fine(http);
  if (http < 0 || corpo < 0) throw new ErroreRete('Copia archiviata illeggibile.');
  return legge(b.slice(corpo), /^content-type:\s*(.+)$/im.exec(new TextDecoder('latin1').decode(b.slice(http, corpo)))?.[1]);
}
async function daCommonCrawl(x, dom) {
  const raccolte = daProvare((await x.scarica('pagina', 'https://index.commoncrawl.org/collinfo.json', { prova: false })).json().map((r) => r.id));
  const pezzo = async (url, da, a) => { const r = await x.scarica('pagina', url, { testate: { Range: `bytes=${da}-${a}` }, prova: false }); return { byte: r.corpo, totale: r.totale }; };
  let guasti = 0, p = null;
  for (const r of raccolte) {
    try { p = await cercaNellIndice(pezzo, r, dom); } catch (e) { if (x.stop.signal.aborted || ++guasti > 2) throw e; }
    if (p) break;
  }
  if (!p) return null;
  const [url, da, a] = indirizzoPezzo(p), w = await x.scarica('pagina', url, { testate: { Range: `bytes=${da}-${a}` }, segna: `#byte=${da}-${a}` });
  return { html: await leggiWarc(w.corpo), giorno: giornoTs(p.quando), link: p.url, inizio: p.inizio };
}
async function pagina(x, dom) {
  let c;
  if (x.memoria.copia) { const [ts, orig] = x.memoria.copia; const r = await x.scarica('pagina', `https://web.archive.org/web/${ts}id_/${orig}`, { attesa: 45 }); c = { html: legge(r.corpo, r.tipo), giorno: giornoTs(ts), link: `https://web.archive.org/web/${ts}/${orig}`, inizio: true }; } else c = await daCommonCrawl(x, dom);
  if (!c) { x.stato('publicwww', 'salta', 'Senza una pagina da leggere non ho codici da cercare.'); return ['vuoto', 'Nessuna copia del sito in archivio: può aver chiesto di non essere copiato.']; }
  const p = leggiPagina(c.html), dove = `copia del ${it(c.giorno)}`;
  if (!c.inizio) x.nota('info', `Della pagina iniziale non c'è copia: ho letto ${c.link}`, 'pagina');
  if (giorni(c.giorno) > 400) x.nota('info', `La copia più recente che ho trovato è del ${it(c.giorno)}: codici e partita IVA possono essere cambiati.`, 'pagina');
  if (p.titolo) x.fatto('aspetto', 'Titolo della pagina', p.titolo, 'pagina', c.link);
  if (p.generatore) x.fatto('aspetto', 'Costruito con', p.generatore, 'pagina', c.link);
  if (p.social.length) x.fatto('collegati', 'Profili indicati dal sito', p.social, 'pagina', c.link);
  for (const n of p.iva.slice(0, 3)) if (pivaValida(n)) { x.fatto('chi', 'Partita IVA', 'IT' + n, 'pagina', c.link); x.trova('iva', 'IT' + n, `scritta sul sito, ${dove}`); } else x.nota('attenzione', `Sul sito c'è una partita IVA con la cifra di controllo sbagliata: ${n}.`, 'pagina');
  if (!p.iva.length && c.inizio && dom.endsWith('.it')) x.nota('info', `Nella pagina iniziale (${dove}) non trovo una partita IVA.`, 'pagina');
  for (const [k, nome] of [...p.codici].slice(0, 8)) { x.fatto('collegati', nome, k, 'pagina', c.link); x.trova('codice', k, nome); }
  if (!p.codici.size) x.stato('publicwww', 'salta', 'Nessun codice di tracciamento da cercare.');
  x.notaFonte('pagina', `letta la ${dove}`);
  return 'ok';
}
async function publicwww(x, codice) {
  const radice = codice.replace(/^(UA-\d+)-\d+$/, '$1'), link = `https://publicwww.com/websites/${encodeURIComponent(`"${radice}"`)}/`, k = x.chiave('publicwww');
  if (!k || !x.ponte) { x.apri('publicwww', link, `Altri siti con il codice ${radice}`); return ['link', 'Il risultato si apre sul sito.']; }
  const d = (await x.scarica('publicwww', 'https://api.publicwww.com/v1/search?' + qs({ query: `"${radice}"`, per_page: 50 }), { testate: { Authorization: 'Bearer ' + k } })).json();
  const siti = unici((d.results || d.data || d.websites || []).map((v) => nomeHost(typeof v === 'string' ? v : v.url || v.domain || v.host || '')).map((h) => h && dominioRegistrabile(h))).filter((s) => s !== x.valore);
  if (!siti.length) { x.apri('publicwww', link, `Altri siti con il codice ${radice}`); return 'vuoto'; }
  x.fatto('collegati', `Altri siti con ${radice}`, siti, 'publicwww', link);
  x.nota('attenzione', `${siti.length === 1 ? 'Un altro sito usa' : siti.length + ' altri siti usano'} lo stesso codice ${radice}: spesso vuol dire stesso gestore.`, 'publicwww');
  return 'ok';
}

// ---------------------------------------------------------------- indirizzi IP
const CATTIVI = ['malware', 'c2', 'compromised', 'botnet', 'phishing', 'doublepulsar', 'scanner'];
async function shodan(x, ip) {
  const link = 'https://www.shodan.io/host/' + ip, k = x.chiave('shodan'), extra = {};
  let d, completa = false;
  if (k) try {
    d = (await x.scarica('shodan', `https://api.shodan.io/shodan/host/${ip}?${qs({ key: k })}`)).json(); completa = true;
    for (const s of d.data || []) extra[s.port] = [s.product, s.version].filter(Boolean).join(' ');
    if (d.org) x.fatto('dove', 'Ospitato da', d.org, 'shodan', link, d.country_code || '');
  } catch (e) { if (e.stato === 404) return ['vuoto', 'Shodan non conosce questo indirizzo.']; if (![401, 403].includes(e.stato)) throw e; x.nota('info', 'La chiave Shodan non basta per la scheda completa: uso quella libera.', 'shodan'); }
  if (!completa) try { d = (await x.scarica('shodan', 'https://internetdb.shodan.io/' + ip)).json(); } catch (e) { if (e.stato === 404) return ['vuoto', 'Shodan non conosce questo indirizzo.']; throw e; }
  const porte = [...(d.ports || [])].sort((a, b) => a - b), cve = [...(Array.isArray(d.vulns) ? d.vulns : Object.keys(d.vulns || {}))].sort().reverse();
  if (porte.length) x.fatto('dove', `Porte aperte su ${ip}`, porte.map((p) => p + (extra[p] ? ' ' + extra[p] : '')), 'shodan', link);
  if (d.hostnames?.length) x.fatto('dove', `Nomi di ${ip}`, [...d.hostnames].sort().slice(0, 40), 'shodan', link);
  if (cve.length) { x.fatto('dove', `Falle possibili su ${ip}`, cve.slice(0, 40), 'shodan', link); x.nota('info', `Shodan associa ${cve.length === 1 ? 'una falla nota' : cve.length + ' falle note'} a ${ip}. Dipende dalla versione dei programmi: non è una verifica.`, 'shodan'); }
  const male = (d.tags || []).filter((t) => CATTIVI.includes(t.toLowerCase()));
  if (male.length) x.nota('attenzione', `Shodan segnala ${ip} come: ${male.join(', ')}.`, 'shodan');
  return 'ok';
}
async function censys(x, ip) {
  const link = 'https://platform.censys.io/hosts/' + ip, k = x.chiave('censys');
  if (!k || !x.ponte) { x.apri('censys', link, `Scheda di ${ip}`); return ['link', 'La scheda si apre sul sito.']; }
  const d = (await x.scarica('censys', 'https://api.platform.censys.io/v3/global/asset/host/' + ip, { testate: { Authorization: 'Bearer ' + k, Accept: 'application/vnd.censys.api.v3.host.v1+json' } })).json(), r = d.result?.resource || d.resource || d, a = r.autonomous_system || {};
  if (a.name || a.description) x.fatto('dove', 'Ospitato da', a.description || a.name, 'censys', link, a.asn ? 'AS' + a.asn : '');
  const s = unici((r.services || []).map((v) => { const sw = (v.software || []).map((w) => [w.vendor, w.product, w.version].filter(Boolean).join(' ')).slice(0, 2); return `${v.port} ${v.protocol || ''}${sw.length ? ` (${sw.join(', ')})` : ''}`; })).sort((p, q) => parseInt(p) - parseInt(q));
  if (!s.length) return 'vuoto';
  x.fatto('dove', `Servizi su ${ip}`, s, 'censys', link);
  return 'ok';
}
const RUOLO = /\s*[-,]?\s*\b(contact role|role account|role|noc|abuse.*|hostmaster.*|network operations.*|ip admin.*)$/i;
async function reteIp(x, ip) {
  const d = (await x.scarica('registro', 'https://rdap.org/ip/' + ip, { testate: RDAP })).json();
  let org = '', gruppo = '';
  for (const e of d.entities || []) { const v = vcard(e), n = (v.fn || '').trim(); if (v.kind === 'org' && n && (e.roles?.includes('registrant') || !org)) org = n; else if (v.kind === 'group' && n && !gruppo) gruppo = n.replace(RUOLO, ''); }
  const nome = org || gruppo || d.name || '';
  if (!nome) return 'vuoto';
  x.fatto('dove', `Rete di ${ip}`, nome, 'registro', 'https://stat.ripe.net/' + ip, d.country || '');
  if (CDN.test(nome + ' ' + (d.name || ''))) x.nota('info', `${ip} appartiene a ${nome}, che fa da scudo: porte e posizione sono sue, non del server vero.`, 'registro');
  return 'ok';
}
async function inverso(x, ip) { const n = await chiedi(x, nomeInverso(ip), 'PTR'); if (!n.length) return 'vuoto'; x.fatto('dove', `Nome inverso di ${ip}`, n[0].replace(/\.$/, ''), 'dns'); return 'ok'; }

// ---------------------------------------------------------------- aziende
async function vies(x, iva) {
  const link = 'https://ec.europa.eu/taxation_customs/vies/#/vat-validation';
  if (!x.ponte) { x.apri('vies', link, `Nome e indirizzo di ${iva}: scegli il paese e incolla il numero`); return ['link', 'Non risponde alle pagine web: si apre sul sito.']; }
  const d = (await x.scarica('vies', `https://ec.europa.eu/taxation_customs/vies/rest-api/ms/${iva.slice(0, 2)}/vat/${encodeURIComponent(iva.slice(2))}`, { attesa: 40 })).json();
  if (d.userError && !['VALID', 'INVALID'].includes(d.userError)) throw new ErroreRete(`Il VIES è momentaneamente occupato (${d.userError}).`);
  x.fatto('chi', 'Partita IVA', iva, 'vies', link);
  if (!d.isValid) { x.nota('attenzione', `${iva} non risulta al VIES. Il VIES elenca solo chi è abilitato agli scambi UE: da solo non prova che sia falsa.`, 'vies'); return ['vuoto', 'Non presente al VIES.']; }
  const nome = (d.name || '').replace(/\s+/g, ' ').trim();
  if (!nome || nome === '---') { x.nota('info', `${iva} è valida, ma il paese non pubblica il nome.`, 'vies'); return 'ok'; }
  x.fatto('chi', 'Ragione sociale', nome, 'vies', link);
  // Per una ditta individuale il nome è una persona e l'indirizzo può essere casa sua.
  const impresa = haForma(nome) || /\b(agenzia|associazione|consorzio|cooperativa|fondazione|comune|ministero|universit|ente|istituto|banca|gruppo|group|societ)/i.test(nome), ind = (d.address || '').trim().replace(/\s*\n\s*/g, ', ');
  if (ind && ind !== '---') { if (impresa) x.fatto('chi', 'Sede', ind, 'vies', link); else x.fatto('chi', 'Sede', /\d{5}\s+(.+)$/.exec(ind)?.[1] || 'indicata al VIES', 'vies', link, 'indirizzo omesso: può essere una ditta individuale'); }
  if (impresa) x.trova('azienda', nome, `partita IVA ${iva}`);
  return 'ok';
}
const GLEIF = 'https://api.gleif.org/api/v1/lei-records', H_GLEIF = { testate: { Accept: 'application/vnd.api+json' } };
function voceGleif(r) {
  const a = r.attributes, e = a.entity, solo = e.category === 'SOLE_PROPRIETOR', s = e.legalAddress || {};
  return { nome: e.legalName.name, lei: a.lei, stato: e.status === 'ACTIVE' ? 'attiva' : 'non attiva', paese: e.jurisdiction || s.country || '', sede: [solo ? '' : (s.addressLines || []).join(', '), s.city].filter(Boolean).join(', '),
    numero: solo ? '' : e.registeredAs || '', dal: (e.creationDate || '').slice(0, 10), link: 'https://search.gleif.org/#/record/' + a.lei };
}
async function gruppo(x, r) {  // la capogruppo, solo quando la società è stata riconosciuta senza ambiguità
  const url = r.relationships?.['ultimate-parent']?.links?.['lei-record'];
  if (!url?.startsWith(GLEIF)) return;
  let g; try { g = voceGleif((await x.scarica('gleif', url, H_GLEIF)).json().data); } catch { return; }
  x.fatto('chi', 'Gruppo di appartenenza', g.nome, 'gleif', g.link, g.paese);
  x.trova('azienda', g.nome, `capogruppo di ${r.attributes.entity.legalName.name}`);
}
async function gleif(x, nome) {
  const rec = new Map();
  for (const n of unici([nome, nomeSemplice(nome)]))  // col nome intero prima: «Ferrari» da solo ne trova centinaia
    for (const r of (await x.scarica('gleif', GLEIF + '?' + qs({ 'filter[entity.legalName]': n, 'page[size]': 30 }), H_GLEIF)).json().data || []) if (!rec.has(r.attributes.lei)) rec.set(r.attributes.lei, r);
  const voti = [...rec.values()].map((r) => [uguale(nome, r.attributes.entity.legalName.name), r]).sort((a, b) => b[0] - a[0]), voci = voti.filter(([v]) => v >= 0.5).slice(0, 8).map(([v, r]) => ({ ...voceGleif(r), somiglianza: Math.round(v * 100) / 100 }));
  if (!voci.length) return ['vuoto', 'Nessuna società con questo nome fra quelle con codice LEI.'];
  x.blocco('societa', voci, 'gleif');
  const uguali = voti.filter(([v]) => v >= 1).map(([, r]) => r);
  if (uguali.length === 1 && uguali[0].attributes.entity.category !== 'SOLE_PROPRIETOR') { const h = uguali[0].attributes.entity.headquartersAddress; if (h?.city) x.memoria.sede = [(h.addressLines || [])[0], h.city, h.country].filter(Boolean).join(', '); await gruppo(x, uguali[0]); if (x.memoria.sede) x.trova('sede', x.memoria.sede, ''); }
  else if (uguali.length > 1) x.nota('info', `${uguali.length} società si chiamano proprio «${nome}»: distinguile da numero e sede, o cerca la partita IVA.`, 'gleif');
  return 'ok';
}
async function gleifIva(x, iva) {  // in Italia il numero di registro è il codice fiscale, che per molte società coincide con la partita IVA
  const d = ((await x.scarica('gleif', GLEIF + '?' + qs({ 'filter[entity.registeredAs]': iva.slice(2) }), H_GLEIF)).json().data || []).filter((r) => (r.attributes.entity.jurisdiction || '').slice(0, 2) === iva.slice(0, 2) && r.attributes.entity.category !== 'SOLE_PROPRIETOR');
  if (d.length !== 1) return 'vuoto';
  const v = voceGleif(d[0]);
  x.fatto('chi', 'Partita IVA', iva, 'gleif', v.link); x.fatto('chi', 'Ragione sociale', v.nome, 'gleif', v.link); x.fatto('chi', 'Sede', v.sede, 'gleif', v.link); x.fatto('chi', 'Codice LEI', v.lei, 'gleif', v.link, v.stato);
  x.trova('azienda', v.nome, `partita IVA ${iva}`);
  if (v.sede) x.trova('sede', `${v.sede}, ${v.paese.slice(0, 2)}`, '');
  await gruppo(x, d[0]);
  return 'ok';
}
async function opencorporates(x, nome) {
  const link = 'https://opencorporates.com/companies?' + qs({ q: nomeSemplice(nome) }), k = x.chiave('opencorporates');
  if (!k || !x.ponte) { x.apri('opencorporates', link, `Registri delle imprese per «${nome}»`); return ['link', 'Il risultato si apre sul sito.']; }
  const d = (await x.scarica('opencorporates', 'https://api.opencorporates.com/v0.4/companies/search?' + qs({ q: nomeSemplice(nome), order: 'score', per_page: 10, api_token: k }))).json();
  const voci = (d.results?.companies || []).map(({ company: c = {} }) => ({ nome: c.name || '', stato: c.current_status || (c.inactive ? 'non attiva' : ''), paese: (c.jurisdiction_code || '').toUpperCase(), sede: '', numero: c.company_number || '', dal: c.incorporation_date || '', link: c.opencorporates_url || link }));
  if (!voci.length) return 'vuoto';
  x.blocco('societa', voci, 'opencorporates');
  return 'ok';
}
async function opensanctions(x, nome) {
  const link = 'https://www.opensanctions.org/search/?' + qs({ q: nomeSemplice(nome) }), s = await x.sanzioni.stato();
  if (!s.pronto) { x.apri('opensanctions', link, `Elenchi delle sanzioni per «${nome}»`); return ['prepara', 'Scarica l\'elenco in Chiavi e la ricerca diventa automatica.']; }
  const v = await x.sanzioni.cerca(nome);
  x.notaFonte('opensanctions', `elenco del ${s.versione ? it(s.versione) : '?'}`);
  if (!v.length) { x.fatto('chi', 'Sanzioni', `Nessuna corrispondenza per ${nome}`, 'opensanctions', link); return ['vuoto', 'Nessuna corrispondenza.']; }
  x.blocco('sanzioni', v, 'opensanctions');
  const forti = v.filter((h) => h.somiglianza >= 0.92), n = (forti.length || v.length) === 1 ? 'una voce' : `${forti.length || v.length} voci`;
  x.nota(forti.length ? 'attenzione' : 'info', forti.length ? `«${nome}» corrisponde a ${n} negli elenchi delle sanzioni: controlla che sia proprio lo stesso soggetto.` : `«${nome}» somiglia a ${n} negli elenchi delle sanzioni: può essere un'omonimia, da controllare.`, 'opensanctions');
  return 'ok';
}
// ---------------------------------------------------------------- dove sta: enti, server, luoghi
async function posizione(x, ip) {
  const p = await luoghi.posizioneIp(ip, x);
  if (!p) return ['vuoto', 'Posizione non nota.'];
  const dove = [p.citta, p.paese].filter(Boolean).join(', ');
  x.fatto('dove', `Posizione di ${ip}`, dove || p.paese, 'geoip', 'https://stat.ripe.net/' + ip, 'stima, a livello di città');
  x.punto({ lat: p.lat, lon: p.lon, tipo: 'server', nome: ip, incerto: true });
  return 'ok';
}
// Il punto esatto della sede: le coordinate se ci sono, altrimenti la via, altrimenti il nome cercato nella sua città.
async function trovaSede(x, s) {
  if (s.punto) return { ...s.punto, come: 'coordinate di Wikidata' };
  for (const t of [s.via && [s.via, s.citta, s.paese], s.citta && [nomeSemplice(s.nome), s.citta], !s.citta && s.paese && [nomeSemplice(s.nome), s.paese]]) {
    if (!t) continue;
    try { const r = (await luoghi.cercaLuogo(t.filter(Boolean).join(', '), { x, limite: 3 })).filter((v) => v.rango >= 26 || !['boundary', 'place'].includes(v.genere)); if (r[0]) return { lat: r[0].lat, lon: r[0].lon, riquadro: r[0].riquadro, via: r[0].nome, come: 'OpenStreetMap' }; } catch { /* si prova il modo dopo */ }
  }
  if (s.puntoProprio) return { ...s.puntoProprio, come: 'coordinate di Wikidata' };
  return s.puntoCitta ? { ...s.puntoCitta, incerto: true, come: 'solo la città' } : null;
}
const migliaia = (n) => n.toLocaleString('it-IT');
async function enciclopedia(x, nome) {
  const suo = x.valore === nome && x.cosa.tipo === 'azienda', e = x.cosa.ente || (await cercaEnti(nomeSemplice(nome), x)).filter((v) => !v.umano && v.ente && uguale(nome, v.nome) >= 0.9)[0];
  if (!e) return ['vuoto', 'Nessun ente con questo nome.'];
  const s = await scheda(e, x), f = (g, k, v, n) => v && v.length !== 0 && x.fatto(g, k, v, 'enciclopedia', s.link, n);
  if (suo) {
    x.riassunto = `${s.nome}${s.che ? `: ${s.che}` : ''}.`;
    f('chi', 'Ragione sociale', s.nome, s.forma); f('chi', 'Che cosa fa', s.settore); f('chi', 'Gruppo di appartenenza', s.capogruppo[0]); f('chi', 'Controllate', s.controllate); f('chi', 'Dipendenti', s.dipendenti ? migliaia(s.dipendenti) : '', s.dipendentiAl && `nel ${s.dipendentiAl.slice(0, 4)}`); f('chi', 'Quotata a', s.borsa);
    f('quando', 'Fondata', s.nata); f('quando', 'Chiusa', s.chiusa); f('chi', 'Codice LEI', s.lei);
    if (s.iva) { f('chi', 'Partita IVA', s.iva); x.pista('iva', s.iva, `partita IVA di ${s.nome}`); }
    if (s.logo) x.immagine({ src: s.logo, che: 'Logo', link: s.link, logo: true }); if (s.foto) x.immagine({ src: s.foto, che: 'Foto da Commons', link: s.link });
    for (const [i, u] of s.siti.entries()) { const h = nomeHost(u), d = h && dominioRegistrabile(h); if (d) { f('collegati', 'Sito ufficiale', d); x.pista('dominio', d, `sito ufficiale di ${s.nome}`, i === 0); } }
    if (s.wiki) x.lancia('wikipedia', async () => { const r = await riassunto(s.wiki, x); x.fatto('chi', 'In breve', r.testo, 'wikipedia', r.link); return r.testo ? 'ok' : 'vuoto'; }, nome);
  }
  const p = await trovaSede(x, s);
  if (p) { x.punto({ ...p, tipo: 'sede', nome: `Sede di ${s.nome}`, principale: true }); f('dove', 'Sede principale', p.via || [s.via, s.cap, s.citta, s.paese].filter(Boolean).join(', '), p.incerto ? 'segnata al centro della città' : p.come); if (suo) x.pista('luogo', `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`, `sede di ${s.nome}`, !p.incerto, { nome: `Sede di ${s.nome}` }); }
  return 'ok';
}
async function sede(x, via) {  // la sede scritta nei registri, se nessuno ha già dato un punto
  if (x.punti.some((p) => p.tipo === 'sede' && !p.incerto)) return 'salta';
  const [r] = await luoghi.cercaLuogo(via, { x, limite: 1 });
  if (!r) return ['vuoto', 'La sede non si trova sulla mappa.'];
  x.punto({ lat: r.lat, lon: r.lon, tipo: 'sede', nome: `Sede: ${via}`, principale: true }); x.parlato.add('mappa');
  return 'ok';
}
const q6 = (v) => v.split(',').map(Number);
async function dovSiamo(x, v) {
  const [lat, lon] = q6(v), a = await luoghi.indirizzo(lat, lon, { x });
  x.memoria.indirizzo = a; x.riassunto = a.nome;
  x.fatto('luogo', 'Indirizzo', a.nome, 'mappa', `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`);
  x.fatto('luogo', 'Coordinate', [v, luoghi.gradiMinuti(lat, lon), luoghi.plusCode(lat, lon), luoghi.mgrs(lat, lon)], 'calcolo', null, 'decimali, gradi, Plus Code, MGRS');
  return 'ok';
}
async function casa(x, v) {
  if (x.cosa.zona) return 'salta';
  const [lat, lon] = q6(v), { casa: c, dentro } = await luoghi.edificio(lat, lon, x), t = { ...(c?.tag || {}) }, link = c && `https://www.openstreetmap.org/${c.tipo}/${c.id}`, f = (k, w, n) => w && x.fatto('luogo', k, w, 'overpass', link, n);
  const piani = +t['building:levels'], alto = parseFloat(t.height);
  f('Edificio', c?.nome); f('Uso', luoghi.nomeTag(t)); f('Piani', piani ? String(piani) : '', alto ? '' : piani ? `alto circa ${Math.round(piani * 3.1)} m` : ''); f('Altezza', alto ? `${alto} m` : ''); f('Anno di costruzione', t.start_date); f('Architetto', t.architect); f('Gestito da', t.operator);
  const siti = unici([t.website, t['contact:website'], ...dentro.map((d) => d.tag.website || d.tag['contact:website'])].map((u) => { const h = u && nomeHost(u); return h && dominioRegistrabile(h); }));
  if (dentro.length) x.fatto('luogo', 'Nello stesso punto', dentro.map((d) => d.nome + (luoghi.nomeTag(d.tag) ? ` (${luoghi.nomeTag(d.tag).toLowerCase()})` : '')), 'overpass', link);
  for (const s of siti.slice(0, 5)) x.pista('dominio', s, 'sito indicato su OpenStreetMap per questo punto');
  return c || dentro.length ? 'ok' : ['vuoto', 'Nessun edificio segnato qui.'];
}
async function intorno(x, v) {
  if (x.cosa.zona) return 'salta';
  const g = await luoghi.dintorni(...q6(v), 400, x);
  x.blocco('dintorni', g, 'overpass');
  return g.length ? 'ok' : ['vuoto', 'OpenStreetMap non segna niente entro 400 metri.'];
}
const metri = (a, b, c, d) => Math.round(Math.hypot((c - a) * 111320, (d - b) * 111320 * Math.cos(a * Math.PI / 180)));
async function storia(x, v) {
  const [lat, lon] = q6(v), r = (await vociVicine(lat, lon, 700, x)).map((w) => ({ ...w, metri: metri(lat, lon, w.lat, w.lon) })).sort((a, b) => a.metri - b.metri).slice(0, 10);
  x.blocco('voci', r, 'wikipedia');
  return r.length ? 'ok' : ['vuoto', 'Nessuna voce di Wikipedia qui vicino.'];
}
const conDistanza = (lat, lon, r) => r.map((w) => ({ ...w, metri: metri(lat, lon, w.lat, w.lon) })).sort((a, b) => a.metri - b.metri);
async function daCommons(x, v) { if (x.cosa.zona) return 'salta'; const [lat, lon] = q6(v), r = conDistanza(lat, lon, await fotoCommons(lat, lon, 350, 40, x)).slice(0, 24); x.blocco('foto', r, 'commons'); return r.length ? 'ok' : ['vuoto', 'Nessuna foto entro 350 metri.']; }
async function daStrada(x, v) {
  if (x.cosa.zona) return 'salta'; const [lat, lon] = q6(v), r = conDistanza(lat, lon, await fotoStrada(lat, lon, 70, 20, x)).slice(0, 12); x.blocco('foto', r, 'panoramax'); return r.length ? 'ok' : ['vuoto', 'Nessuna foto dalla strada qui.']; }
async function altezza(x, v) { const [lat, lon] = q6(v), m = await luoghi.quota(lat, lon, x); if (m == null) return 'vuoto'; x.fatto('luogo', 'Quota del terreno', `${Math.round(m)} m`, 'meteo'); return 'ok'; }
async function satellite(x, v) {
  if (x.cosa.zona) return 'salta'; const [lat, lon] = q6(v), a = await luoghi.anniSatellite(lat, lon); x.blocco('satellite', a, 'satellite'); return a.length ? 'ok' : ['vuoto', 'Nessuna immagine storica.']; }

export const PASSI = {
  luogo: [['mappa', dovSiamo], ['overpass', casa], ['overpass', intorno], ['wikipedia', storia], ['commons', daCommons], ['panoramax', daStrada], ['meteo', altezza], ['satellite', satellite]],
  sede: [['mappa', sede]],
  dominio: [['registro', registro], ['dns', dns], ['wayback', wayback], ['urlscan', urlscan], ['certificati', certificati], ['whoxy', whoxy]],
  ip: [['geoip', posizione], ['shodan', shodan], ['censys', censys], ['registro', reteIp], ['dns', inverso]],
  pagina: [['pagina', pagina]], codice: [['publicwww', publicwww]], iva: [['vies', vies], ['gleif', gleifIva]],
  azienda: [['enciclopedia', enciclopedia], ['gleif', gleif], ['opencorporates', opencorporates], ['opensanctions', opensanctions]],
};
export const SOLO_DIRETTI = { ip: [['urlscan', (x, ip) => urlscan(x, ip, 'page.ip')]] };
