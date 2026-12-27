// Le ricerche salvate in questo browser, con le risposte originali.
import { metti, prendi, togli, tutti } from './deposito.js';
import { adesso, impronta } from './rete.js';
import { documento } from './rapporto.js';
import { zip } from './zip.js';

const pulito = (t, n = 48) => (t || '').normalize('NFKD').replace(/[^\w.\-]+/g, '_').replace(/^[._]+|[._]+$/g, '').slice(0, n) || 'ricerca';
function estensione(p) {
  const c = p.corpo, i = new TextDecoder('latin1').decode(c.slice(0, 200)).trimStart();
  return c[0] === 0x1f && c[1] === 0x8b ? 'warc.gz' : /^[{[]/.test(i) ? 'json' : i.startsWith('\u0089PNG') || c[0] === 0x89 ? 'png' : i.slice(0, 20).includes('<') ? 'html' : 'txt';
}
export async function salva(dati, prove = []) {
  const d = new Date(), due = (n) => String(n).padStart(2, '0');
  const id = `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}_${due(d.getHours())}${due(d.getMinutes())}${due(d.getSeconds())}_${pulito(dati.valore)}`;
  const file = prove.map((p, i) => [`prove/${due(i + 1)}_${p.fonte}.${estensione(p)}`, p.corpo]);
  const completi = { ...dati, id, versione: '2.0', prove: prove.map(({ corpo, ...p }, i) => ({ ...p, file: file[i][0] })) };
  const json = JSON.stringify(completi, null, 1);
  await metti('ricerche', { id, quando: dati.inizio, dati: completi, json, impronta: await impronta(new TextEncoder().encode(json)), file });
  navigator.storage?.persist?.().catch(() => {});
  return id;
}
export const leggi = (id) => prendi('ricerche', id);
export const elimina = (id) => togli('ricerche', id);
export async function elenco() {
  return (await tutti('ricerche')).map((r) => ({ id: r.id, tipo: r.dati.tipo, valore: r.dati.valore, quando: r.quando, breve: r.dati.breve })).sort((a, b) => b.id.localeCompare(a.id));
}
export async function pacchetto(id) {
  const r = await leggi(id);
  if (!r) throw new Error('Ricerca non trovata in questo browser.');
  const font = new Uint8Array(await (await fetch(new URL('../../vendor/archivo-latin-wdth-normal.woff2', import.meta.url))).arrayBuffer());
  let b = ''; for (let i = 0; i < font.length; i += 8192) b += String.fromCharCode(...font.subarray(i, i + 8192));
  return { nome: `${id}.zip`, blob: zip([['rapporto.html', documento(r.dati, r.impronta, btoa(b), r.file)], ['ricerca.json', r.json], ...r.file].map(([n, c]) => [`${id}/${n}`, c])) };
}
export function scaricaFile({ nome, blob }) {
  const a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = nome; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
export { adesso };
