import { $, avviso, azzeraVaglio, data, fuori, h, nome, numero, segna, vaglio } from './base.js';
import * as archivioR from './motore/archivio.js';
import { chiavi as leggiChiavi, ponte, salvaChiave, salvaPonte } from './motore/rete.js';
import * as sanzioni from './motore/sanzioni.js';
import { GEOHINTS, leggi, paesi } from './indizi.js';

// ------------------------------------------------ indizi
let elenco;
const F = { guida: '', emisfero: '', regione: '' };
export async function indizi() {
  azzeraVaglio('indizi'); vaglio.clic = null;
  const p = $('#p-indizi');
  if (p.dataset.piena) return calcola();
  p.dataset.piena = '1';
  try { elenco = (await (await fetch('dati/paesi.json')).json()).paesi; } catch { delete p.dataset.piena; return avviso('Non riesco a leggere l\'elenco dei paesi.'); }
  const scelta = (k, t, voci) => h('label.uno', {}, t, h('select', { onchange: (e) => { F[k] = e.target.value; calcola(); } }, h('option', { value: '' }, 'Non lo so'), voci.map(([v, n]) => h('option', { value: v }, n))));
  p.replaceChildren(h('h1', {}, 'Indizi'), h('p', {}, 'Copia quello che leggi nella foto: cartelli, insegne, numeri di telefono, siti. Ti dico in quali paesi può essere.'),
    h('textarea', { id: 'cartello', rows: '3', placeholder: 'ul. Długa 12, tel. +48 22…', 'aria-label': 'Testo letto nella foto', oninput: calcola }),
    h('div.filtri', {}, scelta('guida', 'Le auto vanno a', [['destra', 'Destra'], ['sinistra', 'Sinistra']]), scelta('emisfero', 'A mezzogiorno il sole è', [['nord', 'A sud, emisfero nord'], ['sud', 'A nord, emisfero sud']]),
      scelta('regione', 'Continente', [...new Set(elenco.map((x) => x.r))].sort().map((r) => [r, r]))),
    h('div', { id: 'candidati' }), h('section', { style: { marginTop: '36px' } }, h('h2', {}, 'Confronta su GeoHints'), h('p', {}, h('small', {}, 'Foto di esempio paese per paese.')),
      h('div.scelte', {}, GEOHINTS.map(([n, u]) => h('a.bottone', { href: u, target: '_blank', rel: 'noopener' }, n)))));
  calcola();
}
function calcola() {
  const segni = leggi($('#cartello').value), r = paesi(elenco, segni, F), dove = $('#candidati'), qualcosa = segni.length || F.guida || F.emisfero || F.regione;
  segna('geohints', qualcosa ? (r.length ? 'ok' : 'vuoto') : '', '', qualcosa && r.length ? 'letto qui' : '');
  if (!qualcosa) return dove.replaceChildren($('#cartello').value.trim() ? h('p', {}, 'Da questo testo non ricavo indizi: servono lettere particolari, parole di strada, un prefisso o un dominio.') : '');
  if (!r.length) return dove.replaceChildren(h('p', {}, 'Nessun paese mette d\'accordo tutto: togli un filtro.'));
  const pieni = segni.length ? r.filter((x) => x.voto === r[0].voto) : r, resto = r.slice(pieni.length);
  const riga = (x) => h('li', {}, h('span.bandiera', { 'aria-hidden': 'true' }, x.b), h('b', {}, x.n), h('span', {}, x.si.join('; ') || (x.s ? 'guida a sinistra' : 'guida a destra'), x.no.length ? h('span.contro', {}, `. Non torna: ${x.no.join('; ')}`) : ''));
  const lista = (v) => { const ul = h('ul.paesi', {}, v.slice(0, 12).map(riga)); if (v.length > 12) ul.append(h('li', {}, '', h('button.testo', { type: 'button', onclick: () => ul.replaceChildren(...v.map(riga)) }, `Mostra tutti (${v.length})`), '')); return ul; };
  dove.replaceChildren(h('h2', { style: { marginBottom: '8px' } }, pieni.length === 1 ? `Quasi di sicuro ${pieni[0].n}` .replace('Quasi di sicuro', pieni[0].quota === 1 && pieni[0].voto >= 5 ? 'Molto probabile:' : 'Il più probabile:') : `${pieni.length} paesi possibili`), lista(pieni),
    resto.length ? h('details', { style: { marginTop: '16px' } }, h('summary', {}, `Altri ${resto.length}, con meno indizi a favore`), lista(resto)) : '');
}

