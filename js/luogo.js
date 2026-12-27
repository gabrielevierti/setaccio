import { $, apri, avviso, azzeraVaglio, data, fuori, giornoMese, h, numero, segna, vaglio } from './base.js';
import { giornata, giorniPossibili, istante, orario, orePerAltezza, orePerDirezione, rotta, sole, sposta, verso } from './sole.js';
import { apriRapporto } from './foto.js';
import { adesso, salva as archivia } from './motore/archivio.js';
import * as servizi from './motore/luoghi.js';
import { riconosci } from './motore/riconosci.js';

const oggi = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const S = { punto: null, fuso: Intl.DateTimeFormat().resolvedOptions().timeZone, giorno: oggi(), minuti: 720, indirizzo: '', meteo: null, ombra: null, elementi: [], entro: 100, trovati: null, fonte: '' };
let mappa, perno, strati, attesa, clic = null, U = {};

const ELEMENTI = [['Fontana', 'amenity=fountain'], ['Chiesa', 'amenity=place_of_worship'], ['Torre', 'man_made=tower'], ['Monumento', 'historic~monument|memorial'], ['Fermata del tram', 'railway=tram_stop'],
  ['Fermata del bus', 'highway=bus_stop'], ['Stazione', 'railway=station'], ['Semaforo', 'highway=traffic_signals'], ['Rotonda', 'junction=roundabout'], ['Distributore', 'amenity=fuel'], ['Supermercato', 'shop=supermarket'],
  ['Farmacia', 'amenity=pharmacy'], ['Banca', 'amenity=bank'], ['Bar', 'amenity~cafe|bar'], ['Scuola', 'amenity=school'], ['Parco giochi', 'leisure=playground'], ['Campo sportivo', 'leisure=pitch'], ['Piscina', 'leisure=swimming_pool'],
  ['Ponte', 'bridge=yes'], ['Fiume', 'waterway~river|canal'], ['Binari', 'railway=rail'], ['Traliccio', 'power=tower'], ['Pala eolica', 'generator:source=wind'], ['Ciminiera', 'man_made=chimney'], ['Torre dell\'acqua', 'man_made=water_tower'],
  ['Faro', 'man_made=lighthouse'], ['Porto turistico', 'leisure=marina'], ['Spiaggia', 'natural=beach'], ['Cimitero', 'landuse=cemetery'], ['Stadio', 'leisure=stadium']];

