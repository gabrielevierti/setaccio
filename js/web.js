// Cercare una foto sul web: il browser la consegna direttamente al sito scelto, in una scheda nuova. Senza i dati nascosti.
import { avviso, h } from './base.js';
import { tela } from './esami/foto.js';
const SITI = {
  lens: { nome: 'Google Lens', url: () => `https://lens.google.com/v3/upload?hl=it&re=df&ep=gisbubb&st=${Date.now()}`, campo: 'encoded_image', pagina: 'https://lens.google.com/' },
  bing: { nome: 'Bing', url: () => 'https://www.bing.com/images/search?view=detailv2&iss=sbiupload&FORM=SBIIDP&sbisrc=ImgPicker', testo: 'imageBin', pagina: 'https://www.bing.com/visualsearch' },
  tineye: { nome: 'TinEye', url: () => 'https://tineye.com/search', campo: 'image', pagina: 'https://tineye.com/' },
  yandex: { nome: 'Yandex', pagina: 'https://yandex.com/images/' },
};
export const SITI_FOTO = Object.entries(SITI).map(([id, s]) => [id, s.nome]);
const png = (c) => new Promise((ok) => c.toBlob(ok, 'image/png'));
// Si prepara prima del clic: il browser accetta copia e scheda nuova solo subito dopo.
export function prepara(bitmap, q) { const c = tela(bitmap, 1400, q); return { jpeg: c.toDataURL('image/jpeg', 0.9), png: png(c) }; }
export async function cercaFoto(id, pronta) {
  const s = SITI[id];
  let copiata = false;
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': pronta.png })]); copiata = true; } catch { /* resta l'invio diretto */ }
  if (s.url) {
    const f = h('form', { method: 'post', enctype: 'multipart/form-data', target: '_blank', rel: 'noopener', action: s.url(), hidden: true });
    if (s.testo) f.append(h('input', { type: 'hidden', name: s.testo, value: pronta.jpeg.split(',')[1] }));
    else { const d = new DataTransfer(), b = Uint8Array.from(atob(pronta.jpeg.split(',')[1]), (c) => c.charCodeAt(0)); d.items.add(new File([b], 'foto.jpg', { type: 'image/jpeg' })); const i = h('input', { type: 'file', name: s.campo }); i.files = d.files; f.append(i); }
    document.body.append(f); f.submit(); setTimeout(() => f.remove(), 2000);
    return avviso(copiata ? `Foto mandata a ${s.nome}. Se la pagina non la mostra, incollala lì: è già copiata.` : `Foto mandata a ${s.nome}.`);
  }
  const w = window.open(s.pagina, '_blank'); if (w) w.opener = null;
  avviso(copiata ? `Foto copiata: su ${s.nome} tocca la fotocamera e incolla.` : `Il browser non mi lascia copiare la foto: su ${s.nome} caricala a mano.`);
}
