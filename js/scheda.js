// La scheda di un reperto: tutto quello che se ne sa, in ordine di utilità.
import { $, aggiorna, avviso, data, finestra, fuori, h, nome, numero, STATO } from './base.js';
import * as K from './caso.js';
import { stima, VISTA } from './esami/foto.js';
import { mosse, visteEsterne } from './guida.js';
import * as M from './mappa.js';
import { apriSole, apriVicini } from './strumenti.js';
import { cercaFoto, prepara, SITI_FOTO } from './web.js';

const GRUPPI = [['chi', 'Chi c\'è dietro'], ['luogo', 'Il luogo'], ['quando', 'Da quando esiste'], ['dove', 'Dove si trova'], ['testo', 'Che cosa c\'è scritto'], ['collegati', 'Che cosa c\'è collegato'], ['aspetto', 'Come si presenta'], ['file', 'Che cosa dice il file']];
const CERCABILI = /^(Intestatario|Ragione sociale|Gruppo|Controllate|Partita IVA|Indirizzi IP|Sito ufficiale|Sottodomini|Altri siti|Manda verso|Ci arrivano|Siti visti|Strada fatta|Google (Analytics|Tag|AdS))/;
let attuale = null, prenotata = 0;
const stato = {};  // per reperto: riquadro scelto, categorie accese, anno del satellite
const mio = (r) => stato[r.id] ||= { accesi: new Set(), anno: null };
export const scelto = () => attuale;
export function mostra(r) { attuale = r; $('#scheda').scrollTop = 0; $('#scheda').replaceChildren(); disegna(); }
export function ridisegna(r) { if (r !== attuale || prenotata) return; prenotata = requestAnimationFrame(() => { prenotata = 0; disegna(); }); }

