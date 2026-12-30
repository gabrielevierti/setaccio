# Setaccio

Un banco da lavoro per l'OSINT. Trascini una foto, un video, un documento o un'email, oppure scrivi un'azienda, un sito, un IP, un indirizzo: Setaccio capisce che cos'è, interroga da solo le fonti aperte, segue gli appigli che trova e mette tutto su una mappa 3D.

È un sito statico: gira nel browser, su computer e telefono. Non c'è un server e non c'è niente da compilare.

## Che cosa fa

| Gli dai | Lui fa |
|---|---|
| Una foto con la posizione | Vola sul punto, dice dove guardava la macchina, controlla sole, ombre e meteo a quell'ora, elenca edificio, dintorni e foto vere scattate lì |
| Una foto senza posizione | Legge cartelli, insegne e codici QR, stima la zona dall'aspetto, cerca le scritte sulla mappa, confronta con foto vere del posto e mette in fila le ipotesi con le ragioni |
| Un video | Data e luogo scritti nel file, fotogrammi più nitidi trattati come foto |
| PDF, Word, Excel, PowerPoint | Dati nascosti, autori, date, commenti, fogli nascosti, immagini estratte, scansioni lette, appigli lanciati |
| Un'email `.eml` | Strada fatta server per server, controlli SPF, DKIM e DMARC, incongruenze del mittente, allegati |
| GPX, KML, GeoJSON, CSV con coordinate | Tracciato, tempi, velocità, punti |
| Un'azienda o un ente | Vola sulla sede, scheda, gruppo, controllate, sito ufficiale, registri, sanzioni |
| Un sito o un IP | Chi c'è dietro, da quando, server sulla mappa, sottodomini, codici in comune, copie archiviate |
| Un luogo | Edificio, dintorni, telecamere segnate su OpenStreetMap, foto, Wikipedia, satellite negli anni |

Sopra la mappa: satellite, rilievo, ombre vere a qualunque data e ora, ora ricavata da un'ombra, misure, ricerca di punti dove più cose stanno vicine. Sotto: la linea del tempo del caso. Per ogni reperto, le prossime mosse.

Ogni caso si salva nel browser, si stampa come rapporto e si scarica in uno zip con le risposte originali delle fonti e la loro impronta SHA-256.

## La stima del luogo

Usa [GeoCLIP](https://github.com/VicenteVivan/geo-clip), un modello aperto. Il browser lo scarica da Hugging Face la prima volta che dai il consenso (192 MB) e controlla che l'impronta sia quella attesa. Con una scheda grafica recente (WebGPU) una foto richiede pochi secondi, senza va più piano.

Indica una zona, non un indirizzo, e può sbagliare anche paese. Secondo i suoi autori, su foto di tutto il mondo sta entro 25 km una volta su tre ed entro 750 km sette volte su dieci. Per questo Setaccio la incrocia con scritte e foto vere, e mostra sempre le ragioni.

## Riservatezza

- Foto, video e documenti restano sul dispositivo. Una foto parte solo quando premi tu il nome di un motore di ricerca, e senza dati nascosti.
- Alle fonti arriva quello che cerchi: nomi, siti, coordinate, le scritte lette nella foto. Vedono il tuo IP.
- Se cerchi un dominio il sito non viene contattato, a meno che tu non chieda la schermata: in quel caso lo apre Microlink dai suoi server.
- Yandex è un servizio russo: non usarlo con materiale riservato.
- Le chiavi stanno nella memoria del browser, condivisa da tutti i siti sullo stesso indirizzo `github.io`. Non scriverle mai nei file del repository.
- Il browser può cancellare i casi se non apri il sito per settimane: scarica quelli che vuoi tenere.

## Limiti voluti

- Non cerca persone: niente nomi utente, volti, numeri di telefono. Se il nome è di una persona, lo dice e si ferma.
- Non cerca telecamere o impianti aperti: mostra solo dove OpenStreetMap ne segna una.
- Non aggira i controlli dei siti: dove serve una persona, dà il link.
- Un nome uguale non è la stessa azienda. Un dato che manca non è un dato falso.

## Fonti

OpenStreetMap (OpenFreeMap, Nominatim, Overpass), Esri World Imagery e Wayback, NASA GIBS, AWS Terrain Tiles, Wikidata, Wikipedia, Wikimedia Commons, Panoramax, Open-Meteo, RDAP, Google DNS, crt.sh, Cert Spotter, Shodan InternetDB, RIPEstat, GLEIF, OpenSanctions, Common Crawl, Internet Archive, Microlink. Con il [ponte](ponte/LEGGIMI.md), facoltativo: urlscan.io, VIES, registro dei domini .it e, con la chiave, Censys, PublicWWW e OpenCorporates.

## Prove

```
npm test                       # serve Node 22, nessun pacchetto da installare
python3 -m http.server 8000    # il sito in locale: http://localhost:8000
```

## Licenze

Codice: MIT. MapLibre GL JS (BSD-3), ONNX Runtime (MIT), PDF.js (Apache 2.0), modelli PaddleOCR (Apache 2.0), GeoCLIP e CLIP (MIT), jsQR (Apache 2.0), heic-to (LGPL 3.0), exifr (MIT), carattere Archivo (OFL), Public Suffix List (MPL 2.0), paesi da mledoze/countries (ODbL), confini Natural Earth (pubblico dominio). Sanzioni: OpenSanctions.org, CC BY-NC 4.0, uso non commerciale. Mappe e luoghi: © OpenStreetMap contributors, ODbL. Meteo: Open-Meteo.com, CC BY 4.0.