function filtro(t) {
  const m = /^([\w:.-]+)\s*(=|~)\s*([^"\\\]]+)$/.exec(t.trim());
  if (!m) return null;
  return m[2] === '~' ? `["${m[1]}"~"^(${m[3]})$"]` : m[3] === '*' ? `["${m[1]}"]` : `["${m[1]}"="${m[3].trim()}"]`;
}
export function richiesta(tag, entro, riquadro) {
  const f = tag.map(filtro), n = f.length, testa = `[out:json][timeout:60][bbox:${riquadro.map((v) => v.toFixed(5)).join(',')}];\n`;
  if (n === 1) return `${testa}nwr${f[0]};\nout center tags 400;`;
  const nomi = ['b', 'c', 'd'];
  return testa + f.slice(1).map((x, i) => `nwr${x}->.${nomi[i]};\n`).join('')
    + `nwr${f[0]}${f.slice(1).map((_, i) => `(around.${nomi[i]}:${entro})`).join('')}->.a;\n.a out center tags 200;\n`
    + f.slice(1).map((x) => `nwr${x}(around.a:${entro});\nout center tags 200;`).join('\n');
}

export function mostra(arg) {
  azzeraVaglio('luogo');
  vaglio.clic = (id) => {
    if (id === 'suncalc') { U.sole.scrollIntoView({ block: 'center' }); return true; }
    if (id === 'overpass') { U.intorno.scrollIntoView({ block: 'center' }); return true; }
    return false;
  };
  if (!mappa) monta();
  mappa.invalidateSize();
  if (S.punto) segna('suncalc', 'ok', '', 'calcolato qui');
  if (S.trovati) segna('overpass', S.trovati.length ? 'ok' : 'vuoto');
  if (arg) {
    const [la, lo, quando] = arg.split(',');
    if (quando) { const [g, o] = quando.split('T'); S.giorno = g; S.minuti = +o.slice(0, 2) * 60 + +o.slice(3, 5); U.giorno.value = g; U.ora.value = S.minuti; }
    if (Number.isFinite(+la) && Number.isFinite(+lo)) { mappa.setView([+la, +lo], 17); punta({ lat: +la, lng: +lo }); }
  }
}

function monta() {
  U = {
    cerca: h('input', { type: 'text', placeholder: 'Città, via o coordinate', 'aria-label': 'Cerca un luogo' }), esiti: h('ul.trovati', { hidden: true }), punto: h('p', {}, 'Clicca sulla mappa per scegliere un punto.'),
    giorno: h('input', { type: 'date', value: S.giorno, oninput: (e) => { if (e.target.value) { S.giorno = e.target.value; S.meteo = null; aggiorna(); prendiMeteo(); } } }),
    ora: h('input', { type: 'range', min: '0', max: '1439', step: '1', value: String(S.minuti), 'aria-label': 'Ora del giorno', oninput: (e) => { S.minuti = +e.target.value; aggiorna(); } }),
    oraT: h('input', { type: 'text', inputmode: 'numeric', 'aria-label': 'Ora', onchange: (e) => { const m = /^(\d{1,2})[:.]?(\d\d)$/.exec(e.target.value.trim()); if (m && +m[1] < 24 && +m[2] < 60) { S.minuti = +m[1] * 60 + +m[2]; U.ora.value = S.minuti; } aggiorna(); } }),
    arco: h('div'), letture: h('div.letture'), eventi: h('p', {}, h('small')), rapporto: h('input', { type: 'number', min: '0.02', max: '30', step: '0.05', placeholder: 'es. 0,8', oninput: () => S.ombra && ombra() }),
    ombraB: h('button', { type: 'button', onclick: segnaOmbra }, 'Segna un\'ombra sulla mappa'), ombraE: h('div'), meteo: h('p', {}, h('small', {}, 'Scegli un punto per vedere il meteo di quel giorno.')),
    elementi: h('div.scelte'), libero: h('input', { type: 'text', placeholder: 'altro, es. amenity=theatre', 'aria-label': 'Altro elemento, chiave=valore' }), entro: h('select', { onchange: (e) => { S.entro = +e.target.value; } }, [25, 50, 100, 200, 500].map((v) => h('option', { value: String(v), selected: v === S.entro }, `${v} m`))),
    cercaE: h('button.forte', { type: 'button', onclick: cercaElementi }, 'Cerca nella zona visibile'), elencoE: h('div'), apri: h('div.scelte'),
  };
  U.sole = h('section', {}, h('h2', {}, 'Sole e ombre'), h('div.coppia', {}, h('label', {}, 'Giorno', U.giorno), h('label', {}, 'Ora del posto', U.oraT)), h('div.arco', {}, U.arco, U.ora), U.letture, U.eventi,
    h('h3', { style: { marginTop: '14px' } }, 'Dall\'ombra all\'ora'), h('p', {}, h('small', {}, 'Clicca il piede di un palo o di una persona, poi la punta della sua ombra.')),
    h('div.riga', {}, U.ombraB), h('label.uno', {}, 'Altezza dell\'oggetto diviso lunghezza dell\'ombra, se la vedi nella foto', U.rapporto), U.ombraE);
  U.intorno = h('section', {}, h('h2', {}, 'Che cosa si vede nella foto?'), h('p', {}, h('small', {}, 'Scegline fino a quattro: trovo i punti dove stanno vicini.')), U.elementi,
    h('div.coppia', {}, h('label', {}, 'Altro', U.libero), h('label', {}, 'Vicini entro', U.entro)), h('div.riga', {}, U.cercaE), U.elencoE);
  $('#p-luogo').replaceChildren(h('div.carta', {}, h('div', {}, h('div', { id: 'mappa' })), h('div.pannello', {},
    h('section', {}, h('form.campo', { style: { marginBottom: '9px' }, onsubmit: (e) => { e.preventDefault(); cercaLuogo(U.cerca.value); } }, U.cerca, h('button.forte', { style: { padding: '0 16px', fontSize: '15px' } }, 'Vai')), U.esiti, U.punto, U.apri),
    U.sole, h('section', {}, h('h2', {}, 'Meteo di quel giorno'), U.meteo), U.intorno, h('section', {}, h('button', { type: 'button', onclick: salva }, 'Rapporto su questo punto')))));
  U.elementi.replaceChildren(...ELEMENTI.map(([n, t]) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: (e) => {
    const i = S.elementi.findIndex((x) => x[1] === t);
    if (i >= 0) S.elementi.splice(i, 1); else if (S.elementi.length >= 4) return avviso('Al massimo quattro elementi.'); else S.elementi.push([n, t]);
    e.target.setAttribute('aria-pressed', String(i < 0));
  } }, n)));
  mappa = L.map('mappa', { zoomControl: true }).setView([45.4641, 9.1919], 13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mappa);
  strati = { sole: L.layerGroup().addTo(mappa), ombra: L.layerGroup().addTo(mappa), trovati: L.layerGroup().addTo(mappa) };
  mappa.on('click', (e) => (clic ? clic(e.latlng) : punta(e.latlng)));
  mappa.on('zoomend', disegna);
  window.addEventListener('cercaluogo', (e) => { U.cerca.value = e.detail; cercaLuogo(e.detail); });
  aggiorna();
}

