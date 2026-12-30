// Il disegno della mappa: OpenStreetMap servita da OpenFreeMap, satellite di Esri, rilievo di AWS. Nessuna chiave.
const C = { fondo: '#13262d', terra: '#1b333b', verde: '#1f3f40', sabbia: '#23393d', acqua: '#0c1b21', edificio: '#2a4650', strada: '#3d5c66', grande: '#6f7f6a', auto: '#a5823a', binario: '#4a6870', confine: '#7d979c', scritta: '#c9d8d6', spenta: '#8fa8ab', alone: '#13262d', ottone: '#d3a94a' };
const NOME = ['coalesce', ['get', 'name:it'], ['get', 'name:latin'], ['get', 'name']];
const largo = (...p) => ['interpolate', ['exponential', 1.5], ['zoom'], ...p];
const classe = (...c) => ['in', ['get', 'class'], ['literal', c]];
const R = ['Noto Sans Regular'], B = ['Noto Sans Bold'];
const testo = (o = {}) => ({ 'text-color': C.scritta, 'text-halo-color': C.alone, 'text-halo-width': 1.4, ...o });

// Da lontano la Terra vera, da vicino il disegno.
export const SFUMA = ['interpolate', ['linear'], ['zoom'], 5, 1, 9, 0];
const FERMO = { type: 'FeatureCollection', features: [] };
const vuota = (o = {}) => ({ type: 'geojson', data: FERMO, ...o });

