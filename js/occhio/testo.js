// Legge le scritte in una foto: prima trova dove sono, poi le raddrizza e le legge una per una.
const LATO = 1280, ALTEZZA = 48;

function immagine(bitmap, w, h) {
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(bitmap, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
}
// Rettangolo più stretto, anche storto, che contiene i punti.
export function rettangolo(p) {
  p = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), mezzo = (v) => { const r = []; for (const q of v) { while (r.length > 1 && c(r.at(-2), r.at(-1), q) <= 0) r.pop(); r.push(q); } r.pop(); return r; };
  const g = [...mezzo(p), ...mezzo([...p].reverse())];
  let meglio = null;
  for (let i = 0; i < g.length; i++) {
    const [a, b] = [g[i], g[(i + 1) % g.length]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
    let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
    for (const [x, y] of g) { const s = x * ux + y * uy, t = -x * uy + y * ux; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const w = s1 - s0, h = t1 - t0;
    if (!meglio || w * h < meglio.area) { const s = (s0 + s1) / 2, t = (t0 + t1) / 2; meglio = { area: w * h, cx: s * ux - t * uy, cy: s * uy + t * ux, w, h, ang: Math.atan2(uy, ux) }; }
  }
  return meglio;
}
// La mappa di probabilità diventa un elenco di riquadri.
export function riquadri(prob, w, h, soglia = 0.3, minimo = 0.55, allarga = 1.6) {
  const visto = new Uint8Array(w * h), pila = [], fuori = [];
  for (let i = 0; i < w * h; i++) {
    if (visto[i] || prob[i] <= soglia) continue;
    visto[i] = 1; pila.length = 0; pila.push(i);
    const bordo = [];
    let tot = 0, n = 0;
    while (pila.length) {
      const k = pila.pop(), x = k % w, y = (k / w) | 0;
      tot += prob[k]; n++;
      let interno = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = x + dx, b = y + dy;
        if (a < 0 || b < 0 || a >= w || b >= h) continue;
        const j = b * w + a;
        if (prob[j] > soglia) { interno++; if (!visto[j]) { visto[j] = 1; pila.push(j); } }
      }
      if (interno < 4) bordo.push([x, y]);
    }
    if (n < 12 || tot / n < minimo || bordo.length < 4) continue;
    const r = rettangolo(bordo);
    if (Math.min(r.w, r.h) < 3) continue;
    const d = (r.w + 1) * (r.h + 1) * allarga / (2 * (r.w + r.h + 2));
    r.w += 1 + 2 * d; r.h += 1 + 2 * d; r.fiducia = tot / n;
    if (r.w < r.h * 0.67) { [r.w, r.h] = [r.h, r.w]; r.ang += Math.PI / 2; }  // le scritte corrono per il lungo
    while (r.ang > Math.PI / 2) r.ang -= Math.PI;
    while (r.ang <= -Math.PI / 2) r.ang += Math.PI;
    fuori.push(r);
  }
  return fuori;
}
export function lettere(testo, classi) {
  const v = testo.split('\n').map((l) => l.replace(/\r$/, ''));
  if (v.at(-1) === '') v.pop();
  if (v[0] !== '') v.unshift('');  // la classe zero è «niente»
  while (v.length < classi) v.push(' ');
  return v;
}
export function decifra(dati, passi, classi, voc) {
  let t = '', s = 0, n = 0, prima = 0;
  for (let i = 0; i < passi; i++) {
    let k = 0, m = -1;
    for (let j = 0, o = i * classi; j < classi; j++) if (dati[o + j] > m) { m = dati[o + j]; k = j; }
    if (k && k !== prima) { t += voc[k]; s += m; n++; }
    prima = k;
  }
  return { testo: t.replace(/\u3000/g, ' ').replace(/\s+/g, ' ').trim(), fiducia: n ? s / n : 0 };
}
export async function trova(ort, sessione, bitmap) {
  const k = Math.min(1, LATO / Math.max(bitmap.width, bitmap.height)), w = Math.max(32, Math.round(bitmap.width * k / 32) * 32), h = Math.max(32, Math.round(bitmap.height * k / 32) * 32);
  const d = immagine(bitmap, w, h), N = w * h, x = new Float32Array(3 * N), M = [0.485, 0.456, 0.406], D = [0.229, 0.224, 0.225];
  for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) x[c * N + i] = (d[i * 4 + 2 - c] / 255 - M[c]) / D[c];  // il modello vuole blu, verde, rosso
  const u = Object.values(await sessione.run({ [sessione.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, h, w]) }))[0];
  const sx = bitmap.width / w, sy = bitmap.height / h;
  return riquadri(u.data, w, h).map((r) => ({ ...r, cx: r.cx * sx, cy: r.cy * sy, w: r.w * (sx + sy) / 2, h: r.h * (sx + sy) / 2 })).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 80);
}
export async function leggi(ort, sessione, voc, bitmap, r) {
  const W = Math.min(1600, Math.max(48, Math.round(r.w / r.h * ALTEZZA))), c = new OffscreenCanvas(W, ALTEZZA), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.setTransform(1, 0, 0, 1, W / 2, ALTEZZA / 2);
  g.scale(W / r.w, ALTEZZA / r.h); g.rotate(-r.ang); g.translate(-r.cx, -r.cy); g.drawImage(bitmap, 0, 0);
  const d = g.getImageData(0, 0, W, ALTEZZA).data, N = W * ALTEZZA, x = new Float32Array(3 * N);
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) x[k * N + i] = d[i * 4 + 2 - k] / 127.5 - 1;
  const u = Object.values(await sessione.run({ [sessione.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, ALTEZZA, W]) }))[0], [, passi, classi] = u.dims;
  return decifra(u.data, passi, classi, voc(classi));
}
// Riquadri sulla stessa riga, da sinistra a destra e dall'alto in basso.
export function ordina(v) {
  const s = [...v].sort((a, b) => a.cy - b.cy), righe = [];
  for (const r of s) { const u = righe.find((q) => Math.abs(q[0].cy - r.cy) < Math.min(q[0].h, r.h) * 0.6); if (u) u.push(r); else righe.push([r]); }
  return righe.flatMap((q) => q.sort((a, b) => a.cx - b.cx));
}
export function angoli(r) {
  const c = Math.cos(r.ang), s = Math.sin(r.ang), a = r.w / 2, b = r.h / 2;
  return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, y]) => [r.cx + x * c - y * s, r.cy + x * s + y * c]);
}
