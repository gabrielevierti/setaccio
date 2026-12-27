// Dal testo di un cartello ai paesi possibili: alfabeto, lettere speciali, parole di strada, prefissi, domini, valute.
const ALFABETI = [
  [/\p{Script=Greek}/u, 'greco', ['ell']], [/\p{Script=Hebrew}/u, 'ebraico', ['heb']], [/[\u3040-\u30ff]/u, 'giapponese (kana)', ['jpn']],
  [/\p{Script=Hangul}/u, 'coreano', ['kor']], [/\p{Script=Han}/u, 'cinese', ['zho', 'jpn']], [/\p{Script=Thai}/u, 'thailandese', ['tha']],
  [/\p{Script=Lao}/u, 'lao', ['lao']], [/\p{Script=Khmer}/u, 'khmer', ['khm']], [/\p{Script=Myanmar}/u, 'birmano', ['mya']],
  [/\p{Script=Georgian}/u, 'georgiano', ['kat']], [/\p{Script=Armenian}/u, 'armeno', ['hye']], [/\p{Script=Ethiopic}/u, 'etiope', ['amh', 'tir']],
  [/\p{Script=Devanagari}/u, 'devanagari', ['hin', 'nep']], [/\p{Script=Bengali}/u, 'bengalese', ['ben']], [/\p{Script=Tamil}/u, 'tamil', ['tam']],
  [/\p{Script=Sinhala}/u, 'singalese', ['sin']], [/\p{Script=Tibetan}/u, 'tibetano', ['dzo']], [/\p{Script=Thaana}/u, 'thaana', ['div']],
  [/\p{Script=Arabic}/u, 'arabo', ['ara', 'fas', 'prs', 'pus', 'urd', 'ckb']],
  [/\p{Script=Cyrillic}/u, 'cirillico', ['rus', 'ukr', 'bel', 'bul', 'srp', 'mkd', 'kaz', 'kir', 'mon', 'tgk', 'cnr', 'bos']],
];
// Ogni gruppo di lettere restringe le lingue che lo usano.
const LETTERE = [
  ['ąęłńśźż', ['pol'], 'polacche'], ['ğış', ['tur', 'aze'], 'turche'], ['ə', ['aze'], 'azere'], ['țșăţ', ['ron'], 'rumene'], ['őű', ['hun'], 'ungheresi'],
  ['řůě', ['ces'], 'ceche'], ['ľĺŕ', ['slk'], 'slovacche'], ['đ', ['hrv', 'bos', 'srp', 'cnr', 'vie'], 'slave del sud o vietnamite'],
  ['ķļņģ', ['lav'], 'lettoni'], ['āī', ['lav', 'mri', 'smo', 'ton'], 'lettoni o polinesiane'], ['ėųį', ['lit'], 'lituane'], ['õ', ['est', 'por', 'vie'], 'estoni o portoghesi'],
  ['å', ['swe', 'nor', 'dan', 'fin'], 'nordiche'], ['øæ', ['nor', 'dan', 'fao', 'isl'], 'danesi o norvegesi'], ['ðþ', ['isl', 'fao'], 'islandesi'],
  ['ñ', ['spa', 'glg', 'fil', 'que', 'aym', 'grn'], 'spagnole'], ['¿¡', ['spa'], 'segni spagnoli'], ['ß', ['deu'], 'tedesche'], ['ã', ['por'], 'portoghesi'],
  ['œùêîû', ['fra'], 'francesi'], ['ħġċ', ['mlt'], 'maltesi'], ['ơưạảấầẩậắằặẹẻẽếềểệỉịọỏốồổộớờởợụủứừửữựỳỵỷỹ', ['vie'], 'vietnamite'],
  ['їєґ', ['ukr'], 'ucraine'], ['ў', ['bel', 'uzb'], 'bielorusse'], ['ђћљњџ', ['srp', 'mkd', 'bos', 'cnr'], 'serbe'], ['ѓќѕ', ['mkd'], 'macedoni'],
  ['ыэё', ['rus', 'bel', 'kaz', 'kir', 'mon', 'tgk'], 'russe'], ['қәұһ', ['kaz'], 'kazake'], ['өү', ['kaz', 'kir', 'mon'], 'kirghise o mongole'], ['ҷӣӯҳ', ['tgk'], 'tagike'],
  ['پچژگ', ['fas', 'prs', 'urd', 'pus', 'ckb'], 'persiane'], ['ٹڈڑے', ['urd'], 'urdu'],
];
const L = '(?<![\\p{L}])', F = '(?![\\p{L}])';
const PAROLE = [
  ['ul\\.|ulica|aleja|al\\.', ['pol'], 'ul., via in polacco'], ['ulica', ['pol', 'hrv', 'slk', 'srp', 'bos', 'slv', 'cnr'], ''], ['улица|ул\\.', ['rus', 'bul', 'srp', 'mkd'], 'ул., via in russo o bulgaro'],
  ['вулиця|вул\\.', ['ukr'], 'вул., via in ucraino'], ['вуліца', ['bel'], 'вуліца, via in bielorusso'], ['ulice|náměstí|třída', ['ces'], 'ulice, via in ceco'], ['námestie', ['slk'], 'námestie, piazza in slovacco'],
  ['\\p{L}*(?:straße|strasse|gasse|platz)', ['deu', 'ltz'], 'Straße, via in tedesco'], ['rue|boulevard|chemin|impasse|quai', ['fra'], 'rue, via in francese'],
  ['calle|avenida|carretera|plaza', ['spa'], 'calle, via in spagnolo'], ['rua|travessa|praça|rodovia|estrada', ['por'], 'rua, via in portoghese'], ['carrer|plaça', ['cat'], 'carrer, via in catalano'],
  ['via|viale|piazza|corso|vicolo|largo', ['ita'], 'via, in italiano'], ['utca|út|körút|tér', ['hun'], 'utca, via in ungherese'], ['strada|bulevardul|șoseaua|str\\.', ['ron'], 'strada, via in rumeno'],
  ['\\p{L}+(?:gatan|vägen|torget)', ['swe'], '-gatan, via in svedese'], ['\\p{L}+(?:gade|vej)', ['dan'], '-gade, via in danese'], ['\\p{L}+(?:gata|veien|vegen|gate)', ['nor', 'isl', 'fao'], '-gata, via in norvegese'],
  ['\\p{L}+(?:katu|tie|kuja)', ['fin'], '-katu, via in finlandese'], ['tänav|puiestee', ['est'], 'tänav, via in estone'], ['iela|bulvāris', ['lav'], 'iela, via in lettone'], ['gatvė|prospektas', ['lit'], 'gatvė, via in lituano'],
  ['sokak|sokağı|caddesi|mahallesi|cad\\.|sok\\.', ['tur'], 'sokak, via in turco'], ['\\p{L}+(?:straat|laan|plein|gracht)', ['nld', 'afr'], '-straat, via in olandese'], ['jalan|jl\\.|jln', ['ind', 'msa'], 'jalan, via in indonesiano o malese'],
  ['đường|phố', ['vie'], 'đường, via in vietnamita'], ['rruga', ['sqi'], 'rruga, via in albanese'], ['triq', ['mlt'], 'triq, via in maltese'], ['οδός|λεωφόρος', ['ell'], 'οδός, via in greco'], ['sráid|bóthar', ['gle'], 'sráid, via in irlandese'],
  ['küçəsi', ['aze'], 'küçəsi, via in azero'], ['ko\'chasi', ['uzb'], 'ko\'chasi, via in uzbeco'], ['street|road|lane|avenue|highway', ['eng'], 'street, via in inglese'],
  ['ถนน|ซอย', ['tha'], 'ถนน, via in thailandese'], ['شارع', ['ara'], 'شارع, via in arabo'], ['خیابان|کوچه', ['fas'], 'خیابان, via in persiano'], ['pare', ['por', 'spa'], 'PARE, lo stop in Sud America'], ['alto', ['spa'], 'ALTO, lo stop in Messico e America centrale'],
  ['dur', ['tur'], 'DUR, lo stop in Turchia'], ['arrêt', ['fra'], 'ARRÊT, lo stop in Québec'],
];
const SOLO = { 'PARE, lo stop in Sud America': ['America del Sud', 'America del Nord e centrale'], 'ALTO, lo stop in Messico e America centrale': ['America del Nord e centrale'], 'ARRÊT, lo stop in Québec': ['America del Nord e centrale'] };
// Domini che si usano ovunque: dicono poco del posto.
const GENERICI = new Set(['.io', '.co', '.tv', '.me', '.ai', '.fm', '.cc', '.gg', '.to', '.ly']);

