import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cercaNellIndice, daProvare } from '../js/motore/commoncrawl.js';
import { data, leggiPagina, retePulita } from '../js/motore/fonti.js';
import { Indagine } from '../js/motore/indagine.js';
import { nomeSemplice, somiglianza, uguale } from '../js/motore/nomi.js';
import { corpo, documento } from '../js/motore/rapporto.js';
import { impronta, senzaSegreti } from '../js/motore/rete.js';
import { coordinate, dominioRegistrabile, inverso, leggiSuffissi, pivaValida, riconosci } from '../js/motore/riconosci.js';
import { cercaIn, prepara } from '../js/motore/sanzioni.js';
import { CRAWL, miniCrawl, ReteFinta } from './finta.mjs';

leggiSuffissi(readFileSync(new URL('../dati/suffissi.dat', import.meta.url), 'utf8'));
const nessuna = { stato: async () => ({ pronto: false }) }, PONTE = { url: 'https://x', parola: 'y' };
async function cerca(t, { chiavi = {}, sanzioni = nessuna, ...o } = {}) { const rete = new ReteFinta(o), i = new Indagine(riconosci(t), { rete, chiavi, sanzioni }); await i.corri(20); return { i, rete, v: Object.fromEntries([...i.fatti.values()].map((f) => [f.chiave, f.valore])), d: i.dati() }; }

