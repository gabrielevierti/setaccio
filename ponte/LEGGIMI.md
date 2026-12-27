# Il ponte (facoltativo)

GitHub Pages non ha un server, e qualche sito risponde solo ai server: Wayback Machine, urlscan, VIES, Censys, PublicWWW, OpenCorporates e il registro dei domini .it. Senza ponte Setaccio li apre in una scheda. Con il ponte li interroga da solo.

È un Cloudflare Worker sul piano gratuito. Lo usi solo tu: risponde solo alla tua pagina e solo con la tua parola segreta.

1. Crea un account su https://dash.cloudflare.com
2. Vai in **Workers & Pages**, crea un nuovo Worker partendo dall'esempio "Hello World", chiamalo `setaccio-ponte` e pubblicalo.
3. Apri **Edit code**, cancella tutto, incolla il contenuto di `worker.js` e pubblica.
4. In **Settings**, alla voce **Variables and Secrets**, aggiungi:
   - `SITO`, con valore `https://gabrielevierti.github.io` (senza barra finale e senza il nome del progetto)
   - `PAROLA`, di tipo Secret: una parola lunga inventata da te
5. In Setaccio apri **Chiavi**, voce **Ponte**: incolla l'indirizzo che finisce con `.workers.dev` e la parola, poi **Collega**.

Non scrivere la parola nei file del progetto: su GitHub la vedrebbero tutti.
