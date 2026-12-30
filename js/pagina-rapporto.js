import { leggi, pacchetto, pacchettoCaso, rapportoCaso, scaricaFile } from './motore/archivio.js';
import { corpo } from './motore/rapporto.js';
const chiede = decodeURIComponent(location.hash.slice(1)), caso = /^caso=/.test(chiede), id = chiede.replace(/^caso=/, '');
const dico = (t) => { const p = document.createElement('p'); p.textContent = t; document.body.replaceChildren(p); };
try {
  const r = caso ? await rapportoCaso(id) : await leggi(id);
  if (!r) dico('Questo rapporto non è in questo browser. Le ricerche si aprono solo dal dispositivo e dal browser dove le hai fatte.');
  else {
    document.body.innerHTML = caso ? r : corpo(r.dati, r.impronta, r.file);  // il testo che viene da fuori è già reso innocuo
    document.title = `Rapporto su ${document.querySelector('h1')?.textContent || id}`;
    const barra = document.createElement('div'), bottone = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; barra.append(b); };
    barra.className = 'barra';
    bottone('Stampa o salva PDF', () => print());
    bottone('Scarica tutto', async () => scaricaFile(await (caso ? pacchettoCaso(id) : pacchetto(id))));
    document.body.prepend(barra);
  }
} catch (e) { dico(e.message); }
addEventListener('hashchange', () => location.reload());