export function stile() {
  const osm = (id, tipo, dove, o) => ({ id, type: tipo, source: 'osm', 'source-layer': dove, ...o });
  return {
    version: 8, name: 'Setaccio', projection: { type: 'globe' },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sky: { 'sky-color': '#0b181d', 'horizon-color': '#31545f', 'fog-color': '#1b333b', 'fog-ground-blend': ['interpolate', ['linear'], ['zoom'], 6, 1, 11, 0.6], 'horizon-fog-blend': ['interpolate', ['linear'], ['zoom'], 6, 0, 11, 0.6], 'sky-horizon-blend': 0.8, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.28, 5, 0.28, 8, 0] },
    light: { anchor: 'map', position: [1.4, 210, 35], color: '#fff4dc', intensity: 0.35 },
    sources: {
      osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      satellite: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: 'Satellite: Esri, Maxar, Earthstar Geographics' },
      rilievo: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 14, encoding: 'terrarium', attribution: 'Rilievo: Mapzen, AWS Open Data' },
      calore: vuota(), archi: vuota(), cono: vuota(), ombre: vuota(), sole: vuota(), orma: vuota(), misura: vuota(), traccia: vuota(), trovati: vuota(),
    },
    layers: [
      { id: 'fondo', type: 'background', paint: { 'background-color': C.fondo } },
      osm('uso', 'fill', 'landuse', { minzoom: 9, filter: classe('residential', 'commercial', 'industrial', 'retail'), paint: { 'fill-color': C.terra, 'fill-opacity': 0.8 } }),
      osm('verde', 'fill', 'landcover', { filter: classe('wood', 'grass', 'wetland'), paint: { 'fill-color': C.verde, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 0, 0.5, 9, 0.75] } }),
      osm('sabbia', 'fill', 'landcover', { filter: classe('sand', 'ice', 'rock'), paint: { 'fill-color': C.sabbia, 'fill-opacity': 0.7 } }),
      osm('parchi', 'fill', 'park', { minzoom: 8, paint: { 'fill-color': C.verde, 'fill-opacity': 0.5 } }),
      osm('acqua', 'fill', 'water', { paint: { 'fill-color': C.acqua } }),
      osm('fiumi', 'line', 'waterway', { minzoom: 8, paint: { 'line-color': C.acqua, 'line-width': largo(8, 0.6, 14, 2, 18, 8) } }),
      { id: 'satellite', type: 'raster', source: 'satellite', paint: { 'raster-fade-duration': 150, 'raster-opacity': SFUMA } },
      osm('piste', 'line', 'aeroway', { minzoom: 11, paint: { 'line-color': C.strada, 'line-width': largo(11, 1.5, 17, 30) } }),
      osm('sentieri', 'line', 'transportation', { minzoom: 14, filter: classe('path', 'track'), paint: { 'line-color': C.strada, 'line-width': largo(14, 0.6, 18, 2.5), 'line-dasharray': [2, 1.5] } }),
      osm('strade', 'line', 'transportation', { minzoom: 12, filter: classe('minor', 'service', 'busway', 'raceway'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.strada, 'line-width': largo(12, 0.4, 15, 2.4, 18, 14) } }),
      osm('strade-grandi', 'line', 'transportation', { minzoom: 7, filter: classe('trunk', 'primary', 'secondary', 'tertiary'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.grande, 'line-width': largo(7, 0.4, 13, 2, 18, 20), 'line-opacity': 0.85 } }),
      osm('autostrade', 'line', 'transportation', { minzoom: 5, filter: classe('motorway'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.auto, 'line-width': largo(5, 0.5, 12, 2.4, 18, 20) } }),
      osm('binari', 'line', 'transportation', { minzoom: 10, filter: classe('rail', 'transit'), paint: { 'line-color': C.binario, 'line-width': largo(10, 0.6, 18, 3), 'line-dasharray': [4, 2] } }),
      osm('confini', 'line', 'boundary', { filter: ['all', ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': C.confine, 'line-width': ['match', ['get', 'admin_level'], 2, 1.1, 0.5], 'line-opacity': ['match', ['get', 'admin_level'], 2, 0.8, 0.45] } }),
      { id: 'calore', type: 'heatmap', source: 'calore', maxzoom: 12, paint: { 'heatmap-weight': ['get', 'p'], 'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 9, 5, 26, 11, 60], 'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, 0.7, 6, 1.6],
        'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(211,169,74,0)', 0.15, 'rgba(181,137,43,.35)', 0.5, 'rgba(211,169,74,.75)', 1, '#fff0c2'], 'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.85, 12, 0] } },
      { id: 'ombre', type: 'fill-extrusion', source: 'ombre', minzoom: 14, paint: { 'fill-extrusion-color': '#05090b', 'fill-extrusion-height': 0.3, 'fill-extrusion-opacity': 0.62, 'fill-extrusion-vertical-gradient': false } },
      osm('edifici-piatti', 'fill', 'building', { minzoom: 13, maxzoom: 14.5, paint: { 'fill-color': C.edificio, 'fill-opacity': 0.7 } }),
      osm('edifici', 'fill-extrusion', 'building', { minzoom: 14, filter: ['!=', ['get', 'hide_3d'], true], paint: { 'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'render_height'], 0, '#35545e', 25, '#47676f', 90, '#6f8a8c', 250, '#a9b9b2'],
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.7, ['get', 'render_height']], 'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.7, ['get', 'render_min_height']], 'fill-extrusion-opacity': 0.92 } }),
      { id: 'orma', type: 'fill-extrusion', source: 'orma', paint: { 'fill-extrusion-color': C.ottone, 'fill-extrusion-height': ['+', ['get', 'alto'], 0.8], 'fill-extrusion-base': ['get', 'basso'], 'fill-extrusion-opacity': 0.95 } },
      { id: 'cono', type: 'fill', source: 'cono', paint: { 'fill-color': C.ottone, 'fill-opacity': 0.28 } },
      { id: 'cono-bordo', type: 'line', source: 'cono', paint: { 'line-color': C.ottone, 'line-width': 1.5 } },
      { id: 'sole-raggio', type: 'line', source: 'sole', filter: ['==', ['get', 'che'], 'sole'], paint: { 'line-color': '#f2c744', 'line-width': 3 } },
      { id: 'sole-ombra', type: 'line', source: 'sole', filter: ['==', ['get', 'che'], 'ombra'], paint: { 'line-color': '#04090b', 'line-width': 6, 'line-opacity': 0.75 } },
      { id: 'archi', type: 'line', source: 'archi', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#5cc2ae', 'line-width': 1.6, 'line-opacity': 0.8, 'line-dasharray': [1, 2] } },
      { id: 'traccia', type: 'line', source: 'traccia', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#5cc2ae', 'line-width': 4 } },
      { id: 'misura', type: 'line', source: 'misura', paint: { 'line-color': '#f58a96', 'line-width': 3, 'line-dasharray': [2, 1] } },
      { id: 'trovati', type: 'circle', source: 'trovati', paint: { 'circle-radius': ['case', ['get', 'primo'], 7, 4.5], 'circle-color': ['case', ['get', 'primo'], '#5cc2ae', C.ottone], 'circle-stroke-color': C.alone, 'circle-stroke-width': 2 } },
      osm('nomi-vie', 'symbol', 'transportation_name', { minzoom: 14, layout: { 'symbol-placement': 'line', 'text-field': NOME, 'text-font': R, 'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10, 18, 14] }, paint: testo() }),
      osm('nomi-acqua', 'symbol', 'water_name', { layout: { 'text-field': NOME, 'text-font': ['Noto Sans Italic'], 'text-size': 12, 'text-max-width': 7 }, paint: testo({ 'text-color': '#7fa3ab' }) }),
      osm('nomi-posti', 'symbol', 'poi', { minzoom: 15.5, filter: ['<=', ['get', 'rank'], 25], layout: { 'text-field': NOME, 'text-font': R, 'text-size': 11, 'text-max-width': 8, 'text-optional': true, 'text-padding': 6 }, paint: testo({ 'text-color': '#d9c48f' }) }),
      osm('nomi-paesini', 'symbol', 'place', { minzoom: 11, filter: classe('village', 'suburb', 'hamlet', 'quarter', 'neighbourhood'), layout: { 'text-field': NOME, 'text-font': R, 'text-size': 12, 'text-max-width': 8 }, paint: testo({ 'text-color': C.spenta }) }),
      osm('nomi-citta', 'symbol', 'place', { minzoom: 4, filter: classe('city', 'town'), layout: { 'text-field': NOME, 'text-font': B, 'text-size': ['interpolate', ['linear'], ['zoom'], 4, ['match', ['get', 'class'], 'city', 11, 9], 12, ['match', ['get', 'class'], 'city', 20, 15]], 'text-max-width': 8, 'symbol-sort-key': ['get', 'rank'] }, paint: testo() }),
      osm('nomi-stati', 'symbol', 'place', { maxzoom: 8, filter: classe('country'), layout: { 'text-field': NOME, 'text-font': B, 'text-size': ['interpolate', ['linear'], ['zoom'], 1, 10, 6, 17], 'text-max-width': 7, 'symbol-sort-key': ['get', 'rank'] }, paint: testo({ 'text-color': '#a9c0c0' }) }),
    ],
  };
}
// Con il sole acceso il terreno si schiarisce, se no le ombre non si vedono.
export const GIORNO = [['fondo', 'background-color', C.fondo, '#4a636a'], ['uso', 'fill-color', C.terra, '#546e74'], ['verde', 'fill-color', C.verde, '#4f7268'], ['parchi', 'fill-color', C.verde, '#4f7268'], ['strade', 'line-color', C.strada, '#8fa5a8'], ['strade-grandi', 'line-color', C.grande, '#a9b09a'], ['acqua', 'fill-color', C.acqua, '#23424e']];
// Quello che sparisce sopra il satellite, e quello che resta per orientarsi.
export const COPERTI = ['uso', 'verde', 'sabbia', 'parchi', 'acqua', 'fiumi', 'piste', 'sentieri', 'strade', 'strade-grandi', 'autostrade', 'binari', 'edifici-piatti', 'nomi-acqua'];
