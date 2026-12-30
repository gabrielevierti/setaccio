// Gli attrezzi sopra la mappa: sfondo, rilievo, misura, sole e ombre, «due cose vicine».
import { $, avviso, data, fuori, giornoMese, h, numero } from './base.js';
import * as M from './mappa.js';
import * as luoghi from './motore/luoghi.js';
import { giornata, giorniPossibili, istante, orario, orePerDirezione, rotta, sole, verso } from './sole.js';

const oggi = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
let B = {}, attivo = { sfondo: 'mappa', rilievo: false };
const premi = (b, si) => b.setAttribute('aria-pressed', String(si));
export function monta() {
  const b = (k, t, titolo, f) => B[k] = h('button', { type: 'button', 'aria-pressed': 'false', title: titolo, onclick: f }, t);
  $('#attrezzi').replaceChildren(
    h('div.serie', {}, b('mappa', 'Mappa', 'Strade ed edifici', () => sfondo('mappa')), b('satellite', 'Satellite', 'Foto dall\'alto', () => sfondo('satellite'))),
    h('div.serie', {}, b('rilievo', 'Rilievo', 'Montagne e valli in 3D', () => { attivo.rilievo = !attivo.rilievo; premi(B.rilievo, attivo.rilievo); M.rilievo(attivo.rilievo); }), b('gira', 'Gira', 'Ruota intorno al punto', () => M.orbita())),
    h('div.serie', {}, b('sole', 'Sole e ombre', 'Le ombre vere, a qualunque ora', () => ($('#sole').hidden ? apriSole() : chiudiSole())), b('misura', 'Misura', 'Distanza e direzione fra due punti', misura), b('vicini', 'Due cose vicine', 'Cerca dove più elementi stanno insieme', () => ($('#pannello').hidden ? apriVicini() : chiudiPannello()))));
  premi(B.mappa, true);
  M.quando('orbita', (si) => premi(B.gira, si));
  document.addEventListener('sfondo', () => { attivo.sfondo = 'satellite'; premi(B.satellite, true); premi(B.mappa, false); });
}
export function riparti() { chiudiPannello(); if (!$('#sole').hidden) chiudiSole(); if (attivo.rilievo) { attivo.rilievo = false; premi(B.rilievo, false); M.rilievo(false); } sfondo('mappa'); }
export function sfondo(q) { attivo.sfondo = q; premi(B.mappa, q === 'mappa'); premi(B.satellite, q === 'satellite'); return M.sfondo(q); }
function pannello(titolo, ...f) { const p = $('#pannello'); p.replaceChildren(h('header', {}, h('h2', {}, titolo), h('button.chiudi', { type: 'button', 'aria-label': 'Chiudi', onclick: chiudiPannello }, '×')), ...f); p.hidden = false; return p; }
export function chiudiPannello() { $('#pannello').hidden = true; M.lascia(); M.disegnaMisura([]); premi(B.misura, false); premi(B.vicini, false); }

// ------------------------------------------------ misura
async function misura() {
  if (!$('#pannello').hidden && B.misura.getAttribute('aria-pressed') === 'true') return chiudiPannello();
  const detto = h('p', {}, 'Clicca il primo punto.');
  pannello('Misura', detto); premi(B.misura, true); premi(B.vicini, false);
  const p = await M.prendi(2, (n) => { if (n) detto.textContent = 'Clicca il secondo punto.'; });
  if (!p) return chiudiPannello();
  detto.replaceChildren(h('b', {}, M.misura(p).testo)); detto.after(h('button', { type: 'button', onclick: () => { premi(B.misura, false); $('#pannello').hidden = true; misura(); } }, 'Misura ancora'));
}

