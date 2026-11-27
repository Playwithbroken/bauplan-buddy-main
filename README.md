# Bauplan Buddy - Baustellenmanagement-Plattform

Bauplan Buddy ist eine Baustellenmanagement-Plattform fuer Planung, Dokumente,
Angebote, Rechnungen und lokale Desktop-Arbeitsablaeufe. Das Repository
enthaelt das React/Vite-Frontend und ein experimentelles Node-basiertes
Microservice-Backend.

**Dokumentation: [hier beginnen](docs/README.md).** Dort sind aktuelle
Arbeitsgrundlagen, Fachreferenzen und Archiv getrennt. Der zuletzt gepruefte
Quellcode und der vorhandene Installer haben unterschiedliche Pruefstaende.

## Highlights

Die folgenden Punkte nennen vorhandene Bausteine. Verfuegbarkeit je Betriebsmodus
und offene Abnahmen stehen im [Produktumfang](docs/BETA_PRODUCT_SCOPE.md).

- Drag-and-drop-Kalender mit wiederkehrenden Terminen und Ruhezeiten
- Rechnungs- und Lieferschein-Automatisierung mit Export, OCR und
  Buchhaltungsanbindungen
- Dokumentenbereich mit Vorlagen, Versionierung und CAD/BIM-Anknuepfung
- Offline-faehige PWA-Shell mit Theme-Presets und Accessibility-Werkzeugen
- Gemeinsames Designsystem auf Basis von Radix UI und Tailwind

## Cloudflare-Webtest – lokale Vorbereitung

Ein getrenntes Hosting-Labor fuer das vorhandene Webfrontend liegt unter
[infra/cloudflare](infra/cloudflare/README.md). Es verwendet synthetische
API-/Auth-Adressen, eigene Buildausgaben und einen lokalen Cloudflare-Laufzeittest.
Der Staging-Vorabcheck gleicht Frontend, Backend und Produktionsziel-Inventar ab;
Hosting-/Zielkonfiguration sind an das Buildartefakt gebunden.
Keine Cloud-Ressourcen oder Veroeffentlichung. Echte Staging-API, Datenbank,
Anmeldung, Zugriffsschutz und Web-/Desktop-Abnahme sind noch separat erforderlich.

## Aktuelle Desktop-Beta

Das aktive Beta-Ziel ist eine lokale Windows/Electron-Desktop-Beta:
`0.0.2-beta.17`. Sie ist local-first, nutzt Browser-Speicher fuer lokale Daten
und benoetigt weder Supabase noch Backend-Services oder Cloud-Synchronisierung.

Stabiler Beta-Scope:

- Dashboard
- Projekte
- Angebote
- Rechnungen
- Kalender
- Kunden
- Dokumente
- Einkauf und Lieferungen
- Teilwareneingänge, Lieferantenrechnungen und Drei-Wege-Abgleich mit Zahlungssperre
- Rollen und Berechtigungen
- Einstellungen

Projektbestellungen aktualisieren das Bestellobligo und übernehmen gebuchte
Wareneingänge ohne Doppelzählung in die Projekt-Istkosten. Lieferantenrechnungen
werden gegen Bestellung, Wareneingang, Bestellpreis und bereits abgerechnete
Mengen geprüft.

Fuer den spaeteren gemeinsamen Web-/Desktop-Betrieb existiert jetzt ein erster
serverseitiger Einkaufs-Vertikalschnitt mit PostgreSQL/Prisma,
Mandantentrennung, Rollenpruefung, Versionskonflikten und Audit-Ereignissen.
Er bleibt standardmaessig von der lokalen Desktop-Beta getrennt. Eine
Admin-Abnahmeoberflaeche kann bewusst mit
`VITE_PROCUREMENT_MIGRATION_PILOT=true` freigeschaltet werden; sie prueft und
uebertraegt einen lokalen Erstbestand einmalig und ermoeglicht danach eine
separate Lese- und Schreibfreigabe. Nach dem kontrollierten Cutover muss
`VITE_PROCUREMENT_SERVER_REQUIRED=true` auf allen Arbeitsplaetzen gesetzt sein:
Ist der fuehrende Server nicht erreichbar, werden lokale Ersatzbuchungen dann
gesperrt.

Primaere Arbeitsgrundlagen:

- [Dokumentationsuebersicht](docs/README.md)
- [Produktumfang und Betriebsmodi](docs/BETA_PRODUCT_SCOPE.md)
- [Aktueller Pruefstand](docs/BETA_TEST_GATE.md)
- [Release-Ablauf](docs/DESKTOP_RELEASE_PIPELINE.md)

Fruehere Paket- und Abnahmeberichte sind in der Uebersicht gesondert eingeordnet.

## Repository-Aufbau
- `src/` - React-Anwendung mit Komponenten, Seiten, Services und Utilities
- `backend/` - Experimenteller npm-Workspace fuer Prisma-Services mit Postgres und RabbitMQ
- `docs/` - Architektur, Roadmaps, Implementierungsplaene und Smoke-Tests
- `e2e/` - Playwright-Test-Suite und Fixtures
- `public/` - Statische Assets und HTML-Basis-Shell
- `deploy.ps1` - Historischer Vercel-/Netlify-Helfer, kein aktueller Rolloutweg

