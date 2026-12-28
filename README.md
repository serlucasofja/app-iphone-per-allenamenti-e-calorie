# Ghisa

Web app installabile su iPhone per allenamenti, calorie e macro. Nessun server e nessun account: i dati restano sul telefono (IndexedDB).

## Metterla sull'iPhone
Serve un indirizzo **https** (obbligatorio per fotocamera e uso offline). Pubblica questa cartella su un hosting statico, per esempio GitHub Pages, Netlify o Cloudflare Pages. Poi apri l'indirizzo in Safari → Condividi → **Aggiungi alla schermata Home**.
Usa sempre l'icona sulla Home: Safari e l'app installata hanno archivi separati.

## Importare lo storico
Impostazioni → Importa da Hevy o MyFitnessPal. Accetta CSV e ZIP e mostra un'anteprima prima di salvare. Reimportare lo stesso file non crea doppioni. Hevy: allenamenti, tipi di serie, note e misure del peso (non superserie, RPE e distanze). MyFitnessPal: totali per pasto e peso, non i singoli alimenti.

## Sviluppo
- `npm start` avvia l'app su http://localhost:8080
- `npm test` esegue i test dei calcoli
- Dopo ogni modifica cambia `VERSION` in `sw.js`, altrimenti i telefoni tengono la versione vecchia.

## File
- `app.js` interfaccia · `lib.js` calcoli · `data.js` esercizi, schede e alimenti · `import.js` lettura dei file Hevy e MyFitnessPal · `sw.js` uso offline
- `vendor/` lettore di codici a barre zxing-wasm (MIT) e font Barlow Condensed (OFL)

Prodotti confezionati: Open Food Facts, licenza ODbL. I valori degli alimenti generici sono medie indicative.
