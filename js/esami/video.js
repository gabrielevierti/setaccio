// Un video: data, luogo e apparecchio scritti nel file, più i fotogrammi più nitidi da guardare come foto.
const dec = new TextDecoder('latin1');
export const eVideo = (f) => f.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(f.name);
export async function datiVideo(file) {  // cerca il blocco «moov», che può stare in testa o in coda
  const r = {};
  for (let p = 0, n = 0; p < file.size - 8 && n < 400; n++) {
    const v = new DataView(await file.slice(p, p + 16).arrayBuffer()), tipo = String.fromCharCode(v.getUint8(4), v.getUint8(5), v.getUint8(6), v.getUint8(7));
    let l = v.getUint32(0); if (l === 1) l = Number(v.getBigUint64(8)); if (l === 0) l = file.size - p; if (l < 8) break;
    if (tipo === 'moov') {
      const b = new Uint8Array(await file.slice(p, p + Math.min(l, 6e7)).arrayBuffer()), t = dec.decode(b), i = t.indexOf('mvhd'), d = new DataView(b.buffer);
      if (i > 0) { const s = d.getUint8(i + 4) ? Number(d.getBigUint64(i + 8)) : d.getUint32(i + 8); if (s > 2082844800) r.creato = new Date((s - 2082844800) * 1000).toISOString(); }
      const c = /([+-]\d{2}\.\d{3,8})([+-]\d{3}\.\d{3,8})(?:([+-]\d+(?:\.\d+)?))?(?:CRS[\w_]*)?\//.exec(t); if (c) { r.lat = +c[1]; r.lon = +c[2]; }
      const valori = (k) => { const j = t.lastIndexOf(k); return j; };
      r.apple = valori('com.apple.quicktime') > 0; const m = /(iPhone[ \w]{1,18}|SM-[A-Z]\d{3}\w?|Pixel \d\w?(?: Pro)?|DJI[ \w]{1,18}|GoPro[ \w]{0,12}|HERO\d+[ \w]{0,8})/.exec(t.slice(0, i > 0 ? undefined : 4e6)); if (m) r.macchina = m[1].trim();
      const q = /(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d{4})/.exec(t); if (q) r.locale = q[1];
      break;
    }
    p += l;
  }
  return r;
}
const nitido = (x, w, h) => { const d = x.getImageData(0, 0, w, h).data; let s = 0, m = 0, n = 0; const g = (i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; for (let y = 1; y < h - 1; y += 2) for (let k = 1; k < w - 1; k += 2) { const i = (y * w + k) * 4, l = 4 * g(i) - g(i - 4) - g(i + 4) - g(i - w * 4) - g(i + w * 4); s += l * l; m += l; n++; } return s / n - (m / n) ** 2; };
export async function fotogrammi(file, quanti = 4) {
  const v = document.createElement('video'), url = URL.createObjectURL(file); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  const attendi = (che, ms = 9000) => new Promise((ok, no) => { const via = setTimeout(() => no(new Error('Il browser non riesce ad aprire il video.')), ms); v.addEventListener(che, () => { clearTimeout(via); ok(); }, { once: true }); v.addEventListener('error', () => { clearTimeout(via); no(new Error('Il browser non sa leggere questo video.')); }, { once: true }); });
  try {
    await attendi('loadeddata'); if (v.duration === Infinity) { v.currentTime = 1e7; await attendi('seeked').catch(() => {}); }
    const durata = Number.isFinite(v.duration) ? v.duration : 0, prove = [], pw = 240, ph = Math.round(240 * v.videoHeight / v.videoWidth), pc = new OffscreenCanvas(pw, ph), px = pc.getContext('2d', { willReadFrequently: true });
    const N = Math.min(16, Math.max(4, Math.round(durata)));
    for (let i = 0; i < N; i++) { const t = durata * (i + 0.5) / N, s = attendi('seeked'); v.currentTime = t; await s; px.drawImage(v, 0, 0, pw, ph); prove.push({ t, n: nitido(px, pw, ph) }); }
    const scelti = [], passo = durata / quanti; for (let i = 0; i < quanti; i++) { const g = prove.filter((p) => p.t >= i * passo && p.t < (i + 1) * passo).sort((a, b) => b.n - a.n)[0]; if (g) scelti.push(g); }
    const fuori = []; for (const g of scelti) { const s = attendi('seeked'); v.currentTime = g.t; await s; const c = new OffscreenCanvas(v.videoWidth, v.videoHeight); c.getContext('2d').drawImage(v, 0, 0); const m = `${String(g.t / 60 | 0).padStart(2, '0')}m${String(Math.floor(g.t % 60)).padStart(2, '0')}s`; fuori.push({ t: g.t, n: g.n, file: new File([await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 })], `${file.name.replace(/\.\w+$/, '')} ${m}.jpg`, { type: 'image/jpeg' }) }); }
    return { durata, w: v.videoWidth, h: v.videoHeight, foto: fuori };
  } finally { URL.revokeObjectURL(url); v.removeAttribute('src'); v.load(); }
}
