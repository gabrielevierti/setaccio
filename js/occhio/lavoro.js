// Il lavoro pesante sta qui, in un altro filo: la pagina resta fluida mentre i modelli guardano la foto.
import * as ort from '../../vendor/onnx/ort.webgpu.min.mjs';
import { MODELLI, prendi } from './modelli.js';
import * as G from './luogo.js';
import * as T from './testo.js';

const qui = (f) => new URL('../../' + f, import.meta.url).href;
const M = [0.48145466, 0.4578275, 0.40821073], D = [0.26862954, 0.26130258, 0.27577711];
let acceso, gpu = null;
async function accendi() {
  return acceso ||= (async () => {
    const r = await fetch(qui('vendor/onnx/ort-wasm-simd-threaded.asyncify.wasm.gz'));
    if (!r.ok) throw new Error('Non trovo il motore dei modelli.');
    let b = new Uint8Array(await r.arrayBuffer());
    if (b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    ort.env.wasm.wasmBinary = b; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
    ort.env.wasm.wasmPaths = { mjs: qui('vendor/onnx/ort-wasm-simd-threaded.asyncify.mjs') };
    try { const a = await navigator.gpu?.requestAdapter(); gpu = a?.features.has('shader-f16') ? 'webgpu' : null; } catch { gpu = null; }
  })();
}
const sessioni = {};
const sessione = (nome, dove = 'wasm', avanza) => sessioni[nome] ||= (async () => ort.InferenceSession.create(await prendi(nome, avanza), { executionProviders: [dove], logSeverityLevel: 3 }))().catch((e) => { delete sessioni[nome]; throw e; });

// ------------------------------------------------ scritte
const vocabolari = {};
const vocabolario = async (nome) => { const t = vocabolari[nome] ||= await (await fetch(nome === 'leggi' ? qui('vendor/ocr/caratteri.txt') : MODELLI[nome].lettere)).text(); let v; return (n) => (v ||= T.lettere(t, n)); };
async function testo({ foto, scrittura = 'leggi', riquadri }, di) {
  const s = await sessione(scrittura, 'wasm', (n, t) => di({ fase: 'scarico', n, t })), voc = await vocabolario(scrittura);
  const dove = riquadri || await T.trova(ort, await sessione('trova'), foto), righe = [];
  for (const [i, r] of dove.entries()) {
    const u = await T.leggi(ort, s, voc, foto, r);
    if (u.testo) righe.push({ ...r, testo: u.testo, lettura: u.fiducia, angoli: T.angoli(r) });
    di({ fase: 'leggo', n: i + 1, t: dove.length });
  }
  foto.close();
  return T.ordina(righe);
}

// ------------------------------------------------ luogo
let galleria;
async function preparaLuogo(di) {
  const v = gpu ? 'gpu' : 'cpu', dove = gpu || 'wasm', a = MODELLI['vista-' + v].byte, b = MODELLI['luoghi-' + v].byte;
  const vista = await sessione('vista-' + v, dove, (n) => di({ fase: 'scarico', n, t: a + b })), luoghi = await sessione('luoghi-' + v, dove, (n) => di({ fase: 'scarico', n: a + n, t: a + b }));
  galleria ||= (async () => {
    const [g, p] = await Promise.all(['dati/galleria.bin', 'dati/testa.bin'].map(async (f) => (await fetch(qui(f))).arrayBuffer())), d = G.leggiGalleria(g), pesi = new Float32Array(p);
    const chiave = `https://setaccio.invalid/galleria-${v}`, indici = new Int8Array(d.n * 512);
    let pronta = null;
    try { pronta = await (await caches.open('setaccio-modelli-1')).match(chiave); } catch { /* senza memoria si ricalcola */ }
    if (pronta) indici.set(new Int8Array(await pronta.arrayBuffer()));
    else {
      const P = gpu ? 2000 : 500;
      for (let i = 0; i < d.n; i += P) { const n = Math.min(P, d.n - i); G.compatta(await vettori(luoghi, d.gps.slice(i * 2, (i + n) * 2)), n, indici, i); di({ fase: 'mappa', n: i + n, t: d.n }); }
      try { await (await caches.open('setaccio-modelli-1')).put(chiave, new Response(indici)); } catch { /* come sopra */ }
    }
    return { ...d, indici, pesi };
  })().catch((e) => { galleria = null; throw e; });
  return { vista, luoghi, g: await galleria };
}
const vettori = async (s, gps) => (await s.run({ location: new ort.Tensor('float32', gps, [gps.length / 2, 2]) })).location_embeds.data;
function ritagli(b, quanti) {  // al centro, ai due estremi, e la foto intera schiacciata: così i bordi non si perdono
  const S = 224, m = Math.min(b.width, b.height), X = b.width - m, Y = b.height - m, fuori = [];
  const tutti = [[X / 2, Y / 2, m, m], [0, 0, b.width, b.height], ...(X + Y > m * 0.12 ? [[0, 0, m, m], [X, Y, m, m]] : [])];
  for (const q of tutti.slice(0, quanti)) {
    const c = new OffscreenCanvas(S, S), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.drawImage(b, ...q, 0, 0, S, S);
    const d = x.getImageData(0, 0, S, S).data, o = new Float32Array(3 * S * S);
    for (let i = 0; i < S * S; i++) for (let k = 0; k < 3; k++) o[k * S * S + i] = (d[i * 4 + k] / 255 - M[k]) / D[k];
    fuori.push(o);
  }
  return fuori;
}
async function guarda(vista, px) {
  const fuori = [];
  for (const p of px) fuori.push(Float32Array.from((await vista.run({ pixel_values: new ort.Tensor('float32', p, [1, 3, 224, 224]) })).image_embeds.data));
  return fuori;
}
const viste = new Map();  // le foto già guardate, per non rifare il lavoro quando cambiano gli indizi
async function luogo({ chiave, foto, paesi }, di) {
  const { vista, g } = await preparaLuogo(di);
  let v = viste.get(chiave);
  if (!v) {
    di({ fase: 'guardo' });
    const e = await guarda(vista, ritagli(foto, 4));
    v = { e, voto: G.voti(g.indici, g.n, e.map((x) => G.testa(g.pesi, x))) };
    viste.set(chiave, v); if (viste.size > 12) viste.delete(viste.keys().next().value);
  }
  foto?.close();
  const p = G.probabili(v.voto, paesi, g.paese), z = G.zone(p, g), pp = new Float32Array(256);
  for (let i = 0; i < g.n; i++) pp[g.paese[i]] += p[i];
  const ord = [...p.keys()].sort((a, b) => p[b] - p[a]).slice(0, 700);
  return { zone: z, paesi: [...pp], calore: ord.map((i) => [g.gps[i * 2 + 1], g.gps[i * 2], p[i] / p[ord[0]]]) };
}
// Quanto un posto preciso somiglia alla foto, rispetto ai 100.000 della galleria: 1 vuol dire meglio di tutti.
async function vota({ chiave, punti }) {
  const { luoghi, g } = await preparaLuogo(() => {}), v = viste.get(chiave);
  if (!v || !punti.length) return [];
  const e = new Int8Array(punti.length * 512);
  G.compatta(await vettori(luoghi, new Float32Array(punti.flat())), punti.length, e, 0);
  const s = G.voti(e, punti.length, v.e.map((x) => G.testa(g.pesi, x))), ord = Float32Array.from(v.voto).sort();
  return [...s].map((x) => { let a = 0, b = ord.length; while (a < b) { const m = (a + b) >> 1; if (ord[m] < x) a = m + 1; else b = m; } return a / ord.length; });
}
// Confronta la foto con un'altra: stesso posto, stessa facciata?
async function confronta({ chiave, foto }) {
  const { vista } = await preparaLuogo(() => {}), v = viste.get(chiave);
  const e = await guarda(vista, ritagli(foto, 2));
  foto.close();
  return v ? Math.max(...v.e.flatMap((a) => e.map((b) => G.coseno(a, b)))) : 0;
}

const FAI = { testo, luogo, vota, confronta, async gpu() { return Boolean(gpu); } };
self.onmessage = async ({ data: { id, fai, ...o } }) => {
  try { await accendi(); self.postMessage({ id, ok: await FAI[fai](o, (x) => self.postMessage({ id, avanza: x })) }); } catch (e) { self.postMessage({ id, errore: e.message || String(e) }); }
};
