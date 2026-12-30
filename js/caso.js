// Il caso: tutti i reperti insieme, chi viene da chi, e il salvataggio nel browser.
import { avviso } from './base.js';
import { capisci } from './capisci.js';
import { eDocumento } from './esami/documenti.js';
import { eFoto } from './esami/foto.js';
import './esami/passi.js';
import { eVideo } from './esami/video.js';
import { metti, prendi, togli as togliDato, tutti } from './motore/deposito.js';
import { Indagine } from './motore/indagine.js';
import { impronta } from './motore/rete.js';

const nuovoId = (p) => `${p}-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}-${Math.random().toString(36).slice(2, 6)}`;
const vuoto = () => ({ id: nuovoId('caso'), nome: '', creato: new Date().toISOString(), reperti: [] });
export let caso = vuoto();
const ascolta = new Set();
export const ascoltaCaso = (f) => ascolta.add(f);
const di = (t, r, e) => { for (const f of ascolta) f(t, r, e); };
export const reperto = (id) => caso.reperti.find((r) => r.id === id);
export const nomeCaso = () => caso.nome || caso.reperti[0]?.titolo || 'Caso nuovo';

// ------------------------------------------------ aggiungere
const TITOLO = { ip: 'Indirizzo IP', iva: 'Partita IVA', codice: 'Codice', dominio: 'Sito', azienda: 'Azienda o ente', luogo: 'Luogo', foto: 'Foto', documento: 'Documento', video: 'Video' };
export const chiamalo = (t) => TITOLO[t] || t;
const FILA = { attive: 0, attesa: [] };  // al massimo tre ricerche insieme: le fonti sono gratuite, si usano con garbo
async function turno() { if (FILA.attive >= 3) await new Promise((ok) => FILA.attesa.push(ok)); FILA.attive++; }
function via() { FILA.attive--; FILA.attesa.shift()?.(); }

export function aggiungi(cosa, { genitore = null, come = '', scegli = true, fermo = false } = {}) {
  const gia = !cosa.file && caso.reperti.find((r) => r.tipo === cosa.tipo && r.x.valore.toLowerCase() === cosa.valore.toLowerCase());
  if (gia) { if (scegli) di('scelto', gia); return gia; }
  const r = { id: nuovoId('rep'), tipo: cosa.tipo, titolo: cosa.titolo || cosa.valore, genitore, come, stato: 'attesa', file: cosa.file || null, alternative: cosa.alternative || [] };
  r.x = new Indagine(cosa, { evento: (e) => evento(r, e) });
  caso.reperti.push(r);
  di('nuovo', r); if (scegli) di('scelto', r);
  if (fermo) { r.stato = 'fermo'; di('cambia', r); } else corri(r);
  return r;
}
export async function corri(r) {
  r.stato = 'attesa'; await turno();
  if (!reperto(r.id)) return via();
  r.stato = 'corso'; di('cambia', r);
  try { await r.x.corri(r.file ? 1500 : 120); } finally { via(); }
  r.stato = 'fine'; r.avanza = null;
  if (reperto(r.id)) { di('fine', r); salva(r); }
}
function evento(r, e) {
  if (e.t === 'avanza') { r.avanza = e; return di('avanza', r); }
  if (e.t === 'figlio') { const f = daFile(e.file); if (f) aggiungi({ ...f, gps: e.gps, fotogramma: /fotogramma/.test(e.come) }, { genitore: r.id, come: e.come, scegli: false, fermo: e.fermo }); return; }
  if (e.t === 'pista' && e.pista.subito && profondo(r) < 2) aggiungi({ tipo: e.pista.tipo, valore: e.pista.valore, titolo: e.pista.nome, ...coordinate(e.pista) }, { genitore: r.id, come: e.pista.come, scegli: false });
  if (e.t === 'fonte' && r.avanza?.fonte === e.id && e.stato !== 'corso') r.avanza = null;
  di('cambia', r, e);
}
const coordinate = (p) => { if (p.tipo !== 'luogo') return {}; const [lat, lon] = p.valore.split(',').map(Number); return { lat, lon }; };
const profondo = (r) => { let n = 0; while ((r = r && reperto(r.genitore))) n++; return n; };
export function seguiPista(r, p) {
  if (p.tipo === 'indirizzo') return cerca(p.valore, { genitore: r.id, come: p.come });
  return aggiungi({ tipo: p.tipo, valore: p.valore, titolo: p.nome, ...coordinate(p) }, { genitore: r.id, come: p.come });
}
export const natoDa = (r, p) => caso.reperti.find((q) => q.tipo === p.tipo && q.x.valore.toLowerCase() === p.valore.toLowerCase());