export function leggi(testo) {
  const t = testo.normalize('NFC').toLowerCase(), segni = [];
  if (!t.trim()) return segni;
  for (const [r, nome, l] of ALFABETI) if (r.test(t)) { segni.push({ che: `Alfabeto ${nome}`, lingue: l, peso: 3 }); break; }
  for (const [c, l, nome] of LETTERE) {
    const v = [...new Set([...t].filter((x) => c.includes(x)))];
    if (v.length) segni.push({ che: `Lettere ${nome}: ${v.join(' ')}`.replace('Lettere segni', 'Segni'), lingue: l, peso: 3 });
  }
  for (const [p, l, nome] of PAROLE) if (nome && new RegExp(L + '(?:' + p + ')' + F, 'iu').test(t)) segni.push({ che: `Parola: ${nome}`, lingue: l, regioni: SOLO[nome], peso: 2 });
  for (const m of t.matchAll(/(?:\+|\b00)\s?(\d[\d\s().-]{5,})/g)) segni.push({ che: `Prefisso telefonico +${m[1].trim().slice(0, 4)}…`, telefono: '+' + m[1].replace(/\D/g, ''), peso: 6 });
  for (const m of t.matchAll(/[a-z0-9-]+(?:\.[a-z0-9-]+)*(\.[a-z]{2})(?![a-z0-9.]|\.[a-z])/g)) if (!GENERICI.has(m[1])) segni.push({ che: `Dominio ${m[1]}`, dominio: m[1], peso: 5 });
  for (const m of t.matchAll(/€|£|₺|₴|₽|₸|₹|₪|₫|₩|zł|kč|(?<![\p{L}])(?:лв|kn|lei|kr|ft|r\$)(?![\p{L}])/gu)) segni.push({ che: `Valuta ${m[0]}`, valuta: m[0], peso: 3 });
  return segni.filter((s, i) => segni.findIndex((x) => x.che === s.che) === i);
}

