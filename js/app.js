import { $, avviso, h } from './base.js';
import * as K from './caso.js';
import { archivio, impostazioni } from './finestre.js';
import * as linea from './linea.js';
import * as M from './mappa.js';
import { metti, prendi } from './motore/deposito.js';
import { nomeFonte } from './motore/fonti.js';
import { preparaSuffissi, riconosci } from './motore/riconosci.js';
import * as scheda from './scheda.js';
import { apriSole, monta, riparti, spostaSole } from './strumenti.js';

// ------------------------------------------------ casella
const DETTO = { ip: 'Indirizzo IP', iva: 'Partita IVA', codice: 'Codice di tracciamento', luogo: 'Coordinate', azienda: 'Cerco se è un ente o un luogo' };
const testo = $('#testo');
testo.addEventListener('input', () => { const c = riconosci(testo.value); $('#capito').textContent = !testo.value.trim() ? '' : c.daEmail ? `Cerco il dominio ${c.valore}, non la persona` : c.tipo === 'dominio' ? `Sito ${c.valore}` : c.controllo === false ? 'Partita IVA con la cifra di controllo sbagliata' : DETTO[c.tipo] || ''; });
$('#modulo').addEventListener('submit', async (e) => { e.preventDefault(); const t = testo.value.trim(); if (!t) return testo.focus(); const r = await K.cerca(t).catch((x) => { avviso(x.message); }); if (r) { testo.value = ''; $('#capito').textContent = ''; testo.blur(); } });
$('#b-carica').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', (e) => { K.aggiungiFile([...e.target.files]); e.target.value = ''; });
let sopra = 0;
const conFile = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', (e) => { if (conFile(e)) { sopra++; $('#telo').hidden = false; } });
addEventListener('dragleave', (e) => { if (conFile(e) && --sopra <= 0) { sopra = 0; $('#telo').hidden = true; } });
addEventListener('dragover', (e) => { if (conFile(e)) e.preventDefault(); });
addEventListener('drop', (e) => { if (!conFile(e)) return; e.preventDefault(); sopra = 0; $('#telo').hidden = true; K.aggiungiFile([...e.dataTransfer.files]); });
addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); K.aggiungiFile(f); } });
addEventListener('keydown', (e) => { if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !$('#finestra').open) { e.preventDefault(); testo.focus(); } });

const PROVE = [['Sede Microsoft', 'un\'azienda, fino al tetto della sede'], ['Colosseo', 'un luogo, con ombre e satellite negli anni'], ['aranzulla.it', 'un sito, senza aprirlo']];
$('#prove-rapide').replaceChildren(h('p', {}, 'Foto, video, PDF, Word, Excel, email, tracciati GPS: trascinali ovunque. Oppure prova con'), h('ul', {}, PROVE.map(([t, che]) => h('li', {}, h('button.testo', { type: 'button', onclick: () => { testo.value = t; $('#modulo').requestSubmit(); } }, t), h('small', {}, che)))));

// ------------------------------------------------ reperti
const rappresenta = (r) => {
  const x = r.x, st = Object.entries(x.stati), scelto = scheda.scelto() === r;
  return h('button.reperto.' + r.tipo, { type: 'button', 'aria-current': String(scelto), onclick: () => scegli(r) }, x.foto?.piccola ? h('img', { src: x.foto.piccola, alt: '' }) : h('span.segno', { 'aria-hidden': 'true' }),
    h('span.dice', {}, h('b', {}, r.titolo), h('small', {}, r.stato === 'attesa' ? 'in coda' : r.stato === 'fermo' ? 'da analizzare' : r.stato === 'corso' ? r.avanza?.testo || 'interrogo le fonti' : r.genitore ? r.come : K.chiamalo(r.tipo)),
      st.length ? h('span.maglia', { title: st.map(([k, v]) => `${nomeFonte(k)}: ${v.stato}`).join('\n') }, st.map(([, v]) => h('i.buco.' + (v.aperte > 0 ? 'corso' : v.stato)))) : ''));
};
let prenotato = 0;
function elenca() {
  if (prenotato) return;
  prenotato = requestAnimationFrame(() => {
    prenotato = 0;
    const p = $('#reperti'), ordine = [], giu = (g, n) => { for (const r of K.caso.reperti.filter((q) => (q.genitore || null) === g)) { ordine.push([r, n]); giu(r.id, n + 1); } };
    giu(null, 0);
    for (const r of K.caso.reperti) if (!ordine.some((o) => o[0] === r)) ordine.push([r, 0]);
    const alto = p.scrollTop;
    p.replaceChildren(h('h2', {}, 'Reperti'), h('ul', {}, ordine.map(([r, n]) => h('li', { style: { marginLeft: `${Math.min(n, 3) * 14}px` } }, rappresenta(r)))), K.caso.reperti.length > 1 ? h('button', { type: 'button', onclick: () => M.mostraTutto(K.caso.reperti.flatMap((r) => r.x.punti)) }, 'Tutto sulla mappa') : '');
    p.scrollTop = alto; linea.disegna();
  });
}
function vuoto() {
  const v = !K.caso.reperti.length;
  document.body.classList.toggle('vuoto', v);
  const posto = v ? $('#posto-centro') : $('#posto-alto'); if ($('#modulo').parentElement !== posto) posto.append($('#modulo'));
  $('#nome-caso').textContent = K.nomeCaso();
  setTimeout(() => M.mappa?.resize(), 0);
}

