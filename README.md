# Pescaparole

Gioco a squadre da tavola, in italiano. Una persona pesca una parola e la fa indovinare alla propria squadra prima che scada il tempo. Si gioca su un solo telefono che passa di mano. Il gioco lo decidono le persone (descrivere, mimare, disegnare…): l'app pesca le parole, tiene il tempo e conta i punti.

- «Come si gioca»: dal «?» nella prima schermata; si apre da sola alla prima apertura.
- Da 2 a 6 squadre, nomi casuali o scelti. I nomi casuali combinano un nome (100, tra cibi, animali e oggetti da cucina) e un aggettivo che concorda (80): più di 6500 combinazioni, mai due squadre con lo stesso nome o lo stesso aggettivo.
- Difficoltà Facile, Media, Difficile o Mista (1, 2 o 3 punti a parola).
- Tempo per turno, salti (anche infiniti) e giri regolabili; in caso di pareggio si gioca un giro extra.
- Una pausa per turno (infinite se lo sono anche i salti): la carta in corso si scarta. Riepilogo correggibile, uscita con partita salvata.
- Funziona offline e si installa come app (PWA). Lo schermo resta acceso durante la partita.
- Installata su un computer (Chrome o Edge), la finestra si apre a misura di telefono, 430×932, senza cornice. Sui telefoni non cambia niente.

## Struttura

| File | Cosa contiene |
| --- | --- |
| `index.html`, `styles.css` | La pagina e lo stile |
| `js/logica.js` | Le regole del gioco, senza interfaccia: testabili in Node |
| `js/app.js` | Schermate, animazioni, suoni, salvataggio |
| `js/morph.js` | Aggiorna la pagina toccando solo ciò che cambia |
| `parole.json` | Oltre 5000 parole, divise in tre livelli |
| `sw.js`, `manifest.webmanifest`, `icone/` | App installabile e gioco offline |
| `font/` | Fredoka e Nunito (licenza SIL OFL, testi in `font/`) |
| `strumenti/` | Liste di partenza e script che costruisce `parole.json` |
| `test/` | Test della logica (Node) |
| `test-ui/` | Prove dell'interfaccia in un browser vero (Playwright) |

L'app non ha dipendenze né passaggi di build: i file si servono così come sono. `npm install` serve solo per le prove dell'interfaccia.

## Quando usare cosa

| Hai cambiato | Lancia |
| --- | --- |
| `js/logica.js` | `npm test` |
| `js/app.js`, `js/morph.js`, `styles.css`, `index.html` | `npm test` e `npm run test:ui` |
| Prima di unire in `main` o di un rilascio | anche `npm run test:ui:lungo` |
| Le liste in `strumenti/` | `python3 strumenti/costruisci_parole.py`, poi `python3 strumenti/controlla_nomi.py` |
| Qualsiasi file dell'app | alza `VERSIONE` in `sw.js`, se no i telefoni tengono la copia vecchia |

## Provarla sul computer

```bash
python3 -m http.server 8000
```

Poi apri http://localhost:8000. Serve un server: aprendo `index.html` direttamente le parole non si caricano.

## Test

```bash
npm test
```

I test coprono la logica di gioco (`test/logica.test.js`).

### Prove dell'interfaccia

In un browser vero (Chromium, con [Playwright](https://playwright.dev)), in `test-ui/`:

- `morph.spec.js`: migliaia di trasformazioni casuali di HTML con `js/morph.js`; il risultato deve essere identico a un disegno da zero, e gli elementi con la stessa `data-k` devono restare gli stessi nodi.
- `partite.spec.js`: partite giocate a caso (tocchi, doppi tocchi, pause, ricariche, telefono in tasca, tema, finestra). A ogni aggiornamento si controlla il DOM; dopo ogni passo, che quello che si vede corrisponda alla partita salvata. Il caso è ripetibile: un seme dà sempre la stessa partita.
- `interfaccia.spec.js`: i punti delicati, come il timer che resta lo stesso nodo e la carta che è nuova a ogni parola.

L'orologio è finto e fermo: avanza solo quando lo dice la prova. Le animazioni CSS vanno 20 volte più veloci.

```bash
npm install
npx playwright install chromium   # la prima volta
npm run test:ui                   # circa un minuto
npm run test:ui:lungo             # partite più lunghe, per una verifica a fondo
```

## Le parole

`parole.json` si costruisce dalle liste in `strumenti/parole/`, divise per argomento, ognuna con un grado di concretezza da 1 a 5. Lo script usa le frequenze d'uso di [wordfreq](https://pypi.org/project/wordfreq/): scarta le parole troppo rare, toglie il plurale quando c'è già il singolare (ogni parola compare una volta sola) e divide il resto in tre livelli uguali. Concreta e frequente è facile, astratta o rara è difficile. Le voci da togliere a mano stanno in `strumenti/escluse.txt`. Il livello di una parola si può fissare a mano in `strumenti/livelli.txt`: vince sul calcolo.

```bash
pip install wordfreq
python3 strumenti/costruisci_parole.py
```

Un controllo in più segnala le parole che non risultano nomi, confrontandole con la lista dei nomi italiani di [franfranz/Word_Frequency_Lists_ITA](https://github.com/franfranz/Word_Frequency_Lists_ITA) (licenza MIT). La scarica la prima volta, circa 13 MB. Le parole già controllate a mano stanno in `strumenti/nomi_verificati.txt`.

```bash
python3 strumenti/controlla_nomi.py
```

## Pubblicare su GitHub Pages

Nelle impostazioni del repository: **Settings → Pages → Build and deployment**, sorgente «Deploy from a branch», ramo `main`, cartella `/ (root)`. Tutti i percorsi sono relativi, quindi funziona anche sotto `https://<utente>.github.io/pescaparole/`.

Dopo ogni modifica ai file dell'app, alza `VERSIONE` in `sw.js`: così i telefoni che l'hanno installata scaricano la nuova copia.
