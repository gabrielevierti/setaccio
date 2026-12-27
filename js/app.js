import { $, avviso, montaVaglio, azzeraVaglio } from './base.js';
import { preparaSuffissi } from './motore/riconosci.js';
import * as ricerche from './cerca.js';
import * as foto from './foto.js';
import * as luogo from './luogo.js';
import { archivio, chiavi, indizi } from './altro.js';

const PAGINE = { cerca: ricerche.mostra, foto: foto.mostra, luogo: luogo.mostra, indizi, archivio, chiavi };
let prima = '';
function vai() {
  const [p, arg] = decodeURIComponent(location.hash.slice(1)).split('=');
  const quale = PAGINE[p] ? p : 'cerca';
  for (const k in PAGINE) $('#p-' + k).hidden = k !== quale;
  document.querySelectorAll('.banda nav a').forEach((a) => (a.hash === '#' + quale ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  document.title = quale === 'cerca' ? 'Setaccio' : `${quale[0].toUpperCase()}${quale.slice(1)}, Setaccio`;
  if (quale !== prima) scrollTo(0, 0);
  if (quale !== prima || arg) PAGINE[quale](arg);
  prima = quale;
}

try { await preparaSuffissi('dati/suffissi.dat'); } catch { avviso('Non riesco a caricare l\'elenco dei domini: ricarica la pagina.'); }
montaVaglio();
azzeraVaglio();
ricerche.preparaModulo();
addEventListener('hashchange', vai);
vai();
if ((!location.hash || location.hash === '#cerca') && matchMedia('(pointer:fine)').matches) $('#testo').focus();

// Una foto si può lasciare o incollare in qualsiasi pagina.
let sopra = 0;
const conFile = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', (e) => { if (conFile(e)) { sopra++; $('#telo').hidden = false; } });
addEventListener('dragleave', (e) => { if (conFile(e) && --sopra <= 0) { sopra = 0; $('#telo').hidden = true; } });
addEventListener('dragover', (e) => { if (conFile(e)) e.preventDefault(); });
const immagine = (f) => f && (f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|tiff?|avif)$/i.test(f.name));
addEventListener('drop', (e) => {
  if (!conFile(e)) return;
  e.preventDefault(); sopra = 0; $('#telo').hidden = true;
  const f = [...e.dataTransfer.files].find(immagine);
  if (f) foto.apriFoto(f); else avviso('Serve una foto: JPEG, PNG, HEIC o WebP.');
});
addEventListener('paste', (e) => {
  const f = [...(e.clipboardData?.files || [])].find(immagine);
  if (f) { e.preventDefault(); foto.apriFoto(f); }
});
