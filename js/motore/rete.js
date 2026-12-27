// Accesso alla rete dal browser. Alcuni siti non rispondono alle pagine web: per quelli serve il ponte, se c'è.
export class ErroreRete extends Error {
  constructor(messaggio, stato) { super(messaggio); this.stato = stato; }
}
export const SOLO_PONTE = ['web.archive.org', 'urlscan.io', 'api.platform.censys.io', 'api.publicwww.com', 'api.opencorporates.com', 'ec.europa.eu'];

const leggi = (k) => { try { return JSON.parse(localStorage.getItem('setaccio.' + k)) || {}; } catch { return {}; } };
const scrivi = (k, v) => { try { localStorage.setItem('setaccio.' + k, JSON.stringify(v)); return true; } catch { return false; } };
export const chiavi = () => leggi('chiavi');
export function salvaChiave(nome, valore) { const c = chiavi(); if (valore) c[nome] = valore.trim(); else delete c[nome]; return scrivi('chiavi', c); }
export const ponte = () => { const p = leggi('ponte'); return p.url ? p : null; };
export const salvaPonte = (p) => scrivi('ponte', p || {});

export const adesso = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
export const senzaSegreti = (u) => u.replace(/((?:^|[?&])(?:key|api_token|api_key|token)=)[^&]*/gi, '$1***');
export async function impronta(byte) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', byte))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const MESSAGGI = { 400: 'Richiesta rifiutata.', 401: 'La chiave non è valida.', 402: 'La chiave non ha più credito.', 403: 'Accesso negato: la chiave o il piano non basta.', 404: 'Nessun risultato.',
  406: 'Il servizio ha rifiutato la richiesta.', 429: 'Troppe richieste: aspetta un po\' e riprova.', 504: 'Il servizio è sovraccarico.' };

export class Risposta {
  constructor(url, stato, corpo, tipo, ms) { Object.assign(this, { url: senzaSegreti(url), stato, corpo, tipo: tipo || '', ms, ora: adesso() }); }
  testo() {
    const m = /charset=([\w-]+)/i.exec(this.tipo);
    try { return new TextDecoder(m ? m[1] : 'utf-8').decode(this.corpo); } catch { return new TextDecoder().decode(this.corpo); }
  }
  json() { try { return JSON.parse(this.testo()); } catch { throw new ErroreRete('Ha risposto con una pagina invece che con i dati: riprova più tardi.'); } }
}

// Con garbo: mai più di due richieste insieme allo stesso sito.
const code = new Map();
async function turno(host) {
  const c = code.get(host) || { attive: 0, fila: [] };
  code.set(host, c);
  if (c.attive >= 2) await new Promise((ok) => c.fila.push(ok)); else c.attive++;
  return () => { const n = c.fila.shift(); if (n) n(); else c.attive--; };
}

export class Rete {
  constructor(p = ponte()) { this.ponte = p; }

  async scarica(url, { testate = {}, corpo, attesa = 25, segnale } = {}) {
    const host = new URL(url).host, usaPonte = SOLO_PONTE.includes(host);
    if (usaPonte && !this.ponte) throw new ErroreRete('Questo sito non risponde alle pagine web.', 'ponte');
    const libera = await turno(host), stop = new AbortController(), t = performance.now();
    const orologio = setTimeout(() => stop.abort(), attesa * 1000);
    segnale?.addEventListener('abort', () => stop.abort(), { once: true });
    try {
      if (segnale?.aborted) throw new ErroreRete('Ricerca fermata.');
      let r;
      if (usaPonte) {
        const h = Object.fromEntries(Object.entries(testate).map(([k, v]) => ['X-Porta-' + k, v]));
        r = await fetch(`${this.ponte.url.replace(/\/$/, '')}/?u=${encodeURIComponent(url)}`, { headers: { 'X-Setaccio': this.ponte.parola || '', ...h }, signal: stop.signal });
        if (r.headers.get('X-Ponte') === 'rifiuto') throw new ErroreRete(`Il ponte ha rifiutato: ${(await r.text()).slice(0, 120)}`);
      } else r = await fetch(url, { method: corpo ? 'POST' : 'GET', headers: testate, body: corpo, signal: stop.signal, referrerPolicy: 'strict-origin-when-cross-origin' });
      const byte = new Uint8Array(await r.arrayBuffer());
      if (!r.ok) throw new ErroreRete(MESSAGGI[r.status] || `Il servizio ha un problema (errore ${r.status}).`, r.status);
      const risposta = new Risposta(r.url && !usaPonte ? r.url : url, r.status, byte, r.headers.get('content-type'), Math.round(performance.now() - t));
      risposta.totale = +(r.headers.get('content-range') || '').split('/')[1] || 0;
      return risposta;
    } catch (e) {
      if (e instanceof ErroreRete) throw e;
      if (e.name === 'AbortError') throw new ErroreRete(segnale?.aborted ? 'Ricerca fermata.' : 'Non ha risposto in tempo.');
      throw new ErroreRete(globalThis.navigator?.onLine === false ? 'Sei senza internet.' : 'Non sono riuscito a collegarmi.');
    } finally { clearTimeout(orologio); libera(); }
  }

  async whois(server, domanda) {
    if (!this.ponte) throw new ErroreRete('Questo registro non risponde alle pagine web.', 'ponte');
    const t = performance.now();
    let r;
    try {
      r = await fetch(`${this.ponte.url.replace(/\/$/, '')}/whois?s=${encodeURIComponent(server)}&q=${encodeURIComponent(domanda)}`, { headers: { 'X-Setaccio': this.ponte.parola || '' }, signal: AbortSignal.timeout(20000) });
    } catch { throw new ErroreRete(`Il server WHOIS ${server} non risponde.`); }
    if (!r.ok) throw new ErroreRete(`Il ponte non ha raggiunto ${server}.`);
    return new Risposta(`whois://${server}/${domanda}`, 200, new Uint8Array(await r.arrayBuffer()), '', Math.round(performance.now() - t));
  }
}
