// Attrezzi comuni: elementi, avvisi, il vaglio dei 13 siti.
import { AIUTI, nomeFonte, SITI } from './motore/fonti.js';
export const $ = (s, d = document) => d.querySelector(s);
export function h(nome, attr = {}, ...figli) {
  const [tag, ...cl] = nome.split('.');
  const e = document.createElement(tag || 'div');
  if (cl.length) e.className = cl.join(' ');
  for (const [k, v] of Object.entries(attr || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style' || k === 'dataset') Object.assign(e[k], v);
    else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...figli.flat(9).filter((f) => f != null && f !== false).map((f) => (f instanceof Node ? f : String(f))));
  return e;
}
export const fuori = (url, ...f) => h('a', { href: url, target: '_blank', rel: 'noopener' }, ...f);
const MESI = 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ');
export const data = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d); return m ? `${+m[3]} ${MESI[m[2] - 1]} ${m[1]}` : d; };
export const giornoMese = (d) => { const [, m, g] = d.split('-'); return `${+g} ${MESI[m - 1]}`; };
export const numero = (n, c = 0) => n.toLocaleString('it-IT', { maximumFractionDigits: c, minimumFractionDigits: 0 });

let spegni;
export function avviso(t) {
  const a = $('#avviso');
  a.textContent = t; a.classList.add('su');
  clearTimeout(spegni); spegni = setTimeout(() => a.classList.remove('su'), Math.max(3500, t.length * 65));
}
// I browser lasciano aprire una pagina per clic: se le altre vengono bloccate lo si dice.
export function apri(elenco) {
  const url = [elenco].flat().filter((u) => /^https:\/\//.test(u)), aperte = url.filter((u) => { const w = window.open(u, '_blank'); if (w) w.opener = null; return w; }).length;
  if (aperte < url.length) avviso(aperte ? `Il browser ne ha aperta ${aperte === 1 ? 'una' : aperte} su ${url.length}. Consenti i popup per questo sito, oppure tocca i nomi uno per uno.` : 'Il browser ha bloccato la nuova pagina: consenti i popup per questo sito.');
  return aperte;
}
export const nome = nomeFonte;
export const tocco = matchMedia('(pointer:coarse)').matches;

// ------------------------------------------------ il vaglio
const FA = { lens: 'foto uguali', yandex: 'foto uguali', geohints: 'indizi stradali', suncalc: 'sole e ombre', wayback: 'copie passate', overpass: 'cerca in mappa', shodan: 'porte aperte', censys: 'servizi accesi', urlscan: 'scansioni', publicwww: 'codice nei siti', whoxy: 'storico domini', opencorporates: 'imprese', opensanctions: 'sanzioni' };
const DICE = { ok: 'trovato', vuoto: 'niente', errore: 'non riuscito', link: 'da aprire', prepara: 'da scaricare', salta: 'non serve', corso: 'cerco' };
const PAGINA = { foto: '#foto', luogo: '#luogo', indizi: '#indizi' };
export const vaglio = { clic: null, buchi: {} };
export function montaVaglio() {
  $('#maglia').replaceChildren(...Object.entries(SITI).map(([id, s]) => {
    const segno = h('span', {}, FA[id]);
    const b = h('button.buco', { type: 'button', dataset: { s: '' }, title: s.nome, onclick: () => {
      if (vaglio.clic?.(id)) return;
      if (PAGINA[s.ambito]) location.hash = PAGINA[s.ambito];
      else apri(s.sito);
    } }, h('i', { 'aria-hidden': 'true' }), h('b', {}, s.nome), segno);
    vaglio.buchi[id] = { b, segno };
    return b;
  }));
}
const aiutiS = {};
export function azzeraVaglio(modo) {
  for (const [id, { b, segno }] of Object.entries(vaglio.buchi)) {
    const s = !modo || modo === SITI[id].ambito ? '' : 'altro';
    b.dataset.s = s; b.title = SITI[id].nome; segno.textContent = FA[id];
  }
  const m = $('#maglia'), primo = modo && m.scrollWidth > m.clientWidth && m.querySelector('.buco:not([data-s=altro])');  // sul telefono il vaglio scorre
  m.scrollLeft = primo ? primo.offsetLeft - m.offsetLeft - 8 : 0;
  for (const k in aiutiS) delete aiutiS[k];
  $('#aiuti').replaceChildren();
}
export function segna(id, s, nota = '', dice = '') {
  const x = vaglio.buchi[id];
  if (x) {
    const prima = x.b.dataset.s;
    x.b.dataset.s = s; x.segno.textContent = dice || (DICE[s] ?? FA[id]); x.b.title = [nome(id), nota].filter(Boolean).join(': ');
    if (s === 'ok' && prima !== 'ok') { x.b.classList.add('cade'); setTimeout(() => x.b.classList.remove('cade'), 700); }
  } else if (AIUTI[id]) {
    aiutiS[id] = [s, nota];
    $('#aiuti').replaceChildren(h('span', {}, 'In più:'), ...Object.entries(aiutiS).map(([k, [st, n]]) => h('span.' + st, { title: n }, `${nome(k)} ${DICE[st]}`)));
  }
}
