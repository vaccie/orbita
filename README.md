# Orbita

Menu circolare per i file su Windows. Selezioni un file in Esplora risorse, tieni premuto **Shift** e compare un menu con le operazioni per quel tipo di file. Tutto gira in locale, senza servizi a pagamento.

```
orbita/
  app/    programma per Windows (Electron)
  site/   sito statico (si pubblica gratis su Vercel o GitHub Pages)
```

## Programma

```bash
cd app
npm install
npm start            # avvia in modalità sviluppo
npm run selftest     # crea file di prova ed esegue tutte le operazioni
npm run dist         # crea dist/Orbita-Setup.exe e dist/Orbita-Portable.exe
```

Serve Node 20 o superiore. Electron è fermo alla versione 37 perché le versioni più nuove richiedono Node 22.

### Come è fatto

| File | Cosa fa |
|---|---|
| `main.js` | icona vicino all'orologio, finestre, esecuzione delle operazioni, promemoria, menu del tasto destro |
| `src/trigger.js` | riconosce «tieni premuto Shift» / «doppio Shift» (hook di tastiera globale con `uiohook-napi`) |
| `src/native.js` + `src/native/helper.ps1` | processo PowerShell sempre attivo che legge i file selezionati in Esplora risorse |
| `src/actions.js` | tutte le operazioni (pdf-lib, pdf.js, SheetJS, JSZip, Tesseract per l'OCR) |
| `src/rules.js` | rinomina in base al contenuto: regole per tipo, mittente, data, numero |
| `src/versions.js` | copie dei file (manuali e automatiche) |
| `ui/` | menu circolare, pannello, notifiche, finestra nascosta per immagini/PDF |

Per aggiungere un'operazione basta un nuovo `def({...})` in `src/actions.js` e il suo id in `DEFAULT_ORDER`.

## Sito

`site/` è HTML/CSS/JS puro, senza build. Per pubblicarlo:

```bash
cd site
npx vercel --prod
```

I link di download in cima a `site/script.js` puntano all'ultima Release di https://github.com/vaccie/orbita: per una nuova versione basta pubblicare una Release con `Orbita-Setup.exe` e `Orbita-Portable.exe`.