// ------------------------------------------------ sole e ombre
const S = { p: null, giorno: oggi(), minuti: 720, fuso: Intl.DateTimeFormat().resolvedOptions().timeZone, meteo: null, spazio: false };
let U = {}, attesa;
export function apriSole(p, scatto, fuso) {
  const c = M.mappa.getCenter();
  S.p = p ? { lat: p.lat, lon: p.lon } : { lat: c.lat, lon: c.lng };
  if (scatto) { S.giorno = scatto.giorno; S.minuti = scatto.minuti; }
  if (fuso) S.fuso = fuso;
  S.meteo = null; premi(B.sole, true); M.fermaOrbita();
  U = {
    giorno: h('input', { type: 'date', value: S.giorno, 'aria-label': 'Giorno', oninput: (e) => { if (e.target.value) { S.giorno = e.target.value; S.meteo = null; muovi(); chiediMeteo(); if (S.spazio) M.satelliteDelGiorno(S.giorno); } } }),
    ora: h('output', {}), cursore: h('input', { type: 'range', min: '0', max: '1439', step: '1', value: String(S.minuti), 'aria-label': 'Ora del giorno', oninput: (e) => { S.minuti = +e.target.value; muovi(); } }), arco: h('div.arco'), letture: h('p.letture'), meteo: h('p.meteo'), ombra: h('div.esito'),
  };
  const spazio = h('button', { type: 'button', 'aria-pressed': 'false', title: 'La foto del satellite di quel giorno: mostra le nuvole, non le case', onclick: async () => { S.spazio = !S.spazio; premi(spazio, S.spazio); await M.satelliteDelGiorno(S.spazio ? S.giorno : null); if (S.spazio) M.vola({ ...S.p, zoom: 7, inclina: 0, giro: 0 }); } }, 'Nuvole dal satellite');
  $('#sole').replaceChildren(h('button.chiudi', { type: 'button', 'aria-label': 'Chiudi', onclick: chiudiSole }, '×'), h('div.riga', {}, U.giorno, U.ora, U.letture), h('div.riga', {}, h('button', { type: 'button', onclick: segnaOmbra }, 'Dall\'ombra all\'ora'), spazio), h('div.giornata', {}, U.arco, U.cursore), U.meteo, U.ombra);
  $('#sole').hidden = false;
  if (M.mappa.getZoom() < 14.6) M.vola({ ...S.p, zoom: 16.6, inclina: 58 });
  muovi(); chiediMeteo();
}
export function chiudiSole() { $('#sole').hidden = true; premi(B.sole, false); M.illumina(null); M.lascia(); M.disegnaMisura([]); if (S.spazio) { S.spazio = false; M.satelliteDelGiorno(null); sfondo(attivo.sfondo); } }
export function spostaSole(p) { if ($('#sole').hidden) return; S.p = { lat: p.lat, lon: p.lon }; S.meteo = null; muovi(); chiediMeteo(); }
function chiediMeteo() {
  clearTimeout(attesa);
  attesa = setTimeout(async () => { const { p, giorno: g } = S; try { const m = await luoghi.meteo(p.lat, p.lon, g); if (S.p !== p || S.giorno !== g) return; S.meteo = m; S.fuso = m.fuso || S.fuso; } catch { if (S.p === p) U.meteo.textContent = 'Nessun dato meteo per questo giorno.'; try { S.fuso = await luoghi.fuso(p.lat, p.lon); } catch { /* resta il fuso del dispositivo */ } } if (!$('#sole').hidden) muovi(); }, 400);
}
function muovi() {
  const { p, giorno, minuti, fuso } = S, t = istante(giorno, minuti, fuso), s = sole(t, p.lat, p.lon), g = giornata(giorno, p.lat, p.lon, fuso), W = 600, H = 34, alt = [];
  for (let m = 0; m <= 1440; m += 20) alt.push([m, sole(g.da + m * 60000, p.lat, p.lon).alt]);
  const su = Math.max(20, ...alt.map((a) => a[1])), Y = (a) => H - 2 - (Math.max(-10, a) + 10) / (su + 10) * (H - 6);
  U.arco.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}"/><polyline points="${alt.map(([m, a]) => `${(m / 1440 * W).toFixed(1)},${Y(a).toFixed(1)}`).join(' ')}"/></svg>`;
  U.ora.textContent = `${String(minuti / 60 | 0).padStart(2, '0')}:${String(minuti % 60).padStart(2, '0')}`;
  const l = s.vista > 0 ? 1 / Math.tan(s.vista * Math.PI / 180) : null;
  U.letture.textContent = s.vista > 0 ? `Sole alto ${numero(s.vista, 0)}° a ${verso(s.az)}; un palo di un metro fa ${l > 50 ? 'oltre 50' : numero(l, 1)} m d'ombra verso ${verso(s.az + 180)}.` : `Il sole è sotto l'orizzonte.${g.alba && g.tramonto ? ` Alba ${orario(g.alba, fuso)}, tramonto ${orario(g.tramonto, fuso)}.` : ''}`;
  const o = S.meteo?.ore.find((v) => v.ora === (minuti / 60 | 0));
  if (o) { const tot = S.meteo.ore.reduce((a, v) => a + (v.pioggia || 0), 0); U.meteo.textContent = `Meteo del ${data(giorno)} alle ${o.ora}: ${o.cielo}, ${numero(o.gradi)} °C, nuvole ${o.nuvole}%, vento ${numero(o.vento)} km/h. ${tot < 0.1 ? 'Niente pioggia in tutto il giorno.' : `${numero(tot, 1)} mm di pioggia nel giorno.`}`; }
  M.illumina(t, p);
}
async function segnaOmbra() {
  U.ombra.replaceChildren(h('p', {}, 'Clicca il piede di un palo, di una persona o di uno spigolo.'));
  const p = await M.prendi(2, (n) => { if (n) U.ombra.replaceChildren(h('p', {}, 'Ora clicca la punta della sua ombra.')); });
  if (!p) return U.ombra.replaceChildren();
  S.p = p[0]; const o = rotta({ lat: p[0].lat, lng: p[0].lon }, { lat: p[1].lat, lng: p[1].lon }), rapporto = h('input', { type: 'number', min: '0.02', max: '30', step: '0.05', placeholder: 'es. 0,8', 'aria-label': 'Altezza dell\'oggetto diviso lunghezza dell\'ombra' });
  const ore = orePerDirezione(S.giorno, S.p.lat, S.p.lon, S.fuso, o.az), esito = h('p');
  U.ombra.replaceChildren(h('p', {}, `L'ombra cade verso ${verso(o.az)} (${Math.round(o.az)}°). `, h('b', {}, ore.length ? `Il ${data(S.giorno)} era così alle ${ore.map((t) => orario(t, S.fuso)).join(' e alle ')}.` : `Il ${data(S.giorno)} non cade mai così: la data o il luogo non tornano.`)),
    h('div.riga', {}, h('label', {}, 'Altezza diviso lunghezza dell\'ombra ', rapporto), h('button', { type: 'button', onclick: () => { const r = +rapporto.value; if (!(r > 0)) return rapporto.focus(); const g = giorniPossibili(+S.giorno.slice(0, 4), S.p.lat, S.p.lon, S.fuso, o.az, r, 2.5); esito.textContent = g.length ? `Giorni possibili: ${g.map((v) => `${v.dal === v.al ? giornoMese(v.dal) : `dal ${giornoMese(v.dal)} al ${giornoMese(v.al)}`}, verso le ${orario(v.t, S.fuso)}`).join('; ')}. Tolleranza 2,5°.` : 'In nessun giorno dell\'anno l\'ombra è così, qui.'; } }, 'Non so la data: trovala')), esito);
  if (ore.length) { const [a, b] = orario(ore[0], S.fuso).split(':'); S.minuti = +a * 60 + +b; U.cursore.value = S.minuti; }
  muovi();
}