async function cercaLuogo(t) {
  if (!t.trim()) return;
  try {
    const c = riconosci(t);
    if (c.tipo === 'luogo') { mappa.setView([c.lat, c.lon], 17); U.esiti.hidden = true; return punta({ lat: c.lat, lng: c.lon }); }
    const r = await servizi.cercaLuogo(t);
    if (!r.length) { U.esiti.hidden = true; return avviso(`Non trovo «${t}» sulla mappa. Prova con città e paese.`); }
    const vai = (x) => { const [s, n, w, e] = x.riquadro; mappa.fitBounds([[s, w], [n, e]], { maxZoom: 18 }); punta({ lat: x.lat, lng: x.lon }); U.esiti.hidden = true; };
    vai(r[0]);
    if (r.length > 1) { U.esiti.hidden = false; U.esiti.replaceChildren(...r.map((x) => h('li', {}, h('button.testo', { type: 'button', onclick: () => vai(x) }, x.nome)))); }
  } catch (e) { avviso(e.message); }
}

function punta(p) {
  S.punto = p; S.indirizzo = ''; S.meteo = null; S.ombra = null; U.ombraE.replaceChildren(); strati.ombra.clearLayers();
  perno ? perno.setLatLng(p) : (perno = L.marker(p, { icon: L.divIcon({ className: '', html: '<div class="perno"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }), draggable: true, title: 'Il punto scelto' }).addTo(mappa).on('dragend', () => punta(perno.getLatLng())));
  const c = `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`;
  U.punto.replaceChildren(h('b', {}, c), h('br'), 'Cerco l\'indirizzo…');
  segna('suncalc', 'ok', '', 'calcolato qui');
  aggiorna();
  clearTimeout(attesa);
  attesa = setTimeout(async () => {
    servizi.indirizzo(p.lat, p.lng).then((a) => { if (S.punto === p) { S.indirizzo = a.nome; U.punto.replaceChildren(h('b', {}, c), h('br'), a.nome); } }, (e) => { if (S.punto === p) U.punto.replaceChildren(h('b', {}, c), h('br'), e.message); });
    prendiMeteo();
  }, 350);
}
async function prendiMeteo() {
  const p = S.punto, g = S.giorno;
  if (!p) return;
  U.meteo.replaceChildren(h('small', {}, 'Leggo il meteo…'));
  try {
    const m = await servizi.meteo(p.lat, p.lng, g);
    if (S.punto !== p || S.giorno !== g) return;
    S.meteo = m; S.fuso = m.fuso || S.fuso;
  } catch (e) {
    if (S.punto !== p || S.giorno !== g) return;
    U.meteo.replaceChildren(h('small', {}, e.message));
    try { S.fuso = await servizi.fuso(p.lat, p.lng); } catch { /* resta il fuso del Mac */ }
  }
  aggiorna();
}

function aggiorna() {
  U.oraT.value = `${String(S.minuti / 60 | 0).padStart(2, '0')}:${String(S.minuti % 60).padStart(2, '0')}`;
  const p = S.punto || mappa.getCenter(), t = istante(S.giorno, S.minuti, S.fuso), s = sole(t, p.lat, p.lng), g = giornata(S.giorno, p.lat, p.lng, S.fuso);
  // arco del sole: altezza lungo la giornata
  const W = 360, H = 76, alt = [];
  for (let m = 0; m <= 1440; m += 15) alt.push([m, sole(g.da + m * 60000, p.lat, p.lng).alt]);
  const su = Math.max(20, ...alt.map((a) => a[1])), giu = -12, X = (m) => 8 + m / 1440 * (W - 16), Y = (a) => H - 4 - (Math.max(giu, a) - giu) / (su - giu) * (H - 12);
  const linea = alt.map(([m, a]) => `${X(m).toFixed(1)},${Y(a).toFixed(1)}`).join(' ');
  U.arco.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><line x1="8" x2="${W - 8}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--filo)" vector-effect="non-scaling-stroke"/><polyline points="${linea}" fill="none" stroke="var(--grigio)" stroke-width="2" vector-effect="non-scaling-stroke"/><line x1="${X(S.minuti)}" x2="${X(S.minuti)}" y1="0" y2="${H}" stroke="var(--ottone)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  const lungo = s.vista > 0 ? 1 / Math.tan(s.vista * Math.PI / 180) : null;
  U.letture.replaceChildren(h('div', {}, h('b', {}, s.vista > 0 ? numero(s.vista, 1) + '°' : 'Notte'), h('small', {}, 'altezza del sole')), h('div', {}, h('b', {}, `${Math.round(s.az)}°`), h('small', {}, `sole a ${verso(s.az)}`)),
    h('div', {}, h('b', {}, lungo == null ? 'Nessuna' : lungo > 50 ? 'oltre 50 m' : numero(lungo, 2) + ' m'), h('small', {}, 'ombra di un metro')));
  U.eventi.firstChild.textContent = g.alba && g.tramonto ? `Alba ${orario(g.alba, S.fuso)}, culmine ${orario(g.culmine, S.fuso)}, tramonto ${orario(g.tramonto, S.fuso)}. Fuso ${S.fuso}.` : `${g.massima > 0 ? 'Il sole non tramonta' : 'Il sole non sorge'} in questo giorno. Fuso ${S.fuso}.`;
  if (S.meteo) {
    const o = S.meteo.ore.find((x) => x.ora === (S.minuti / 60 | 0)), tot = S.meteo.ore.reduce((a, x) => a + (x.pioggia || 0), 0), neve = Math.max(...S.meteo.ore.map((x) => x.neve || 0));
    U.meteo.replaceChildren(o ? h('span', {}, h('b', {}, `${o.cielo[0].toUpperCase()}${o.cielo.slice(1)}, ${numero(o.gradi)} °C`), ` alle ${o.ora}: nuvole ${o.nuvole}%, vento ${numero(o.vento)} km/h.`) : '', h('br'),
      h('small', {}, `In tutto il giorno ${tot < 0.1 ? 'nessuna pioggia' : numero(tot, 1) + ' mm di pioggia'}${neve > 0.005 ? `, neve a terra ${numero(neve * 100)} cm` : ''}. Valori stimati su una zona di qualche chilometro.`));
  }
  const la = p.lat.toFixed(6), lo = p.lng.toFixed(6), z = mappa.getZoom();
  U.apri.replaceChildren(...[['Street View', `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${la},${lo}`], ['Satellite', `https://www.google.com/maps/@?api=1&map_action=map&center=${la},${lo}&zoom=19&basemap=satellite`],
    ['Mapillary', `https://www.mapillary.com/app/?lat=${la}&lng=${lo}&z=17`], ['SunCalc', `https://www.suncalc.org/#/${la},${lo},${Math.max(z, 15)}/${S.giorno.replaceAll('-', '.')}/${U.oraT.value}/1/3`],
    ['Yandex Mappe', `https://yandex.com/maps/?ll=${lo}%2C${la}&z=17`]].map(([n, u]) => h('a.bottone', { href: u, target: '_blank', rel: 'noopener' }, n)));
  disegna();
}
function disegna() {
  strati.sole.clearLayers();
  if (!S.punto) return;
  const p = S.punto, s = sole(istante(S.giorno, S.minuti, S.fuso), p.lat, p.lng);
  if (s.vista <= 0) return;
  const px = 40075016 * Math.cos(p.lat * Math.PI / 180) / 2 ** (mappa.getZoom() + 8);  // metri per pixel
  L.polyline([p, sposta(p, s.az, px * 130)], { color: '#d3a02a', weight: 4, interactive: false }).addTo(strati.sole);
  L.circleMarker(sposta(p, s.az, px * 130), { radius: 8, color: '#775710', weight: 2, fillColor: '#f2c744', fillOpacity: 1, interactive: false }).addTo(strati.sole);
  L.polyline([p, sposta(p, s.az + 180, px * Math.min(170, 45 / Math.tan(s.vista * Math.PI / 180)))], { color: '#14272d', weight: 6, opacity: .65, interactive: false }).addTo(strati.sole);
}

function segnaOmbra() {
  let piede = null;
  U.ombraB.textContent = 'Clicca il piede dell\'oggetto'; mappa.getContainer().style.cursor = 'crosshair';
  strati.ombra.clearLayers();
  clic = (p) => {
    if (!piede) { piede = p; L.circleMarker(p, { radius: 5, color: '#a32638', fillOpacity: 1 }).addTo(strati.ombra); U.ombraB.textContent = 'Ora la punta dell\'ombra'; return; }
    clic = null; mappa.getContainer().style.cursor = '';
    U.ombraB.textContent = 'Segna un\'altra ombra';
    punta(piede);
    L.polyline([piede, p], { color: '#a32638', weight: 4, dashArray: '7 5' }).addTo(strati.ombra);
    S.ombra = rotta(piede, p);
    ombra();
  };
}
function ombra() {
  const p = S.punto, o = S.ombra, r = +U.rapporto.value || 0, f = S.fuso;
  const ore = orePerDirezione(S.giorno, p.lat, p.lng, f, o.az), testo = [];
  testo.push(h('p', {}, `L'ombra cade verso ${verso(o.az)} (${Math.round(o.az)}°)${o.metri < 200 ? `, lunga circa ${numero(o.metri, 1)} m` : ''}.`));
  testo.push(h('p', {}, ore.length ? h('b', {}, `Il ${data(S.giorno)} era così alle ${ore.map((t) => orario(t, f)).join(' e alle ')}.`) : `Il ${data(S.giorno)} l'ombra non cade mai in questa direzione: la data o il luogo non tornano.`));
  S.ombra.testo = ore.length ? ore.map((t) => orario(t, f)).join(' o ') : 'mai in questo giorno';
  if (r > 0 && ore.length) {
    const alt = Math.atan(r) * 180 / Math.PI, sc = Math.abs(sole(ore[0], p.lat, p.lng).vista - alt), oa = orePerAltezza(S.giorno, p.lat, p.lng, f, r);
    testo.push(h('p', {}, sc < 4 ? `Anche la lunghezza torna, con uno scarto di ${numero(sc, 1)}°.` : `La lunghezza invece non torna: ${oa.length ? `con quella proporzione sarebbero le ${oa.map((t) => orario(t, f)).join(' o le ')}` : 'quel giorno il sole non arriva a quell\'altezza'}. Forse la data è un'altra.`));
  }
  const giorni = h('button.testo', { type: 'button', onclick: () => {
    if (!(r > 0)) { U.rapporto.focus(); return avviso('Per trovare la data serve anche il rapporto fra altezza e ombra.'); }
    const g = giorniPossibili(+S.giorno.slice(0, 4), p.lat, p.lng, f, o.az, r, 2.5);
    giorni.replaceWith(h('p', {}, g.length ? ['Giorni possibili: ', h('b', {}, g.map((x) => `${x.dal === x.al ? giornoMese(x.dal) : `dal ${giornoMese(x.dal)} al ${giornoMese(x.al)}`}, verso le ${orario(x.t, f)}`).join('; ')), '. Il conto accetta un errore di 2,5°.']
      : 'Nessun giorno dell\'anno dà un\'ombra così qui: controlla il punto o la proporzione.'));
  } }, 'Non so la data: quali giorni sono possibili?');
  testo.push(giorni);
  U.ombraE.replaceChildren(h('div.dico' + (ore.length ? '' : '.male'), {}, testo));
  if (ore.length) { const m = orario(ore[0], f).split(':'); S.minuti = +m[0] * 60 + +m[1]; U.ora.value = S.minuti; aggiorna(); }
}

async function cercaElementi() {
  const tag = S.elementi.slice(), extra = U.libero.value.trim();
  if (extra) { if (!filtro(extra)) return avviso('Scrivi l\'elemento come chiave=valore, per esempio amenity=theatre.'); tag.push([extra, extra]); }
  if (!tag.length) return avviso('Scegli almeno un elemento.');
  if (tag.length > 4) return avviso('Al massimo quattro elementi.');
  const b = mappa.getBounds(), riq = [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()];
  if ((riq[2] - riq[0]) * (riq[3] - riq[1]) > 4) return avviso('Zona troppo grande: ingrandisci la mappa fino a una provincia.');
  const ql = richiesta(tag.map((t) => t[1]), S.entro, riq), c = b.getCenter();
  segna('overpass', 'corso'); U.cercaE.disabled = true; U.cercaE.textContent = 'Cerco…';
  const link = `https://overpass-turbo.eu/?Q=${encodeURIComponent(ql)}&C=${c.lat.toFixed(5)};${c.lng.toFixed(5)};${mappa.getZoom()}`;
  const turbo = fuori(link, 'Apri in Overpass Turbo');
  try {
    const r = await servizi.overpass(ql);
    const primo = filtro(tag[0][1]), eA = (x) => { const m = /^\["(.+?)"(?:(=|~)"(.+)")?\]$/.exec(primo); return m[2] === '~' ? new RegExp(m[3]).test(x.tag[m[1]] || '') : m[2] ? x.tag[m[1]] === m[3] : m[1] in x.tag; };
    strati.trovati.clearLayers();
    const principali = tag.length > 1 ? r.filter(eA) : r;
    for (const x of r) {
      const a = principali.includes(x);
      L.circleMarker([x.lat, x.lon], { radius: a ? 8 : 5, color: '#fff', weight: 2, fillColor: a ? '#1a7061' : '#b5892b', fillOpacity: 1 }).bindPopup(h('div', {}, h('b', {}, x.nome || tag[0][0]), h('br'), fuori(`https://www.openstreetmap.org/${x.tipo}/${x.id}`, 'Scheda su OpenStreetMap'))).addTo(strati.trovati);
    }
    S.trovati = principali; S.fonte = `${tag.map((t) => t[0]).join(' + ')}${tag.length > 1 ? ` entro ${S.entro} m` : ''}`;
    segna('overpass', principali.length ? 'ok' : 'vuoto');
    U.elencoE.replaceChildren(h('p', {}, h('b', {}, principali.length ? `${principali.length === 1 ? 'Un punto trovato' : principali.length + ' punti trovati'}. ` : 'Nessun punto qui. '), principali.length ? '' : 'Allarga la distanza o sposta la mappa: OpenStreetMap può non avere tutto. ', turbo),
      principali.length ? h('ul.trovati', {}, principali.slice(0, 60).map((x, i) => h('li', {}, h('button.testo', { type: 'button', onclick: () => { mappa.setView([x.lat, x.lon], 18); punta({ lat: x.lat, lng: x.lon }); } }, x.nome || `${tag[0][0]} ${i + 1}`)))) : '');
  } catch (e) { segna('overpass', 'errore', e.message); U.elencoE.replaceChildren(h('p', {}, e.message + ' ', turbo)); }
  U.cercaE.disabled = false; U.cercaE.textContent = 'Cerca nella zona visibile';
}

async function salva() {
  if (!S.punto) return avviso('Scegli prima un punto sulla mappa.');
  const p = S.punto, s = sole(istante(S.giorno, S.minuti, S.fuso), p.lat, p.lng), g = giornata(S.giorno, p.lat, p.lng, S.fuso), o = S.meteo?.ore.find((x) => x.ora === (S.minuti / 60 | 0));
  const f = (chiave, valore, nota = '', fonti = []) => ({ gruppo: 'luogo', chiave, valore, nota, fonti });
  const fatti = [f('Coordinate', `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`), S.indirizzo && f('Indirizzo', S.indirizzo, '', ['mappa']), f('Momento esaminato', `${data(S.giorno)}, ${U.oraT.value}`, `fuso ${S.fuso}`),
    f('Sole', s.vista > 0 ? `alto ${numero(s.vista, 1)}°, direzione ${numero(s.az, 1)}°` : 'sotto l\'orizzonte', s.vista > 0 ? `ombre verso ${verso(s.az + 180)}` : '', ['calcolo']),
    g.alba && g.tramonto && f('Alba e tramonto', `${orario(g.alba, S.fuso)} e ${orario(g.tramonto, S.fuso)}`, '', ['calcolo']), o && f('Meteo', `${o.cielo}, ${numero(o.gradi)} °C`, `nuvole ${o.nuvole}%, pioggia ${numero(o.pioggia, 1)} mm`, ['meteo']),
    S.ombra && f('Ombra misurata', `verso ${verso(S.ombra.az)} (${numero(S.ombra.az, 1)}°)`, `ora compatibile: ${S.ombra.testo}`, ['calcolo']),
    S.trovati && f('Elementi cercati', S.fonte, S.trovati.length === 1 ? 'un punto trovato' : `${S.trovati.length} punti trovati`, ['overpass'])].filter(Boolean);
  const vai = apriRapporto();
  try {
    vai(await archivia({ tipo: 'luogo', inizio: adesso(), fine: adesso(), breve: '', blocchi: [], fonti: {}, note: [], valore: S.indirizzo ? S.indirizzo.split(',').slice(0, 3).join(',') : `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`,
      fatti: fatti.map((x) => ({ ...x, fonti: x.fonti.map((id) => ({ id })) })) }));
  } catch (e) { vai(); avviso(e.message); }
}