const fuoco = () => $('#scheda');
const vaiA = (id) => fuoco().querySelector(`[data-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
export const puntoDi = (r) => r.x.punti.find((p) => p.principale) || (r.x.ipotesi?.[0]) || r.x.punti[0] || null;

function disegna() {
  const r = attuale;
  if (!r) return fuoco().replaceChildren();
  const x = r.x, b = (t) => x.blocchi.filter((k) => k.tipo === t), s = [];
  s.push({ id: 'testa', firma: [r.titolo, r.stato, x.breve(), r.avanza?.testo, Math.round((r.avanza?.parte || 0) * 50), r.genitore, r.alternative.length, Boolean(puntoDi(r))], crea: () => testa(r) });
  if (x.serveModello) s.push({ id: 'modello', firma: x.serveModello, crea: () => modello(r) });
  if (x.foto) s.push({ id: 'foto', firma: [x.foto.nome, b('scritte')[0]?.voci.length, Boolean(x.bitmap || r.file)], crea: () => (r.tipo === 'foto' ? visore(r) : copertina(x)) });
  if (x.ipotesi?.length) s.push({ id: 'ipotesi', firma: [x.ipotesi, x.paesiProbabili, x.filtri], crea: () => ipotesi(r) });
  if (b('simili').length) s.push({ id: 'simili', firma: b('simili'), crea: () => simili(b('simili').at(-1).voci) });
  if (x.immagini.length) s.push({ id: 'immagini', firma: x.immagini, crea: () => h('section.immagini', {}, x.immagini.map((i) => { const f = h('figure' + (i.logo ? '.logo' : ''), {}, i.link ? fuori(i.link, h('img', { src: i.src, alt: i.che, loading: 'lazy' })) : h('img', { src: i.src, alt: i.che }), h('figcaption', {}, i.che)); $('img', f).addEventListener('error', () => f.remove()); return f; })) });
  if (x.note.length) s.push({ id: 'note', firma: x.note, crea: () => h('section', {}, h('ul.note', {}, [...x.note].sort((a, c) => (c.livello === 'attenzione') - (a.livello === 'attenzione')).map((n) => h('li.' + n.livello, {}, n.testo)))) });
  const g = mosse(r, azioni(r));
  if (g.length) s.push({ id: 'guida', firma: g.map((m) => [m.testo, Boolean(m.azione)]), crea: () => h('section.guida', {}, h('h2', {}, 'Prossime mosse'), h('ol', {}, g.map((m) => h('li', {}, h('div', {}, h('b', {}, m.testo), h('p', {}, m.perche)), m.azione && m.bottone && h('button', { type: 'button', onclick: m.azione }, m.bottone))))) });
  if (x.piste.length) s.push({ id: 'piste', firma: [x.piste, K.caso.reperti.length], crea: () => piste(r) });
  for (const [k, t] of GRUPPI) {
    const f = [...x.fatti.values()].filter((v) => v.gruppo === k).sort((a, c) => a.posto - c.posto || a.n - c.n);
    if (f.length) s.push({ id: 'g-' + k, firma: f, crea: () => h('section', {}, h('h2', {}, t), h('dl', {}, f.map((v) => fatto(r, v)))) });
    if (k === 'chi') for (const c of b('societa')) s.push({ id: 'societa-' + c.fonte, firma: c.voci.length, crea: () => societa(c) });
    if (k === 'chi' && b('sanzioni').length) s.push({ id: 'sanzioni', firma: b('sanzioni'), crea: () => h('section', {}, h('h2', {}, 'Nomi simili negli elenchi delle sanzioni'), h('ul.elenco', {}, b('sanzioni').flatMap((c) => c.voci).map((v) => h('li', {}, fuori(v.link, v.nome), h('small', {}, `somiglianza ${Math.round(v.somiglianza * 100)}%`))))) });
    if (k === 'luogo') {
      const p = puntoDi(r);
      if (p && !p.zona && ['luogo', 'foto', 'azienda', 'video'].includes(r.tipo)) s.push({ id: 'viste', firma: [p.lat, p.lon], crea: () => h('section', {}, h('h2', {}, 'Guardalo da fuori'), h('div.scelte', {}, visteEsterne(p).map(([n, u]) => h('a.bottone', { href: u, target: '_blank', rel: 'noopener' }, n)))) });
      if (b('satellite').length) s.push({ id: 'anni', firma: b('satellite')[0].voci.length, crea: () => anniSatellite(r, b('satellite')[0].voci) });
      if (b('dintorni').length) s.push({ id: 'dintorni', firma: b('dintorni')[0].voci.map((v) => v.punti.length), crea: () => dintorni(r, b('dintorni')[0].voci) });
      if (b('foto').length) s.push({ id: 'galleria', firma: b('foto').map((v) => v.voci.length), crea: () => galleria(r, b('foto').flatMap((v) => v.voci).sort((a, c) => a.metri - c.metri)) });
      if (b('voci').length) s.push({ id: 'voci', firma: b('voci')[0].voci.length, crea: () => voci(b('voci')[0].voci) });
    }
    if (k === 'quando' && b('archivio').length) s.push({ id: 'archivio', firma: b('archivio'), crea: () => copie(b('archivio')[0].voci) });
    if (k === 'aspetto' && b('schermate').length) s.push({ id: 'schermate', firma: b('schermate'), crea: () => h('section.immagini', {}, b('schermate')[0].voci.map((v) => h('figure', {}, fuori(v.link, h('img', { src: `https://urlscan.io/screenshots/${v.id}.png`, alt: `Schermata del ${data(v.quando)}`, loading: 'lazy' })), h('figcaption', {}, data(v.quando))))) });
    if (k === 'testo' && b('testo').length) s.push({ id: 'intero', firma: b('testo')[0].voci[0].lungo, crea: () => intero(b('testo')[0].voci[0]) });
  }
  if (x.daAprire.size) s.push({ id: 'mano', firma: [...x.daAprire.keys()], crea: () => h('section', {}, h('details', { dataset: { k: 'mano' } }, h('summary', {}, `Fonti che non rispondono alle pagine web (${x.daAprire.size})`), h('ul.elenco', {}, [...x.daAprire.values()].map((a) => h('li', {}, fuori(a.url, nome(a.fonte)), h('small', {}, a.perche)))))) });
  if (Object.keys(x.stati).length) s.push({ id: 'controlli', firma: Object.entries(x.stati).map(([k, v]) => [k, v.stato, v.aperte > 0, v.mostra]), crea: () => h('section', {}, h('details', { dataset: { k: 'controlli' } }, h('summary', {}, 'Controlli fatti'), h('ul.controlli', {}, Object.entries(x.stati).map(([k, v]) => { const q = v.aperte > 0 ? 'corso' : v.stato; return h('li', {}, h('i.buco.' + q, { 'aria-hidden': 'true' }), h('span', {}, nome(k)), h('small', {}, [STATO[q], v.mostra].filter(Boolean).join('. '))); })))) });
  aggiorna(fuoco(), s);
}