// ------------------------------------------------ archivio
const TIPI = { dominio: 'Dominio', ip: 'Indirizzo IP', iva: 'Partita IVA', codice: 'Codice', azienda: 'Azienda', foto: 'Foto', luogo: 'Luogo' };
export async function archivio() {
  azzeraVaglio(); vaglio.clic = null;
  const p = $('#p-archivio');
  let r;
  try { r = await archivioR.elenco(); } catch (e) { r = []; avviso(e.message); }
  const voce = (v) => {
    const togli = h('button', { type: 'button', onclick: async () => {
      if (togli.dataset.certo) { try { await archivioR.elimina(v.id); riga.remove(); } catch (e) { avviso(e.message); } } else { togli.dataset.certo = '1'; togli.textContent = 'Elimina davvero'; setTimeout(() => { delete togli.dataset.certo; togli.textContent = 'Elimina'; }, 4000); }
    } }, 'Elimina');
    const riga = h('div.voce', {}, h('div', {}, h('h3', {}, h('a', { href: `rapporto.html#${v.id}`, target: '_blank' }, v.valore)), h('p', {}, `${TIPI[v.tipo] || v.tipo}, ${new Date(v.quando).toLocaleString('it-IT', { dateStyle: 'long', timeStyle: 'short' })}. ${v.breve || ''}`)),
      h('div.azioni', {}, h('button', { type: 'button', onclick: async () => { try { archivioR.scaricaFile(await archivioR.pacchetto(v.id)); } catch (e) { avviso(e.message); } } }, 'Scarica'), togli));
    return riga;
  };
  p.replaceChildren(h('h1', {}, 'Archivio'), h('p', {}, 'Le ricerche restano in questo browser, su questo dispositivo: su GitHub non arriva niente. Scarica quelle che vuoi tenere, perché il browser può cancellarle se non apri il sito per settimane.'), ...(r.length ? r.map(voce) : [h('p', {}, 'Ancora nessuna ricerca. ', h('a', { href: '#cerca' }, 'Fai la prima'), '.')]));
}

