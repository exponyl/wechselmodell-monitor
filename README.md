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

`data/removed.md` nennt entfernte Quellen, auch tote Links nach zwei fehlgeschlagenen Läufen.

`data/lauf-log.md` protokolliert abgelehnte Funde mit Grund.

`data/link-status.json` zählt, wie oft ein bestehender Link hintereinander nicht erreichbar war.

## Automatische Ergänzung

Der Workflow `.github/workflows/quellen-pruefung.yml` läuft montags um 06:00 UTC und zusätzlich von Hand (`workflow_dispatch`). Er sucht öffentlich ohne Schlüssel, prüft die Funde und schreibt passende Einträge direkt nach `data/sources.json`. Danach pusht er auf `main`. GitHub Pages baut die Seite daraus neu. Es gibt keinen Pull Request und keine Freigabeliste.

Aufgenommen wird ein Fund nur, wenn alle Punkte gelten: der Link antwortet mit einem Erfolgscode, es ist kein Duplikat (gleiche Adresse oder gleiche Domain und gleicher Titel), der Text gehört zum Wechselmodell, zum Umgang oder zum Familienrecht, die Art ist bestimmt, und Titel sowie Kurzinhalt sind beschreibend, ohne Wertung und ohne Vorwurf gegen genannte Personen oder Stellen. Höchstens zehn neue Einträge pro Lauf. Gerichtsentscheidungen brauchen Gericht, Datum, Aktenzeichen und einen kurzen neutralen Inhalt, sonst entfallen sie. Neue Einträge haben `origin` `automatisch` und `checkedAt`.

Ein bestehender Link, der zwei Läufe hintereinander nicht erreichbar ist (kein Netz, 404, 410 oder Serverfehler), wandert nach `data/removed.md`. Ein 403 zählt nicht als tot, weil viele Seiten Programme abweisen und für Menschen weiter da sind.

Lokal ansehen, ohne zu schreiben:

```bash
npm run uebernehmen -- --dry-run --no-model
```

In GitHub: Actions, „Quellenprüfung“, „Run workflow“. Die Berechtigung `contents: write` steht in der Workflow-Datei. `update.yml` gibt es nicht mehr.

## Tests

```bash
npm test
```

## Historie

Die alte Fassung, einschließlich des entfernten PDF, bleibt in der Git-Historie öffentlich lesbar. Diese Änderung schreibt die Historie nicht um.
