# Wechselmodell-Monitor

Live: https://exponyl.github.io/wechselmodell-monitor/

Dokumentation öffentlich zugänglicher Quellen zum Wechselmodell (Doppelresidenz). Die Aufnahme einer Quelle ist keine Bewertung der Quelle, ihres Herausgebers oder ihrer Autoren.

Die Seite bietet keine Rechtsberatung. Sie setzt keine Cookies, lädt keine Schriftarten und keine Skripte von anderen Servern und enthält kein Tracking.

## Seiten

- `index.html` – Einleitung, rechtlicher Rahmen, archivierter Fachbeitrag, durchsuchbares Verzeichnis
- `quellen-seite-2.html` – Gerichtsentscheidungen
- `wechselmodell.html` – Studienüberblick in der geprüften, zurückhaltenden Fassung
- `impressum.html` und `datenschutz.html` – Angaben der Exponyl GmbH. Die E-Mail wird erst im Browser zusammengesetzt.

## Daten

`data/sources.json` ist die pflegbare Liste. Jeder Eintrag hat Titel, Domain, Link, Art und das Datum der Prüfung. Gerichtsentscheidungen haben zusätzlich Gericht, Datum, Aktenzeichen und einen kurzen neutralen Inhalt. Es gibt keine wörtlichen Textauszüge und keine Bewertungsetiketten.

`data/review-queue.json` enthält nur Vorschläge. Sie erscheinen auf der Seite getrennt und werden nicht von selbst veröffentlicht.

`data/removed.md` nennt, was aus dem alten Verzeichnis und aus dem Suchgedächtnis nicht übernommen wurde, und warum.

`bekannte_urls.json` ist das Gedächtnis der früheren Suche. Neue Läufe schlagen diese Adressen nicht noch einmal vor.

## Prüflauf

GitHub Models ist seit dem 30. Juli 2026 abgeschaltet. Ein Aufruf mit `GITHUB_TOKEN` gegen `models.github.ai` funktioniert nicht mehr. Die Copilot-Befehlszeile in Actions wäre ein bezahlter Verbrauch von Copilot-Guthaben und wird hier nicht verwendet. Es liegt kein API-Schlüssel im Browser und keiner im Repository.

Stattdessen sucht ein geplanter Lauf öffentlich im Web (DuckDuckGo, ohne Schlüssel), lädt die Seite, prüft bei einem Ausfall das Internet Archive und ordnet nur dann ein, wenn der Text zum Wechselmodell, zur Doppelresidenz, zu Entfremdung oder zu einem dokumentierten Fall gehört. Foren, soziale Netzwerke, Werbung und erkennbare Themenferne fallen weg. Die Art stammt aus einer festen Liste (Parlament, Medien, Fachliteratur, Verband, Blog, Rechtsinformation, Gerichtsentscheidung). Wenn das Paket `@huggingface/transformers` geladen werden kann, verfeinert das lokale Modell `Xenova/multilingual-e5-small` nur diese Art. Sonst bleiben die Regeln. Das Ergebnis ist ein Pull Request mit der Prüfliste, nicht eine Änderung an `index.html`.

### Manuell

Nur anzeigen, ohne Dateien zu schreiben und ohne Modelldownload:

```bash
npm run vorschlaege -- --dry-run --no-model
```

Vorschläge in `data/review-queue.json` schreiben (weiterhin ohne Commit und ohne die Seite zu überschreiben):

```bash
npm run vorschlaege -- --no-model
```

Ohne `--no-model` versucht der Lauf das lokale Modell. Dafür einmal `npm install --no-save @huggingface/transformers`. Der erste Lauf lädt das Modell von Hugging Face.

Einen Vorschlag ins Verzeichnis übernehmen:

```bash
npm run freigeben -- --id=v-20261215-1
npm test
```

Danach die geänderten Datendateien selbst committen. `freigeben` setzt keine Bewertung und kopiert keinen Rohtext.

In GitHub: Actions öffnen, „Quellenprüfung“ wählen, „Run workflow“. Der Lauf braucht, dass Actions für das Repository erlaubt sind. Die Berechtigung steht in der Workflow-Datei (`contents: write`, `pull-requests: write`). Ein Merge erfolgt nicht automatisch.

### Zeitplan

Montags um 06:00 UTC, zusätzlich jederzeit von Hand. Der frühere tägliche Lauf, der `index.html` überschrieben und Etiketten vergeben hat, ist entfernt. `npm run update` gibt es nicht mehr. `update-search.js` und `extra-search.js` beenden sich mit einem Fehler.

## Tests

```bash
npm test
```

## Historie

Die alte Fassung, einschließlich des entfernten PDF, bleibt in der Git-Historie öffentlich lesbar. Diese Änderung schreibt die Historie nicht um.