// ------------------------------------------------ due cose vicine
const ELEMENTI = [['Fontana', 'amenity=fountain'], ['Chiesa', 'amenity=place_of_worship'], ['Torre', 'man_made=tower'], ['Monumento', 'historic~monument|memorial'], ['Fermata del tram', 'railway=tram_stop'], ['Fermata del bus', 'highway=bus_stop'], ['Stazione', 'railway=station'], ['Semaforo', 'highway=traffic_signals'], ['Rotonda', 'junction=roundabout'], ['Distributore', 'amenity=fuel'], ['Supermercato', 'shop=supermarket'],
  ['Farmacia', 'amenity=pharmacy'], ['Banca', 'amenity=bank'], ['Bar', 'amenity~cafe|bar'], ['Scuola', 'amenity=school'], ['Parco giochi', 'leisure=playground'], ['Campo sportivo', 'leisure=pitch'], ['Piscina', 'leisure=swimming_pool'], ['Ponte', 'bridge=yes'], ['Fiume', 'waterway~river|canal'], ['Binari', 'railway=rail'], ['Traliccio', 'power=tower'], ['Pala eolica', 'generator:source=wind'], ['Ciminiera', 'man_made=chimney'], ['Torre dell\'acqua', 'man_made=water_tower'],
  ['Faro', 'man_made=lighthouse'], ['Porto turistico', 'leisure=marina'], ['Spiaggia', 'natural=beach'], ['Cimitero', 'landuse=cemetery'], ['Stadio', 'leisure=stadium']];