export async function cerca(testo, o = {}) {
  di('capisco', null, testo);
  let c;
  try { c = await capisci(testo); } finally { di('capito'); }
  if (c.tipo === 'vuoto') return null;
  if (c.tipo === 'persona') { avviso(`«${c.valore}» è una persona: Setaccio cerca enti, siti e luoghi, non persone. Se è anche un'azienda, scrivi la forma: Srl, SpA…`); return null; }
  return aggiungi(c, o);
}
const daFile = (f) => (eFoto(f) ? { tipo: 'foto', valore: f.name, file: f } : eVideo(f) ? { tipo: 'video', valore: f.name, file: f } : eDocumento(f) ? { tipo: 'documento', valore: f.name, file: f } : null);
export function aggiungiFile(elenco) {
  const no = [];
  let primo = true;
  for (const f of elenco) { const c = daFile(f); if (!c) { no.push(f.name); continue; } aggiungi(c, { scegli: primo }); primo = false; }
  if (no.length) avviso(`Non so aprire ${no.slice(0, 3).join(', ')}. Vanno bene foto, video, PDF, Word, Excel, PowerPoint, email .eml, tracciati GPX e KML, CSV e testo.`);
}
export function elimina(r) { r.x.ferma(); caso.reperti = caso.reperti.filter((q) => q !== r); for (const q of caso.reperti) if (q.genitore === r.id) q.genitore = r.genitore; togliDato('prove', r.id).catch(() => {}); di('tolto', r); salva(); }

// ------------------------------------------------ salvare e riaprire
let orologio, detto = false;
export function salva(r) {
  if (r) metti('prove', r.x.prove, r.id).catch(() => {});
  clearTimeout(orologio); orologio = setTimeout(adesso, 700);
}
export const subito = () => { clearTimeout(orologio); return adesso(); };
async function adesso() {
  if (!caso.reperti.length) return;
  const c = { id: caso.id, nome: caso.nome, creato: caso.creato, aggiornato: new Date().toISOString(), reperti: caso.reperti.map((r) => ({ id: r.id, tipo: r.tipo, titolo: r.titolo, genitore: r.genitore, come: r.come, stato: r.stato === 'fermo' ? 'fermo' : 'fine', file: r.file, dati: r.x.dati() })) };
  try { await metti('casi', c); navigator.storage?.persist?.().catch(() => {}); } catch (e) { if (!detto) { detto = true; avviso(e.message); } }
}
export function rinomina(n) { caso.nome = n.trim(); di('nome'); salva(); }
export function nuovo() { for (const r of caso.reperti) r.x.ferma(); caso = vuoto(); di('caso'); }
export async function apri(id) {
  const c = await prendi('casi', id);
  if (!c) throw new Error('Questo caso non è in questo browser.');
  for (const r of caso.reperti) r.x.ferma();
  caso = { id: c.id, nome: c.nome, creato: c.creato, reperti: c.reperti.map((s) => { const r = { ...s, alternative: [] }; delete r.dati; r.x = Indagine.daDati(s.dati, { evento: (e) => evento(r, e) }); r.x.cosa.file = s.file; return r; }) };
  for (const r of caso.reperti) prendi('prove', r.id).then((p) => { if (p) r.x.prove = p; }).catch(() => {});
  di('caso');
}
export const elenco = async () => (await tutti('casi')).map((c) => ({ id: c.id, nome: c.nome || c.reperti[0]?.titolo || 'Caso', quando: c.aggiornato, quanti: c.reperti.length })).sort((a, b) => b.quando.localeCompare(a.quando));
export async function cancella(id) { const c = await prendi('casi', id); for (const r of c?.reperti || []) await togliDato('prove', r.id).catch(() => {}); await togliDato('casi', id); if (id === caso.id) nuovo(); }
// La foto intera serve ancora dopo aver riaperto un caso: si rilegge dal file salvato.
export async function immagineDi(r) { return r.x.bitmap ||= r.file && await createImageBitmap(r.file, { imageOrientation: 'from-image' }).catch(() => null); }
export { impronta };