function azioni(r) {
  const x = r.x;
  return {
    sole: () => { const p = puntoDi(r); if (p) apriSole(p, x.scatto, x.fuso); },
    occhi: () => M.guardaDa(x.gps), tutto: () => M.mostraTutto(x.punti), web: () => vaiA('foto'), anni: () => vaiA('anni'), vicini: () => apriVicini(),
    restringi: () => { const d = fuoco().querySelector('details[data-k="restringi"]'); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'center' }); } },
    avvia: () => K.corri(r), luogo: (p, titolo) => K.aggiungi({ tipo: 'luogo', valore: `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`, lat: p.lat, lon: p.lon, titolo }, { genitore: r.id, come: titolo.toLowerCase() }),
    schermata: async (e) => { const b = e.target; b.disabled = true; b.textContent = 'La scattano…'; await x.riprendi('ritratto', ritratto, x.valore); K.salva(r); ridisegna(r); },
  };
}
async function ritratto(x, dom) {
  const d = (await x.scarica('ritratto', `https://api.microlink.io/?url=${encodeURIComponent('https://' + dom)}&screenshot=true&meta=true`, { attesa: 60 })).json().data || {};
  if (d.screenshot?.url) x.immagine({ src: d.screenshot.url, che: `Schermata di oggi, ${new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`, link: d.screenshot.url });
  x.fatto('aspetto', 'Titolo della pagina', d.title || '', 'ritratto'); x.fatto('aspetto', 'Come si descrive', d.description || '', 'ritratto');
  return d.screenshot?.url ? 'ok' : 'vuoto';
}

// ------------------------------------------------ testa
function testa(r) {
  const x = r.x, p = puntoDi(r), padre = K.reperto(r.genitore), corre = ['corso', 'attesa'].includes(r.stato);
  return h('header.testa', {}, h('p.tipo', {}, K.chiamalo(r.tipo), padre && [', da ', h('button.testo', { type: 'button', onclick: () => document.dispatchEvent(new CustomEvent('scegli', { detail: padre })) }, padre.titolo)]), h('h1', {}, r.titolo),
    (x.fatti.size || r.stato === 'fine') && x.breve() ? h('p.breve', {}, x.breve()) : '',
    corre && h('div.avanza', { role: 'status' }, h('i', { style: { width: r.avanza?.parte ? `${Math.round(r.avanza.parte * 100)}%` : '100%' }, className: r.avanza?.parte ? '' : 'senza-fine' }), h('span', {}, r.stato === 'attesa' ? 'In coda' : r.avanza?.testo ? r.avanza.testo[0].toUpperCase() + r.avanza.testo.slice(1) : 'Interrogo le fonti')),
    h('div.azioni', {}, p && h('button.forte', { type: 'button', onclick: () => M.vola({ ...p, zoom: p.zona ? 9 : p.incerto ? 12 : 17.4, inclina: p.zona ? 30 : 62, orbita: !p.zona }) }, 'Vola qui'), corre && r.stato === 'corso' && h('button', { type: 'button', onclick: () => x.ferma() }, 'Ferma'),
      h('button', { type: 'button', onclick: () => K.elimina(r) }, 'Togli')),
    r.alternative.length ? h('details', { dataset: { k: 'alt' } }, h('summary', {}, 'Intendevi altro?'), h('ul.elenco', {}, r.alternative.map((a) => h('li', {}, h('button.testo', { type: 'button', onclick: () => { K.elimina(r); K.aggiungi(a); } }, a.titolo || a.valore), h('small', {}, `${K.chiamalo(a.tipo)}. ${a.che || ''}`))))) : '');
}
function modello(r) {
  return h('section.modello', {}, h('h2', {}, 'Posso stimare dove è stata scattata'), h('p', {}, `Un modello guarda case, strade, cielo e piante e indica le zone più probabili. Gira qui, la foto non esce dal dispositivo. Va scaricato una volta sola: ${r.x.serveModello} MB.`),
    h('button.forte', { type: 'button', onclick: async (e) => { e.target.disabled = true; VISTA.si = true; r.stato = 'corso'; ridisegna(r); await K.immagineDi(r); await r.x.riprendi('vista', stima); r.stato = 'fine'; r.avanza = null; K.salva(r); document.dispatchEvent(new CustomEvent('aggiornato', { detail: r })); } }, 'Scarica e stima il luogo'));
}

