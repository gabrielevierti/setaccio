// Aggiunge ai percorsi del motore quelli che partono da un file.
import { PASSI } from '../motore/fonti.js';
import { estrai } from '../motore/estrai.js';
import { impronta } from '../motore/rete.js';
import { data, numero } from '../base.js';
import { leggiTesto } from '../occhio/occhio.js';
import { leggiDocumento } from './documenti.js';
import { esaminaFoto } from './foto.js';
import { datiVideo, fotogrammi } from './video.js';

const QUANTE = { dominio: 3, ip: 2, iva: 2, luogo: 2, codice: 0, azienda: 1, indirizzo: 0 };  // ricerche che partono da sole per ogni documento
async function esaminaDocumento(x) {
  const { file } = x.cosa;
  x.fatto('file', 'Impronta SHA-256', await impronta(await file.arrayBuffer()), 'file');
  const r = await leggiDocumento(file, (b) => leggiTesto(b, {}, (a) => x.evento({ t: 'avanza', fonte: 'documento', testo: a.fase === 'leggo' ? `leggo ${a.n} righe su ${a.t}` : 'leggo la scansione' })));
  x.fatto('file', 'Tipo', r.che, 'file', null, file.size < 1e5 ? `${numero(file.size / 1e3)} kB` : `${numero(file.size / 1e6, 1)} MB`);
  for (const [k, v, n] of r.fatti) x.fatto('file', k, v, 'documento', null, n);
  for (const [g, c] of r.tempi) if (g) x.quando(g, c);
  for (const [l, t] of r.note) x.nota(l, t, 'documento');
  if (r.copertina) { x.foto = { nome: file.name, anteprima: r.copertina, piccola: r.copertina }; x.evento({ t: 'foto' }); }
  const e = estrai(`${r.testo}\n${r.inPiu || ''}`, { file: true }), n = {};
  for (const v of e.voci) {
    if (v.tipo === 'impronta') { x.fatto('testo', 'Impronte di file', v.valore, 'documento'); continue; }
    if (v.tipo === 'prefisso') continue;
    n[v.tipo] = (n[v.tipo] || 0) + 1;
    if (n[v.tipo] <= 25) x.pista(v.tipo, v.valore, v.come ? `nel documento, ${v.come}` : v.volte > 1 ? `nel documento, ${v.volte} volte` : 'nel documento', n[v.tipo] <= (QUANTE[v.tipo] ?? 0));
  }
  for (const d of e.date.slice(0, 60)) x.quando(d.giorno, d.dove);
  if (r.testo.trim()) { x.testo = r.testo.trim(); x.blocco('testo', [{ testo: r.testo.trim().slice(0, 60000), lungo: r.testo.trim().length }], 'documento'); }
  if (r.ip.length) { x.fatto('dove', 'Strada fatta dall\'email', r.ip, 'documento', null, 'dal primo server all\'ultimo'); x.strada = r.ip; for (const ip of r.ip.slice(0, 6)) x.trova('ip', ip, 'passaggio dell\'email'); }
  const nomi = r.punti.slice(0, 500);
  if (r.tracce.length) { x.tracce = r.tracce.map((l) => { const p = Math.max(1, Math.ceil(l.length / 4000)); return l.filter((_, i) => i % p === 0 || i === l.length - 1); }); const a = r.tracce[0][0], b = r.tracce.at(-1).at(-1); x.punto({ lat: a.lat, lon: a.lon, tipo: 'luogo', nome: 'Partenza', principale: true }); x.punto({ lat: b.lat, lon: b.lon, tipo: 'luogo', nome: 'Arrivo' }); x.evento({ t: 'traccia' }); }
  for (const p of nomi) x.punto({ lat: p.lat, lon: p.lon, tipo: 'luogo', nome: p.nome || '' });
  for (const f of [...r.immagini, ...(r.allegati || [])].slice(0, 12)) x.evento({ t: 'figlio', file: f, come: r.allegati?.includes(f) ? 'allegato' : 'immagine nel documento' });
  if (r.immagini.length) x.nota('info', `Ho estratto ${r.immagini.length === 1 ? 'un\'immagine' : r.immagini.length + ' immagini'} dal documento: le trovi fra i reperti.`, 'documento');
  x.riassunto = `${r.che}${e.voci.length ? `, ${e.voci.length === 1 ? 'un appiglio' : e.voci.length + ' appigli'} da seguire` : ', nessun appiglio nel testo'}.`;
  return 'ok';
}
async function esaminaVideo(x) {
  const { file } = x.cosa, d = await datiVideo(file).catch(() => ({}));
  if (file.size < 1.5e9) x.fatto('file', 'Impronta SHA-256', await impronta(await file.arrayBuffer()), 'file');
  x.fatto('file', 'Registrato con', d.macchina || (d.apple ? 'un dispositivo Apple' : ''), 'file');
  const g = (d.locale || d.creato || '').slice(0, 10); if (g) { x.fatto('file', 'Registrato il', `${data(g)} alle ${(d.locale || d.creato).slice(11, 16)}`, 'file', null, d.locale ? 'ora del posto' : 'ora UTC'); x.quando(g, 'Video registrato'); }
  if (Number.isFinite(d.lat)) { x.gps = { lat: d.lat, lon: d.lon }; x.punto({ lat: d.lat, lon: d.lon, tipo: 'foto', nome: file.name, principale: true }); x.trova('luogo', `${d.lat.toFixed(6)}, ${d.lon.toFixed(6)}`, ''); }
  if (!g && !Number.isFinite(d.lat)) x.nota('info', 'Nel file non ci sono data né posizione: i social le cancellano.', 'file');
  const f = await fotogrammi(file);
  x.fatto('file', 'Durata', `${f.durata < 90 ? `${Math.round(f.durata)} secondi` : `${Math.floor(f.durata / 60)} min ${Math.round(f.durata % 60)} s`}`, 'file', null, `${f.w} × ${f.h}`);
  const m = [...f.foto].sort((a, b) => b.n - a.n)[0];
  for (const v of f.foto) x.evento({ t: 'figlio', file: v.file, come: `fotogramma di ${file.name}`, gps: x.gps && [x.gps.lat, x.gps.lon], fermo: v !== m });
  if (m) { const b = await createImageBitmap(m.file), c = document.createElement('canvas'); c.width = 700; c.height = Math.round(700 * b.height / b.width); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); x.foto = { nome: file.name, anteprima: c.toDataURL('image/jpeg', 0.8), piccola: c.toDataURL('image/jpeg', 0.6) }; x.evento({ t: 'foto' }); }
  x.riassunto = `Video di ${Math.round(f.durata)} secondi, ${f.foto.length} fotogrammi estratti.`;
  return 'ok';
}
PASSI.foto = [['file', esaminaFoto]];
PASSI.documento = [['documento', esaminaDocumento]];
PASSI.video = [['file', esaminaVideo]];
