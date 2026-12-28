# Pescaparole

Gioco a squadre da tavola in italiano: una persona pesca una parola e la fa indovinare alla squadra
prima che scada il tempo. Un solo telefono passa di mano. App web statica su GitHub Pages, installabile
e offline. Il README spiega cosa fa ogni file e ogni comando; qui ci sono le regole per lavorarci.

## Regole del progetto

- **Niente build, niente librerie nell'app.** HTML, CSS e JavaScript serviti così come sono dalla
  radice del repo. Le dipendenze npm sono solo per le prove (`@playwright/test`).
- **La logica sta in `js/logica.js`**, senza DOM né `window`: deve girare anche in Node.
  `js/app.js` disegna e gestisce i tocchi, e cambia lo stato solo con i metodi di `Partita`.
- **Il disegno è una funzione dello stato.** Ogni schermata è una stringa HTML costruita da zero;
  `morph()` aggiorna la pagina toccando solo le differenze. Non modificare il DOM a mano.
- **`data-k` unica tra fratelli.** Serve a `morph` per riconoscere gli elementi: stessa chiave,
  stesso nodo (le animazioni non ripartono); chiave nuova, nodo nuovo (l'animazione d'entrata parte).
  Per far ripartire un'animazione su un nodo che resta, si alternano due classi (`tick-a`/`tick-b`).
- **Testo dell'utente sempre con `esc()`** (nomi delle squadre).
- **Nessuna pagina che scorre**, nemmeno a 390×660. Scorrono solo la lista del riepilogo e il testo di «Come si gioca».
- **Alza `VERSIONE` in `sw.js`** a ogni modifica di un file dell'app, se no i telefoni tengono
  la copia vecchia.
- **Italiano** per i testi dell'app, i commenti, i nomi nuovi nel codice e i messaggi di commit.

## Quando lanciare cosa

| Hai cambiato | Lancia |
| --- | --- |
| `js/logica.js` | `npm test` (ed eventualmente un test nuovo in `test/logica.test.js`) |
| `js/app.js`, `js/morph.js`, `styles.css`, `index.html` | `npm test` e `npm run test:ui` |
| Prima di unire in `main` | anche `npm run test:ui:lungo` |
| Liste in `strumenti/parole/`, `escluse.txt`, `livelli.txt` | `python3 strumenti/costruisci_parole.py` (serve `pip install wordfreq`), poi `python3 strumenti/controlla_nomi.py` |

- `npm test` usa `node --test`: trova da solo i file in `test/`. Non passargli la cartella.
- Le prove dell'interfaccia stanno in `test-ui/` e usano `test-ui/aiuti.js`: orologio finto **fermo**
  (avanza solo con `avanti(page, ms)` o `page.clock.runFor`) e animazioni CSS 20 volte più veloci
  (`attesaAnimazione(page, msVeri)`). Non usare `page.waitForTimeout` per far passare il tempo di gioco.
- Un fallimento di `partite.spec.js` stampa gli ultimi passi e il seme: la stessa partita si ripete
  identica rilanciando lo stesso test.

## Parole

- `parole.json` si genera, non si modifica a mano.
- Le liste di partenza in `strumenti/parole/*.txt`: righe `= categoria | concretezza`, parole separate
  da spazi, composte con `_` (`pigiama_party`).
- Togliere una parola: `strumenti/escluse.txt`, con il motivo in un commento.
- Fissare il livello: `strumenti/livelli.txt` (`livello: parola, parola`), vince sul calcolo.
- Solo nomi comuni; niente nomi propri, marchi, volgarità. Ogni parola una volta sola (mai singolare e plurale).
- Una parola segnalata da `controlla_nomi.py` ma giusta va in `strumenti/nomi_verificati.txt`.

## Nomi delle squadre

- Le liste `NOMI` e `AGGETTIVI` stanno in `js/logica.js`. Nomi al plurale con l'articolo (`I`, `Gli`, `Le`),
  aggettivi scritti `maschile/femminile` (una forma sola se non cambia).
- Ogni combinazione deve stare in 20 caratteri: `npm test` lo controlla, con articoli e doppioni.

## Git

- Si lavora su un ramo con PR; `main` si tocca solo dopo l'approvazione.
