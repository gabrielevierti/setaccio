// Il rapporto stampabile. Tutto quello che arriva da fuori passa da e(): mai HTML altrui nella pagina.
import { AIUTI, SITI } from './fonti.js';
const e = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nome = (f) => e((SITI[f] || AIUTI[f] || {}).nome || f);
const GRUPPI = [['luogo', 'Il luogo'], ['chi', 'Chi c\'è dietro'], ['quando', 'Da quando esiste'], ['dove', 'Dove si trova'], ['collegati', 'Che cosa c\'è collegato'], ['aspetto', 'Come si presenta'], ['testo', 'Che cosa c\'è scritto'], ['file', 'Che cosa dice il file']];
export const TIPI = { dominio: 'Dominio', ip: 'Indirizzo IP', iva: 'Partita IVA', codice: 'Codice di tracciamento', azienda: 'Azienda o ente', foto: 'Fotografia', luogo: 'Luogo', documento: 'Documento', video: 'Video' };
const STATI = { ok: 'trovato', vuoto: 'niente', errore: 'non riuscita', link: 'da aprire a mano', prepara: 'elenco da scaricare', salta: 'saltata', corso: 'interrotta' };
const giorno = (v) => (/^\d{4}-\d\d-\d\d$/.test(v) ? v.split('-').reverse().join('/') : v);
const valore = (v) => (Array.isArray(v) ? `<ul>${v.map((x) => `<li>${e(x)}</li>`).join('')}</ul>` : e(giorno(String(v))));
export function ora(z) {
  const d = new Date(z); if (Number.isNaN(+d)) return e(z);
  const s = -d.getTimezoneOffset(), f = (n) => String(Math.trunc(Math.abs(n))).padStart(2, '0');
  return `${d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' })}, ${d.toLocaleTimeString('it-IT')} (UTC${s < 0 ? '-' : '+'}${f(s / 60)}:${f(s % 60)})`;
}
const riga = (...c) => `<tr>${c.map((x) => `<td>${x}</td>`).join('')}</tr>`, testa = (...c) => `<tr>${c.map((x) => `<th>${x}</th>`).join('')}</tr>`;
function parti(d, file, p) {
  const sez = (t, x, c = '') => p.push(`<section${c && ` class="${c}"`}><h2>${t}</h2>${x}</section>`);
  if (d.foto && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d.foto.anteprima)) p.push(`<figure><img src="${d.foto.anteprima}" alt=""><figcaption>${e(d.foto.nome)}</figcaption></figure>`);
  if (d.ipotesi?.length) sez('Dove può essere', `<table>${testa('Ipotesi', 'Coordinate', 'Perché')}${d.ipotesi.slice(0, 7).map((i) => riga(`${e(i.nome)} <small>${i.forza ? ['', 'possibile', 'probabile', 'molto probabile'][Math.floor(i.forza)] : Math.round(i.peso * 100) + '%'}</small>`, `${i.lat.toFixed(4)}, ${i.lon.toFixed(4)}${i.zona ? ' <small>zona</small>' : ''}`, e(i.perche.join('; ')))).join('')}</table><p class="piccolo">Le percentuali sono la stima di un modello (GeoCLIP) dall'aspetto della foto: indicano zone, non indirizzi, e non provano niente da sole.</p>`);
  if (d.note.length) sez('Da notare', `<ul class="note">${d.note.map((n) => `<li class="${n.livello === 'attenzione' ? 'attenzione' : 'info'}">${e(n.testo)}${n.fonte ? ` <small>${nome(n.fonte)}</small>` : ''}</li>`).join('')}</ul>`);
  for (const [g, t] of GRUPPI) {
    const r = d.fatti.filter((f) => f.gruppo === g).sort((a, b) => (a.posto || 0) - (b.posto || 0));
    if (r.length) sez(t, `<table class="fatti">${r.map((f) => `<tr><th>${e(f.chiave)}</th><td>${valore(f.valore)}${f.nota ? ` <small>${e(f.nota)}</small>` : ''}</td><td class="fonte">${f.fonti.map((x) => nome(x.id)).join(', ')}</td></tr>`).join('')}</table>`);
  }
  for (const b of d.blocchi) {
    if (b.tipo === 'societa') sez(`Società con un nome simile, ${nome(b.fonte)}`, `<table>${testa('Nome', 'Paese', 'Sede', 'Numero', 'Stato')}${b.voci.map((v) => riga(e(v.nome), e(v.paese), e(v.sede), e(v.numero), e(v.stato))).join('')}</table>`);
    else if (b.tipo === 'sanzioni') sez('Nomi simili negli elenchi delle sanzioni', `<table>${testa('Nome', 'Somiglianza')}${b.voci.map((v) => riga(e(v.nome), Math.round(v.somiglianza * 100) + '%')).join('')}</table><p class="piccolo">Una somiglianza nel nome non identifica nessuno: va confermata con data di nascita, paese o numero di registrazione.</p>`);
    else if (b.tipo === 'archivio') sez('Copie archiviate per anno', `<ul class="anni">${b.voci.map((v) => `<li>${e(v.anno)} <small>${v.mesi === 1 ? 'un mese' : e(v.mesi) + ' mesi'}</small></li>`).join('')}</ul>`);
    else if (b.tipo === 'scritte') sez('Scritte lette nella foto', `<ul>${b.voci.map((v) => `<li>${e(v.testo)}${v.lettura < 0.85 ? ' <small>lettura incerta</small>' : ''}</li>`).join('')}</ul>`);
    else if (b.tipo === 'dintorni') sez('Entro 400 metri', `<table>${b.voci.map((g) => riga(e(g.nome), e(g.punti.slice(0, 12).map((q) => q.nome).join(', ')) + (g.punti.length > 12 ? ` <small>e altri ${g.punti.length - 12}</small>` : ''))).join('')}</table>`);
    else if (b.tipo === 'schermate') {
      const img = b.voci.map((v) => { const f = file.find(([n, c]) => n.endsWith('.png') && v.file === c.length); if (!f) return ''; let s = ''; for (let i = 0; i < f[1].length; i += 8192) s += String.fromCharCode(...f[1].subarray(i, i + 8192)); return `<figure><img src="data:image/png;base64,${btoa(s)}" alt=""><figcaption>${e(giorno(v.quando))}, ${e(v.url)}</figcaption></figure>`; }).join('');
      if (img) sez('Schermate di urlscan.io', `<div class="schermate">${img}</div>`);
    }
  }
  if (d.legami?.length) sez('Come si è arrivati ai collegamenti', `<ul>${d.legami.map((x) => `<li>${e(x.valore)} <small>${e(x.come)}</small></li>`).join('')}</ul>`);
  if (d.daAprire?.length) sez('Non controllato da Setaccio', `<p>Queste pagine vanno aperte a mano: il loro contenuto non è in questo rapporto.</p><ul>${d.daAprire.map((x) => `<li>${nome(x.fonte)}: ${e(x.perche)}<br><small>${e(x.url)}</small></li>`).join('')}</ul>`);
  const f = Object.entries(d.fonti || {});
  if (f.length) sez('Fonti consultate', `<table>${testa('Fonte', 'Esito', 'Nota')}${f.map(([k, v]) => riga(nome(k), STATI[v.stato] || e(v.stato), e(v.nota))).join('')}</table>`);
  if (d.prove?.length) sez('Prove', `<p>Le risposte originali sono nello zip della ricerca, cartella «prove». L'impronta SHA-256 permette di controllare che non siano cambiate.</p>${d.prove.map((x) => `<div><b>${e(x.file)}</b> ${ora(x.ora)}, ${x.byte.toLocaleString('it-IT')} byte<br><span>${e(x.url)}</span><code>${e(x.sha256)}</code></div>`).join('')}`, 'prove');
}
const intesta = (d) => `<table class="dati"><tr><th>Ricerca iniziata</th><td>${ora(d.inizio)}</td></tr><tr><th>Finita</th><td>${ora(d.fine)}</td></tr>${d.tipo === 'dominio' ? '<tr><th>Contatto con il sito</th><td>' + (d.fonti?.ritratto ? 'Aperto una volta dai server di Microlink per la schermata, mai da questo dispositivo.' : 'Nessuno: usate solo fonti esterne e copie archiviate.') + '</td></tr>' : ''}</table>`;
export function corpo(d, impronta, file = []) {
  const p = [`<header><p class="marchio">Setaccio</p><h1>${e(d.valore)}</h1><p class="tipo">${e(TIPI[d.tipo] || d.tipo)}</p>${d.breve ? `<p class="breve">${e(d.breve)}</p>` : ''}${intesta(d)}</header>`];
  parti(d, file, p);
  p.push(`<footer><p>Rapporto automatico di Setaccio ${e(d.versione)} su fonti pubbliche. Riporta quello che le fonti dichiaravano al momento della ricerca: un dato assente non è un dato falso.</p><p>Impronta di ricerca.json<br><code>${e(impronta)}</code></p><p>Sanzioni: OpenSanctions.org, CC BY-NC 4.0. Mappe: © OpenStreetMap contributors, ODbL. Pagine: Common Crawl.</p></footer>`);
  return p.join('\n');
}
// Tutto il caso in un documento solo.
export function corpoCaso(c) {
  const p = [`<header><p class="marchio">Setaccio</p><h1>${e(c.nome)}</h1><p class="breve">${c.reperti.length === 1 ? 'Un reperto' : `${c.reperti.length} reperti`}, caso aperto il ${ora(c.creato)}.</p></header>`];
  if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(c.mappa || '')) p.push(`<figure><img src="${c.mappa}" alt="Mappa del caso"><figcaption>La mappa com'era al momento del rapporto</figcaption></figure>`);
  p.push(`<section><h2>Reperti</h2><table class="indice">${testa('Reperto', 'Che cos\'è', 'In breve', 'Da dove viene')}${c.reperti.map((r) => riga(`<a href="#${e(r.id)}">${e(r.titolo)}</a>`, e(TIPI[r.tipo] || r.tipo), e(r.dati.breve), e(c.reperti.find((q) => q.id === r.genitore)?.titolo || '') + (r.come && r.genitore ? ` <small>${e(r.come)}</small>` : ''))).join('')}</table></section>`);
  const t = c.reperti.flatMap((r) => (r.dati.tempi || []).map((v) => ({ ...v, da: r.titolo }))).filter((v) => /^\d{4}(-\d\d-\d\d)?$/.test(v.giorno)).sort((a, b) => a.giorno.localeCompare(b.giorno));
  if (t.length) p.push(`<section><h2>Linea del tempo</h2><table class="tempi">${t.slice(0, 200).map((v) => riga(e(giorno(v.giorno)), e(v.che), e(v.da))).join('')}</table></section>`);
  for (const r of c.reperti) { p.push(`<header class="reperto" id="${e(r.id)}"><h1>${e(r.titolo)}</h1><p class="tipo">${e(TIPI[r.tipo] || r.tipo)}</p>${r.dati.breve ? `<p class="breve">${e(r.dati.breve)}</p>` : ''}${intesta(r.dati)}</header>`); parti({ ...r.dati, prove: r.prove }, r.fileProve || [], p); }
  p.push(`<footer><p>Rapporto automatico di Setaccio su fonti pubbliche. Riporta quello che le fonti dichiaravano al momento della ricerca: un dato assente non è un dato falso.</p>${c.impronta ? `<p>Impronta di caso.json<br><code>${e(c.impronta)}</code></p>` : ''}<p>Mappe e luoghi: © OpenStreetMap contributors, ODbL. Sanzioni: OpenSanctions.org, CC BY-NC 4.0. Wikidata, CC0; Wikipedia e Commons con le loro licenze. Pagine: Common Crawl.</p></footer>`);
  return p.join('\n');
}
export const STILE = `@page{size:A4;margin:18mm 16mm}*{box-sizing:border-box}html{color-scheme:light}body{font:10.5pt/1.5 Archivo,Helvetica,sans-serif;color:#14272d;background:#fff;max-width:190mm;margin:12mm auto;padding:0 5mm}
.marchio{font-stretch:125%;font-weight:700;color:#8a6414;margin:0 0 6mm}h1{font-size:25pt;line-height:1.1;font-stretch:115%;font-weight:700;margin:0;overflow-wrap:anywhere}.tipo{margin:1mm 0 4mm;color:#50656b}.breve{font-size:13pt;line-height:1.4;margin:0 0 5mm}
h2{font-size:12.5pt;font-weight:700;margin:9mm 0 2mm;break-after:avoid}table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;padding:1.5mm 3mm 1.5mm 0;border-top:.3mm solid #cdd6d6;overflow-wrap:anywhere}th{font-weight:500;color:#50656b}
.dati th,.fatti th{width:26%}.tempi td:first-child{white-space:nowrap;width:14%}.tempi td:last-child{width:28%}.indice td:first-child{width:28%}.indice td:nth-child(2){width:15%}a{color:inherit}.fonte{width:20%;color:#50656b;font-size:9pt}tr{break-inside:avoid}ul{margin:0;padding-left:5mm}td ul{columns:2;list-style:none;padding:0}.note{list-style:none;padding:0}.note li{padding:2mm 0 2mm 4mm;border-left:1mm solid #9fb0b2;margin-bottom:1.5mm;break-inside:avoid}.note .attenzione{border-color:#a32638}
small,.piccolo{color:#50656b;font-size:9pt}code{font:8pt/1.4 ui-monospace,Menlo,monospace;overflow-wrap:anywhere;display:block;color:#50656b}.prove div{margin:0 0 3mm;break-inside:avoid;font-size:9pt}.prove span{overflow-wrap:anywhere}figure{margin:0 0 4mm}figure img{max-width:100%;max-height:110mm;border:.3mm solid #cdd6d6}
.reperto{border-top:.6mm solid #8a6414;padding-top:6mm;margin-top:14mm;break-before:page}.anni{columns:5;list-style:none;padding:0}.schermate{display:grid;grid-template-columns:1fr 1fr;gap:4mm}footer{margin-top:10mm;border-top:.6mm solid #8a6414;padding-top:3mm;font-size:9pt;color:#50656b}@media(max-width:600px){td ul{columns:1}.anni{columns:3}.fonte{display:none}}@media print{body{margin:0;padding:0;max-width:none}.barra{display:none!important}}`;
export const documentoCaso = (c, font64) => pagina(c.nome, corpoCaso(c), font64);
export const documento = (d, impronta, font64, file) => pagina(d.valore, corpo(d, impronta, file), font64);
function pagina(titolo, dentro, font64) {
  return `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'"><title>Rapporto su ${e(titolo)}</title><style>@font-face{font-family:Archivo;src:url(data:font/woff2;base64,${font64}) format("woff2");font-weight:100 900;font-stretch:62% 125%}${STILE}</style><body>${dentro}</body></html>`;
}
