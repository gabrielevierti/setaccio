// La linea del tempo del caso: tutte le date trovate, da tutti i reperti.
import { $, data, h } from './base.js';
import * as K from './caso.js';
let firma = '';
const giorni = (g) => Date.parse(g.length === 4 ? `${g}-07-01` : g) / 86400000;
export function disegna() {
  const v = K.caso.reperti.flatMap((r) => r.x.tempi.map((t) => ({ ...t, r }))).filter((t) => Number.isFinite(giorni(t.giorno))).sort((a, b) => giorni(a.giorno) - giorni(b.giorno)), f = JSON.stringify(v.map((t) => [t.giorno, t.che, t.r.id])), p = $('#tempo');
  if (f === firma) return;
  firma = f; p.hidden = v.length < 2; document.body.classList.toggle('con-tempo', v.length >= 2);
  if (v.length < 2) return p.replaceChildren();
  // Fra due date lontanissime lo spazio si comprime: contano l'ordine e i gruppi, non i vuoti.
  const g = v.map((t) => giorni(t.giorno)), pos = [0]; for (let i = 1; i < g.length; i++) pos.push(pos[i - 1] + Math.min(1, Math.sqrt((g[i] - g[i - 1]) / 365)) + (g[i] === g[i - 1] ? 0 : 0.06));
  const tot = pos.at(-1) || 1, segni = [], anni = []; let ultimo = -10;
  v.forEach((t, i) => {
    const x = 2 + pos[i] / tot * 96, su = v.slice(0, i).filter((q, j) => Math.abs(pos[j] - pos[i]) / tot < 0.012).length;
    segni.push(h('button.segno.' + t.r.tipo, { type: 'button', style: { left: x + '%', bottom: `${22 + (su % 4) * 9}px` }, title: `${data(t.giorno)}: ${t.che} (${t.r.titolo})`, 'aria-label': `${data(t.giorno)}: ${t.che}, da ${t.r.titolo}`, onclick: () => document.dispatchEvent(new CustomEvent('scegli', { detail: t.r })), onpointerenter: () => { detto.textContent = `${data(t.giorno)}: ${t.che} (${t.r.titolo})`; } }));
    const a = t.giorno.slice(0, 4); if (x - ultimo > 5.5 && anni.at(-1)?.textContent !== a) { anni.push(h('span', { style: { left: x + '%' } }, a)); ultimo = x; }
  });
  const detto = h('p', { role: 'status' }, `${v.length} date, dal ${data(v[0].giorno)} al ${data(v.at(-1).giorno)}`);
  p.replaceChildren(detto, h('div.asse', {}, segni, anni));
}
