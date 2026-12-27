import { $, avviso, azzeraVaglio, data, fuori, h, numero, segna, tocco, vaglio } from './base.js';
import { adesso, salva as archivia } from './motore/archivio.js';
import * as servizi from './motore/luoghi.js';
import { impronta as sha256 } from './motore/rete.js';
import { istante, sole, verso } from './sole.js';

const DOVE = { lens: ['Google Lens', 'https://lens.google.com/'], yandex: ['Yandex', 'https://yandex.com/images/'] };
let giro = 0;

export function mostra() {
  azzeraVaglio('foto');
  vaglio.clic = null;
  if (!$('#p-foto').dataset.piena) vuota();
}
function vuota() {
  const scelta = h('input', { type: 'file', accept: 'image/*,.heic,.heif', hidden: true, onchange: (e) => e.target.files[0] && apriFoto(e.target.files[0]) });
  $('#p-foto').replaceChildren(h('h1', {}, 'Foto'), h('p', {}, 'La foto resta su questo dispositivo: esce solo se la passi tu a Lens o Yandex.'),
    h('button.lascia', { type: 'button', style: { width: '100%' }, onclick: () => scelta.click() }, h('strong', {}, tocco ? 'Scegli una foto' : 'Trascina qui una foto, oppure scegli un file'), tocco ? '' : h('span', {}, 'Puoi anche incollarla con ⌘V')), scelta,
    diRete());
}
function diRete() {  // una foto già su internet si cerca con il suo indirizzo, senza copiarla
  const esito = h('div.riga'), url = h('input', { type: 'text', inputmode: 'url', placeholder: 'https://…/immagine.jpg', oninput: () => {
    const u = url.value.trim(), ok = /^https?:\/\/\S+\.\S+/.test(u);
    esito.replaceChildren(...(ok ? [h('a.bottone', { href: `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(u)}`, target: '_blank', rel: 'noopener' }, 'Cercala su Google Lens'),
      h('a.bottone', { href: `https://yandex.com/images/search?rpt=imageview&url=${encodeURIComponent(u)}`, target: '_blank', rel: 'noopener' }, 'Cercala su Yandex')] : []));
  } });
  return h('div', { style: { marginTop: '22px' } }, h('label.uno', {}, 'La foto è già su internet? Incolla il suo indirizzo', url), esito);
}

const NOMI_FILE = [
  [/^IMG-(\d{4})(\d\d)(\d\d)-WA\d+/i, 'WhatsApp per Android', 'il giorno in cui è stata ricevuta o inviata'], [/^WhatsApp Image (\d{4})-(\d\d)-(\d\d)/i, 'WhatsApp', 'il giorno in cui è stata scaricata'],
  [/^photo_(\d{4})-(\d\d)-(\d\d)/i, 'Telegram', 'il giorno in cui è stata salvata'], [/^signal-(\d{4})-(\d\d)-(\d\d)/i, 'Signal', 'il giorno in cui è stata salvata'],
  [/^PXL_(\d{4})(\d\d)(\d\d)_/i, 'un telefono Google Pixel', 'il giorno dello scatto, in ora UTC'], [/^(?:Screenshot|Schermata|Istantanea)[ _-]*(\d{4})-?(\d\d)-?(\d\d)/i, 'uno screenshot', 'il giorno della cattura'],
  [/^(\d{4})(\d\d)(\d\d)_\d{6}/, 'un telefono Android', 'il giorno dello scatto'], [/^FB_IMG_/i, 'Facebook'], [/^\d+_\d+_\d+_n\.jpe?g$/i, 'Facebook o Instagram'],
];
export function dalNome(n) {
  for (const [r, chi, che] of NOMI_FILE) {
    const m = r.exec(n);
    if (!m) continue;
    if (!m[1]) return { chi };
    if (+m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) return { chi, che, giorno: `${m[1]}-${m[2]}-${m[3]}` };
  }
  return null;
}
const RITOCCO = /photoshop|lightroom|gimp|snapseed|picsart|canva|facetune|affinity|pixelmator|vsco|meitu|remini/i;

