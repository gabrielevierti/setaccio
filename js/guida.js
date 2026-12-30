// Le prossime mosse: che cosa conviene fare adesso, per questo reperto, e perché.
import { GEOHINTS } from './indizi.js';
export const visteEsterne = ({ lat, lon }) => {
  const a = lat.toFixed(6), o = lon.toFixed(6);
  return [['Street View', `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${a},${o}`], ['Google Earth 3D', `https://earth.google.com/web/@${a},${o},0a,400d,35y,0h,60t,0r`], ['Apple Look Around', `https://maps.apple.com/look-around?coordinate=${a},${o}`], ['Bing dall\'alto', `https://www.bing.com/maps?cp=${a}~${o}&style=o&lvl=19`],
    ['Yandex Panorama', `https://yandex.com/maps/?ll=${o}%2C${a}&z=17&panorama%5Bpoint%5D=${o}%2C${a}`], ['Mapillary', `https://www.mapillary.com/app/?lat=${a}&lng=${o}&z=17`], ['Copernicus', `https://browser.dataspace.copernicus.eu/?zoom=15&lat=${a}&lng=${o}`]];
};
export function mosse(r, fai) {
  const x = r.x, v = [], p = x.punti.find((q) => q.principale) || x.punti[0], m = (testo, perche, azione, bottone) => v.push({ testo, perche, azione, bottone });
  if (r.stato === 'fermo') { m('Fai analizzare questo fotogramma', 'Per il video ho esaminato da solo il fotogramma più nitido. Questo è fermo.', fai.avvia, 'Analizza'); return v; }
  if (r.tipo === 'foto') {
    if (x.gps && x.scatto) m('Controlla che le ombre tornino', 'Ho la data, l\'ora e il punto: le ombre in 3D devono cadere come nella foto. Se no, uno dei tre è falso.', fai.sole, 'Accendi il sole');
    if (x.gps?.direzione != null) m('Mettiti al posto di chi ha scattato', 'Il file dice anche dove guardava la macchina.', fai.occhi, 'Guarda da lì');
    if (!x.gps && r.stato === 'fine') {
      m('Cerca la stessa foto sul web', 'Se è già stata pubblicata, la didascalia dice dove e quando. Per un particolare, prima traccia un riquadro sulla foto.', fai.web, 'Vai alla ricerca');
      if (x.ipotesi?.length) m('Verifica l\'ipotesi dalla strada', 'La stima è una zona, non un indirizzo. Cerca lo stesso incrocio, la stessa facciata, gli stessi pali.', () => window.open(visteEsterne(x.ipotesi[0])[0][1], '_blank', 'noopener'), 'Street View');
      if (x.ipotesi?.length && !x.ipotesi.some((i) => i.forza >= 3)) m('Restringi con quello che vedi', 'Da che lato guidano? Il sole a mezzogiorno è a sud o a nord? Bastano due risposte per togliere mezzo mondo.', fai.restringi, 'Rispondi');
      m('Cerca due cose vicine', 'Una fontana accanto a una fermata del tram, un campanile e un ponte: la mappa trova tutti i punti dove stanno insieme.', fai.vicini, 'Scegli che cosa');
      m('Confronta paletti, targhe e strisce', 'Cambiano da un paese all\'altro. GeoHints ha le foto di esempio.', () => window.open(GEOHINTS[0][1], '_blank', 'noopener'), 'GeoHints');
    }
  } else if (r.tipo === 'luogo') {
    m('Guarda com\'era negli anni', 'Lo storico del satellite mostra quando è stato costruito, chiuso o cambiato.', x.blocchi.some((b) => b.tipo === 'satellite') && fai.anni, 'Vai agli anni');
    m('Verifica un\'ora con le ombre', 'Scegli un giorno e muovi il sole: utile per datare una foto fatta qui.', fai.sole, 'Accendi il sole');
    m('Guarda dalla strada', 'Il modo più rapido per riconoscere una facciata.', p && (() => window.open(visteEsterne(p)[0][1], '_blank', 'noopener')), 'Street View');
  } else if (r.tipo === 'azienda') {
    if (p) m('Studia la sede', 'Edificio, dintorni, telecamere segnate, foto dalla strada, satellite negli anni: è già fra i reperti.', () => fai.luogo(p, `Sede di ${r.titolo}`), 'Apri la sede');
    if (!x.piste.some((q) => q.tipo === 'iva')) m('Cerca la partita IVA', 'Con il numero arrivano nome esatto e sede legale. Di solito è in fondo al sito ufficiale.');
  } else if (r.tipo === 'dominio') {
    const iva = x.piste.find((q) => q.tipo === 'iva') || [...x.fatti.values()].find((f) => f.chiave === 'Partita IVA');
    if (!iva && r.stato === 'fine') m('Trova chi c\'è dietro', 'Nelle copie archiviate cerca «Contatti» e «Note legali»: spesso le versioni vecchie dicono di più.', () => window.open(`https://web.archive.org/web/*/${x.valore}/*`, '_blank', 'noopener'), 'Apri le copie');
    if (!x.immagini.some((i) => i.che.startsWith('Schermata'))) m('Guarda il sito senza aprirlo', 'La pagina la apre Microlink dai suoi server: il sito non vede il tuo indirizzo.', fai.schermata, 'Scatta una schermata');
  } else if (r.tipo === 'documento') {
    if (x.piste.length) m('Segui gli appigli', 'I primi li ho già lanciati. Gli altri sono qui sotto: un clic e diventano reperti.');
    if (x.strada?.length) m('Guarda la strada dell\'email', 'I server sono sulla mappa nell\'ordine in cui l\'hanno passata. Il primo è il più vicino a chi ha scritto.', fai.tutto, 'Mostra tutto');
  } else if (r.tipo === 'ip') m('Vedi chi altro sta sullo stesso indirizzo', 'Siti sullo stesso server a volte hanno lo stesso gestore.', () => window.open(`https://urlscan.io/ip/${x.valore}`, '_blank', 'noopener'), 'urlscan');
  return v.filter((q) => q.azione !== false);
}
