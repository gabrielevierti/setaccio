// Zip senza compressione: basta per mettere insieme rapporto e prove.
const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function zip(file, quando = new Date()) {
  const enc = new TextEncoder(), pezzi = [], indice = [];
  const ora = (quando.getHours() << 11) | (quando.getMinutes() << 5) | (quando.getSeconds() >> 1), giorno = ((quando.getFullYear() - 1980) << 9) | ((quando.getMonth() + 1) << 5) | quando.getDate();
  let pos = 0;
  for (const [nome, dati] of file) {
    const n = enc.encode(nome), b = typeof dati === 'string' ? enc.encode(dati) : dati, comune = new DataView(new ArrayBuffer(26));
    [[0, 20], [2, 0x800], [4, 0], [6, ora], [8, giorno]].forEach(([o, v]) => comune.setUint16(o, v, true));
    [[10, crc(b)], [14, b.length], [18, b.length]].forEach(([o, v]) => comune.setUint32(o, v, true));
    comune.setUint16(22, n.length, true);
    const c = new Uint8Array(comune.buffer);
    pezzi.push(Uint8Array.of(0x50, 0x4b, 3, 4), c, n, b);
    const coda = new DataView(new ArrayBuffer(14)); coda.setUint32(10, pos, true);
    indice.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), c, new Uint8Array(coda.buffer), n);
    pos += 30 + n.length + b.length;
  }
  const lungo = indice.reduce((a, x) => a + x.length, 0), fine = new DataView(new ArrayBuffer(22));
  fine.setUint32(0, 0x06054b50, true); fine.setUint16(8, file.length, true); fine.setUint16(10, file.length, true); fine.setUint32(12, lungo, true); fine.setUint32(16, pos, true);
  return new Blob([...pezzi, ...indice, new Uint8Array(fine.buffer)], { type: 'application/zip' });
}

// Il contrario: apre uno zip (e quindi docx, xlsx, pptx, odt, kmz).
export async function apriZip(buffer, vuole = () => true) {
  const b = new Uint8Array(buffer), v = new DataView(b.buffer, b.byteOffset, b.length);
  let e = b.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Il file è rovinato: non si apre.');
  const n = v.getUint16(e + 10, true), fuori = new Map(), dec = new TextDecoder();
  let p = v.getUint32(e + 16, true), tot = 0;
  for (let i = 0; i < n && v.getUint32(p, true) === 0x02014b50; i++) {
    const metodo = v.getUint16(p + 10, true), giorno = v.getUint16(p + 14, true), lc = v.getUint32(p + 20, true), pieno = v.getUint32(p + 24, true), ln = v.getUint16(p + 28, true), lx = v.getUint16(p + 30, true), lk = v.getUint16(p + 32, true), da = v.getUint32(p + 42, true), nome = dec.decode(b.subarray(p + 46, p + 46 + ln));
    p += 46 + ln + lx + lk;
    if (nome.endsWith('/') || !vuole(nome) || (tot += pieno) > 4e8) continue;
    const a = da + 30 + v.getUint16(da + 26, true) + v.getUint16(da + 28, true), c = b.subarray(a, a + lc);
    if (metodo && metodo !== 8) continue;
    fuori.set(nome, { giorno, byte: metodo ? new Uint8Array(await new Response(new Blob([c]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : c });
  }
  return fuori;
}