// ------------------------------------------------ foto
const copertina = (x) => h('section.visore', {}, h('div.quadro', {}, h('img', { src: x.foto.anteprima, alt: x.foto.nome })));
function visore(r) {
  const x = r.x, z = mio(r), img = h('img', { src: x.foto.anteprima, alt: x.foto.nome, draggable: 'false' }), taglio = h('div.taglio', { hidden: true }), quadro = h('div.quadro', {}, img, taglio), righe = x.blocchi.find((b) => b.tipo === 'scritte')?.voci || [];
  let pronta = null;
  const appronta = async () => { const b = await K.immagineDi(r); pronta = b ? prepara(b, z.taglio) : null; };
  appronta();
  if (righe.length) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 1 1'); s.setAttribute('preserveAspectRatio', 'none');
    for (const [i, v] of righe.entries()) { const p = document.createElementNS(s.namespaceURI, 'polygon'); p.setAttribute('points', v.angoli.map((a) => a.join(',')).join(' ')); p.dataset.i = i; s.append(p); }
    quadro.append(s);
  }
  const accendi = (i) => quadro.querySelectorAll('polygon').forEach((p) => p.classList.toggle('acceso', +p.dataset.i === i));
  const mettiTaglio = () => { taglio.hidden = !z.taglio; if (z.taglio) Object.assign(taglio.style, { left: z.taglio.x * 100 + '%', top: z.taglio.y * 100 + '%', width: z.taglio.w * 100 + '%', height: z.taglio.h * 100 + '%' }); };
  mettiTaglio();
  quadro.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const b = img.getBoundingClientRect(), q = (m) => [Math.min(1, Math.max(0, (m.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (m.clientY - b.top) / b.height))], [x0, y0] = q(e);
    quadro.setPointerCapture(e.pointerId); z.taglio = null; mettiTaglio();
    const muovi = (m) => { const [a, c] = q(m); z.taglio = { x: Math.min(a, x0), y: Math.min(c, y0), w: Math.abs(a - x0), h: Math.abs(c - y0) }; if (z.taglio.w < 0.02 || z.taglio.h < 0.02) z.taglio = null; mettiTaglio(); };
    const su = () => { quadro.removeEventListener('pointermove', muovi); appronta(); etichette(); };
    quadro.addEventListener('pointermove', muovi); quadro.addEventListener('pointerup', su, { once: true });
  });
  const detto = h('p.piccolo'), etichette = () => { detto.textContent = z.taglio ? 'Cerco solo il riquadro.' : 'Trascina sulla foto per cercare solo un particolare.'; };
  etichette();
  return h('section.visore', {}, quadro, h('div.scelte', {}, h('span', {}, 'Cercala con'), SITI_FOTO.map(([id, n]) => h('button', { type: 'button', onclick: () => (pronta ? cercaFoto(id, pronta) : avviso('La foto originale non è più in questo browser.')) }, n))), detto,
    righe.length ? h('details', { open: righe.length < 9, dataset: { k: 'scritte' } }, h('summary', {}, `Scritte lette (${righe.length})`), h('ul.scritte', {}, righe.map((v, i) => h('li', { onpointerenter: () => accendi(i), onpointerleave: () => accendi(-1) }, /\d[\d\s./-]{5,}$/.test(v.testo) ? v.testo : h('button.testo', { type: 'button', title: 'Cerca questa scritta', onclick: () => K.cerca(v.testo, { genitore: r.id, come: 'letto nella foto' }) }, v.testo), v.lettura < 0.85 && h('small', {}, 'lettura incerta'))))) : '');
}
function ipotesi(r) {
  const x = r.x, tot = x.ipotesi.some((i) => i.forza);
  const voce = (i, n) => h('li', {}, h('b.n', {}, n + 1), h('div', {}, h('button.testo', { type: 'button', onclick: () => M.vola({ ...i, zoom: i.zona ? 9.5 : 17, inclina: i.zona ? 25 : 60 }) }, i.nome || 'Zona senza nome'), h('small', {}, i.perche.join('; '))),
    h('span.quanto', {}, i.forza ? ['', 'possibile', 'probabile', 'molto probabile'][Math.floor(i.forza)] : `${Math.round(i.peso * 100)}%`), h('button', { type: 'button', title: 'Confermo: la foto è stata scattata qui', onclick: () => conferma(r, i) }, i.zona ? 'Scegli il punto' : 'È qui'));
  const F = x.filtri ||= {}, cambia = (k) => (e) => { F[k] = e.target.value; rifai(r); }, sel = (k, t, v) => h('label', {}, t, h('select', { onchange: cambia(k) }, h('option', { value: '' }, 'Non lo so'), v.map(([a, b]) => h('option', { value: a, selected: F[k] === a }, b))));
  return h('section.ipotesi', {}, h('h2', {}, 'Dove può essere'), h('ol', {}, x.ipotesi.slice(0, 7).map(voce)),
    x.paesiProbabili?.length ? h('p.piccolo', {}, 'Paesi: ', x.paesiProbabili.slice(0, 5).map((p) => `${p.nome} ${Math.round(p.peso * 100)}%`).join(', '), '.') : '',
    h('p.piccolo', {}, tot ? 'La percentuale viene dall\'aspetto, le altre dalle scritte e dal confronto con foto vere.' : 'È una stima dall\'aspetto della foto: indica la zona, non l\'indirizzo. Può sbagliare anche paese.'),
    h('details', { dataset: { k: 'restringi' } }, h('summary', {}, 'Restringi con quello che vedi'), h('div.filtri', {}, sel('guida', 'Le auto vanno a', [['destra', 'Destra'], ['sinistra', 'Sinistra']]), sel('emisfero', 'A mezzogiorno il sole è', [['nord', 'A sud'], ['sud', 'A nord']]), sel('regione', 'Continente', ['Africa', 'America del Nord e centrale', 'America del Sud', 'Asia', 'Europa', 'Oceania'].map((c) => [c, c])),
      h('label.largo', {}, 'Parole, prefissi o siti che leggi tu', h('input', { type: 'text', value: F.parole || '', placeholder: 'ul. Długa, +48, .pl', onchange: cambia('parole') })))));
}
async function rifai(r) { r.stato = 'corso'; ridisegna(r); await K.immagineDi(r); try { await r.x.riprendi('vista', stima); } catch (e) { avviso(e.message); } r.stato = 'fine'; r.avanza = null; K.salva(r); document.dispatchEvent(new CustomEvent('aggiornato', { detail: r })); }
async function conferma(r, i) {
  let p = i;
  if (i.zona) { await M.vola({ ...i, zoom: 13, inclina: 30 }); avviso('Clicca sulla mappa il punto dove è stata scattata. Esc per rinunciare.'); const v = await M.prendi(1); M.disegnaMisura([]); if (!v) return; [p] = v; }
  const x = r.x; x.gps = { lat: p.lat, lon: p.lon, direzione: null }; x.ipotesi = null; x.calore = null; x.riassunto = '';
  x.punti = x.punti.filter((q) => q.tipo !== 'foto'); x.punto({ lat: p.lat, lon: p.lon, tipo: 'foto', nome: r.titolo, principale: true }); x.nota('info', 'La posizione l\'hai scelta tu, non era nel file.', '');
  r.stato = 'corso'; x.visti.delete('luogo\n'); x.quanti.luogo = 0; x.trova('luogo', `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`, '');
  document.dispatchEvent(new CustomEvent('aggiornato', { detail: r }));
  const fine = setInterval(() => { if (x.attivi) return; clearInterval(fine); r.stato = 'fine'; K.salva(r); ridisegna(r); }, 500);
}
function simili(v) {
  return h('section.simili', {}, h('h2', {}, 'Foto vere più simili, scattate in quelle zone'), h('div.griglia', {}, v.map((f) => carta(f, `${Math.round(f.simile * 100)}% simile, ${f.zona || ''}`))));
}

