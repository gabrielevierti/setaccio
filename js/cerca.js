import { $, apri, avviso, azzeraVaglio, data, fuori, h, nome, segna, vaglio } from './base.js';
import { pacchetto, salva, scaricaFile } from './motore/archivio.js';
import { Indagine } from './motore/indagine.js';
import { riconosci } from './motore/riconosci.js';

const GRUPPI = [['chi', 'Chi c\'è dietro'], ['quando', 'Da quando esiste'], ['dove', 'Dove si trova'], ['collegati', 'Che cosa c\'è collegato'], ['aspetto', 'Come si presenta']];
const TIPI = { dominio: 'Dominio', ip: 'Indirizzo IP', iva: 'Partita IVA', codice: 'Codice di tracciamento', azienda: 'Azienda o ente' };
const CERCABILI = /^(Intestatario|Ragione sociale|Gruppo|Partita IVA|Indirizzi IP|Sottodomini|Altri siti|Manda verso|Ci arrivano|Siti visti|Google (Analytics|Tag|AdS))/;
let attuale;
const ricerca = { fonti: {}, clic: null };  // l'ultima ricerca, per ridipingere il vaglio quando si torna qui
const inCerca = () => !$('#p-cerca').hidden;
export function mostra() {
  azzeraVaglio(ricerca.clic ? 'rete' : '');
  vaglio.clic = ricerca.clic;
  for (const [id, [s, n]] of Object.entries(ricerca.fonti)) segna(id, s, n);
}

export function vuota() {
  const prova = (t) => h('button.testo', { type: 'button', onclick: () => cerca(t) }, t);
  $('#esito').replaceChildren(h('div.inizio', {},
    h('div', {}, h('h2', {}, 'Un sito o un IP'), h('p', {}, 'Chi c\'è dietro, da quando esiste, server, sottodomini, codici in comune con altri siti.'), prova('aranzulla.it')),
    h('div', {}, h('h2', {}, 'Un\'azienda'), h('p', {}, 'Nome o partita IVA: sede, gruppo, registri delle imprese, sanzioni.'), prova('00159560366')),
    h('div', {}, h('h2', {}, 'Una foto'), h('p', {}, 'Dati nascosti, foto uguali, luogo e ora.'), h('a', { href: '#foto' }, 'Scegli una foto')),
    h('div', {}, h('h2', {}, 'Un luogo'), h('p', {}, 'Coordinate o link di una mappa: ombre, meteo di quel giorno, che cosa c\'è intorno.'), h('a', { href: '#luogo' }, 'Apri la mappa'))));
}

const DETTO = { dominio: 'Dominio', ip: 'Indirizzo IP', iva: 'Partita IVA', codice: 'Codice di tracciamento', luogo: 'Coordinate: apro la mappa', azienda: 'Lo cerco come azienda o ente', vuoto: '' };
export function preparaModulo() {
  const t = $('#testo');
  t.addEventListener('input', () => {
    const c = riconosci(t.value);
    $('#capito').textContent = c.daEmail ? `Cerco il dominio ${c.valore}, non la persona` : c.tipo === 'dominio' ? `Dominio ${c.valore}` : c.controllo === false ? 'Partita IVA con la cifra di controllo sbagliata' : DETTO[c.tipo];
  });
  $('#modulo').addEventListener('submit', (e) => { e.preventDefault(); if (t.value.trim()) cerca(t.value.trim()); else t.focus(); });
  vuota();
}

export async function cerca(testo) {
  location.hash = '#cerca';
  $('#testo').value = testo;
  const c = riconosci(testo);
  if (c.tipo === 'luogo') { location.hash = `#luogo=${c.lat.toFixed(6)},${c.lon.toFixed(6)}`; return; }
  attuale?.ferma();
  $('#capito').textContent = '';
  ricerca.fonti = {};
  azzeraVaglio('rete');
  const v = vista(c), mia = attuale = new Indagine(c, { evento: (e) => { if (attuale === mia) v[e.t]?.(e); } });
  $('#esito').replaceChildren(v.radice);
  $('#testo').blur();
  window.scrollTo({ top: 0 });
  await mia.corri();
  if (attuale !== mia) return;
  v.fine({ breve: mia.breve(), incompleta: mia.incompleta });
  for (const b of mia.blocchi) if (b.tipo === 'schermate') for (const x of b.voci) try { const r = await mia.rete.scarica(`https://urlscan.io/screenshots/${x.id}.png`, { attesa: 12 }); x.file = r.corpo.length; await mia.prova('schermata', r); } catch { /* il rapporto esce senza questa immagine */ }
  try { v.salvata(await salva(mia.dati(), mia.prove), mia.prove.length); } catch (e) { avviso(e.message); }
}

