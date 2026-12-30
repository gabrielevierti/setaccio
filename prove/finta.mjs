// Rete finta: risposte copiate da quelle vere del 27 dicembre 2026, accorciate.
import { gzipSync } from 'node:zlib';
import { ErroreRete, Risposta } from '../js/motore/rete.js';
const enc = new TextEncoder();
export const PAGINA = `<html><head><title>Agenzia ANSA</title><meta name="generator" content="Drupal 10">
<script>ga('create','UA-1234567-3','auto');</script><script src="https://www.googletagmanager.com/gtm.js?id=GTM-ABC123"></script></head>
<body><a href="https://www.facebook.com/AgenziaANSA">fb</a><a href="https://www.facebook.com/sharer/x">s</a><footer>ANSA - P. Iva IT<b>00876481003</b> - tutti i diritti</footer></body></html>`;
export const WHOIS_IT = `
Domain:             ansa.it
Status:             ok
Created:            1996-01-29 00:00:00
Last Update:        2026-04-02 01:00:11
Expire Date:        2027-03-17

Registrant
  Organization:     Agenzia ANSA
  Address:          Via della Dataria 94
                    Roma
                    00187
                    RM
                    IT
  Created:          2007-03-01 10:44:58

Registrar
  Organization:     Register S.p.A.
  Name:             REGISTER-REG

Nameservers
  dns1.ansa.it
  dns2.ansa.it
`;
const FERRARI = { links: [{ rel: 'related', href: 'https://rdap.barbero.co.uk/domain/FERRARI.COM', type: 'application/rdap+json' }], entities: [{ roles: ['registrar'], vcardArray: ['vcard', [['fn', {}, 'text', 'Barbero & Associates Limited']]] }],
  events: [{ eventAction: 'registration', eventDate: '1997-02-28T05:00:00Z' }, { eventAction: 'expiration', eventDate: '2099-03-01T05:00:00Z' }, { eventAction: 'last changed', eventDate: '2026-03-02T08:01:48Z' }], nameservers: [{ ldhName: 'MARGOT.NS.CLOUDFLARE.COM' }] };
const BARBERO = { entities: [{ roles: ['registrant'], vcardArray: ['vcard', [['fn', {}, 'text', ''], ['org', {}, 'text', 'Ferrari S.p.A.'], ['adr', {}, 'text', ['', '', '', 'Modena', 'MO', '', 'IT']]]] }] };
const RIPE = { name: 'HETZNER-fsn1-dc13', country: 'DE', entities: [{ roles: ['administrative'], vcardArray: ['vcard', [['fn', {}, 'text', 'Hetzner Online GmbH - Contact Role'], ['kind', {}, 'text', 'group']]] }, { roles: ['registrant'], vcardArray: ['vcard', [['fn', {}, 'text', 'HOS-GUN'], ['kind', {}, 'text', 'individual']]] }] };
export const lei = (nome, codice, { cat = 'GENERAL', via = 'VIA EMILIA EST, 1163', citta = 'MODENA', cf = '00159560366', capo, paese = 'IT' } = {}) => ({ relationships: { 'ultimate-parent': { links: capo ? { 'lei-record': `https://api.gleif.org/api/v1/lei-records/${codice}/ultimate-parent` } : { 'reporting-exception': 'x' } } },
  attributes: { lei: codice, entity: { legalName: { name: nome }, legalAddress: { addressLines: [via], city: citta, country: paese }, registeredAs: cf, jurisdiction: paese, category: cat, status: 'ACTIVE' } } });
const URLSCAN = { results: [{ _id: '01a290b2-5a34-7704-8a2a-bcbe35ac9ed1', task: { time: '2026-12-19T23:45:57.883Z', apexDomain: 'ansa.it' }, page: { country: 'DE', server: 'nginx', title: 'Agenzia ANSA: ultime notizie', url: 'https://www.ansa.it/', apexDomain: 'ansa.it', asnname: 'HETZNER-AS Hetzner Online GmbH, DE' }, screenshot: 'x' }], total: 6, search_date_limit_days: 30 };
const CDX = [['timestamp', 'original', 'digest'], ...Array.from({ length: 31 }, (_, i) => [`${1996 + i}0315101010`, 'http://www.ansa.it:80/', 'D' + i])];