// ------------------------------------------------ chiavi
const CHIAVI = [
  ['shodan', 'Funziona già senza chiave, con porte e falle. La scheda completa richiede l\'iscrizione da 49 dollari, una volta sola.', 'https://account.shodan.io'],
  ['whoxy', 'Storico degli intestatari. A consumo, pochi dollari ogni mille richieste; 500 gratis solo a chi si registra con un\'email aziendale.', 'https://www.whoxy.com'],
];
const DI_PONTE = [
  ['censys', 'Account gratuito. Aggiunge i servizi accesi su ogni IP. Il token si crea dall\'icona utente, alla voce API Access.', 'https://platform.censys.io'],
  ['urlscan', 'Con il ponte funziona già senza chiave, sugli ultimi 30 giorni. L\'account gratuito allarga il periodo.', 'https://urlscan.io'],
  ['publicwww', 'Serve un piano a pagamento.', 'https://publicwww.com/api'],
  ['opencorporates', 'Gratuita solo per progetti a dati aperti.', 'https://api.opencorporates.com/documentation/API-Reference'],
];
export async function chiavi() {
  azzeraVaglio(); vaglio.clic = null;
  const p = $('#p-chiavi'), mie = leggiChiavi(), po = ponte();
  const fatto = (ok, t) => { avviso(ok ? t : 'Il browser non mi lascia salvare: forse sei in navigazione privata.'); chiavi(); };
  const riga = ([id, testo, dove]) => {
    const c = h('input', { type: 'password', autocomplete: 'off', placeholder: mie[id] ? 'Chiave salvata' : 'Incolla la chiave', 'aria-label': `Chiave di ${nome(id)}` });
    return h('div.chiave', {}, h('div', {}, h('h2', {}, nome(id)), h('p', {}, testo, ' ', fuori(dove, 'Vai al sito'))),
      h('form', { onsubmit: (e) => { e.preventDefault(); if (c.value.trim()) fatto(salvaChiave(id, c.value), `${nome(id)} collegato.`); } }, c, h('button.forte', {}, 'Salva'), mie[id] && h('button', { type: 'button', onclick: () => fatto(salvaChiave(id, ''), `Chiave di ${nome(id)} tolta.`) }, 'Togli')));
  };
  const s = await sanzioni.stato(), barra = h('div.barra', { hidden: true }, h('i')), detto = h('p', {}, s.pronto ? `${numero(s.voci)} nomi, elenco del ${data(s.versione)}.` : 'Non ancora scaricato.');
  const scarica = h('button.forte', { type: 'button', onclick: async () => {
    scarica.disabled = true; barra.hidden = false; detto.textContent = 'Scarico…';
    try { await sanzioni.scarica((n, tot) => { barra.firstChild.style.width = `${tot ? Math.min(100, n / tot * 100) : 50}%`; }); avviso('Elenco pronto.'); chiavi(); } catch (e) { avviso(e.message); detto.textContent = e.message; scarica.disabled = false; barra.hidden = true; }
  } }, s.pronto ? 'Aggiorna' : 'Scarica, circa 12 MB');
  const u = h('input', { type: 'text', inputmode: 'url', value: po?.url || '', placeholder: 'https://setaccio-ponte.….workers.dev', 'aria-label': 'Indirizzo del ponte' }), w = h('input', { type: 'password', autocomplete: 'off', value: po?.parola || '', placeholder: 'Parola segreta', 'aria-label': 'Parola segreta del ponte' });
  const collega = async (e) => {
    e.preventDefault();
    let url; try { url = new URL(u.value.trim()); if (url.protocol !== 'https:') throw 0; } catch { return avviso('Serve l\'indirizzo completo del ponte, con https://'); }
    try { const r = await fetch(`${url.origin}/prova`, { headers: { 'X-Setaccio': w.value.trim() } }); if (r.status === 403) return avviso('Il ponte risponde, ma la parola o l\'indirizzo del sito non coincidono.'); if (!r.ok) throw 0; } catch { return avviso('Il ponte non risponde a questo indirizzo.'); }
    fatto(salvaPonte({ url: url.origin, parola: w.value.trim() }), 'Ponte collegato.');
  };
  p.replaceChildren(h('h1', {}, 'Chiavi'), h('p', {}, 'Setaccio funziona senza. Quello che salvi qui resta in questo browser e non finisce nei rapporti.'),
    h('div.chiave', {}, h('div', {}, h('h2', {}, 'OpenSanctions'), h('p', {}, 'Nessuna chiave: scarichi l\'elenco dei nomi e la ricerca avviene qui, senza dire a nessuno chi controlli. Gratis per uso non commerciale.')), h('div', {}, scarica, barra, detto)), ...CHIAVI.map(riga),
    h('div.chiave', {}, h('div', {}, h('h2', {}, 'Ponte'), h('p', {}, 'Facoltativo. Wayback, urlscan, VIES, Censys e il registro dei domini .it non rispondono ai siti senza server. Un piccolo programma gratuito su Cloudflare, tuo, fa da tramite: le istruzioni sono nella cartella «ponte» del progetto.')),
      h('form', { style: { display: 'grid' }, onsubmit: collega }, u, w, h('div.azioni', {}, h('button.forte', {}, po ? 'Aggiorna' : 'Collega'), po && h('button', { type: 'button', onclick: () => fatto(salvaPonte(null), 'Ponte tolto.') }, 'Togli')))),
    ...(po ? DI_PONTE.map(riga) : []));
}
