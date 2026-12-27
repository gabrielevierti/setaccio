import { leggi, pacchetto, scaricaFile } from './motore/archivio.js';
import { corpo } from './motore/rapporto.js';
const id = decodeURIComponent(location.hash.slice(1));
const dico = (t) => { const p = document.createElement('p'); p.textContent = t; document.body.replaceChildren(p); };
try {
  const r = await leggi(id);
  if (!r) dico('Questo rapporto non è in questo browser. Le ricerche si aprono solo dal dispositivo e dal browser dove le hai fatte.');
  else {
    document.title = `Rapporto su ${r.dati.valore}`;
    document.body.innerHTML = corpo(r.dati, r.impronta, r.file);  // corpo() rende innocuo tutto il testo che viene da fuori
    const barra = document.createElement('div'), bottone = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; barra.append(b); };
    barra.className = 'barra';
    bottone('Stampa o salva PDF', () => print());
    bottone('Scarica tutto', async () => scaricaFile(await pacchetto(id)));
    document.body.prepend(barra);
  }
} catch (e) { dico(e.message); }
addEventListener('hashchange', () => location.reload());