const VALUTE = { 'kč': 'CZ', 'лв': 'BG', 'lei': 'RO MD', 'kr': 'SE NO DK IS FO GL', 'ft': 'HU', 'r$': 'BR', 'zł': 'PL', 'kn': 'HR' };
function combacia(p, s) {
  if (s.lingue) return p.l.some((l) => s.lingue.includes(l)) && (!s.regioni || s.regioni.includes(p.r));
  if (s.telefono) return p.p.some((x) => s.telefono.startsWith(x));
  if (s.dominio) return p.t.includes(s.dominio);
  if (s.valuta) return VALUTE[s.valuta] ? VALUTE[s.valuta].split(' ').includes(p.c) : p.v.includes(s.valuta);
  return false;
}
// filtri: { guida: 'destra'|'sinistra', emisfero: 'nord'|'sud', regione: '...' } sono certezze; i segni letti sono indizi pesati.
export function paesi(elenco, segni, filtri) {
  const fuori = [];
  const max = segni.reduce((a, s) => a + s.peso, 0);
  for (const p of elenco) {
    if (filtri.guida && (filtri.guida === 'sinistra') !== p.s) continue;
    if (filtri.regione && p.r !== filtri.regione) continue;
    if (filtri.emisfero && Math.abs(p.lat) > 5 && (filtri.emisfero === 'nord') !== p.lat > 0) continue;
    const si = segni.filter((s) => combacia(p, s));
    const voto = si.reduce((a, s) => a + s.peso, 0);
    if (segni.length && !voto) continue;
    if (p.c === 'CH' || p.c === 'LI') { if (segni.some((s) => s.che.startsWith('Lettere tedesche'))) continue; }
    fuori.push({ ...p, voto, si: si.map((s) => s.che), no: segni.filter((s) => !si.includes(s)).map((s) => s.che), quota: max ? voto / max : 0 });
  }
  return fuori.sort((a, b) => b.voto - a.voto || b.a - a.a);
}

export const GEOHINTS = [['Paletti', 'bollards'], ['Targhe', 'licensePlates'], ['Linee sulla strada', 'lines'], ['Pali della luce', 'utilityPoles'], ['Segnali di stop', 'signs/stop'], ['Nomi delle vie', 'signs/streetNames'],
  ['Frecce in curva', 'signs/chevrons'], ['Limiti di velocità', 'signs/speed'], ['Semafori', 'trafficLights'], ['Cassette postali', 'postBoxes'], ['Numeri civici', 'houseNumbers'], ['Distributori', 'companies/gasStations'],
  ['Attraversamenti', 'signs/pedestrian'], ['Marciapiedi', 'sidewalks'], ['Architettura', 'architecture'], ['Natura', 'nature']].map(([n, u]) => [n, 'https://geohints.com/meta/' + u]);