test('riconosce che cosa è stato scritto', () => {
  for (const [t, tipo, valore] of [['https://www.bbc.co.uk/news/x', 'dominio', 'bbc.co.uk'], ['Ansa.it', 'dominio', 'ansa.it'], ['1.1.1.1', 'ip', '1.1.1.1'], ['2606:4700::1111', 'ip', '2606:4700::1111'], ['P.IVA 00876481003', 'iva', 'IT00876481003'], ['IT 008 764 810 03', 'iva', 'IT00876481003'], ['DE123456789', 'iva', 'DE123456789'],
    ['45°28\'13.8"N 9°10\'45.5"E', 'luogo', '45.470500, 9.179306'], ['45.4705, 9.1793', 'luogo', '45.470500, 9.179300'], ['GTM-ABC12', 'codice', 'GTM-ABC12'], ['ca-pub-1234567890123456', 'codice', 'ca-pub-1234567890123456'], ['Ferrari S.p.A.', 'azienda', 'Ferrari S.p.A.'], ['mario@agenzia.it', 'dominio', 'agenzia.it'], ['città.it', 'dominio', 'xn--citt-3na.it'],
    ['1.2', 'azienda', '1.2'], ['example.xyzzy', 'azienda', 'example.xyzzy'], ['3M', 'azienda', '3M'], ['', 'vuoto', '']]) assert.deepEqual([riconosci(t).tipo, riconosci(t).valore], [tipo, valore], t);
  for (const ip of ['192.168.1.1', '10.0.0.1', '127.0.0.1', '172.20.1.1', '::1', 'fe80::1']) assert.ok(riconosci(ip).privato, ip);
  assert.deepEqual(coordinate('https://www.google.com/maps/place/x/@45.46,9.18,17z/data=!3d45.4640976!4d9.1919265'), [45.4640976, 9.1919265]);
  assert.equal(dominioRegistrabile('a.b.city.kawasaki.jp'), 'city.kawasaki.jp'); assert.equal(dominioRegistrabile('co.uk'), null);
  assert.ok(pivaValida('00159560366')); assert.ok(!pivaValida('00159560367')); assert.ok(!pivaValida('00000000000'));
  assert.equal(inverso('46.4.22.185'), '185.22.4.46.in-addr.arpa'); assert.match(inverso('2606:4700::1111'), /^1\.1\.1\.1\.0\.0.*\.6\.0\.6\.2\.ip6\.arpa$/);
});
test('confronta i nomi', () => {
  assert.equal(uguale('Eni S.p.A.', 'ENI SPA'), 1); assert.equal(uguale('Eni S.p.A.', 'ENI GmbH'), 0.95); assert.equal(nomeSemplice('Ferrari S.p.A.'), 'Ferrari'); assert.equal(nomeSemplice('Agenzia ANSA'), 'Agenzia ANSA');
  assert.ok(somiglianza('Gazprm Neft', 'Gazprom Neft') > 0.9); assert.ok(somiglianza('Ferrari', 'Ferrari Auto Johnny') < 0.6); assert.equal(retePulita('HETZNER-AS Hetzner Online GmbH, DE'), 'Hetzner Online GmbH');
  assert.deepEqual(['1996-01-29 00:00:00', '14.03.2020', '05-Mar-2021', 'boh'].map(data), ['1996-01-29', '2020-03-14', '2021-03-05', '']);
});
test('dominio .it senza ponte: niente server, niente errori', async () => {
  const { v, d, i } = await cerca('ansa.it');
  assert.equal(v['Partita IVA'], 'IT00876481003'); assert.equal(v['Rete di 46.4.22.185'], 'Hetzner Online GmbH'); assert.deepEqual(v['Profili indicati dal sito'], ['facebook.com/AgenziaANSA']); assert.ok(v.Sottodomini.includes('trust.ansa.it'));
  assert.deepEqual(new Set(d.daAprire.map((a) => a.fonte)), new Set(['whoxy', 'urlscan', 'censys', 'publicwww', 'vies']));
  assert.deepEqual(Object.entries(d.fonti).filter(([, f]) => ['errore', 'corso'].includes(f.stato)), []);
  assert.equal(v['Prima copia archiviata'], '1997-06-20'); assert.ok(d.punti.some((p) => p.tipo === 'server' && p.incerto));
  assert.ok(i.prove.some((p) => /#byte=\d+-\d+$/.test(p.url))); for (const p of i.prove) assert.equal(p.sha256, await impronta(p.corpo));
});
test('dominio .com: registro e rivenditore', async () => {
  const { v } = await cerca('ferrari.com');
  assert.deepEqual([v.Intestatario, v['Registrato il'], v['Scade il'], v['Gruppo di appartenenza']], ['Ferrari S.p.A.', '1997-02-28', '2099-03-01', 'FERRARI N.V.']);
  assert.ok((await cerca('libero-davvero.com')).d.note.some((n) => /non risulta registrato/.test(n.testo)));
});
test('con il ponte e le chiavi tutto diventa automatico', async () => {
  const { v, d, i } = await cerca('ansa.it', { ponte: PONTE, chiavi: Object.fromEntries(['shodan', 'censys', 'urlscan', 'publicwww', 'whoxy', 'opencorporates'].map((k) => [k, 'SEGRETA'])) });
  assert.deepEqual([v.Intestatario, v.Registrar, v['Registrato il'], v['Ragione sociale'], v['Prima copia archiviata']], ['Agenzia ANSA', 'Register S.p.A.', '1996-01-29', 'AGENZIA ANSA', '1996-03-15']);
  assert.deepEqual(v['Servizi su 46.4.22.185'], ['443 HTTP (f5 nginx)']); assert.deepEqual(v['Altri siti con UA-1234567'], ['altrosito.it']); assert.match(d.breve, /^Titolare: AGENZIA ANSA\. Registrato il 29 gennaio 1996\. Ospitato da Hetzner Online GmbH\.$/);
  assert.ok(!JSON.stringify(d).includes('Mario Rossi')); assert.ok(!i.prove.some((p) => p.url.includes('SEGRETA'))); assert.deepEqual([...new Set(d.daAprire.map((a) => a.fonte))], ['opensanctions']);
});
test('una fonte guasta non ferma le altre', async () => {
  const { v, d } = await cerca('ansa.it', { guasti: ['commoncrawl', 'crt.sh', 'internetdb'] });
  assert.equal(d.fonti.pagina.stato, 'errore'); assert.equal(d.fonti.shodan.stato, 'errore'); assert.ok(v.Sottodomini.includes('now.ansa.it')); assert.ok(v['Indirizzi IP']);
  const s = await cerca('ansa.it', { ponte: PONTE, prima: [[/urlscan/, { results: [{ boh: 1 }] }], [/vies/, '<html>manutenzione</html>']] });
  assert.equal(s.d.fonti.vies.stato, 'errore'); assert.ok(['errore', 'vuoto'].includes(s.d.fonti.urlscan.stato));
});
test('aziende: stesso nome, ditte individuali, partita IVA', async () => {
  const { d, v } = await cerca('Ferrari S.p.A.'), voci = d.blocchi.find((b) => b.tipo === 'societa').voci;
  assert.deepEqual([voci[0].nome, voci[0].somiglianza, voci[1].nome, voci[1].somiglianza], ['FERRARI S.P.A.', 1, 'FERRARI GMBH', 0.95]); assert.equal(v['Gruppo di appartenenza'], 'FERRARI N.V.'); assert.ok(!JSON.stringify(d).includes('PALAZZETTA'));
  const p = await cerca('00159560366'); assert.deepEqual([p.v['Ragione sociale'], p.v['Codice LEI']], ['FERRARI S.P.A.', '5493002AZWJSSO4XME42']);
  const r = await cerca('00876481003', { ponte: PONTE, prima: [[/vies/, { isValid: true, userError: 'VALID', name: 'ROSSI MARIO', address: 'VIA PRIVATA 3 \n20100 MILANO MI\n' }]] });
  assert.equal(r.v.Sede, 'MILANO MI'); assert.ok(!JSON.stringify(r.d).includes('PRIVATA')); assert.ok(!r.d.legami.some((l) => l.tipo === 'azienda'));
});
test('Common Crawl: ricerca binaria', async () => {
  const con = (c) => async (u, a, b) => ({ byte: new Uint8Array(c[u.split('/').at(-1)].subarray(a, b + 1)), totale: c[u.split('/').at(-1)].length });
  assert.equal((await cercaNellIndice(con(CRAWL), 'CC-MAIN-2026-51', 'ansa.it')).url, 'https://www.ansa.it/');
  for (const h of ['sito000000.com', 'sito000049.com', 'sito000050.com', 'sito007777.com', 'sito011999.com']) assert.ok(await cercaNellIndice(con(CRAWL), 'CC-MAIN-2026-51', h), h);
  for (const h of ['aaa.com', 'manca.com', 'zzz.org']) assert.equal(await cercaNellIndice(con(CRAWL), 'CC-MAIN-2026-51', h), null, h);
  const interna = miniCrawl([['com,ferrari)/', 'https://www.ferrari.com/', 'x', '301'], ['com,ferrari)/de-de', 'https://www.ferrari.com/de-DE', 'x'], ['com,ferrari)/de-de/molto/lungo', 'https://www.ferrari.com/de-DE/molto/lungo', 'x']]), p = await cercaNellIndice(con(interna), 'CC-MAIN-2026-51', 'ferrari.com');
  assert.deepEqual([p.url, p.inizio], ['https://www.ferrari.com/de-DE', false]);
  assert.deepEqual(daProvare(['CC-MAIN-2026-51', 'CC-MAIN-2026-47', 'CC-MAIN-2026-43', 'CC-MAIN-2026-39', 'CC-MAIN-2025-51', 'CC-MAIN-2025-47', 'CC-MAIN-2024-51', 'CC-MAIN-2012']), ['CC-MAIN-2026-51', 'CC-MAIN-2026-47', 'CC-MAIN-2026-43', 'CC-MAIN-2025-51', 'CC-MAIN-2024-51']);
});
test('legge una pagina', () => {
  const p = leggiPagina('<title> Uno\n due &amp; tre</title><script>gtag(\'config\',\'G-ABCDEFGH12\');fbq(\'init\', \'123456789012345\');</script><p>Partita IVA: IT 00159560366</p><p>P.IVA:\n08200970963</p><p>C.F. e P.IVA 00876481003 - tel 0212345678901</p>');
  assert.equal(p.titolo, 'Uno due & tre'); assert.deepEqual([...p.codici.keys()], ['G-ABCDEFGH12', '123456789012345']); assert.deepEqual(p.iva, ['00159560366', '08200970963', '00876481003']);
});
test('sanzioni', async () => {
  const e = prepara('Gazprom Neft PJSC\nПАО Газпром нефть\nIvan Petrov Esempio\nBank Melli Iran\nMelli Bank PLC\nŁódź Trading Sp\n', '2026-12-27');
  assert.equal(cercaIn(e, 'Gazprom Neft')[0].somiglianza, 1); assert.equal(cercaIn(e, 'ГАЗПРОМ НЕФТЬ')[0].nome, 'ПАО Газпром нефть'); assert.equal(cercaIn(e, 'Gazprm Neft')[0].nome, 'Gazprom Neft PJSC'); assert.equal(cercaIn(e, 'Lodz Trading Sp')[0].somiglianza, 1); assert.deepEqual(cercaIn(e, 'Panificio Bianchi'), []);
  const { d } = await cerca('Gazprom Neft', { sanzioni: { stato: async () => ({ pronto: true, versione: '2026-12-27' }), cerca: async (n) => cercaIn(e, n) } });
  assert.ok(d.note.some((n) => n.livello === 'attenzione' && /corrisponde a una voce/.test(n.testo)));
});
test('rapporto: niente HTML altrui, niente segreti', async () => {
  const { d } = await cerca('ansa.it'), male = '<img src=x onerror=alert(1)>';
  const h = documento({ ...d, versione: '2', prove: [{ file: male, url: male, sha256: male, ora: d.inizio, byte: 1 }], valore: male, note: [{ livello: '" onclick="x', testo: male, fonte: male }], fatti: [{ gruppo: 'chi', chiave: male, valore: [male], nota: male, fonti: [{ id: male }] }] }, male, '', []);
  assert.ok(!h.includes('<img src=x')); assert.ok(!h.includes('onclick="x')); assert.ok(corpo({ ...d, versione: '2', prove: [] }, 'x').includes('Agenzia ANSA'));
  assert.equal(senzaSegreti('https://a.it/?key=abc&x=1&api_token=z'), 'https://a.it/?key=***&x=1&api_token=***');
});

// ------------------------------------------------ dashboard
import { cercaEnti, scheda } from '../js/motore/enciclopedia.js';
import { estrai, nomiDaCercare } from '../js/motore/estrai.js';
import { gradiMinuti, mgrs, plusCode } from '../js/motore/luoghi.js';
import { corpoCaso } from '../js/motore/rapporto.js';
import { apriZip, zip } from '../js/motore/zip.js';
import { km, probabili, voti, zone } from '../js/occhio/luogo.js';
import { decifra, lettere, rettangolo, riquadri } from '../js/occhio/testo.js';
test('un\'azienda porta alla sua sede e al suo sito', async () => {
  const { i, v, d } = await cerca('Fabbrica di Prova');
  assert.deepEqual([v['Sede principale'], v.Fondata, v['Sito ufficiale']], ['Fabbrica di Prova, via del Lavoro 1, Modena, Italia', '1950', 'ferrari.com']);
  const p = i.punti.find((q) => q.principale); assert.deepEqual([p.tipo, p.lat, p.lon, Boolean(p.incerto)], ['sede', 44.65, 10.92, false]);
  assert.deepEqual(d.piste.filter((q) => q.subito).map((q) => q.tipo), ['dominio', 'luogo']);
  const x = { scarica: (f, u) => new ReteFinta().scarica(u) }, e = await cercaEnti('Fabbrica', x); assert.deepEqual(e.map((q) => q.umano), [false, true]); assert.equal((await scheda(e[0], x)).citta, 'Modena');
});
test('una ricerca salvata torna identica', async () => {
  const { i } = await cerca('ferrari.com'), d = JSON.parse(JSON.stringify(i.dati())), d2 = JSON.parse(JSON.stringify(Indagine.daDati(d).dati()));
  assert.deepEqual(d2, d);
});
test('trova gli appigli in un testo', () => {
  const v = (t) => estrai(t, { file: true }).voci.map((x) => `${x.tipo} ${x.valore}`);
  assert.deepEqual(v('Spett.le Ferrari S.p.A., via Abetone Inferiore 4, 41053 Maranello. P.IVA 00159560366'), ['iva IT00159560366', 'azienda Ferrari S.p.A.', 'indirizzo via Abetone Inferiore 4, 41053 Maranello']);
  assert.deepEqual(v('ci vediamo in via Roma nel pomeriggio, inviato via mail'), ['indirizzo via Roma']); assert.deepEqual(v('Punto 47.3712, 8.5402.'), ['luogo 47.371200, 8.540200']);
  assert.deepEqual(v('server 46.4.22.185 e 192.168.1.4, versione 1.2.3.4, allegato relazione.docx, info@esempio-vero.it'), ['ip 46.4.22.185', 'dominio esempio-vero.it']);
  assert.deepEqual(estrai('Il 12 marzo 2024 e il 05/06/2023').date.map((d) => d.giorno), ['2023-06-05', '2024-03-12']);
  assert.deepEqual(nomiDaCercare([{ testo: 'Tel. 02 8646', lettura: 1 }, { testo: 'Farmacia San Marco', lettura: 1 }, { testo: 'APERTO', lettura: 1 }, { testo: 'VIA TOMMASO GROSSI', lettura: 1 }]).map((x) => x.testo), ['VIA TOMMASO GROSSI', 'Farmacia San Marco']);
});
test('scrive un punto in tutti i modi', () => {  // valori controllati con le librerie mgrs e openlocationcode
  assert.deepEqual([mgrs(45.464098, 9.191926), mgrs(-33.8568, 151.2153), mgrs(47.6397, -122.1281)], ['32T NR 15004 34525', '56H LH 34900 52288', '10T ET 65491 76623']);
  assert.deepEqual([plusCode(45.464098, 9.191926), plusCode(47.36559, 8.524997)], ['8FQFF57R+JQ', '8FVC9G8F+6X']); assert.equal(gradiMinuti(-33.8568, 151.2153), '33°51\'24.5"S 151°12\'55.1"E');
});
test('zip: quello che chiude si riapre', async () => {
  const z = await apriZip(await zip([['a/uno.txt', 'ciao'], ['due.bin', new Uint8Array([1, 2, 3])]]).arrayBuffer()); assert.equal(new TextDecoder().decode(z.get('a/uno.txt').byte), 'ciao'); assert.deepEqual([...z.get('due.bin').byte], [1, 2, 3]);
});
test('riquadri delle scritte, anche storte', () => {
  const r = rettangolo([[0, 0], [10, 10], [12, 8], [2, -2]]); assert.ok(Math.abs(Math.max(r.w, r.h) - Math.hypot(10, 10)) < 0.01 && Math.abs(Math.min(r.w, r.h) - Math.hypot(2, 2)) < 0.01);
  const w = 60, h = 30, p = new Float32Array(w * h); for (let y = 10; y < 16; y++) for (let x = 5; x < 45; x++) p[y * w + x] = 0.9;
  const [q] = riquadri(p, w, h); assert.ok(q.w > 40 && q.w < 60 && q.h > 6 && q.h < 20); assert.deepEqual([Math.round(q.cx), Math.round(q.cy)], [25, 13]);
  const voc = lettere('\na\nb\n', 4); assert.deepEqual(voc, ['', 'a', 'b', ' ']); const D = Float32Array.from([0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0]); assert.equal(decifra(D, 6, 4, voc).testo, 'aa b');
});
test('zone probabili e peso dei paesi', () => {
  const g = { gps: Float32Array.from([45.46, 9.19, 45.47, 9.2, 45.45, 9.18, -33.9, 151.2, 40.7, -74]), paese: Uint8Array.from([0, 0, 0, 1, 2]) }, v = Float32Array.from([3, 2.9, 2.8, 3.4, 0]);
  const z = zone(probabili(v, null, g.paese), g); assert.equal(z[0].paese, 0); assert.equal(z[0].punti, 3);  // tre punti vicini battono un punto solo più forte
  const w = new Float32Array(256).fill(1); w[1] = 30; assert.equal(zone(probabili(v, w, g.paese), g)[0].paese, 1);
  assert.ok(Math.abs(km(45.4642, 9.19, 41.9028, 12.4964) - 477) < 3);
  const e = new Int8Array(1024); e[0] = 127; e[513] = 127; const f = new Float32Array(512); f[0] = 1; const s = voti(e, 2, [f]); assert.ok(s[0] > s[1]);
});
test('rapporto del caso: niente HTML altrui', async () => {
  const { i } = await cerca('ferrari.com', { prima: [[/barbero/, { entities: [{ roles: ['registrant'], vcardArray: ['vcard', [['org', {}, 'text', '<img src=x onerror=alert(1)>']]] }] }]] });
  const t = corpoCaso({ nome: '<b>caso</b>', creato: '2026-12-30T10:00:00Z', reperti: [{ id: 'a"b', tipo: 'dominio', titolo: '<script>1</script>', dati: i.dati(), prove: [] }] });
  assert.ok(!/<script|<img src=x|<b>caso/.test(t)); assert.match(t, /&#60;img src=x/);
});