## Voraussetzungen
- Node.js `>=22 <23` und npm `>=11 <12`, entsprechend [package.json](package.json).
- Fuer reproduzierbare Installationen den vorhandenen npm-Lockfile verwenden.
- Docker Desktop optional fuer den Backend-Stack mit Postgres und RabbitMQ
- Playwright-Browser fuer lokale E2E-Tests: `npx playwright install --with-deps`
  unter Linux/macOS

## Setup Und Lokale Entwicklung
1. Abhaengigkeiten installieren:
   ```bash
   npm ci
   ```
2. Umgebung konfigurieren:
   ```bash
   cp .env.example .env.local
   ```
   `VITE_API_URL`, `VITE_USE_API` und `VITE_AUTH_MODE` passend zum Betriebsmodus
   anpassen.
3. Frontend-Entwicklungsserver starten, Standard ist `http://localhost:5173`:
   ```bash
   npm run dev
   ```
4. Optional das experimentelle Backend starten:
   ```bash
   cd backend
   npm install
   cp .env.example .env
   docker compose up -d     # startet Postgres + RabbitMQ
   npm run dev --workspace services/quote-service
   ```
   Weitere Services liegen unter `backend/services/*` und teilen Libraries ueber
   npm-Workspaces.

## Scripts
| Befehl | Beschreibung |
|---------|-------------|
| `npm run dev` | Vite-Entwicklungsserver starten |
| `npm run build` | Produktionsbuild erstellen |
| `npm run build:desktop` | Desktop-Artefakte mit Electron Builder bauen |
| `npm run build:desktop:win` | Windows-Desktop-Installer (`.exe`) bauen |
| `npm run build:desktop:mac` | macOS-Desktop-Installer (`.dmg`) bauen |
| `npm run quality:beta` | Lokales Desktop-Beta-Quality-Gate ausfuehren |
| `npm run quality:desktop-beta:installer` | Vollstaendiges Windows-Beta-Gate inklusive Installer-Build, installierter App und Release-Doku-Abgleich ausfuehren |
| `npm run audit:security` | Dependency-Audit fuer die Beta ausfuehren; High/Critical und nicht dokumentierte Moderate-Findings blockieren |
| `npm run artifact:hygiene` | Generierte Artefaktordner gegen Git-Tracking und `.gitignore` pruefen |
| `npm run scope:desktop-beta` | Sichtbaren Desktop-Beta-Scope gegen Legacy-/Demo-Routen pruefen |
| `npm run bundle:beta` | JavaScript-Chunk-Groessenbudget nach einem Build pruefen |
| `npm run changeset:beta` | Gestagte Dateien gegen den dokumentierten Desktop-Beta-Changeset pruefen |
| `npm run changeset:beta:worktree` | Gesamten Dirty-Worktree gegen den dokumentierten Desktop-Beta-Changeset auditieren |
| `npm run changeset:beta:list` | Commitfaehige Dirty-Dateien aus dem dokumentierten Desktop-Beta-Changeset ausgeben |
| `npm run changeset:beta:diff` | Whitespace-/Patch-Check nur fuer den dokumentierten Desktop-Beta-Changeset ausfuehren |
| `npm run release:beta:docs` | Schutztests und begrenzten Artefakt-Abgleich ausfuehren; keine Freigabe |
| `npm run release:beta:docs:update` | Nur markierte Artefakt-Beobachtungsbloecke aktualisieren; historische QA bleibt unveraendert |
| `npm run preflight:desktop-release -- --platform=win|mac --publish=true|false --tag=vX.Y.Z` | Release-Voraussetzungen pruefen: Version, Tag und Secrets |
| `npm run verify:desktop-release -- --platform=win|mac --dir=release` | Desktop-Release-Artefakte per Smoke pruefen |
| `npm run preview` | Produktionsbuild lokal ansehen |
| `npm run build:dev` | Build im Entwicklungsmodus erstellen, nuetzlich fuer schnelle Smoke-Tests |
| `npm run build:analyze` | Produktionsbuild mit Bundle-Analyzer-Bericht erstellen |
| `npm run lint` | ESLint fuer den Projektumfang ausfuehren |
| `npm run preflight:runtime` | Lokale Node-/npm-Version gegen den Beta-Rahmen pruefen |
| `npm run test:inventory` | Beta-Pruefbefehl selbst testen, explizite Testauswahl und Legacy-Inventar pruefen |
| `npm run test` | Jede deklarierte Beta-Suite ausfuehren und vollstaendige Ergebnisse kontrollieren |
| `npm run test:watch` | Jest-Diagnose im Watch-Modus starten; kein vollstaendiges Freigabe-Gate |
| `npm run test:e2e` | Playwright-End-to-End-Suite ausfuehren |
| `npm run test:e2e:ui` | Playwright-UI-Modus starten |
| `npm run test:e2e:report` | Letzten Playwright-Bericht oeffnen |

## Tests Und Quality-Gates