export function filtro(t) { const m = /^([\w:.-]+)\s*(=|~)\s*([^"\\\]]+)$/.exec(t.trim()); return !m ? null : m[2] === '~' ? `["${m[1]}"~"^(${m[3]})$"]` : m[3] === '*' ? `["${m[1]}"]` : `["${m[1]}"="${m[3].trim()}"]`; }
export function richiesta(tag, entro, riquadro) {
  const f = tag.map(filtro), testa = `[out:json][timeout:60][bbox:${riquadro.map((v) => v.toFixed(5)).join(',')}];\n`, n = ['b', 'c', 'd'];
  if (f.length === 1) return `${testa}nwr${f[0]};\nout center tags 400;`;
  return testa + f.slice(1).map((x, i) => `nwr${x}->.${n[i]};\n`).join('') + `nwr${f[0]}${f.slice(1).map((_, i) => `(around.${n[i]}:${entro})`).join('')}->.a;\n.a out center tags 200;\n` + f.slice(1).map((x) => `nwr${x}(around.a:${entro});\nout center tags 200;`).join('\n');
}
const scelti = []; let entro = 100;
export function apriVicini() {
  const libero = h('input', { type: 'text', placeholder: 'altro: amenity=theatre', 'aria-label': 'Altro elemento, scritto come chiave=valore' }), elenco = h('div.esito'), vai = h('button.forte', { type: 'button', onclick: () => cercaVicini(libero.value.trim(), elenco, vai) }, 'Cerca nella zona visibile');
  pannello('Due cose vicine', h('p', {}, 'Che cosa si vede nella foto? Scegline fino a quattro: trovo i punti dove stanno insieme.'), h('div.scelte', {}, ELEMENTI.map(([n, t]) => h('button', { type: 'button', 'aria-pressed': String(scelti.some((s) => s[1] === t)), onclick: (e) => { const i = scelti.findIndex((s) => s[1] === t); if (i >= 0) scelti.splice(i, 1); else if (scelti.length >= 4) return avviso('Al massimo quattro.'); else scelti.push([n, t]); premi(e.target, i < 0); } }, n))),
    h('div.riga', {}, libero, h('label', {}, 'entro ', h('select', { onchange: (e) => { entro = +e.target.value; } }, [25, 50, 100, 200, 500].map((v) => h('option', { value: String(v), selected: v === entro }, `${v} m`))))), vai, elenco);
  premi(B.vicini, true); premi(B.misura, false);
}
async function cercaVicini(extra, elenco, vai) {
  const tag = scelti.slice(); if (extra) { if (!filtro(extra)) return avviso('Scrivilo come chiave=valore, per esempio amenity=theatre.'); tag.push([extra, extra]); }
  if (!tag.length) return avviso('Scegli almeno un elemento.'); if (tag.length > 4) return avviso('Al massimo quattro.');
  const q = M.riquadroVisibile(); if ((q[2] - q[0]) * (q[3] - q[1]) > 4) return avviso('Zona troppo grande: avvicina la mappa fino a una provincia.');
  const ql = richiesta(tag.map((t) => t[1]), entro, q), turbo = fuori(`https://overpass-turbo.eu/?Q=${encodeURIComponent(ql)}`, 'Apri la ricerca in Overpass Turbo');
  vai.disabled = true; vai.textContent = 'Cerco…';
  try {
    const r = await luoghi.overpass(ql), m = /^\["(.+?)"(?:(=|~)"(.+)")?\]$/.exec(filtro(tag[0][1])), eA = (x) => (m[2] === '~' ? new RegExp(m[3]).test(x.tag[m[1]] || '') : m[2] ? x.tag[m[1]] === m[3] : m[1] in x.tag), primi = tag.length > 1 ? r.filter(eA) : r;
    M.trovati(r.map((x) => ({ ...x, primo: primi.includes(x) })));
    elenco.replaceChildren(h('p', {}, h('b', {}, primi.length ? `${primi.length === 1 ? 'Un punto' : `${primi.length} punti`}. ` : 'Nessun punto qui. '), primi.length ? '' : 'Allarga la distanza o sposta la mappa. ', turbo), h('ul.elenco', {}, primi.slice(0, 60).map((x, i) => h('li', {}, h('button.testo', { type: 'button', onclick: () => M.vola({ ...x, zoom: 18 }) }, x.nome || `${tag[0][0]} ${i + 1}`)))));
  } catch (e) { elenco.replaceChildren(h('p', {}, e.message + ' ', turbo)); }
  vai.disabled = false; vai.textContent = 'Cerca nella zona visibile';
}