function vista(c) {
  const fatti = {}, righe = new Map(), aperture = [];
  const breve = h('p', { role: 'status' }, 'Cerco in tutte le fonti insieme…');
  const azioni = h('div.azioni', {}, h('button', { type: 'button', onclick: () => attuale.ferma() }, 'Ferma'));
  const principale = h('div'), note = h('ul.note'), mano = h('ul.mano'), catena = h('ul.catena');
  const sez = (t, ...x) => h('section', { hidden: true }, h('h2', {}, t), ...x);
  const sNote = sez('Da notare', note), sCatena = sez('Collegamenti seguiti', catena);
  const apriTutte = h('button.forte', { type: 'button', onclick: () => apri(aperture.map((a) => a.url)) }, 'Apri tutte');
  const sMano = sez('Da aprire a mano', h('p', {}, h('small', {}, 'Questi siti non rispondono alle pagine web. La ricerca è già compilata: basta toccare.')), mano, apriTutte);
  for (const [g, t] of GRUPPI) { fatti[g] = { s: h('section.gruppo', { hidden: true }, h('h2', {}, t), h('dl'), h('div')) }; principale.append(fatti[g].s); }
  const radice = h('article.risultato', {}, h('header.testa', {}, h('div', {}, h('h1', {}, c.valore), breve), azioni), principale, h('aside.colonna', {}, sNote, sMano, sCatena));

  vaglio.clic = ricerca.clic = (id) => {
    const miei = aperture.filter((a) => a.fonte === id);
    const f = [...righe.values()].filter((r) => r.fonti.includes(id));
    if (f.length) {
      for (const r of righe.values()) r.e.classList.toggle('acceso', r.fonti.includes(id));
      f[0].e.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
      return true;
    }
    if (id === 'opensanctions' && ricerca.fonti[id]?.[0] === 'prepara') { location.hash = '#chiavi'; return true; }
    if (miei.length) { apri(miei[0].url); return true; }
    return false;
  };
  const cercabile = (chiave, v) => (CERCABILI.test(chiave) && !/^Nascosto/.test(v) && v !== c.valore ? h('button.testo', { type: 'button', title: 'Cerca ' + v, onclick: () => cerca(v) }, v) : v);
  const valore = (f) => {
    if (Array.isArray(f.valore)) {
      const li = f.valore.map((v) => h('li', {}, cercabile(f.chiave, v))), primi = 10;
      const ul = h('ul.lista', {}, li.slice(0, primi));
      if (li.length > primi) ul.append(h('li', {}, h('button.testo', { type: 'button', onclick: () => ul.replaceChildren(...li) }, `Mostra tutti (${li.length})`)));
      return ul;
    }
    if (f.chiave === 'Indirizzi IP') return h('ul.lista', {}, f.valore.split(', ').map((v) => h('li', {}, cercabile(f.chiave, v))));
    return cercabile(f.chiave, data(f.valore));
  };
  return {
    radice,
    fonte(e) { ricerca.fonti[e.id] = [e.stato, e.nota]; if (inCerca()) segna(e.id, e.stato, e.nota); },
    fatto(f) {
      const e = h('div.fatto', {}, h('dt', {}, f.chiave), h('dd', {}, valore(f), f.nota && h('small', {}, ' ' + f.nota)),
        h('span.da', {}, f.fonti.flatMap((x, i) => [i ? ', ' : '', x.link ? fuori(x.link, nome(x.id)) : nome(x.id)])));
      const g = fatti[f.gruppo], v = righe.get(f.n);
      if (v) v.e.replaceWith(e); else {
        const dl = $('dl', g.s), dopo = [...dl.children].find((r) => +r.dataset.p > f.posto);
        dl.insertBefore(e, dopo || null);
      }
      e.dataset.p = f.posto;
      righe.set(f.n, { e, fonti: f.fonti.map((x) => x.id) });
      g.s.hidden = false;
    },
    nota(n) { sNote.hidden = false; const li = h('li.' + n.livello, {}, n.testo); if (n.livello === 'attenzione') note.prepend(li); else note.append(li); },
    legame(l) { sCatena.hidden = false; catena.append(h('li', {}, l.valore, h('small', {}, l.come))); },
    apri(a) { aperture.push(a); sMano.hidden = false; apriTutte.hidden = aperture.length < 2; mano.append(h('li', {}, fuori(a.url, nome(a.fonte)), h('small', {}, a.perche))); },
    blocco(b) {
      const dove = { archivio: 'quando', schermate: 'aspetto', societa: 'chi', sanzioni: 'chi' }[b.tipo];
      const g = fatti[dove].s; g.hidden = false;
      g.lastChild.append({ archivio: anni, schermate, societa, sanzioni }[b.tipo](b));
    },
    fine(e) {
      breve.textContent = [e.breve, e.incompleta && 'Qualche fonte non ha risposto in tempo.'].filter(Boolean).join(' ') || 'Ricerca finita.';
      azioni.replaceChildren(h('small', {}, 'Salvo…'));
    },
    salvata(id, prove) {
      azioni.replaceChildren(h('a.bottone.forte', { href: `rapporto.html#${id}`, target: '_blank' }, 'Rapporto'),
        h('button', { type: 'button', onclick: async () => { try { scaricaFile(await pacchetto(id)); } catch (x) { avviso(x.message); } } }, prove ? `Scarica con ${prove === 1 ? 'una prova' : prove + ' prove'}` : 'Scarica'),
        c.tipo !== 'azienda' || /\b(s\.?p\.?a|s\.?r\.?l|gmbh|ltd|inc|llc|n\.?v|b\.?v)\b/i.test(c.valore) ? '' : h('button', { type: 'button', onclick: () => { location.hash = '#luogo'; setTimeout(() => window.dispatchEvent(new CustomEvent('cercaluogo', { detail: c.valore })), 50); } }, 'Cercalo sulla mappa'));
    },
  };
}

