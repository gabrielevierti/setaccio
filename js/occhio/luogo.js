// Dall'aspetto della foto ai posti possibili (GeoCLIP). Ogni punto della galleria riceve un voto; i voti vicini si sommano.
const L = 512, SCALA = Math.exp(3.681034803390503), Q = 400;  // Q: i vettori stanno in un byte per componente
const R = Math.PI / 180;
export const km = (a, b, c, d) => { const h = Math.sin((c - a) * R / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin((d - b) * R / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h))); };

export function leggiGalleria(buffer) {
  const n = buffer.byteLength / 9, c = new Int32Array(buffer.slice(0, n * 8)), gps = new Float32Array(n * 2);
  for (let i = 0; i < gps.length; i++) gps[i] = c[i] / 1e5;
  return { n, gps, paese: new Uint8Array(buffer.slice(n * 8)) };
}
// La testa di GeoCLIP: due strati, 768 → 768 → 512. Pesi in dati/testa.bin.
export function testa(p, x) {
  const h = new Float32Array(768), o = new Float32Array(L), b1 = 768 * 768, w2 = b1 + 768, b2 = w2 + L * 768;
  for (let i = 0; i < 768; i++) { let s = p[b1 + i]; for (let j = 0, r = i * 768; j < 768; j++) s += p[r + j] * x[j]; h[i] = s > 0 ? s : 0; }
  let q = 0;
  for (let i = 0; i < L; i++) { let s = p[b2 + i]; for (let j = 0, r = w2 + i * 768; j < 768; j++) s += p[r + j] * h[j]; o[i] = s; q += s * s; }
  q = Math.sqrt(q);
  for (let i = 0; i < L; i++) o[i] /= q;
  return o;
}
export function compatta(v, n, dove, da) {
  for (let i = 0; i < n; i++) {
    let q = 0; for (let k = 0; k < L; k++) q += v[i * L + k] ** 2;
    q = Q / Math.sqrt(q);
    for (let k = 0; k < L; k++) dove[(da + i) * L + k] = Math.max(-127, Math.min(127, Math.round(v[i * L + k] * q)));
  }
}
export function voti(indici, n, viste) {  // media dei voti dei diversi ritagli della stessa foto
  const s = new Float32Array(n);
  for (const f of viste) for (let i = 0, o = 0; i < n; i++, o += L) { let a = 0; for (let k = 0; k < L; k++) a += indici[o + k] * f[k]; s[i] += a; }
  const m = SCALA / Q / viste.length;
  for (let i = 0; i < n; i++) s[i] *= m;
  return s;
}
export function probabili(voto, pesoPaese, paese) {
  const n = voto.length, p = new Float32Array(n);
  let m = -Infinity, z = 0;
  for (let i = 0; i < n; i++) m = Math.max(m, voto[i]);
  for (let i = 0; i < n; i++) { p[i] = Math.exp(voto[i] - m) * (pesoPaese ? pesoPaese[paese[i]] : 1); z += p[i]; }
  for (let i = 0; i < n; i++) p[i] /= z;
  return p;
}
// Le ipotesi: zone di raggio dato, dalla più probabile, senza sovrapposizioni.
export function zone(p, g, raggio = 60, quante = 6) {
  const ord = [...p.keys()].sort((a, b) => p[b] - p[a]).slice(0, 3000), libero = new Set(ord), fuori = [];
  const vicini = (c) => ord.filter((i) => libero.has(i) && Math.abs(g.gps[i * 2] - g.gps[c * 2]) < raggio / 111 && km(g.gps[c * 2], g.gps[c * 2 + 1], g.gps[i * 2], g.gps[i * 2 + 1]) <= raggio);
  while (fuori.length < quante && libero.size) {
    let meglio = null;
    for (const c of [...libero].slice(0, 120)) { const v = vicini(c); let s = 0; for (const i of v) s += p[i]; if (!meglio || s > meglio.peso) meglio = { c, v, peso: s }; }
    const cima = meglio.v.reduce((a, b) => (p[b] > p[a] ? b : a));
    fuori.push({ lat: g.gps[cima * 2], lon: g.gps[cima * 2 + 1], peso: meglio.peso, paese: g.paese[cima], punti: meglio.v.length });
    for (const i of meglio.v) libero.delete(i);
    if (meglio.peso < 0.004) break;
  }
  return fuori;
}
export const coseno = (a, b) => { let s = 0, p = 0, q = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; p += a[i] ** 2; q += b[i] ** 2; } return s / Math.sqrt(p * q); };