// ------------------------------------------------ mappa
const COLORE = { sede: 'sede', server: 'server', foto: 'foto', luogo: 'luogo', ipotesi: 'ipotesi' };
function perni(r) {
  M.togli(r.id);
  const x = r.x;
  // Lo stesso posto trovato da due ricerche si segna una volta sola.
  const doppio = (p) => K.caso.reperti.some((q) => q !== r && (q === scheda.scelto() || K.caso.reperti.indexOf(q) < K.caso.reperti.indexOf(r)) && r !== scheda.scelto() && q.x.punti.some((o) => o.tipo !== 'server' && p.tipo !== 'server' && p.tipo !== 'foto' && Math.abs(o.lat - p.lat) < 0.0004 && Math.abs(o.lon - p.lon) < 0.0006));
  for (const p of x.punti.slice(0, 120)) if (!doppio(p)) M.segna(`${r.id}/${p.id}`, { ...p, tipo: COLORE[p.tipo] || 'luogo', nome: p.tipo === 'foto' ? '' : p.nome, foto: p.tipo === 'foto' ? x.foto?.piccola : null, clic: () => scegli(r, false) });
  if (r === scheda.scelto()) for (const [i, p] of (x.ipotesi || []).slice(0, 7).entries()) M.segna(`${r.id}/ip-${i}`, { ...p, tipo: 'ipotesi', numero: i + 1, nome: p.nome, incerto: p.zona, clic: () => M.vola({ ...p, zoom: p.zona ? 9.5 : 17 }) });
  archi();
}
function archi() {
  const v = [];
  for (const r of K.caso.reperti) {
    const p = scheda.puntoDi(r), g = K.reperto(r.genitore), q = g && scheda.puntoDi(g);
    if (p && q && !p.zona && !q.zona) v.push([q, p]);
    if (p?.tipo === 'sede') for (const s of r.x.punti) if (s.tipo === 'server') v.push([p, s]);
    if (r.x.strada) { const c = r.x.strada.map((ip) => r.x.punti.find((s) => s.nome === ip)).filter(Boolean); for (let i = 1; i < c.length; i++) v.push([c[i - 1], c[i]]); }
  }
  M.archi(v.filter(([a, b]) => Math.abs(a.lat - b.lat) + Math.abs(a.lon - b.lon) > 0.02));
}
function voloPer(r) {
  const p = r.x.punti.find((q) => q.principale);
  if (!p || r.volato) return;
  r.volato = true;
  if (r.x.cosa.zona && r.x.cosa.riquadro) return M.vola({ ...p, riquadro: r.x.cosa.riquadro, zoom: 13, inclina: 40 });
  if (r.x.tracce) return M.mostraTutto(r.x.tracce.flat().filter((_, i, a) => i % Math.ceil(a.length / 300) === 0));
  M.vola({ ...p, zoom: p.incerto ? 12 : 17.3, giro: p.direzione ?? -20, orbita: !p.incerto && p.direzione == null });
  if (!p.incerto && p.tipo !== 'foto') M.orma(p);
}
function dipingi(r) {  // tutto quello che la mappa mostra per il reperto scelto
  const x = r?.x;
  M.calore(x?.ipotesi && x.calore ? x.calore : []); M.traccia(x?.tracce || []); M.trovati([]);
  M.cono(x?.gps, x?.gps?.direzione ?? NaN, x?.gps?.focale, x?.gps?.verticale);
  const p = r && scheda.puntoDi(r); M.orma(p && !p.zona && !p.incerto && p.tipo !== 'foto' ? p : null);
}
function scegli(r, vola = true) {
  scheda.mostra(r); elenca();
  if (!r) return dipingi(null);
  for (const q of K.caso.reperti) perni(q);
  dipingi(r);
  const p = scheda.puntoDi(r);
  if (p) spostaSole(p);
  if (vola && p) { if (r.x.ipotesi?.length && !r.x.punti.length) M.mostraTutto(r.x.ipotesi.slice(0, 5)); else { r.volato = false; voloPer(r); } }
  $('#scheda').classList.remove('giu');
}

