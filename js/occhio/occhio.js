// La parte della pagina: due operai, uno legge le scritte, l'altro riconosce i luoghi.
import { MODELLI, presente } from './modelli.js';
const operai = {}, attese = new Map();
let n = 0;
function operaio(nome) {
  if (operai[nome]) return operai[nome];
  const w = operai[nome] = new Worker(new URL('./lavoro.js', import.meta.url), { type: 'module' });
  w.onmessage = ({ data: d }) => { const a = attese.get(d.id); if (!a) return; if (d.avanza) return a.avanza?.(d.avanza); attese.delete(d.id); if (d.errore) a.no(new Error(d.errore)); else a.ok(d.ok); };
  w.onerror = (e) => { e.preventDefault?.(); for (const [k, a] of attese) if (a.w === w) { attese.delete(k); a.no(new Error('Questo browser non riesce a far girare il modello.')); } w.terminate(); delete operai[nome]; };
  return w;
}
function chiedi(nome, m, passa = [], avanza) { const w = operaio(nome), id = ++n; return new Promise((ok, no) => { attese.set(id, { ok, no, avanza, w }); w.postMessage({ id, ...m }, passa); }); }

export const leggiTesto = (foto, o = {}, avanza) => chiedi('testo', { fai: 'testo', foto, ...o }, [foto], avanza);
export const stimaLuogo = (chiave, foto, paesi, avanza) => chiedi('luogo', { fai: 'luogo', chiave, foto, paesi }, foto ? [foto] : [], avanza);
export const votaPunti = (chiave, punti) => chiedi('luogo', { fai: 'vota', chiave, punti });
export const confronta = (chiave, foto) => chiedi('luogo', { fai: 'confronta', chiave, foto }, [foto]);
export async function luogoPronto() { return (await presente('vista-gpu')) || (await presente('vista-cpu')); }
export const PESO_LUOGO = Math.round((MODELLI['vista-gpu'].byte + MODELLI['luoghi-gpu'].byte) / 1e6);
let elenco;
export const paesiGalleria = async () => elenco ||= await (await fetch(new URL('../../dati/galleria-paesi.json', import.meta.url))).json();