// ------------------------------------------------ fatti e piste
function fatto(r, f) {
  const x = r.x, uno = (v) => (CERCABILI.test(f.chiave) && !/^Nascosto/.test(v) && v !== x.valore ? h('button.testo', { type: 'button', title: 'Passa al setaccio ' + v, onclick: () => K.cerca(v, { genitore: r.id, come: f.chiave.toLowerCase() }) }, v) : /^https?:\/\//.test(v) ? fuori(v, v) : v);
  const v = Array.isArray(f.valore) ? f.valore : f.chiave === 'Indirizzi IP' ? f.valore.split(', ') : null;
  let c;
  if (v) { const li = v.map((q) => h('li', {}, uno(q))); c = h('ul', {}, li.slice(0, 8)); if (li.length > 8) c.append(h('li', {}, h('button.testo', { type: 'button', onclick: () => c.replaceChildren(...li) }, `Mostra tutti (${li.length})`))); } else c = f.chiave === 'Impronta SHA-256' ? h('code', {}, f.valore) : uno(data(String(f.valore)));
  return h('div.fatto' + (f.chiave === 'In breve' || f.chiave === 'Impronta SHA-256' ? '.largo' : ''), {}, h('dt', {}, f.chiave), h('dd', {}, c, f.nota && h('small', {}, f.nota)), h('span.da', {}, f.fonti.flatMap((q, i) => [i ? ', ' : '', q.link ? fuori(q.link, nome(q.id)) : nome(q.id)])));
}
const TITOLI = { luogo: 'Punti', indirizzo: 'Indirizzi', dominio: 'Siti', azienda: 'Aziende', iva: 'Partite IVA', ip: 'Indirizzi IP', codice: 'Codici' };
function piste(r) {
  const per = {}; for (const p of r.x.piste) (per[p.tipo] ||= []).push(p);
  return h('section.piste', {}, h('h2', {}, 'Appigli da seguire'), Object.entries(TITOLI).filter(([k]) => per[k]).map(([k, t]) => h('div', {}, h('h3', {}, t), h('ul', {}, per[k].map((p) => {
    const q = K.natoDa(r, p);
    return h('li', {}, h('button.appiglio' + (q ? '.fatto-gia' : ''), { type: 'button', title: p.come, onclick: () => (q ? document.dispatchEvent(new CustomEvent('scegli', { detail: q })) : K.seguiPista(r, p)) }, p.nome || p.valore));
  })))));
}
const societa = ({ voci, fonte }) => h('section', {}, h('h2', {}, `Società con un nome simile, da ${nome(fonte)}`), h('ul.elenco', {}, voci.map((v) => h('li', {}, fuori(v.link, v.nome), h('small', {}, [v.stato !== 'attiva' && v.stato, v.sede, v.paese, v.numero && `n. ${v.numero}`].filter(Boolean).join(', '))))));

// ------------------------------------------------ luogo
function anniSatellite(r, v) {
  const z = mio(r), p = puntoDi(r), detto = h('b', {}, 'Oggi'), n = v.length;
  const vai = async (i) => { const c = v[i]; z.anno = i; detto.textContent = i >= n ? 'Oggi' : c.quando.slice(0, 4); if (i < n) { await M.sfondo('satellite'); await M.passato(c.url); if (M.mappa.getZoom() < 14) M.vola({ ...p, zoom: 17, inclina: 0, giro: 0 }); } else M.passato(null); document.dispatchEvent(new CustomEvent('sfondo')); };
  const s = h('input', { type: 'range', min: '0', max: String(n), step: '1', value: String(z.anno ?? n), 'aria-label': 'Anno dell\'immagine dal satellite', oninput: (e) => vai(+e.target.value) });
  return h('section.anni-sat', {}, h('h2', {}, 'Dal satellite, negli anni'), h('div', {}, h('span', {}, v[0].quando.slice(0, 4)), s, detto), h('p.piccolo', {}, `${n} immagini diverse in archivio. L'anno è quello di pubblicazione: lo scatto può essere di uno o due anni prima.`));
}
function dintorni(r, v) {
  const z = mio(r), elenco = h('ul.elenco'), p = puntoDi(r), m = (q) => Math.round(Math.hypot((q.lat - p.lat) * 111320, (q.lon - p.lon) * 111320 * Math.cos(p.lat * Math.PI / 180)));
  const fai = () => { const s = v.filter((g) => z.accesi.has(g.id)).flatMap((g) => g.punti).map((q) => ({ ...q, m: m(q) })).sort((a, b) => a.m - b.m); M.trovati(s); elenco.replaceChildren(...s.slice(0, 40).map((q) => h('li', {}, h('button.testo', { type: 'button', onclick: () => M.vola({ ...q, zoom: 18.5 }) }, q.nome), h('small', {}, `${numero(q.m)} m`, ' ', fuori(q.link, 'scheda'))))); };
  if (z.accesi.size) fai();
  return h('section', {}, h('h2', {}, 'Che cosa c\'è entro 400 metri'), h('div.scelte', {}, v.map((g) => h('button', { type: 'button', 'aria-pressed': String(z.accesi.has(g.id)), onclick: (e) => { z.accesi.has(g.id) ? z.accesi.delete(g.id) : z.accesi.add(g.id); e.currentTarget.setAttribute('aria-pressed', String(z.accesi.has(g.id))); fai(); } }, `${g.nome} ${g.punti.length}`))), elenco);
}
function carta(f, sotto) {
  const e = h('figure', {}, h('button', { type: 'button', onclick: () => { M.vola({ ...f, zoom: 18, orbita: false }); finestra(h('figure.grande', {}, h('img', { src: f.grande, alt: f.nome }), h('figcaption', {}, h('b', {}, f.nome), h('br'), [f.quando && data(f.quando), f.autore && `di ${f.autore}`, f.licenza].filter(Boolean).join(', '), ' ', fuori(f.link, 'Originale')))); } }, h('img', { src: f.piccola, alt: f.nome, loading: 'lazy' })), h('figcaption', {}, sotto));
  $('img', e).addEventListener('error', () => e.remove());
  return e;
}
function galleria(r, v) {
  const g = h('div.griglia', {}, v.slice(0, 9).map((f) => carta(f, `${numero(f.metri)} m${f.quando ? `, ${f.quando.slice(0, 4)}` : ''}`)));
  return h('section', {}, h('h2', {}, 'Foto scattate qui intorno'), g, v.length > 9 ? h('button', { type: 'button', onclick: (e) => { g.append(...v.slice(9).map((f) => carta(f, `${numero(f.metri)} m${f.quando ? `, ${f.quando.slice(0, 4)}` : ''}`))); e.target.remove(); } }, `Mostrane altre ${v.length - 9}`) : '');
}
const voci = (v) => h('section', {}, h('h2', {}, 'Su Wikipedia, qui vicino'), h('ul.voci', {}, v.slice(0, 8).map((w) => h('li', {}, w.foto && h('img', { src: w.foto, alt: '', loading: 'lazy' }), h('div', {}, fuori(w.link, w.nome), h('small', {}, [w.che, `${numero(w.metri)} m`].filter(Boolean).join(', ')))))));
function copie(v) { const m = Math.max(...v.map((a) => a.mesi)); return h('section', {}, h('h2', {}, 'Copie archiviate per anno'), h('div.colonne', {}, v.map((a) => h('a', { href: a.link, target: '_blank', rel: 'noopener', title: `${a.anno}: ${a.mesi} mesi con copie, ${a.versioni} versioni` }, h('i', { style: { height: `${a.mesi / m * 100}%` } }), h('span', {}, String(a.anno).slice(2)))))); }
function intero(v) { return h('section', {}, h('details', { dataset: { k: 'testo' } }, h('summary', {}, `Testo del documento (${numero(v.lungo)} caratteri)`), h('pre', {}, v.testo))); }