export async function apriFoto(file) {
  location.hash = '#foto';
  const io = ++giro, p = $('#p-foto');
  p.dataset.piena = '1';
  azzeraVaglio('foto');
  const fatti = [], note = [], iniziata = adesso();
  const url = URL.createObjectURL(file);
  const img = h('img', { alt: 'La foto caricata', draggable: 'false' });
  const taglio = h('div.taglio', { hidden: true });
  const quadro = h('div.quadro', {}, img, taglio);
  const colFatti = h('dl'), colNote = h('ul.note'), dopo = h('ul.passi');
  const bottoni = Object.entries(DOVE).map(([id, [n]]) => h('button.forte', { type: 'button', onclick: () => copia(id) }, `Copia e apri ${n}`));
  const condividi = tocco && navigator.canShare ? h('button', { type: 'button', onclick: () => manda() }, 'Condividi') : '';
  const ritagliaB = tocco ? h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => ritaglia(!ritaglio) }, 'Scegli un particolare') : '';
  const suggerimento = h('small', {}, tocco ? 'Dopo la copia, nella pagina che si apre tieni premuto nella casella e tocca Incolla.' : 'Trascina sulla foto per cercare solo un particolare: un\'insegna, un campanile.');
  let ritaglio = !tocco;
  const ritaglia = (si) => { ritaglio = si; quadro.style.touchAction = si ? 'none' : 'auto'; quadro.style.cursor = si ? 'crosshair' : 'default'; ritagliaB.setAttribute?.('aria-pressed', String(si)); if (ritagliaB) ritagliaB.textContent = si ? 'Trascina il dito sulla foto' : r ? 'Scegli un altro particolare' : 'Scegli un particolare'; };
  const salvaB = h('button', { type: 'button', onclick: salva }, 'Rapporto');
  p.replaceChildren(h('h1', {}, file.name), h('p', {}, h('button.testo', { type: 'button', onclick: () => { delete p.dataset.piena; giro++; vuota(); } }, 'Cambia foto')),
    h('div.duefoto', {}, h('div', {}, quadro, h('div.riga', {}, bottoni, condividi, ritagliaB, salvaB), suggerimento),
      h('div', {}, colNote, h('section.gruppo', {}, h('h2', {}, 'Che cosa dice il file'), colFatti), h('section', {}, h('h2', {}, 'E adesso'), dopo))));

  const fatto = (gruppo, chiave, valore, nota = '', fonti = ['file'], mostra = null) => {
    if (valore == null || valore === '' || io !== giro) return;
    fatti.push({ gruppo, chiave, valore: String(valore), nota, fonti });
    colFatti.append(h('div.fatto', { style: { gridTemplateColumns: '150px minmax(0,1fr)' } }, h('dt', {}, chiave), h('dd', {}, mostra || valore, nota && h('small', {}, ' ' + nota))));
  };
  const nota = (livello, testo) => { if (io !== giro) return; note.push({ livello, testo }); colNote.append(h('li.' + livello, {}, testo)); };
  segna('lens', 'link'); segna('yandex', 'link');
  vaglio.clic = (id) => (DOVE[id] ? (copia(id), true) : false);

  // ritaglio
  let r = null;
  const rel = (e) => { const b = img.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (e.clientY - b.top) / b.height))]; };
  quadro.addEventListener('pointerdown', (e) => {
    if (!img.naturalWidth || !ritaglio) return;
    const [x0, y0] = rel(e);
    quadro.setPointerCapture(e.pointerId);
    r = null; taglio.hidden = true;
    const muovi = (m) => {
      const [x, y] = rel(m);
      r = { x: Math.min(x, x0), y: Math.min(y, y0), w: Math.abs(x - x0), h: Math.abs(y - y0) };
      if (r.w < 0.02 || r.h < 0.02) { r = null; taglio.hidden = true; return; }
      taglio.hidden = false;
      const b = img.getBoundingClientRect(), q = quadro.getBoundingClientRect();
      Object.assign(taglio.style, { left: b.left - q.left + r.x * b.width + 'px', top: b.top - q.top + r.y * b.height + 'px', width: r.w * b.width + 'px', height: r.h * b.height + 'px' });
    };
    const su = () => { quadro.removeEventListener('pointermove', muovi); quadro.removeEventListener('pointerup', su); Object.values(DOVE).forEach(([n], i) => { bottoni[i].textContent = r ? `Copia il riquadro e apri ${n}` : `Copia e apri ${n}`; }); if (tocco) ritaglia(false); prepara(); };
    quadro.addEventListener('pointermove', muovi); quadro.addEventListener('pointerup', su);
  });
  const tela = (max, q) => {
    const z = q || { x: 0, y: 0, w: 1, h: 1 }, W = img.naturalWidth, H = img.naturalHeight, k = Math.min(1, max / Math.max(z.w * W, z.h * H));
    const c = h('canvas', { width: Math.max(1, Math.round(z.w * W * k)), height: Math.max(1, Math.round(z.h * H * k)) });
    c.getContext('2d').drawImage(img, z.x * W, z.y * H, z.w * W, z.h * H, 0, 0, c.width, c.height);
    return c;
  };
  // Il PNG si prepara prima: il browser accetta copia e nuova pagina solo subito dopo il clic. Senza dati nascosti.
  let pronto = null;
  const prepara = () => { const p = pronto = new Promise((ok, no) => tela(2000, r).toBlob((b) => (b ? ok(b) : no(new Error('vuota'))), 'image/png')); p.catch(() => {}); };
  const niente = () => avviso('Questo browser non sa mostrare la foto: aprila con Safari o convertila in JPEG.');
  async function copia(id) {
    const [n, url] = DOVE[id];
    if (!img.naturalWidth) return niente();
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': pronto })]); } catch { return avviso('Il browser non mi lascia copiare la foto: tocca una volta la pagina e riprova.'); }
    const w = window.open(url, '_blank');
    if (w) w.opener = null;
    avviso(w ? `Foto copiata. Su ${n} ${tocco ? 'tieni premuto nella casella e tocca Incolla' : 'premi ⌘V'}${id === 'yandex' ? ', dopo aver toccato la fotocamera' : ''}.` : `Foto copiata, ma il browser ha bloccato ${n}: consenti i popup per questo sito.`);
  }
  async function manda() {
    if (!img.naturalWidth) return niente();
    try { const f = new File([await pronto], 'foto.png', { type: 'image/png' }); if (!navigator.canShare({ files: [f] })) throw new Error('no'); await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') avviso('Qui la condivisione non funziona: usa Copia.'); }
  }
  async function salva() {
    const vai = apriRapporto();
    try {
      vai(await archivia({ tipo: 'foto', valore: file.name, inizio: iniziata, fine: adesso(), breve: '', blocchi: [], fonti: {}, note: note.map((n) => ({ ...n, fonte: '' })), fatti: fatti.map((f) => ({ ...f, fonti: f.fonti.map((id) => ({ id })) })),
        foto: img.naturalWidth ? { nome: file.name, anteprima: tela(1100).toDataURL('image/jpeg', 0.85) } : null }));
    } catch (e) { vai(); avviso(e.message); }
  }

  const pronta = new Promise((ok) => { img.onload = () => ok(true); img.onerror = () => ok(false); });
  img.src = url;
  const byte = await file.arrayBuffer();
  const visibile = await pronta;
  if (io !== giro) return;
  if (!visibile) { quadro.replaceChildren(h('p', { style: { padding: '60px 24px', textAlign: 'center' } }, 'Il browser non sa mostrare questo formato. I dati del file li leggo lo stesso; per vederla apri Setaccio con Safari.')); quadro.style.cursor = 'default'; }
  if (visibile) prepara();
  let x = {};
  try { x = await window.exifr.parse(byte, { tiff: true, exif: true, gps: true, iptc: true, xmp: true, icc: false, reviveValues: false, translateValues: true }) || {}; } catch { /* nessun dato leggibile */ }
  if (io !== giro) return;
  const scatto = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/.exec(x.DateTimeOriginal || x.CreateDate || '');
  if (visibile) fatto('file', 'Dimensioni', `${img.naturalWidth} × ${img.naturalHeight}`, file.size < 1e5 ? `${numero(file.size / 1e3)} kB` : `${numero(file.size / 1e6, 1)} MB`);
  fatto('file', 'Scattata il', scatto && `${data(`${scatto[1]}-${scatto[2]}-${scatto[3]}`)}, ${scatto[4]}:${scatto[5]}`, scatto && (x.OffsetTimeOriginal ? `fuso ${x.OffsetTimeOriginal}` : 'ora della macchina, il fuso non è scritto'));
  fatto('file', 'Macchina', [x.Make, x.Model].filter(Boolean).join(' ').replace(/^(\S+) \1/i, '$1'), typeof x.LensModel === 'string' ? x.LensModel : '');
  fatto('file', 'Programma', x.Software || x.CreatorTool, /apple/i.test(x.Make || '') && /^\d+(\.\d+)*$/.test(x.Software || '') ? 'versione di iOS' : '');
  fatto('file', 'Autore indicato', typeof x.Artist === 'string' ? x.Artist : '');
  const gps = Number.isFinite(x.latitude) && Number.isFinite(x.longitude) && (x.latitude || x.longitude) ? [x.latitude, x.longitude] : null;
  const dirv = Number(x.GPSImgDirection);
  if (gps) {
    const c = gps.map((v) => v.toFixed(6)).join(', ');
    fatto('luogo', 'Coordinate', c, Number.isFinite(dirv) ? `guardava verso ${verso(dirv)} (${Math.round(dirv)}°)` : '', ['file'], h('a', { href: `#luogo=${gps[0].toFixed(6)},${gps[1].toFixed(6)}${scatto ? `,${scatto[1]}-${scatto[2]}-${scatto[3]}T${scatto[4]}:${scatto[5]}` : ''}` }, c));
  }
  const impronta = await sha256(byte);
  fatto('file', 'Impronta SHA-256', impronta, '', ['file'], h('code', { style: { fontSize: '12px', overflowWrap: 'anywhere' } }, impronta));

  const dn = dalNome(file.name);
  if (dn) nota('info', dn.giorno ? `Dal nome sembra arrivare da ${dn.chi}: ${data(dn.giorno)} è ${dn.che}.` : `Dal nome sembra arrivare da ${dn.chi}.`);
  if (!x.Make && !scatto && !gps) nota('info', 'Nessun dato di scatto: WhatsApp, Instagram e gli altri social li cancellano. Se puoi, fatti mandare il file originale come documento.');
  if (!gps && !dn && /iPhone|iPad/.test(navigator.userAgent)) nota('info', 'Su iPhone anche il selettore può togliere la posizione: quando scegli la foto, guarda in Opzioni.');
  if (RITOCCO.test(x.Software || '') || RITOCCO.test(x.CreatorTool || '')) nota('attenzione', `È passata da ${x.Software || x.CreatorTool}: può essere stata ritoccata.`);
  const grezzo = new TextDecoder('latin1').decode(byte.slice(0, 3e6));
  if (/trainedAlgorithmicMedia/i.test(grezzo)) nota('attenzione', 'I dati del file dichiarano un\'immagine creata con l\'intelligenza artificiale.');
  else if (/c2pa/.test(grezzo)) nota('info', 'Contiene credenziali C2PA, la firma di chi l\'ha creata: si leggono su contentcredentials.org/verify.');

  const passo = (...f) => dopo.append(h('li', {}, ...f));
  if (gps) {
    passo(h('a', { href: colFatti.querySelector('a').getAttribute('href') }, 'Apri il punto sulla mappa'), ' con ombre, meteo e dintorni.');
    try {
      const a = await servizi.indirizzo(...gps);
      fatto('luogo', 'Indirizzo', a.nome, '', ['mappa']);
    } catch (e) { nota('info', `Indirizzo non trovato. ${e.message}`); }
    if (scatto && io === giro) {
      const g = `${scatto[1]}-${scatto[2]}-${scatto[3]}`, minuti = +scatto[4] * 60 + +scatto[5];
      try {
        const m = await servizi.meteo(...gps, g);
        const o = m.ore.find((v) => v.ora === +scatto[4]);
        const s = sole(istante(g, minuti, m.fuso), ...gps);
        if (o) fatto('luogo', 'Meteo a quell\'ora', `${o.cielo}, ${numero(o.gradi)} °C`, `nuvole ${o.nuvole}%, pioggia ${numero(o.pioggia, 1)} mm`, ['meteo']);
        fatto('luogo', 'Sole a quell\'ora', s.vista > 0 ? `alto ${numero(s.vista)}°, verso ${verso(s.az)}` : 'sotto l\'orizzonte', s.vista > 0 ? `le ombre cadono verso ${verso(s.az + 180)}` : '', ['calcolo']);
        segna('suncalc', 'ok', '', 'calcolato qui');
        if (s.vista < -4) nota('attenzione', 'All\'ora scritta nel file lì era buio. Se nella foto è giorno, l\'ora o il luogo sono sbagliati.');
      } catch (e) { nota('info', `Meteo non disponibile. ${e.message}`); }
    }
  } else {
    passo('Si legge un cartello? ', h('a', { href: '#indizi' }, 'Scrivilo negli Indizi'), ' e restringi i paesi.');
    passo('Si vedono una fontana e un tram? ', h('a', { href: '#luogo' }, 'Cerca sulla mappa'), ' dove stanno vicini.');
    passo('Hai già un luogo? ', h('a', { href: '#luogo' }, 'Misura l\'ombra'), ' e trova l\'ora.');
    passo('Confronta paletti, targhe e strisce su ', fuori('https://geohints.com', 'GeoHints'), '.');
  }
}
// La pagina nuova va aperta subito, dentro il clic; l'indirizzo arriva quando il salvataggio è finito.
export function apriRapporto() {
  const w = window.open('', '_blank');
  return (id) => { if (!id) return w?.close(); const u = new URL(`rapporto.html#${id}`, location.href.split('#')[0]).href; if (w) w.location = u; else location.href = u; };
}
