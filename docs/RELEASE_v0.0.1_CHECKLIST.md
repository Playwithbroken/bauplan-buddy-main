# Desktop-Beta Release-Checkliste

> **Historische Checkliste.** Dateiname, alte Haken und fruehere Testzahlen
> sind keine aktuelle Releasefreigabe. Geltenden Ablauf und Pruefstand
> ueber die [Dokumentation](README.md) nachsehen.

<!-- bauplan:artifact-observation:v1:start -->
## Vorhandenes Installer-Artefakt: Beobachtung, keine Abnahme

- Paketversion: `0.0.2-beta.17`
- Installer: `release/Bauplan Buddy Setup 0.0.2-beta.17.exe`
- Groesse: `247094166` Bytes
- SHA256: `2B5BB9F12A48D9C320BE42E1CCA45040FC071451EED43763600FE94ECF64C959`
- SHA512 (Datei und beta.yml): `NIASFJCe02C913bgOyaI9HsJ1Ql9eMxnnLqe4IfX4WROCD0YXhz+u6ByN7je0xRQZE7WLvszY/MflTzGykL8TA==`
- Metadaten-Zeitstempel: `2026-11-27T09:18:02.868Z`
- Freigabestatus: NICHT FREIGEGEBEN.

Dieser Block belegt nur den lokalen Abgleich von Datei und Metadaten.
Der Metadaten-Zeitstempel ist kein QA-Datum. Er beweist weder eine bestandene
Installation noch die Uebereinstimmung mit dem heutigen Quellcode.
Historische Abnahmen und Checklisten unterhalb werden nicht aktualisiert.
Neue Funktionen brauchen ein eigenes isoliertes Paket und eine neue Abnahme.
<!-- bauplan:artifact-observation:v1:end -->

Einordnung vom 12.10.2026: Die folgenden Funktions- und Abnahmeberichte
beschreiben fruehere Staende, nicht eine Freigabe des oben beobachteten Pakets.
Aktuelle Quellcode-Fortschritte und offene Abnahmen: [Masterplan](MARKTREIFE_MASTERPLAN.md).

Hinweis: Diese Datei behaelt ihren historischen Namen
`RELEASE_v0.0.1_CHECKLIST.md`, damit aeltere Release-Verweise weiter
funktionieren. Die aktuelle Release-Notiz fuer `0.0.2-beta.17` ist
`docs/RELEASE_0.0.2-beta.17.md`; diese Datei ist die lokale
Desktop-Beta-Abnahmecheckliste.

Diese Checkliste gilt fuer den lokalen Windows/Electron-Beta-Build. Aktuelle
Paketversion: `0.0.2-beta.17`.

## 1. Pre-Release-Pruefung

- Sicherstellen, dass der Release-Branch nur beabsichtigte
  Beta-Stabilisierungs-Aenderungen enthaelt.
- Sicherstellen, dass `release/`, `dist/`, `playwright-report/`,
  `playwright-beta-report/`, `.playwright-mcp/`, `test-results/`,
  `test-results-beta/` und lokale Logs nicht gestaged sind.
- Sicherstellen, dass der Beta-Scope local-first bleibt: Dashboard, Projekte,
  Angebote, Rechnungen, Kalender, Kunden, Dokumente, Einstellungen.

Befehle:

```bash
git status
npm run quality:beta
npm run bundle:beta
npm run changeset:beta:diff
npm run quality:desktop-beta
npm run quality:desktop-beta:installer
npm run release:beta:docs
```

Der normale Playwright-Beta-Smoke laeuft nur mit Chromium. Fuer die breitere
Legacy-Browser-Matrix nach Installation aller Playwright-Browser:

```bash
PLAYWRIGHT_FULL_MATRIX=true npm run test:e2e:legacy
```

## 2. Windows-Preflight

Desktop-Release-Preflight ohne Publishing ausfuehren:

```bash
npm run preflight:desktop-release:win
```

Fuer GitHub-Actions-Publishing muessen Signing- und Publishing-Secrets
konfiguriert sein, bevor `publish=true` gesetzt wird.

## 3. Lokaler Installer-Dry-Run

```bash
npm run build:desktop:win
```

Dieser Befehl ist der normale Windows-Releasepfad und kann je nach
Signing-/Windows-Umgebung zusaetzliche Voraussetzungen haben. Fuer das
reproduzierbare lokale Desktop-Beta-Gate:

```bash
npm run quality:desktop-beta
```

Dieses Gate startet auch die unpacked Windows-App einmal und prueft, dass der
Produktions-Renderer startet.

Fuer einen verteilbaren unsigned Beta-Installer:

```bash
npm run quality:desktop-beta:installer
npm run release:beta:docs
```

