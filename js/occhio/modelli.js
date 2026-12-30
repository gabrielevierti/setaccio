// I modelli: da dove vengono, quanto pesano, che impronta devono avere. Quelli grandi si scaricano una volta sola.
const HF = 'https://huggingface.co/';
const CLIP = HF + 'Xenova/clip-vit-large-patch14/resolve/c307790166907339eed5a9a53a249af534102536/onnx/';
const GEO = HF + 'Xenova/geoclip-large-patch14/resolve/ae27bf552f1bdbfce265b813f5c2901aea336d37/onnx/';
const OCR = 'https://huggingface.co/snowfluke/ppu-paddle-ocr-models/resolve/main/recognition/multi/';
const qui = (f) => new URL('../../vendor/ocr/' + f, import.meta.url).href;

export const MODELLI = {
  // GeoCLIP: gli occhi (CLIP ViT-L/14) e la mappa dei luoghi. Licenza MIT.
  'vista-gpu': { url: CLIP + 'vision_model_q4f16.onnx', byte: 173140193, sha256: '46c54f1fdabca466ed8f02967347d5070c8a05211f93f2e390140befc26c441f' },
  'vista-cpu': { url: CLIP + 'vision_model_q4.onnx', byte: 194443343, sha256: '44b58d41e61a6307ca4984ab5029ea28f3a1669a1d2b189d478dfbe8d86bc192' },
  'luoghi-gpu': { url: GEO + 'location_model_fp16.onnx', byte: 18914915, sha256: '33a69e22b6b91331327f01621ed93c1e022de98e5df9b2303771f48b15cbb645' },
  'luoghi-cpu': { url: GEO + 'location_model_int8.onnx', byte: 9515134, sha256: 'c605968905a634392587673203a75e87b912e61dcb6b8a63d6c94998d7a295f2' },
  // PaddleOCR: trova le scritte e le legge. Licenza Apache 2.0. I primi due stanno in questo repository.
  trova: { url: qui('trova.onnx'), byte: 9880512 },
  leggi: { url: qui('leggi.onnx'), byte: 21159378 },
  cirillico: { url: OCR + 'cyrillic/v5/cyrillic_PP-OCRv5_mobile_rec_infer.onnx', byte: 8073294, sha256: '0d91040605ef7bdca6868fad6cad1664840d031e9f6d40d54607df5b50fa280a', lettere: OCR + 'cyrillic/v5/ppocrv5_cyrillic_dict.txt' },
  arabo: { url: OCR + 'arabic/v5/arabic_PP-OCRv5_mobile_rec_infer.onnx', byte: 8023442, sha256: 'b58f7d1cc7200566aae1d56ac26c17942881958ed100ac5a07d9a6e67150cbef', lettere: OCR + 'arabic/v5/ppocrv5_arabic_dict.txt' },
  greco: { url: OCR + 'el/v5/el_PP-OCRv5_mobile_rec_infer.onnx', byte: 7833230, sha256: '54235f471b1ca8e356c48673125e0b14e4823496cd7bb583b24fb8808dbcd9c4', lettere: OCR + 'el/v5/ppocrv5_el_dict.txt' },
  coreano: { url: OCR + 'korean/v5/korean_PP-OCRv5_mobile_rec_infer.onnx', byte: 13443278, sha256: 'ee0dfde503d787c91fd0455daae2eb85311b4b5bdcddf85a54d8c1e0adc157de', lettere: OCR + 'korean/v5/ppocrv5_korean_dict.txt' },
  thailandese: { url: OCR + 'th/v5/th_PP-OCRv5_mobile_rec_infer.onnx', byte: 7915510, sha256: '6f07aa2af58713da04b4bdaf1524588d8051fc734db5a1ad7b7a65c1e7c7ec18', lettere: OCR + 'th/v5/ppocrv5_th_dict.txt' },
  devanagari: { url: OCR + 'devanagari/v5/devanagari_PP-OCRv5_mobile_rec_infer.onnx', byte: 7936806, sha256: '932e2d53fafdfd929131c4e20133f49901288e8ec1ba03b18317a4780b21f3ce', lettere: OCR + 'devanagari/v5/ppocrv5_devanagari_dict.txt' },
};
// Quale modello di lettura serve per le lingue di un paese (codici ISO 639-3 di dati/paesi.json).
export const SCRITTURE = { cirillico: ['rus', 'ukr', 'bel', 'bul', 'srp', 'mkd', 'kaz', 'kir', 'mon', 'tgk'], arabo: ['ara', 'fas', 'prs', 'pus', 'urd', 'ckb'], greco: ['ell'], coreano: ['kor'], thailandese: ['tha'], devanagari: ['hin', 'nep'] };

const DEPOSITO = 'setaccio-modelli-1';
export async function presente(nome) { try { return Boolean(await (await caches.open(DEPOSITO)).match(MODELLI[nome].url)); } catch { return false; } }
export async function butta() { try { return await caches.delete(DEPOSITO); } catch { return false; } }

// Scarica (o riprende dalla memoria del browser) e controlla l'impronta: un modello cambiato non parte.
export async function prendi(nome, avanza = () => {}) {
  const m = MODELLI[nome];
  let c = null;
  try { c = await caches.open(DEPOSITO); const r = await c.match(m.url); if (r) return new Uint8Array(await r.arrayBuffer()); } catch { /* navigazione privata: si scarica ogni volta */ }
  let r;
  try { r = await fetch(m.url); } catch { throw new Error('Non riesco a scaricare il modello: controlla la connessione.'); }
  if (!r.ok) throw new Error(`Il deposito dei modelli non risponde (errore ${r.status}).`);
  const b = new Uint8Array(m.byte), l = r.body.getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await l.read();
    if (done) break;
    if (n + value.length > b.length) throw new Error('Il modello scaricato è diverso da quello atteso.');
    b.set(value, n); n += value.length; avanza(n, m.byte);
  }
  if (n !== m.byte) throw new Error('Il modello non è arrivato intero: riprova.');
  if (m.sha256) {
    const i = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
    if (i !== m.sha256) throw new Error('Il modello scaricato è diverso da quello atteso: non lo uso.');
    try { await c?.put(m.url, new Response(b, { headers: { 'content-type': 'application/octet-stream' } })); } catch { /* spazio finito: va bene lo stesso */ }
  }
  return b;
}