function anni({ voci }) {
  const da = voci[0].anno, a = voci.at(-1).anno, per = Object.fromEntries(voci.map((v) => [v.anno, v]));
  const fum = h('div.fumetto', { hidden: true });
  const col = [];
  for (let y = da; y <= a; y++) {
    const v = per[y];
    const testo = v ? `${y}: ${v.mesi === 1 ? 'un mese' : v.mesi + ' mesi'} con copie, ${v.versioni === 1 ? 'una versione' : v.versioni + ' versioni'}` : `${y}: nessuna copia`;
    const e = h('a', { ...(v && { href: v.link, target: '_blank', rel: 'noopener' }), 'aria-label': testo, tabIndex: v ? 0 : -1 }, h('i', { style: { height: v ? `${v.mesi / 12 * 100}%` : '0' } }));
    const su = () => { fum.hidden = false; fum.textContent = testo; const meta = fum.offsetWidth / 2, x = e.offsetLeft + e.offsetWidth / 2; fum.style.left = Math.max(meta, x) + 'px'; };
    e.addEventListener('pointerenter', su); e.addEventListener('focus', su);
    e.addEventListener('pointerleave', () => { fum.hidden = true; }); e.addEventListener('blur', () => { fum.hidden = true; });
    col.push(e);
  }
  return h('div', { style: { marginTop: '18px' } }, h('h3', {}, 'Copie archiviate, mesi coperti per anno'), h('div.anni', {}, col, fum),
    h('div.assi', { style: { maxWidth: `${Math.min(640, (a - da + 1) * 24)}px` } }, h('span', {}, da), a > da && h('span', {}, a)));
}
function schermate({ voci }) {
  return h('div', { style: { marginTop: '16px' } }, h('div.schermate', {}, voci.map((v) => {
    const f = h('figure', {}, fuori(v.link, h('img', { src: `https://urlscan.io/screenshots/${v.id}.png`, alt: `Schermata del ${data(v.quando)}`, loading: 'lazy' })), h('figcaption', {}, `${data(v.quando)}, ${v.url}`));
    $('img', f).addEventListener('error', () => f.remove());
    return f;
  })));
}
const tabella = (teste, righe) => h('div.tab', {}, h('table', {}, h('tr', {}, teste.map((t) => h('th', {}, t))), righe.map((r) => h('tr', {}, r.map((x) => h('td', {}, x))))));
function societa({ voci, fonte }) {
  return h('div', { style: { marginTop: '18px' } }, h('h3', {}, `Società con un nome simile, da ${nome(fonte)}`),
    tabella(['Nome', 'Paese', 'Sede', 'Numero'], voci.map((v) => [[fuori(v.link, v.nome), v.stato && v.stato !== 'attiva' ? h('small', {}, ' ' + v.stato) : ''], v.paese, v.sede || '', v.numero || ''])));
}
function sanzioni({ voci }) {
  return h('div', { style: { marginTop: '18px' } }, h('h3', {}, 'Nomi simili negli elenchi delle sanzioni'),
    tabella(['Nome', 'Somiglianza'], voci.map((v) => [fuori(v.link, v.nome), Math.round(v.somiglianza * 100) + '%'])));
}
