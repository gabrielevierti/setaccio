// Legge la pagina di un sito da Common Crawl senza server: ricerca binaria nell'indice pubblico, poi un solo pezzo di archivio.
// Il loro servizio di ricerca risponde in 10-20 secondi, quando risponde; i file dell'indice in meno di uno.
const BASE = 'https://data.commoncrawl.org/', PASSO = 4096;
const surt = (h) => h.replace(/^www\d*\./, '').split('.').reverse().join(',') + ')/';

// Le ultime tre raccolte, poi una per anno andando indietro.
export function daProvare(raccolte, quante = 9) {
  const r = raccolte.filter((x) => /^CC-MAIN-\d{4}-\d\d$/.test(x)), scelte = r.slice(0, 3), anni = new Set(scelte.map((x) => x.slice(8, 12)));
  for (const x of r.slice(3)) if (!anni.has(x.slice(8, 12))) { anni.add(x.slice(8, 12)); scelte.push(x); }
  return scelte.slice(0, quante);
}
export async function cercaNellIndice(pezzo, raccolta, host) {
  const base = `${BASE}cc-index/collections/${raccolta}/indexes/`, u = base + 'cluster.idx', k = surt(host), dec = new TextDecoder('latin1');
  let lo = 0, hi = (await pezzo(u, 0, 1)).totale;
  const tot = hi;
  while (hi - lo > PASSO * 4) {
    const m = Math.floor((lo + hi) / 2), t = dec.decode((await pezzo(u, m, Math.min(m + PASSO - 1, tot - 1))).byte), i = t.indexOf('\n');
    if (t.slice(i + 1, t.indexOf('\n', i + 1)) < k) lo = m; else hi = m;
  }
  const da = Math.max(0, lo - PASSO), righe = dec.decode((await pezzo(u, da, Math.min(hi + PASSO * 2, tot - 1))).byte).split('\n').slice(da ? 1 : 0, -1);
  let q = righe.findIndex((r) => r >= k);
  if (q < 0) q = righe.length;
  const pagine = [];
  for (const r of righe.slice(Math.max(0, q - 1), q + 1)) {
    const [, file, off, len] = r.split('\t');
    if (!len) continue;
    const testo = dec.decode(await scompatta((await pezzo(base + file, +off, +off + +len - 1)).byte));
    for (const l of testo.split('\n')) if (l.startsWith(k)) {
      const v = JSON.parse(l.slice(l.indexOf('{')));
      if (v.status === '200' && /html/.test(v['mime-detected'] || v.mime || '')) pagine.push({ inizio: l[k.length] === ' ', quando: l.split(' ')[1], url: v.url, file: v.filename, da: +v.offset, lungo: +v.length });
    }
  }
  // La pagina iniziale più recente; se manca, la pagina interna con l'indirizzo più corto: il piè di pagina di solito è lo stesso.
  return migliore(pagine);
}
const migliore = (p) => p.filter((x) => x.inizio).sort((a, b) => b.quando.localeCompare(a.quando))[0] || p.sort((a, b) => a.url.length - b.url.length)[0] || null;
export async function scompatta(gz) { return new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
export const indirizzoPezzo = (p) => [BASE + p.file, p.da, p.da + p.lungo - 1];
