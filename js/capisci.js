// «Microsoft», «Colosseo», «piazza Duomo 1 Milano»: capisce se è un ente o un luogo, e tiene da parte le alternative.
import { cercaEnti } from './motore/enciclopedia.js';
import { cercaLuogo } from './motore/luoghi.js';
import { haForma, nomeSemplice, somiglianza } from './motore/nomi.js';
import { riconosci } from './motore/riconosci.js';

const SEDE = /^(?:l[ao]\s+)?(?:sede|uffici|ufficio|headquarters?(?:\s+of)?|quartier generale)\s+(?:centrale\s+|principale\s+|legale\s+)?(?:di\s+|del\s+|della\s+|dell'\s*|dello\s+|dei\s+)?(.+)$/i;
const VIA = /^(?:via|viale|piazza|piazzale|corso|largo|vicolo|strada|lungomare|contrada|rue|avenue|boulevard|calle|avenida|plaza|rua|ul\.|ulica)\s|\d+\s+\S+\s+(?:street|st\.?|road|rd\.?|avenue|ave\.?|way|lane|drive|blvd)\b|(?:straße|strasse|platz)\b/i;
export const daLuogo = (r) => ({ tipo: 'luogo', valore: `${r.lat.toFixed(6)}, ${r.lon.toFixed(6)}`, lat: r.lat, lon: r.lon, titolo: r.corto || r.nome.split(',').slice(0, 2).join(','), riquadro: r.riquadro, zona: (r.rango ?? 30) < 26 });
const daEnte = (e) => ({ tipo: 'azienda', valore: e.nome, titolo: e.nome, ente: e });
const daVoce = (e) => ({ tipo: 'luogo', valore: `${e.lat.toFixed(6)}, ${e.lon.toFixed(6)}`, lat: e.lat, lon: e.lon, titolo: e.nome });
const dice = (c, che) => ({ ...c, che });

export async function capisci(testo) {
  const c = riconosci(testo);
  if (c.tipo !== 'azienda') return c;
  const s = SEDE.exec(c.valore), t = s ? s[1].trim() : c.valore, via = VIA.test(t);
  const [enti, posti] = await Promise.all([via ? [] : cercaEnti(nomeSemplice(t)).catch(() => []), cercaLuogo(t, { limite: 5 }).catch(() => [])]);
  const veri = enti.filter((e) => !e.umano && somiglianza(t, e.nome) >= 0.5), forte = (e) => e.ente >= 2, alternative = [
    ...veri.filter(forte).map((e) => dice(daEnte(e), e.che)), ...veri.filter((e) => !forte(e) && Number.isFinite(e.lat)).map((e) => dice(daVoce(e), e.che)), ...posti.map((p) => dice(daLuogo(p), p.nome)),
  ];
  const primo = veri.find((e) => forte(e) || Number.isFinite(e.lat));
  let scelto;
  if (s || haForma(t)) scelto = veri.find(forte) ? daEnte(veri.find(forte)) : null;
  else if (via) scelto = posti[0] && daLuogo(posti[0]);
  else if (primo) { const p = !forte(primo) && posti.find((q) => somiglianza(t, q.corto) >= 0.7 && Math.hypot(q.lat - primo.lat, q.lon - primo.lon) < 0.2); scelto = forte(primo) ? daEnte(primo) : { ...daVoce(primo), ...(p && { riquadro: p.riquadro, zona: p.rango < 26 }) }; }
  else if (posti[0] && (posti[0].peso > 0.3 || somiglianza(t, posti[0].corto) >= 0.7)) scelto = daLuogo(posti[0]);
  if (!scelto && enti.length && enti.every((e) => e.umano) && !haForma(t)) return { tipo: 'persona', valore: t, alternative };
  scelto ||= { tipo: 'azienda', valore: t };
  return { ...scelto, alternative: alternative.filter((a) => a.valore !== scelto.valore || a.tipo !== scelto.tipo).slice(0, 6) };
}
