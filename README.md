# Ghisa

Web app installabile su iPhone per allenamenti, calorie e macro. Nessun server e nessun account: i dati restano sul telefono (IndexedDB). Fa eccezione, solo se lo colleghi, il riepilogo per il widget.

## Metterla sull'iPhone
Serve un indirizzo **https** (obbligatorio per fotocamera e uso offline). Pubblica questa cartella su un hosting statico, per esempio GitHub Pages, Netlify o Cloudflare Pages. Poi apri l'indirizzo in Safari → Condividi → **Aggiungi alla schermata Home**.
Usa sempre l'icona sulla Home: Safari e l'app installata hanno archivi separati.

## Importare lo storico
Impostazioni → Importa da Hevy o MyFitnessPal. Accetta CSV e ZIP e mostra un'anteprima prima di salvare. Reimportare lo stesso file non crea doppioni. Hevy: allenamenti, tipi di serie, note e misure del peso (non superserie, RPE e distanze). MyFitnessPal: totali per pasto e peso, non i singoli alimenti.

## Importare schede
Allenamento → Importa accetta un file JSON `{"tipo":"ghisa-schede","schede":[…]}` (formato descritto in `app.js`, sopra `routinesSheet`). Le altre schede e la cronologia non cambiano. I file personali non vanno messi in questo repository.

## Widget (facoltativo)
[Crea lo spazio online](https://deploy.workers.cloudflare.com/?url=https://github.com/serlucasofja/app-iphone-per-allenamenti-e-calorie/tree/main/worker) nel tuo account Cloudflare, poi in Ghisa: Impostazioni → Widget → incolla l'indirizzo `workers.dev` → Collega.
- Invia solo: calorie e macro di oggi con gli obiettivi, giorni allenati nella settimana, ultimo allenamento, prossima scheda.
- La chiave di scrittura nasce sul telefono, resta in `localStorage` e non entra nelle copie esportate. L'indirizzo di lettura contiene il suo SHA-256: chi lo ha può leggere, non scrivere. Non pubblicarlo.
- Lo spazio accetta solo la prima app che si collega. Se reinstalli Ghisa senza prima scollegarla, elimina la voce `owner` nel KV dal pannello di Cloudflare.

## Pubblicazione
GitHub Pages pubblica il ramo `gh-pages`, che va tenuto uguale a `main`: `git push origin main main:gh-pages`.

## Sviluppo
- `npm start` avvia l'app su http://localhost:8080
- `npm test` esegue i test dei calcoli
- Dopo ogni modifica cambia `VERSION` in `sw.js`, altrimenti i telefoni tengono la versione vecchia.

## File
- `app.js` interfaccia · `lib.js` calcoli · `data.js` esercizi, schede e alimenti · `import.js` lettura dei file Hevy e MyFitnessPal · `sync.js` riepilogo per il widget · `worker/` spazio online del widget · `sw.js` uso offline
- `vendor/` lettore di codici a barre zxing-wasm (MIT) e font Barlow Condensed (OFL)

Prodotti confezionati: Open Food Facts, licenza ODbL. I valori degli alimenti generici sono medie indicative.
