// Attrezzi comuni: elementi, avvisi, finestre.
import { nomeFonte } from './motore/fonti.js';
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

// Una sezione si ridisegna solo se è cambiata: niente salti mentre arrivano i dati.
export function aggiorna(dove, sezioni) {
  const vecchie = new Map([...dove.children].map((e) => [e.dataset.id, e]));
  let prima = null;
  for (const s of sezioni) {
    if (!s) continue;
    const firma = typeof s.firma === 'string' ? s.firma : JSON.stringify(s.firma);
    let e = vecchie.get(s.id);
    if (!e || e.dataset.firma !== firma) { const n = s.crea(); n.dataset.id = s.id; n.dataset.firma = firma; if (e) { for (const d of e.querySelectorAll('details[open]')) { const g = n.querySelector(`details[data-k="${d.dataset.k}"]`); if (g) g.open = true; } e.replaceWith(n); } e = n; }
    vecchie.delete(s.id);
    const posto = prima ? prima.nextSibling : dove.firstChild;
    if (posto !== e) dove.insertBefore(e, posto);
    prima = e;
  }
  for (const e of vecchie.values()) e.remove();
}
export function finestra(...f) {
  const d = $('#finestra');
  d.replaceChildren(h('button.chiudi', { type: 'button', 'aria-label': 'Chiudi', onclick: () => d.close() }, '×'), ...f.flat(9).filter((v) => v != null && v !== false && v !== ''));
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  return d;
}
export const STATO = { ok: 'trovato', vuoto: 'niente', errore: 'non riuscito', link: 'da aprire', prepara: 'da preparare', salta: 'non serve', corso: 'in corso' };
