// Archivio dei casi e impostazioni.
import { $, avviso, data, finestra, fuori, h, nome, numero } from './base.js';
import * as K from './caso.js';
import { VISTA } from './esami/foto.js';
import * as vecchie from './motore/archivio.js';
import { chiavi as leggiChiavi, ponte, salvaChiave, salvaPonte } from './motore/rete.js';
import * as sanzioni from './motore/sanzioni.js';
import { butta } from './occhio/modelli.js';
import { luogoPronto, PESO_LUOGO } from './occhio/occhio.js';

function togli(f) { const b = h('button', { type: 'button', onclick: async () => { if (b.dataset.certo) { try { await f(); b.closest('li').remove(); } catch (e) { avviso(e.message); } } else { b.dataset.certo = '1'; b.textContent = 'Elimina davvero'; setTimeout(() => { delete b.dataset.certo; b.textContent = 'Elimina'; }, 4000); } } }, 'Elimina'); return b; }
const quando = (q) => new Date(q).toLocaleString('it-IT', { dateStyle: 'long', timeStyle: 'short' });
export async function archivio() {
  let c = [], v = [];
  try { c = await K.elenco(); v = await vecchie.elenco(); } catch (e) { avviso(e.message); }
  const scarica = (f) => async (e) => { e.target.disabled = true; try { vecchie.scaricaFile(await f()); } catch (x) { avviso(x.message); } e.target.disabled = false; };
  finestra(h('h2', {}, 'Archivio'), h('p', {}, 'I casi restano in questo browser, su questo dispositivo. Scarica quelli che vuoi tenere: se non apri Setaccio per settimane, il browser può cancellarli.'),
    c.length ? h('ul.casi', {}, c.map((k) => h('li', {}, h('div', {}, h('button.testo', { type: 'button', onclick: async () => { try { await K.apri(k.id); $('#finestra').close(); } catch (e) { avviso(e.message); } } }, k.nome), h('small', {}, `${k.quanti === 1 ? 'Un reperto' : k.quanti + ' reperti'}, ${quando(k.quando)}`)), h('button', { type: 'button', onclick: scarica(() => vecchie.pacchettoCaso(k.id)) }, 'Scarica'), togli(() => K.cancella(k.id))))) : h('p', {}, 'Ancora nessun caso.'),
    v.length ? [h('h3', {}, 'Ricerche della versione precedente'), h('ul.casi', {}, v.map((k) => h('li', {}, h('div', {}, h('a', { href: `rapporto.html#${k.id}`, target: '_blank' }, k.valore), h('small', {}, quando(k.quando))), h('button', { type: 'button', onclick: scarica(() => vecchie.pacchetto(k.id)) }, 'Scarica'), togli(() => vecchie.elimina(k.id)))))] : '');
}
const CHIAVI = [['shodan', 'Funziona già senza chiave, con porte e falle note. La scheda completa richiede un account a pagamento.', 'https://account.shodan.io'], ['whoxy', 'Storico degli intestatari dei domini. A consumo.', 'https://www.whoxy.com']];
const DI_PONTE = [['censys', 'Account gratuito. Aggiunge i servizi accesi su ogni IP.', 'https://platform.censys.io'], ['urlscan', 'Con il ponte funziona già senza chiave, sugli ultimi 30 giorni.', 'https://urlscan.io'], ['publicwww', 'Serve un piano a pagamento.', 'https://publicwww.com/api'], ['opencorporates', 'Gratuita solo per progetti a dati aperti.', 'https://api.opencorporates.com/documentation/API-Reference']];
export async function impostazioni() {
  const mie = leggiChiavi(), po = ponte(), s = await sanzioni.stato(), pronto = await luogoPronto(), fatto = (ok, t) => { avviso(ok ? t : 'Il browser non mi lascia salvare: forse sei in navigazione privata.'); impostazioni(); };
  const riga = ([id, testo, dove]) => { const c = h('input', { type: 'password', autocomplete: 'off', placeholder: mie[id] ? 'Chiave salvata' : 'Incolla la chiave', 'aria-label': `Chiave di ${nome(id)}` }); return h('div.voce', {}, h('div', {}, h('h3', {}, nome(id)), h('p', {}, testo, ' ', fuori(dove, 'Vai al sito'))), h('form', { onsubmit: (e) => { e.preventDefault(); if (c.value.trim()) fatto(salvaChiave(id, c.value), `${nome(id)} collegato.`); } }, c, h('button', {}, 'Salva'), mie[id] && h('button', { type: 'button', onclick: () => fatto(salvaChiave(id, ''), `Chiave di ${nome(id)} tolta.`) }, 'Togli'))); };
  const barra = h('div.barra', { hidden: true }, h('i')), detto = h('p', {}, s.pronto ? `${numero(s.voci)} nomi, elenco del ${data(s.versione)}. La ricerca avviene qui: i nomi non escono.` : 'Scaricalo una volta e ogni azienda viene controllata da sola. La ricerca avviene qui: i nomi non escono.');
  const scarica = h('button', { type: 'button', onclick: async () => { scarica.disabled = true; barra.hidden = false; try { await sanzioni.scarica((n, t) => { barra.firstChild.style.width = `${t ? Math.min(100, n / t * 100) : 50}%`; }); avviso('Elenco pronto.'); impostazioni(); } catch (e) { avviso(e.message); scarica.disabled = false; barra.hidden = true; } } }, s.pronto ? 'Aggiorna' : 'Scarica, circa 12 MB');
  const u = h('input', { type: 'text', inputmode: 'url', value: po?.url || '', placeholder: 'https://setaccio-ponte.….workers.dev', 'aria-label': 'Indirizzo del ponte' }), w = h('input', { type: 'password', autocomplete: 'off', value: po?.parola || '', placeholder: 'Parola segreta', 'aria-label': 'Parola segreta del ponte' });
  const collega = async (e) => {
    e.preventDefault();
    let url; try { url = new URL(u.value.trim()); if (url.protocol !== 'https:') throw 0; } catch { return avviso('L\'indirizzo del ponte deve cominciare con https://'); }
    try { const r = await fetch(new URL('/prova', url), { headers: { 'X-Setaccio': w.value }, signal: AbortSignal.timeout(12000) }), t = (await r.text()).slice(0, 80); if (!r.ok || t !== 'ok') return avviso(r.headers.get('X-Ponte') === 'rifiuto' ? `Il ponte ha rifiutato: ${t}` : 'Questo indirizzo non è un ponte di Setaccio.'); } catch { return avviso('Il ponte non risponde: controlla l\'indirizzo.'); }
    fatto(salvaPonte({ url: url.origin, parola: w.value }), 'Ponte collegato.');
  };
  finestra(h('h2', {}, 'Impostazioni'),
    h('div.voce', {}, h('div', {}, h('h3', {}, 'Stima del luogo dalle foto'), h('p', {}, pronto ? 'Il modello è su questo dispositivo: ogni foto senza posizione viene esaminata da sola.' : `Modello da ${PESO_LUOGO} MB, da scaricare una volta sola. Le foto non escono dal dispositivo.`)), h('div', {}, pronto ? h('button', { type: 'button', onclick: async () => { await butta(); VISTA.si = false; impostazioni(); } }, 'Elimina il modello') : h('button', { type: 'button', onclick: () => { VISTA.si = !VISTA.si; impostazioni(); } }, VISTA.si ? 'Non scaricarlo' : 'Scaricalo alla prossima foto'))),
    h('div.voce', {}, h('div', {}, h('h3', {}, 'Elenchi delle sanzioni'), detto, barra), h('div', {}, scarica)), CHIAVI.map(riga),
    h('div.voce', {}, h('div', {}, h('h3', {}, 'Ponte'), h('p', {}, 'Facoltativo. Un piccolo servizio tuo su Cloudflare, gratuito, che interroga i siti che non rispondono ai browser: urlscan, VIES, registro .it, Censys. ', fuori('https://github.com/gabrielevierti/setaccio/tree/main/ponte', 'Come si fa'))), h('form.alta', { onsubmit: collega }, u, w, h('button', {}, 'Collega'), po && h('button', { type: 'button', onclick: () => fatto(salvaPonte(null), 'Ponte scollegato.') }, 'Togli'))), po ? DI_PONTE.map(riga) : '',
    h('h3', {}, 'Che cosa esce da questo dispositivo'), h('p', {}, 'Foto, video e documenti restano qui. Alle fonti arriva solo quello che cerchi: un nome, un sito, delle coordinate. Una foto parte solo quando premi tu il nome di un motore di ricerca. Se cerchi un dominio, il sito non viene contattato, a meno che tu non chieda la schermata.'));
}