// Un Common Crawl in miniatura: indice ordinato, blocchi compressi, un archivio con la pagina.
export function miniCrawl(pagine, righe = 3000) {
  const chiavi = Array.from({ length: righe * 4 }, (_, i) => `com,sito${String(i).padStart(6, '0')})/ 20261204000000 {"url":"x","status":"200","mime":"text/html","filename":"f","offset":"0","length":"1"}`);
  let archivio = Buffer.from('intestazione qualunque');
  for (const [chiave, url, html, stato = '200'] of pagine) {
    const http = `HTTP/1.1 ${stato} OK\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n`, gz = gzipSync(Buffer.from(`WARC/1.0\r\nWARC-Type: response\r\nWARC-Target-URI: ${url}\r\n\r\n${http}${html}\r\n\r\n`));
    chiavi.push(`${chiave} 20261204072615 ${JSON.stringify({ url, status: stato, mime: 'text/html', 'mime-detected': 'text/html', length: String(gz.length), offset: String(archivio.length), filename: 'warc/uno.warc.gz' })}`);
    archivio = Buffer.concat([archivio, gz]);
  }
  chiavi.sort();
  let blocchi = Buffer.alloc(0); const idx = [];
  for (let i = 0; i < chiavi.length; i += 50) { const gz = gzipSync(Buffer.from(chiavi.slice(i, i + 50).join('\n') + '\n')); idx.push(`${chiavi[i].split(' {')[0]}\tcdx-00000.gz\t${blocchi.length}\t${gz.length}\t${i / 50 + 1}`); blocchi = Buffer.concat([blocchi, gz]); }
  return { 'cluster.idx': Buffer.from(idx.join('\n') + '\n'), 'cdx-00000.gz': blocchi, 'uno.warc.gz': archivio };
}
export const CRAWL = miniCrawl([['it,ansa)/', 'https://www.ansa.it/', PAGINA], ['it,ansa)/sito/notizie/', 'https://www.ansa.it/sito/notizie/', PAGINA]]);