Dieses finale Gate baut den lokalen unsigned Beta-Installer mit
`signExecutable=false`, prueft VersionInfo, unsigned
Windows-Beta-Authenticode-Status und fuehrt
`npm run smoke:desktop:win:installer` aus. Der Installer-Smoke installiert
still in ein lokales Testverzeichnis, startet die installierte EXE, wartet auf
das Produktions-Renderer-Signal, prueft Login, startet die App neu, prueft
Projektpersistenz, exportiert und importiert ein Backup, prueft das native
Update-Panel und entfernt die Testinstallation wieder. Vor diesem isolierten
Flow prueft er den paketbasierten Default-Installationspfad pro Benutzer und
entfernt auch diese Default-Testinstallation, sofern dort noch keine echte
lokale Nutzerinstallation liegt. Ist bereits eine Installation unter
`%LOCALAPPDATA%\Programs\bauplan-buddy` vorhanden, bleibt sie unangetastet und
der Smoke nutzt nur das temporaere Testverzeichnis. Das Gate bricht ab, wenn am
Default-Benutzerpfad bereits eine lokale Installation erkannt wird.

Artefakte in `release/` pruefen:

- Windows-Installer `.exe`
- Updater-Metadaten `beta.yml`
- Blockmap-Datei

Historische Beta-Artefaktreferenz vom 27.08.2026 (nicht das heute beobachtete Paket):

- `release/Bauplan Buddy Setup 0.0.2-beta.17.exe`
- Groesse `203876625` Bytes
- SHA256 `D61A2D73FE51B7C5C7E2F6027B2AFC31508946D3A0454D42E955BF8FCCC44755`
- `beta.yml` Release-Date `2026-08-27T15:00:56.608Z`

Das komplette lokale Installer-Gate ist laut damaligem Protokoll fuer diese
historische Artefaktreferenz am 27.08.2026 gruen gelaufen. Daraus folgt keine
Abnahme des heute vorhandenen Installers mit anderer Groesse und Pruefsumme.

Artefakt-Nachkontrolle vom 27.08.2026: Das komplette lokale Installer-Gate
wurde nach Security-Update, Capability-Schicht und deutschem
Wiederherstellungs-Polish erneut ausgefuehrt. `Get-FileHash`,
Installer-Groesse und `release\beta.yml` wurden gegen das lokale Artefakt
geprueft. `npm run release:beta:docs` bestaetigt, dass die Release-Dokus mit
den oben genannten Werten uebereinstimmen.

GitHub-PR-CI-Status:

- `CI/CD Pipeline` Run `#53` war fuer Commit `ecdcd14` gruen.
- Dieses CI-Gate deckt TypeScript, Lint, Jest-Coverage-Reporting, Vite-Build
  und den Playwright-Beta-Smoke ab.

## 4. Manueller Beta-Smoke

Ergebnis in `docs/DESKTOP_BETA_MANUAL_QA.md` dokumentieren.

- Windows-App installieren und starten. Der automatische Installer-Smoke deckt
  Silent-Install, Start, Login, App-Neustart, Persistenz, Backup-Export,
  Backup-Import, natives Update-Panel und Bereinigung bereits ab; dieser
  manuelle Schritt nutzt den interaktiven NSIS-One-Click-Start aus dem
  Explorer.
- Mit `admin@bauplan.de` / `admin123` anmelden.
- Je ein Projekt, Angebot, Rechnung, Termin, Kunde und Dokument anlegen.
- Einen Projekttitel bearbeiten, Projektliste filtern und pruefen, dass der
  geaenderte Titel nach Reload erhalten bleibt.
- Ein Angebot und eine Rechnung aus der lokalen Liste exportieren.
- Einen Dokumenteintrag loeschen und pruefen, dass die Loeschabfrage erscheint.
- App schliessen und neu starten.
- Pruefen, dass die Eintraege weiterhin vorhanden sind.
- Backup exportieren, lokale Beispieldaten zuruecksetzen und Backup
  wiederherstellen.
- Supportbericht herunterladen und pruefen, dass er keine rohen Kunden- oder
  Projektdatensaetze enthaelt.
- Einstellungen oeffnen und lokale Beispieldaten zuruecksetzen.
- App bei 1366x768, 1920x1080, 768x1024 und 390x844 pruefen.
- Pruefen, dass die App keinen Crash-Screen und keine sichtbaren
  Encoding-Schaeden zeigt.

## 5. Rollback-Bereitschaft

- Vorherigen Beta-Installer verfuegbar halten.
- Wenn der Build fehlerhaft ist, Release als Draft/Prerelease markieren und
  eine gepatchte Beta ausliefern.