// ------------------------------------------------ che cosa succede nel caso
K.ascoltaCaso((che, r, e) => {
  if (che === 'capisco') { $('#modulo').classList.add('cerca'); $('#capito').textContent = 'Capisco che cos\'è…'; return; }
  if (che === 'capito') { $('#modulo').classList.remove('cerca'); $('#capito').textContent = ''; return; }
  if (che === 'scelto') return scegli(r);
  if (che === 'nuovo') { vuoto(); if (r.x.cosa.tipo === 'luogo') r.x.punto({ lat: r.x.cosa.lat, lon: r.x.cosa.lon, tipo: 'luogo', nome: r.titolo === r.x.valore ? '' : r.titolo, principale: true }); return elenca(); }
  if (che === 'caso' || che === 'nome') { if (che === 'caso') { pulisci(); vuoto(); for (const q of K.caso.reperti) perni(q); if (K.caso.reperti.length) { scegli(K.caso.reperti[0], false); M.mostraTutto(K.caso.reperti.flatMap((q) => q.x.punti)); } else inizio(); } else vuoto(); return elenca(); }
  if (che === 'tolto') { M.togli(r.id); archi(); if (scheda.scelto() === r) scegli(K.caso.reperti[0] || null, false); vuoto(); if (!K.caso.reperti.length) inizio(); return elenca(); }
  const mio = scheda.scelto() === r;
  if (e?.t === 'punto' || e?.t === 'foto' || che === 'fine') perni(r);
  if (mio) {
    if (e?.t === 'punto' && e.punto.principale) voloPer(r);
    if (e?.t === 'ipotesi') { perni(r); }
    if (e?.t === 'calore') { M.calore(r.x.calore); M.vola({ lat: r.x.calore[0][1], lon: r.x.calore[0][0], zoom: 3.4, inclina: 0, giro: 0 }); }
    if (e?.t === 'traccia') { M.traccia(r.x.tracce); voloPer(r); }
    if (che === 'fine' && r.x.ipotesi?.length && !r.x.gps) { const i = r.x.ipotesi[0]; M.vola({ ...i, zoom: i.zona ? 7.5 : 16.5, inclina: i.zona ? 20 : 60 }); }
    scheda.ridisegna(r);
  }
  elenca();
});
document.addEventListener('scegli', (e) => scegli(e.detail));
document.addEventListener('aggiornato', (e) => { const r = e.detail; perni(r); if (scheda.scelto() === r) dipingi(r); scheda.ridisegna(r); elenca(); });
function pulisci() { scheda.mostra(null); for (const id of ['rep', 'misura', 'tocco']) M.togliTutti(id); riparti(); dipingi(null); M.archi([]); linea.disegna(); }
function inizio() { pulisci(); M.vola({ lat: 34, lon: 12, zoom: 2.3, inclina: 0, giro: 0, orbita: true }); }

// ------------------------------------------------ bottoni in alto
$('#marchio').addEventListener('click', () => { if (K.caso.reperti.length) K.nuovo(); });
$('#b-nuovo').addEventListener('click', () => K.nuovo());
$('#b-archivio').addEventListener('click', archivio);
$('#b-chiavi').addEventListener('click', impostazioni);
$('#nome-caso').addEventListener('click', () => { const n = prompt('Nome del caso', K.nomeCaso()); if (n?.trim()) K.rinomina(n); });
$('#b-rapporto').addEventListener('click', async () => {
  const w = window.open('', '_blank');  // subito, dentro il clic: dopo il browser la bloccherebbe
  try { const m = await M.fotografa(); await K.subito(); const c = await prendi('casi', K.caso.id); if (m) { c.mappa = m; await metti('casi', c); } const u = new URL(`rapporto.html#caso=${encodeURIComponent(K.caso.id)}`, location.href.split('#')[0]).href; if (w) w.location = u; else location.href = u; } catch (e) { w?.close(); avviso(e.message); }
});

// ------------------------------------------------ via
try { await preparaSuffissi('dati/suffissi.dat'); } catch { avviso('Non riesco a caricare l\'elenco dei domini: ricarica la pagina.'); }
monta(); vuoto(); elenca();
M.quando('guasto', () => { $('#mappa').replaceChildren(h('p.guasto', {}, 'La mappa 3D non parte: serve la grafica accelerata (WebGL 2). Il resto funziona.')); });
M.quando('clic', (l, nome) => {
  M.togli('tocco');
  const p = { lat: l.lat, lon: ((l.lng + 540) % 360) - 180 };
  M.fumetto(p, h('div.tocco', {}, h('b', {}, nome || `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`), h('div', {}, h('button.forte', { type: 'button', onclick: () => { M.fumetto(null); K.aggiungi({ tipo: 'luogo', valore: `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`, ...p, titolo: nome || undefined }); } }, 'Che cosa c\'è qui'), h('button', { type: 'button', onclick: () => { M.fumetto(null); apriSole(p); } }, 'Sole qui'))));
});
M.crea('mappa').then(() => { if (!K.caso.reperti.length) M.gira(); });
if (matchMedia('(pointer:fine)').matches) testo.focus();
const m = /^#(?:luogo|cerca)=(.+)$/.exec(decodeURIComponent(location.hash)); if (m) K.cerca(m[1]).catch(() => {});