const dice = (value, qualifiers) => ({ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value } }, ...(qualifiers && { qualifiers }) });
const ENTI = { entities: {  // stessa forma delle risposte vere di Wikidata
  Q7: { id: 'Q7', labels: { it: { value: 'Fabbrica di Prova' } }, descriptions: { it: { value: 'azienda inventata per le prove' } }, claims: { P159: [dice({ id: 'Q71' }, { P6375: [{ datavalue: { value: { text: 'via del Lavoro 1' } } }] })], P452: [dice({ id: 'Q72' })], P856: [dice('https://www.ferrari.com/')], P571: [dice({ time: '+1950-01-01T00:00:00Z', precision: 9 })] } },
  Q8: { id: 'Q8', labels: { it: { value: 'Fabbrica Mario' } }, claims: { P31: [dice({ id: 'Q5' })] } },
  Q71: { id: 'Q71', labels: { it: { value: 'Modena' } }, claims: { P625: [dice({ latitude: 44.64, longitude: 10.92 })] } }, Q72: { id: 'Q72', labels: { it: { value: 'meccanica' } } },
} };
export function regole() {
  const dns = (...v) => ({ Answer: v.map(([type, data]) => ({ type, data })) });
  return [
    [/data\.iana\.org\/rdap/, { services: [[['com', 'net'], ['https://rdap.verisign.com/com/v1/']]] }], [/verisign.*libero/, 404], [/verisign/, FERRARI], [/barbero/, BARBERO],
    [/name=_dmarc/, dns()], [/type=AAAA/, dns()], [/type=MX/, dns([15, '0 ansa-it.mail.protection.outlook.com.'])], [/type=TXT/, dns([16, '"v=spf1 -all"'], [16, '"google-site-verification=abc"'])], [/type=PTR/, dns([12, 'wwwhz9.ansa.it.'])], [/type=A$/, dns([5, 'x.'], [1, '46.4.22.185'])],
    [/archive\.org\/wayback.*timestamp=1996/, { archived_snapshots: { closest: { timestamp: '19970620230503', url: 'http://web.archive.org/web/19970620230503/http://www.ansa.it/' } } }], [/archive\.org\/wayback/, { archived_snapshots: { closest: { timestamp: '20261201101010', url: 'http://web.archive.org/web/20261201101010/https://www.ansa.it/' } } }],
    [/stat\.ripe\.net/, { data: { located_resources: [{ locations: [{ country: 'DE', city: 'Falkenstein', latitude: 50.4777, longitude: 12.3649 }] }] } }],
    [/wbsearchentities.*search=Fabbrica/, { search: [{ id: 'Q7' }, { id: 'Q8' }] }], [/wbsearchentities/, { search: [] }], [/wbgetentities/, ENTI],
    [/nominatim.*Prova/, [{ display_name: 'Fabbrica di Prova, via del Lavoro 1, Modena, Italia', name: 'Fabbrica di Prova', lat: '44.65', lon: '10.92', boundingbox: ['44.64', '44.66', '10.91', '10.93'], category: 'building', type: 'industrial', importance: 0.2, place_rank: 30, address: { city: 'Modena', country: 'Italia', country_code: 'it' } }]], [/nominatim/, []],
    [/collinfo\.json/, [{ id: 'CC-MAIN-2026-51' }, { id: 'CC-MAIN-2026-47' }]],
    [/crt\.sh/, [{ issuer_name: 'C=GB, O=Sectigo Limited, CN=x', name_value: 'paginepronte.ansa.it\nwww.paginepronte.ansa.it' }, { issuer_name: 'C=US, O=DigiCert Inc, CN=y', name_value: 'trust.ansa.it' }]],
    [/certspotter/, [{ dns_names: ['now.ansa.it'], issuer: { friendly_name: 'Sectigo' } }]],
    [/internetdb/, { hostnames: ['wwwhz9.ansa.it'], ports: [443, 80], tags: [], vulns: ['CVE-2023-44487'] }], [/api\.shodan/, { ports: [80], data: [{ port: 80, product: 'nginx', version: '1.24' }], org: 'Hetzner Online GmbH', country_code: 'DE', tags: ['c2'] }],
    [/rdap\.org\/ip/, RIPE], [/urlscan\.io\/api/, URLSCAN], [/cdx\/search/, CDX], [/web\/\d+id_/, PAGINA],
    [/vies\/rest-api/, { isValid: true, userError: 'VALID', name: 'AGENZIA ANSA', address: 'VIA DELLA DATARIA 94 \n00187 ROMA RM\n' }],
    [/ultimate-parent/, { data: lei('FERRARI N.V.', '549300RIVY5EX8RCON76', { via: 'x', citta: 'AMSTERDAM', cf: '64060977', paese: 'NL' }) }],
    [/registeredAs%5D=00159560366/, { data: [lei('FERRARI S.P.A.', '5493002AZWJSSO4XME42', { capo: true })] }],
    [/gleif.*ferrari/i, { data: [lei('FERRARI AUTO DI FERRARI JOHNNY', '81560016D3FECF5C5F58', { cat: 'SOLE_PROPRIETOR', via: 'VIA PALAZZETTA, 19', citta: 'BIANZONE', cf: 'XXXXXX00X00X000X' }), lei('FERRARI S.P.A.', '5493002AZWJSSO4XME42', { capo: true }), lei('FERRARI GMBH', 'XX')] }], [/gleif/, { data: [] }],
    [/api\.whoxy/, { status: 1, whois_records: [{ query_time: '2016-01-01 10:00:00', registrant_contact: { company_name: 'Vecchia Srl' }, domain_registrar: { registrar_name: 'Aruba' } }, { query_time: '2020-01-01 10:00:00', registrant_contact: { full_name: 'Mario Rossi' }, domain_registrar: { registrar_name: 'Aruba' } }] }],
    [/api\.platform\.censys/, { result: { resource: { services: [{ port: 443, protocol: 'HTTP', software: [{ vendor: 'f5', product: 'nginx' }] }], autonomous_system: { asn: 24940, name: 'HETZNER-AS' } } } }],
    [/api\.publicwww/, { results: [{ url: 'https://www.altrosito.it/' }, { url: 'https://ansa.it/' }] }], [/api\.opencorporates/, { results: { companies: [{ company: { name: 'AGENZIA ANSA', jurisdiction_code: 'it', company_number: '123' } }] } }],
  ];
}
export class ReteFinta {
  constructor({ ponte = null, guasti = [], prima = [] } = {}) { Object.assign(this, { ponte, guasti, prima, viste: [] }); }
  async scarica(url, { testate = {} } = {}) {
    this.viste.push(url);
    if (this.guasti.some((g) => url.includes(g))) throw new ErroreRete('Non ha risposto in tempo.');
    if (url.includes('data.commoncrawl.org')) {
      const f = CRAWL[url.split('/').at(-1)], [a, b] = /(\d+)-(\d+)/.exec(testate.Range).slice(1).map(Number), r = new Risposta(url, 206, new Uint8Array(f.subarray(a, b + 1)), 'application/octet-stream', 5);
      r.totale = f.length; return r;
    }
    const r = [...this.prima, ...regole()].find(([s]) => s.test(url))?.[1];
    if (r === undefined) throw new Error('indirizzo non previsto: ' + url);
    if (typeof r === 'number') throw new ErroreRete('Nessun risultato.', r);
    return new Risposta(url, 200, enc.encode(typeof r === 'string' ? r : JSON.stringify(r)), typeof r === 'string' ? 'text/html' : 'application/json', 5);
  }
  async whois(server, q) { this.viste.push('whois://' + server); return new Risposta(`whois://${server}/${q}`, 200, enc.encode(WHOIS_IT), '', 5); }
}
