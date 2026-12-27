// Il ponte di Setaccio: un Cloudflare Worker (piano gratuito) che inoltra le richieste ai pochi siti che non rispondono ai browser.
// Risponde solo alla tua pagina, solo con la parola segreta, solo verso i siti elencati qui sotto.
//
// Da impostare in Cloudflare, in Settings > Variables and Secrets:
//   PAROLA  la parola segreta (tipo Secret): inventala lunga
//   SITO    l'indirizzo della tua pagina, per esempio https://gabrielevierti.github.io
import { connect } from 'cloudflare:sockets';

const SITI = new Set(['web.archive.org', 'urlscan.io', 'api.platform.censys.io', 'api.publicwww.com', 'api.opencorporates.com', 'ec.europa.eu']);
const WHOIS = new Set(['whois.nic.it', 'whois.eu', 'whois.denic.de', 'whois.nic.io', 'whois.registry.co', 'whois.nic.me', 'whois.nic.ch', 'whois.nic.at']);
const PORTATE = ['accept', 'authorization', 'api-key'];  // le uniche testate che passano

async function uguali(a, b) {  // confronto a tempo costante
  const enc = new TextEncoder(), [x, y] = await Promise.all([a, b].map((t) => crypto.subtle.digest('SHA-256', enc.encode(t))));
  const p = new Uint8Array(x), q = new Uint8Array(y);
  let d = 0; for (let i = 0; i < 32; i++) d |= p[i] ^ q[i];
  return d === 0;
}

export default {
  async fetch(req, env) {
    const sito = (env.SITO || '').replace(/\/+$/, ''), cors = { 'Access-Control-Allow-Origin': sito, 'Access-Control-Expose-Headers': 'X-Ponte', Vary: 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    const no = (stato, testo) => new Response(testo, { status: stato, headers: { ...cors, 'X-Ponte': 'rifiuto', 'Content-Type': 'text/plain; charset=utf-8' } });
    if (!sito || !env.PAROLA) return no(500, 'Mancano le variabili SITO o PAROLA.');
    if (req.headers.get('Origin') !== sito) return no(403, 'Pagina non ammessa.');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Allow-Headers': ['X-Setaccio', ...PORTATE.map((t) => 'X-Porta-' + t)].join(', '), 'Access-Control-Max-Age': '86400' } });
    if (req.method !== 'GET') return no(405, 'Solo lettura.');
    if (!(await uguali(req.headers.get('X-Setaccio') || '', env.PAROLA))) return no(403, 'Parola sbagliata.');

    const u = new URL(req.url);
    if (u.pathname === '/prova') return new Response('ok', { headers: cors });
    if (u.pathname === '/whois') {
      const s = u.searchParams.get('s'), q = u.searchParams.get('q') || '';
      if (!WHOIS.has(s) || !/^(-T dn )?[a-z0-9.-]{3,253}$/i.test(q)) return no(400, 'Richiesta WHOIS non ammessa.');
      try { return new Response(await whois(s, q), { headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8' } }); } catch { return no(502, `${s} non risponde.`); }
    }
    if (u.pathname !== '/') return no(404, 'Non esiste.');

    let meta;
    try { meta = new URL(u.searchParams.get('u')); } catch { return no(400, 'Indirizzo non valido.'); }
    const h = new Headers({ 'User-Agent': 'Setaccio/2.0 (+https://github.com/gabrielevierti)' });
    for (const t of PORTATE) { const v = req.headers.get('X-Porta-' + t); if (v) h.set(t, v); }
    for (let salti = 0; salti < 4; salti++) {
      if (meta.protocol !== 'https:' || meta.port || !SITI.has(meta.hostname)) return no(403, `Sito non ammesso: ${meta.hostname}`);
      let r;
      try { r = await fetch(meta, { headers: h, redirect: 'manual' }); } catch { return no(502, `${meta.hostname} non risponde.`); }
      const dove = r.status >= 300 && r.status < 400 && r.headers.get('Location');
      if (!dove) return new Response(r.body, { status: r.status, headers: { ...cors, 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream' } });
      const nuovo = new URL(dove, meta);
      if (nuovo.hostname !== meta.hostname) { h.delete('authorization'); h.delete('api-key'); }
      if (nuovo.protocol === 'http:') nuovo.protocol = 'https:';
      if (nuovo.port === '80') nuovo.port = '';
      meta = nuovo;
    }
    return no(508, 'Troppi rinvii.');
  },
};

async function whois(server, domanda) {
  const s = connect({ hostname: server, port: 43 }), scrivi = s.writable.getWriter();
  await scrivi.write(new TextEncoder().encode(domanda + '\r\n'));
  scrivi.releaseLock();
  const pezzi = [], leggi = s.readable.getReader(), fine = Date.now() + 12000;
  let tot = 0;
  while (tot < 200000) {
    const p = await Promise.race([leggi.read(), new Promise((_, n) => setTimeout(() => n(new Error('tempo')), Math.max(1, fine - Date.now())))]);
    if (p.done) break;
    pezzi.push(p.value); tot += p.value.length;
  }
  s.close().catch(() => {});
  return new Blob(pezzi);
}
