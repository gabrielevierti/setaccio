// Nomi dell'elenco consolidato di OpenSanctions (CC BY-NC 4.0), scaricati dal loro sito e cercati qui dentro.
import { metti, prendi } from './deposito.js';
import { parole, piega, somiglianza } from './nomi.js';
import { ErroreRete } from './rete.js';

const INDICE = 'https://data.opensanctions.org/datasets/latest/sanctions/index.json';
let elenco = null;  // { versione, nomi: [...], piatto: 'nomi piegati uno per riga', inizi: Uint32Array }

export async function stato() {
  try { const s = await prendi('cassetto', 'sanzioni-stato'); return s ? { pronto: true, ...s } : { pronto: false }; } catch { return { pronto: false }; }
}
export async function scarica(avanti = () => {}) {
  let testo, versione;
  try {
    const d = await (await fetch(INDICE)).json(), f = d.resources?.find((r) => r.name === 'names.txt');
    if (!f) throw new ErroreRete('OpenSanctions ha cambiato formato: l\'elenco non è più dove lo cercavo.');
    versione = (d.last_export || d.updated_at || '').slice(0, 10);
    const r = await fetch(f.url);
    if (!r.ok) throw new ErroreRete('OpenSanctions non risponde: riprova più tardi.');
    const pezzi = [], l = r.body.getReader(), dec = new TextDecoder();
    for (let n = 0; ;) { const { done, value } = await l.read(); if (done) break; n += value.length; pezzi.push(dec.decode(value, { stream: true })); avanti(n, f.size); }
    testo = pezzi.join('') + dec.decode();
  } catch (e) { throw e instanceof ErroreRete ? e : new ErroreRete('Scaricamento non riuscito: controlla la connessione.'); }
  return installa(testo, versione);
}
export async function installa(testo, versione) {
  const voci = testo.split('\n').filter((x) => x.trim()).length;
  if (!voci) throw new ErroreRete('L\'elenco scaricato è vuoto.');
  await metti('cassetto', testo, 'sanzioni-nomi');
  await metti('cassetto', { versione, voci, quando: Date.now() }, 'sanzioni-stato');
  elenco = null;
  return { pronto: true, versione, voci };
}
export function prepara(testo, versione) {
  const nomi = testo.split('\n').map((x) => x.trim()).filter(Boolean), righe = nomi.map((n) => piega(n)), inizi = new Uint32Array(righe.length);
  for (let i = 0, p = 0; i < righe.length; i++) { inizi[i] = p; p += righe[i].length + 1; }
  return { versione, nomi, piatto: righe.join('\n'), inizi };
}
async function carica() {
  if (!elenco) { const t = await prendi('cassetto', 'sanzioni-nomi'); if (!t) return null; elenco = prepara(t, (await stato()).versione); }
  return elenco;
}
export function cercaIn(e, nome, soglia = 0.78, massimo = 12) {
  const p = [...new Set(parole(nome))].slice(0, 8);
  if (!p.length) return [];
  const conta = new Map(), minimo = p.length === 1 ? 1 : (p.length + 1) >> 1;
  const riga = (pos) => { let a = 0, b = e.inizi.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (e.inizi[m] <= pos) a = m; else b = m - 1; } return a; };
  for (const q of p) {
    const seme = q.length >= 6 ? q.slice(0, 5) : q, viste = new Set();
    for (let i = e.piatto.indexOf(seme); i >= 0; i = e.piatto.indexOf(seme, i + 1)) {
      if (i && /[\p{L}\p{N}]/u.test(e.piatto[i - 1])) continue;
      const r = riga(i);
      if (!viste.has(r)) { viste.add(r); conta.set(r, (conta.get(r) || 0) + 1); }
    }
  }
  const buone = [...conta].filter(([, c]) => c >= minimo).sort((a, b) => b[1] - a[1]).slice(0, 5000), fuori = [], gia = new Set();
  for (const [r] of buone) {
    const n = e.nomi[r], s = somiglianza(p, n), k = parole(n).sort().join(' ');
    if (s >= soglia && !gia.has(k)) { gia.add(k); fuori.push({ nome: n, somiglianza: Math.round(s * 100) / 100, link: 'https://www.opensanctions.org/search/?q=' + encodeURIComponent(n) }); }
  }
  return fuori.sort((a, b) => b.somiglianza - a.somiglianza).slice(0, massimo);
}
export async function cerca(nome) { const e = await carica(); return e ? cercaIn(e, nome) : []; }
