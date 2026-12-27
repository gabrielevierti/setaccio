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
  assert.deepEqual(new Set(d.daAprire.map((a) => a.fonte)), new Set(['whoxy', 'wayback', 'urlscan', 'censys', 'publicwww', 'vies']));
  assert.deepEqual(Object.entries(d.fonti).filter(([, f]) => ['errore', 'corso'].includes(f.stato)), []);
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
