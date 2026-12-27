# Setaccio

Una casella sola per 13 siti OSINT. Scrivi un dominio, un IP, un'azienda, una partita IVA o delle coordinate, oppure scegli una foto: Setaccio capisce che cos'è, interroga le fonti insieme, segue i collegamenti e prepara un rapporto con le prove.

È un sito statico: gira tutto nel browser, su computer e telefono. Non c'è un server e non c'è niente da compilare.

## Pubblicarlo su GitHub Pages

1. In GitHub Desktop: **File > New Repository**, nome `setaccio`.
2. Copia nella cartella del repository tutto il contenuto di questa cartella, poi **Commit** e **Publish repository**. Togli la spunta da "Keep this code private": con un account gratuito Pages funziona solo sui repository pubblici.
3. Su github.com, nel repository: **Settings > Pages**, **Deploy from a branch**, ramo `main`, cartella `/ (root)`, **Save**.

Dopo un paio di minuti è su `https://<nome>.github.io/setaccio/`.

Su iPhone: Condividi, **Aggiungi alla schermata Home**.

## Che cosa fa di ogni sito

| Sito | Su GitHub Pages | Con il ponte |
|---|---|---|
| Google Lens, Yandex Images | Copia la foto, o un riquadro, e apre il sito: poi incolli | |
| GeoHints | Legge il testo di un cartello e propone i paesi; link alle pagine di confronto | |
| SunCalc | Calcolo rifatto qui: sole, ombre, dall'ombra all'ora o alla data | |
| Overpass Turbo | Cerca punti dove più elementi stanno vicini | |
| Shodan | Porte, nomi e falle note, da InternetDB. Con la chiave, scheda completa | |
| OpenSanctions | Ricerca nel browser, dopo aver scaricato l'elenco dei nomi | |
| Whoxy | Link compilato. Con la chiave, storico degli intestatari | |
| Wayback Machine | Link compilato | Storia per anno, prima e ultima copia |
| urlscan.io | Link compilato | Ultimi 30 giorni, con schermate |
| Censys, PublicWWW, OpenCorporates | Link compilato | Automatici, con la chiave |

In più: registri dei domini (RDAP), DNS, certificati (crt.sh, Cert Spotter), GLEIF, OpenStreetMap, Open-Meteo. La pagina del sito cercato si legge da Common Crawl, un archivio pubblico: da lì arrivano partita IVA e codici di tracciamento. VIES e il registro dei domini .it hanno bisogno del ponte; senza, Setaccio dà il link.

Il ponte è facoltativo: vedi [`ponte/LEGGIMI.md`](ponte/LEGGIMI.md).

## Riservatezza

- Il sito è pubblico, le ricerche no: restano nel browser dove le fai. Su GitHub non arriva niente.
- Le fonti (Shodan, GLEIF, Common Crawl e così via) ricevono quello che cerchi e vedono il tuo IP. Il sito cercato non viene mai contattato.
- Una foto esce dal dispositivo solo quando la passi tu a Lens o Yandex, senza i suoi dati nascosti. Yandex è un servizio russo: non usarlo con materiale riservato.
- Le chiavi stanno nella memoria del browser. Tutti i siti sullo stesso indirizzo `github.io` condividono quella memoria: pubblica lì solo progetti di cui ti fidi. Non scrivere mai chiavi nei file del repository.
- Il browser può cancellare l'archivio se non apri il sito per settimane: scarica quello che vuoi tenere.

## Limiti voluti

- Non cerca persone private: niente nomi utente, volti, numeri o indirizzi di casa. Degli intestatari mostra solo le organizzazioni e delle ditte individuali non mostra la via.
- Non cerca telecamere o impianti aperti: Shodan e Censys rispondono solo sugli IP collegati a quello che cerchi.
- Non aggira i controlli dei siti: dove serve una persona, dà il link.
- Common Crawl rispetta chi chiede di non essere copiato, quindi di alcuni siti non c'è copia o è vecchia: la data è sempre indicata.
- Un nome uguale non è la stessa azienda o la stessa persona. Un dato che manca non è un dato falso.

## Prove

```
npm test                       # serve Node 22, nessun pacchetto da installare
python3 -m http.server 8000    # il sito in locale: http://localhost:8000
```

## Licenze

Codice: MIT. Leaflet (BSD-2), exifr (MIT), carattere Archivo (OFL), Public Suffix List (MPL 2.0), paesi da mledoze/countries (ODbL). Sanzioni: OpenSanctions.org, CC BY-NC 4.0, uso non commerciale. Mappe e luoghi: © OpenStreetMap contributors, ODbL. Meteo: Open-Meteo.com, CC BY 4.0. Pagine archiviate: Common Crawl.
