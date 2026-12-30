// Una ricerca: lancia le fonti insieme, segue i collegamenti trovati, raccoglie fatti e prove.
import { PASSI, posto, SOLO_DIRETTI } from './fonti.js';
import { nomeSemplice, normale } from './nomi.js';
import { adesso, chiavi as leggiChiavi, ErroreRete, impronta, Rete } from './rete.js';
import * as elencoSanzioni from './sanzioni.js';

const MASSIMO = { ip: 4, azienda: 4, codice: 8, iva: 3, pagina: 1, dominio: 1, sede: 1, luogo: 1, foto: 1, documento: 1 };
const FORZA = { corso: 0, salta: 1, vuoto: 2, errore: 3, prepara: 4, link: 5, ok: 6 };
const MESI = 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ');
export const perEsteso = (d) => { const [a, m, g] = d.split('-'); return `${+g} ${MESI[m - 1]} ${a}`; };

const IN_PIU = ['riassunto', 'foto', 'scritte', 'ipotesi', 'paesiProbabili', 'paesiScritte', 'calore', 'gps', 'scatto', 'fuso', 'tracce', 'strada', 'serveModello', 'testo', 'segni', 'filtri'];
export class Indagine {
  // Una ricerca salvata torna com'era, senza rifare le domande.
  static daDati(d, o = {}) {
    const x = new Indagine(d.cosa || { tipo: d.tipo, valore: d.valore }, o);
    Object.assign(x, { fatti: new Map(d.fatti.map((f) => [f.n, f])), note: d.note, blocchi: d.blocchi, legami: d.legami || [], daAprire: new Map((d.daAprire || []).map((a) => [a.url, a])), punti: d.punti || [], piste: d.piste || [], tempi: d.tempi || [], immagini: d.immagini || [], inizio: d.inizio, fine: d.fine || adesso(), finito: () => {} });
    x.stati = Object.fromEntries(Object.entries(d.fonti || {}).map(([k, v]) => [k, { ...v, mostra: v.nota, aperte: 0, errori: [] }]));
    for (const k of IN_PIU) if (d[k] !== undefined) x[k] = d[k];
    return x;
  }
  constructor(cosa, { rete = new Rete(), chiavi = leggiChiavi(), sanzioni = elencoSanzioni, evento = () => {} } = {}) {
    Object.assign(this, { cosa, valore: cosa.valore, rete, chiavi, sanzioni, evento, ponte: Boolean(rete.ponte), memoria: cosa.host ? { host: cosa.host } : {}, fatti: new Map(), note: [], blocchi: [], daAprire: new Map(), prove: [], stati: {}, noteFonti: {}, legami: [], punti: [], piste: [], tempi: [], immagini: [], inizio: adesso(), fine: null });
    this.visti = new Set(); this.quanti = {}; this.dopo = {}; this.parlato = new Set(); this.attivi = 0; this.stop = new AbortController();
  }
  chiave(n) { return this.chiavi[n]; }
  async scarica(fonte, url, { prova = true, segna = '', ...o } = {}) { const r = await this.rete.scarica(url, { ...o, segnale: this.stop.signal }); r.url += segna; if (prova) await this.prova(fonte, r); return r; }
  async whois(fonte, server, domanda) { const r = await this.rete.whois(server, domanda); await this.prova(fonte, r); return r; }
  async prova(fonte, r) { this.prove.push({ fonte, url: r.url, ora: r.ora, stato: r.stato, ms: r.ms, byte: r.corpo.length, sha256: await impronta(r.corpo), corpo: r.corpo }); }
  // Lo stesso fatto detto da due fonti diventa un fatto solo con due fonti.
  fatto(gruppo, chiave, valore, fonte, link = null, nota = '') {
    if (!valore || !valore.length) return;
    this.parlato.add(fonte);
    const k = [gruppo, chiave, normale([valore].flat().join('|')).replace(/ /g, '')].join('\n');
    let f = this.fatti.get(k);
    if (f) { if (!f.fonti.some((x) => x.id === fonte)) f.fonti.push({ id: fonte, link }); f.nota ||= nota; } else this.fatti.set(k, f = { n: this.fatti.size + 1, gruppo, chiave, valore, nota, posto: posto(chiave), fonti: [{ id: fonte, link }], ora: adesso() });
    if (gruppo === 'quando' && typeof valore === 'string' && /^\d{4}(-\d\d-\d\d)?$/.test(valore)) this.quando(valore, chiave);
    this.evento({ t: 'fatto', ...f });
  }
  // Un punto sulla mappa. «principale» è quello su cui si vola.
  punto(p) { const id = p.id || `${p.tipo}:${p.lat.toFixed(5)},${p.lon.toFixed(5)}`; if (this.punti.some((v) => v.id === id)) return; if (p.principale) for (const v of this.punti) v.principale = false; const n = { ...p, id }; this.punti.push(n); this.evento({ t: 'punto', punto: n }); }
  // Qualcosa che merita una ricerca sua: se «subito» parte da sola.
  pista(tipo, valore, come, subito = false, extra = {}) { if (this.piste.some((p) => p.valore === valore) || valore === this.valore) return; const p = { tipo, valore, come, subito, ...extra }; this.piste.push(p); this.evento({ t: 'pista', pista: p }); }
  quando(giorno, che) { if (!this.tempi.some((v) => v.giorno === giorno && v.che === che)) this.tempi.push({ giorno, che }); }
  immagine(v) { this.immagini.push(v); this.evento({ t: 'immagine', immagine: v }); }
  nota(livello, testo, fonte) { if (this.note.some((n) => n.testo === testo)) return; this.note.push({ livello, testo, fonte }); this.evento({ t: 'nota', livello, testo, fonte }); }
  blocco(tipo, voci, fonte) { if (!voci.length) return; this.parlato.add(fonte); this.blocchi.push({ tipo, voci, fonte }); this.evento({ t: 'blocco', tipo, voci, fonte }); }
  apri(fonte, url, perche) { if (this.daAprire.has(url)) return; const a = { fonte, url, perche }; this.daAprire.set(url, a); this.evento({ t: 'apri', ...a }); }
  apriDopo(fonte, url, perche) { this.dopo[fonte] = [url, perche]; }  // proposto solo se la fonte poi non risponde
  notaFonte(fonte, testo) { this.noteFonti[fonte] = testo; }
  trova(tipo, valore, come) {  // un indizio nuovo: parte da solo la ricerca adatta
    const k = tipo + '\n' + (tipo === 'azienda' ? normale(nomeSemplice(valore)) : valore.toLowerCase());
    if (this.visti.has(k) || (this.quanti[tipo] || 0) >= (MASSIMO[tipo] || 3)) return;
    this.visti.add(k); this.quanti[tipo] = (this.quanti[tipo] || 0) + 1;
    if (come) { this.legami.push({ tipo, valore, come }); this.evento({ t: 'legame', tipo, valore, come }); }
    for (const [fonte, f] of PASSI[tipo] || []) this.lancia(fonte, f, valore);
  }
  stato(fonte, stato, nota = '', su = '', ms = 0) {
    const v = this.stati[fonte] ||= { stato: 'corso', nota: '', aperte: 0, errori: [] };
    if (stato === 'corso') v.aperte++;
    else {
      if (ms) v.aperte--;
      if (stato === 'errore') v.errori.push(su ? `${su}: ${nota}` : nota);
      if (FORZA[stato] > FORZA[v.stato] || v.stato === 'corso') { v.stato = stato; v.nota = nota; }
    }
    let n = this.noteFonti[fonte] || v.nota;
    if (v.errori.length && v.stato !== 'errore') n = `${n ? n + ' ' : ''}Una richiesta non è riuscita (${v.errori[0].replace(/\.$/, '')})`;
    v.mostra = n;
    this.evento({ t: 'fonte', id: fonte, stato: v.aperte > 0 ? 'corso' : v.stato, nota: n });
  }
  async lancia(fonte, f, valore) {
    this.attivi++;
    this.stato(fonte, 'corso');
    const t = performance.now();
    let stato, nota = '';
    try {
      const e = await f(this, valore);
      [stato, nota = ''] = [e].flat();
      if (stato === 'ok' && !this.parlato.has(fonte)) stato = 'vuoto';
    } catch (e) {  // una fonte che cambia formato non deve fermare le altre
      stato = 'errore'; nota = e instanceof ErroreRete ? e.message : `Risposta in un formato che non conosco (${e.name}).`;
    }
    if (['errore', 'vuoto'].includes(stato) && this.dopo[fonte]) this.apri(fonte, ...this.dopo[fonte]);
    this.stato(fonte, stato, nota, valore === this.valore ? '' : valore, Math.max(1, performance.now() - t));
    if (--this.attivi === 0) this.finito();
  }
  corri(scadenza = 120) {
    return new Promise((ok) => {
      const orologio = setTimeout(() => { this.stop.abort(); this.incompleta = true; this.finito(); }, scadenza * 1000);
      this.finito = () => { if (this.fine) return; clearTimeout(orologio); this.fine = adesso(); this.incroci(); ok(this); };
      const c = this.cosa;
      this.attivi++;  // tiene aperta la ricerca finché tutte le prime fonti sono partite
      if (c.daEmail) this.nota('info', 'Da un indirizzo email cerco solo il dominio, non la persona.', '');
      if (c.tipo === 'iva' && c.controllo === false) this.nota('attenzione', 'La cifra di controllo non torna: questa partita IVA è scritta male o inventata.', '');
      if (c.privato) this.nota('info', 'Questo indirizzo è di una rete privata: su internet non esiste.', '');
      else { this.trova(c.tipo, this.valore, ''); for (const [fonte, f] of SOLO_DIRETTI[c.tipo] || []) this.lancia(fonte, f, this.valore); }
      if (--this.attivi === 0) this.finito();
    });
  }
  ferma() { this.stop.abort(); }
  async riprendi(fonte, f, valore = '') { if (this.stop.signal.aborted) this.stop = new AbortController(); await this.lancia(fonte, f, valore); }
  incroci() {
    const { registrato: r, primaCopia: p } = this.memoria;
    if (r && p && (Date.parse(r) - Date.parse(p)) / 86400000 > 60) this.nota('attenzione', `Esistono copie del sito già dal ${perEsteso(p)}, prima della registrazione attuale (${perEsteso(r)}): può aver avuto un altro proprietario.`, 'wayback');
  }
  valori(chiave) { return [...this.fatti.values()].filter((f) => f.chiave === chiave).map((f) => f.valore); }
  breve() {
    const p = [], inizia = (k) => [...this.fatti.values()].find((f) => f.chiave.startsWith(k))?.valore, senza = (s) => s.replace(/\.$/, '');
    if (this.cosa.tipo === 'dominio') {
      const org = [...this.valori('Ragione sociale'), ...this.valori('Intestatario')].find((v) => !v.startsWith('Nascosto')), osp = inizia('Ospitato da') || inizia('Rete di');
      if (org) p.push(`Titolare: ${senza(org)}.`); else if (inizia('Partita IVA')) p.push(`Sul sito c'è la partita IVA ${inizia('Partita IVA')}.`); else if (inizia('Intestatario')) p.push('L\'intestatario è nascosto.');
      if (inizia('Registrato il')) p.push(`Registrato il ${perEsteso(inizia('Registrato il'))}.`);
      if (osp) p.push(`Ospitato da ${senza(osp)}.`);
    } else if (this.cosa.tipo === 'ip') {
      if (inizia('Rete di')) p.push(`Appartiene alla rete di ${senza(inizia('Rete di'))}.`);
      const n = inizia('Porte aperte')?.length; if (n) p.push(n > 1 ? `${n} porte aperte.` : 'Una porta aperta.');
    } else if (this.riassunto) p.push(this.riassunto); else if (this.cosa.tipo === 'iva' && inizia('Ragione sociale')) p.push(`È di ${senza(inizia('Ragione sociale'))}.`);
    const soc = this.blocchi.filter((b) => b.tipo === 'societa').flatMap((b) => b.voci);
    if (this.cosa.tipo === 'azienda' && soc.length && !this.riassunto) p.push(soc.length > 1 ? `${soc.length} società con un nome simile.` : `Una società con questo nome: ${senza(soc[0].nome)}.`);
    if (this.blocchi.some((b) => b.tipo === 'sanzioni' && b.voci.some((v) => v.somiglianza >= 0.92))) p.push('Attenzione agli elenchi delle sanzioni.');
    return p.join(' ') || (this.fatti.size ? '' : 'Non ho trovato fatti da mostrare.');
  }
  dati() {
    const { file, ente, ...cosa } = this.cosa;
    return { tipo: this.cosa.tipo, valore: this.valore, cosa, punti: this.punti, piste: this.piste, tempi: this.tempi, immagini: this.immagini, ...Object.fromEntries(IN_PIU.filter((k) => this[k] !== undefined).map((k) => [k, this[k]])), inizio: this.inizio, fine: this.fine, breve: this.breve(), fatti: [...this.fatti.values()], note: this.note, blocchi: this.blocchi, legami: this.legami, daAprire: [...this.daAprire.values()],
      fonti: Object.fromEntries(Object.entries(this.stati).map(([k, v]) => [k, { stato: v.stato, nota: v.mostra || '' }])) };
  }
}