Die aktuellen Ergebnisse, Testzahlen und Grenzen stehen ausschliesslich im
[Pruefstand](docs/BETA_TEST_GATE.md). Diese Einstiegsdatei wiederholt keine
wechselnden Testergebnisse oder Audit-Zahlen.

- `npm test -- --maxWorkers=2` fuehrt alle deklarierten Beta-Suiten aus und prueft die tatsaechliche vollstaendige Ausfuehrung.
- `npm run test:inventory` prueft Testauswahl und getrennte Legacy-Suiten.
- `npm run typecheck:beta`, `npm run lint` und `npm run scope:desktop-beta` pruefen Typen, Code und Produktgrenze.
- `npm run changeset:beta:imports` prueft die explizite [Produktzuordnung](docs/BETA_PRODUCT_SCOPE.md); unbekannte erreichbare Aenderungen bleiben gesperrt.
- `npm run changeset:beta:diff` prueft den dokumentierten Changeset; die Worktree-Befehle dienen der Zuordnung und stagen nichts.
- `npm run audit:security` ermittelt den aktuellen Dependency-Pruefstand.
- `npm run quality:beta` verbindet die in [package.json](package.json) definierten Frontend-Gates und erstellt einen Build.
- `npm run quality:desktop-beta:installer` umfasst zusaetzlich den Windows-Installer und die Paketabnahme; Details im [Release-Ablauf](docs/DESKTOP_RELEASE_PIPELINE.md).
- `npm run release:beta:docs` gleicht vorhandene Paketdateien und markierte Beobachtungsbloecke ab. Das ist keine neue Paketfreigabe.

Einzeltests und Watch-Laeufe sind Diagnosehilfen. Neue Pruefluecken und
Fachvertraege gehoeren in den [Produktumfang](docs/BETA_PRODUCT_SCOPE.md),
zum Beispiel den [Projektvertrag](docs/PROJECT_DETAILS_CONTRACT.md).


## Bereitstellung

`npm run build` und `npm run preview` pruefen einen Web-Build, erteilen aber
keine Installations- oder Veroeffentlichungsfreigabe. Der spaetere Betrieb
folgt dem [Rollout-Plan](docs/PRODUCTION_ROLLOUT_BAUPLANBUDDY.md), dem
[Cloudflare-Labor](infra/cloudflare/README.md) und dem
[Desktop-Release-Ablauf](docs/DESKTOP_RELEASE_PIPELINE.md).

Die alten Vercel-/Netlify-Anweisungen sind im Archiv eingeordnet.
`deploy.ps1` bleibt ein historischer Helfer und wird durch diese Dokumentation
nicht ausgefuehrt.

## Dokumentationskarte

Die vollstaendige Einordnung steht in der
[zentralen Dokumentationsuebersicht](docs/README.md), einschliesslich
Fachvertraegen, Verlaufsjournalen, Paketnachweisen und archivierten Leitfaeden.

## Historische UI-Notizen

Diese frueheren Hinweise sind vor erneuter Uebernahme gegen den aktuellen
Produktumfang und Quellcode zu pruefen; sie sind kein zweiter aktueller Arbeitsplan.

- `src/components/NotificationSettingsDialog.tsx`: Nach erfolgreichem
  `handleSave` fehlt eine nutzerseitige Bestaetigung. Toast oder Snackbar
  ergaenzen, damit das Schliessen des Dialogs nicht das einzige Signal ist.
  Permission-Fehler sichtbar melden statt nur in die Konsole zu schreiben.
- `src/components/NotificationSettingsDialog.tsx`: Der eigene Picker fuer
  Erinnerungs-Einheiten faellt auf ein natives `<select>` zurueck. Fuer
  konsistentes Styling und Tastaturverhalten, besonders im Dark Mode, auf
  `Select` aus dem Designsystem umstellen.
- `src/components/ui/theme-toggle.tsx`: Clipboard-Import/-Export nutzt
  `navigator.clipboard`, was in Nicht-HTTPS-Kontexten fehlschlagen kann.
  Fallback per Modal oder Datei-Download ergaenzen und Feature Detection
  einbauen.
- Global: Responsive-Zustaende dichter Karten, besonders Kalender und
  Benachrichtigungsdialog, unter 768px pruefen. Einige Abschnitte koennen
  wegen fixer Abstaende ueberlaufen; offene Punkte stehen in
  `docs/roadmaps/notification-system-roadmap.md`.

## Bekannte Punkte
- Encoding: Einige Tools reagieren weiterhin empfindlich, wenn Nicht-ASCII-
  Umlaute wie `ue`, `oe` und `ae` nicht konsistent gehandhabt werden. In
  Quelltexten ASCII-freundliche Schreibweisen verwenden oder vor dem Commit
  Skripte zur Encoding-Bereinigung ausfuehren.

## Support

Fuer Arbeitsgrundlagen und Fehlersuche die [Dokumentationsuebersicht](docs/README.md)
verwenden. Neue Ergebnisse in der zustaendigen vorhandenen Datei dokumentieren;
die Pflege-Regeln stehen ebenfalls dort.
