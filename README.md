# Bauplan Buddy - Baustellenmanagement-Plattform

Bauplan Buddy ist eine Baustellenmanagement-Plattform fuer Planung, Dokumente,
Angebote, Rechnungen und lokale Desktop-Arbeitsablaeufe. Das Repository
enthaelt das React/Vite-Frontend und ein experimentelles Node-basiertes
Microservice-Backend.

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen)](#)
[![PWA Ready](https://img.shields.io/badge/PWA-ready-blue)](#)
[![TypeScript](https://img.shields.io/badge/TypeScript-ready-blue)](#)

## Highlights
- Drag-and-drop-Kalender mit wiederkehrenden Terminen und Ruhezeiten
- Rechnungs- und Lieferschein-Automatisierung mit Export, OCR und
  Buchhaltungsanbindungen
- Dokumentenbereich mit Vorlagen, Versionierung und CAD/BIM-Anknuepfung
- Offline-faehige PWA-Shell mit Theme-Presets und Accessibility-Werkzeugen
- Gemeinsames Designsystem auf Basis von Radix UI und Tailwind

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
- Einstellungen

Primaere Beta-Dokumente:

- Status: `docs/DESKTOP_BETA_STATUS.md`
- Import-/Scope-Graph: `docs/DESKTOP_BETA_IMPORT_GRAPH.md`
- Release-Notizen: `docs/RELEASE_0.0.2-beta.17.md`
- Manuelles QA-Protokoll: `docs/DESKTOP_BETA_MANUAL_QA.md`
- Historische Kompatibilitaets-Checkliste: `docs/RELEASE_v0.0.1_CHECKLIST.md`

## Repository-Aufbau
- `src/` - React-Anwendung mit Komponenten, Seiten, Services und Utilities
- `backend/` - Node-20+-Workspace fuer Prisma-Services mit Postgres und RabbitMQ
- `docs/` - Architektur, Roadmaps, Implementierungsplaene und Smoke-Tests
- `e2e/` - Playwright-Test-Suite und Fixtures
- `public/` - Statische Assets und HTML-Basis-Shell
- `deploy.ps1` - Windows-Helfer fuer Build und Deployment-Schritte

## Voraussetzungen
- Node.js 20 LTS; fuer reproduzierbare Installationen `nvm`, `fnm` oder Volta
  nutzen
- npm 9+; Bun wird ueber `bun.lockb` unterstuetzt, der primaere Workflow ist
  aber npm
- Docker Desktop optional fuer den Backend-Stack mit Postgres und RabbitMQ
- Playwright-Browser fuer lokale E2E-Tests: `npx playwright install --with-deps`
  unter Linux/macOS

## Setup Und Lokale Entwicklung
1. Abhaengigkeiten installieren:
   ```bash
   npm install
   ```
   _(Alternative: `bun install`)_
2. Umgebung konfigurieren:
   ```bash
   cp .env.example .env.local
   ```
   `VITE_API_URL`, `VITE_USE_API` und `VITE_USE_MOCK_BACKEND` bei Bedarf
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
| `npm run release:beta:docs` | Lokale Installer-Artefakte gegen Release-Dokumente pruefen |
| `npm run release:beta:docs:update` | Lokale Installer-Artefaktwerte in den Release-Dokumenten aktualisieren und danach pruefen |
| `npm run preflight:desktop-release -- --platform=win|mac --publish=true|false --tag=vX.Y.Z` | Release-Voraussetzungen pruefen: Version, Tag und Secrets |
| `npm run verify:desktop-release -- --platform=win|mac --dir=release` | Desktop-Release-Artefakte per Smoke pruefen |
| `npm run preview` | Produktionsbuild lokal ansehen |
| `npm run build:dev` | Build im Entwicklungsmodus erstellen, nuetzlich fuer schnelle Smoke-Tests |
| `npm run build:analyze` | Produktionsbuild mit Bundle-Analyzer-Bericht erstellen |
| `npm run lint` | ESLint fuer den Projektumfang ausfuehren |
| `npm run preflight:runtime` | Lokale Node-/npm-Version gegen den Beta-Rahmen pruefen |
| `npm run test:inventory` | Jest-Beta-Testauswahl und Legacy-Testinventar pruefen |
| `npm run test` | Jest-Unit-Tests ausfuehren |
| `npm run test:watch` | Jest im Watch-Modus starten |
| `npm run test:e2e` | Playwright-End-to-End-Suite ausfuehren |
| `npm run test:e2e:ui` | Playwright-UI-Modus starten |
| `npm run test:e2e:report` | Letzten Playwright-Bericht oeffnen |

## Tests Und Quality-Gates
- Fuer die aktuelle lokale Desktop-Beta `npm run quality:beta` verwenden.
- Fuer den Windows-Installer-Release-Kandidaten `npm run quality:desktop-beta:installer` verwenden.
- Lokaler und CI-Rahmen: Node `>=22 <23`, npm `>=11 <12`.
- `npm run test:inventory` prueft, dass das Beta-Jest-Gate bewusst bei Beta-Smoke, Capability-Schicht und Electron-Security bleibt, und zaehlt die separaten Legacy-/Full-Suite-Tests.
- `npm run test` deckt aktuell Beta-Smoke, Capability-Schicht und Electron-Security ab.
- `npm run scope:desktop-beta` blockiert Legacy-/Demo-/Admin-/AI-/Realtime-Routen im normalen Desktop-Beta-Pfad.
- `npm run artifact:hygiene` blockiert neue getrackte `dist/`, `release/`, Playwright-/Test-Output- oder lokale Tool-Artefakte; historisch getrackte `coverage/`-Dateien bleiben als separater Cleanup-Block dokumentiert.
- `npm run quality:beta` enthaelt `preflight:runtime`, `scope:desktop-beta`, `artifact:hygiene`, `changeset:beta`, `changeset:beta:diff`, `audit:security`, `test:inventory` und `bundle:beta`; falsche Laufzeitversionen, Legacy-Routen, generierte Artefakte im Git-Index, falsche staged Dateien, Whitespace-/Patch-Fehler im Beta-Changeset, High/Critical-Dependency-Findings, nicht dokumentierte Moderate-Findings, unklare Jest-Testauswahl und zu grosse JavaScript-Chunks blockieren damit auch das Standard-Beta-Gate.
- Der GitHub-Haupt-CI-Workflow fuehrt die Beta-Scope-, Artefakt-Hygiene-, Changeset-, Security- und Test-Inventar-Gates ebenfalls aus, bevor Build, Bundle-Check und Playwright-Smoke laufen.
- Der Dependency-Audit erlaubt aktuell nur die dokumentierte dev-only Jest/Istanbul-`js-yaml`-Kette `GHSA-h67p-54hq-rp68` bis `2026-07-31`; neue Moderate-/High-/Critical-Findings blockieren `npm run audit:security`.
- Vor einem spaeteren Commit `npm run changeset:beta` ausfuehren, damit nur dokumentierte Beta-Dateien gestaged sind.
- `npm run changeset:beta:worktree` ist eine Sortierhilfe fuer den grossen Dirty-Worktree und darf rot sein, solange bewusst fremde/unabhaengige Dateien offen bleiben.
- `npm run changeset:beta:list` gibt nur die Dirty-Dateien aus, die laut Guard zum Beta-Changeset gehoeren; der Befehl staged nichts.
- `npm run changeset:beta:diff` ersetzt in diesem Dirty-Worktree den pauschalen `git diff --check`; der volle Git-Check ist erst nach Sortierung der fremden Dateien sinnvoll.
- `npm run quality:desktop-beta:installer` aktualisiert nach dem Installer-Build die Release-Doku-Artefaktwerte und prueft sie direkt; `npm run release:beta:docs` bleibt als schnelle reine Einzelpruefung verfuegbar.
- Das finale interaktive Windows-QA-Ergebnis in `docs/DESKTOP_BETA_MANUAL_QA.md` dokumentieren.
- Vor UI-Commits `npm run lint` ausfuehren, damit Tailwind-Klassen konsistent bleiben.
- Fuer breitere Legacy-Web-/Cloud-Flows erst eigene Gates definieren; sie sind nicht Teil der lokalen Desktop-Beta-Abnahme.

## Bereitstellung
- Schneller Check vor Auslieferung: `npm run build` und danach
  `npm run preview`
- Der Windows-Helfer `./deploy.ps1` kapselt Build- und Upload-Schritte fuer
  Vercel/Netlify.
- Docker-Workflow:
  ```bash
  docker build -t bauplan-buddy .
  docker run -p 3000:80 bauplan-buddy
  # oder docker compose
  docker compose up
  ```
- Fuer Vercel/Netlify `VITE_USE_API=true` setzen und auf das deployte Backend
  oder den Mock-Service zeigen.

## Dokumentationskarte
- Bereitstellung: `DEPLOYMENT_GUIDE.md`
- Umgebungsreferenz: `ENVIRONMENT_CONFIG.md`
- Drag-and-drop-Uebersicht: `drag-and-drop-implementation-summary.md`
- Testleitfaeden: `FILTERING_TESTING_GUIDE.md`, `TESTING_README.md`
- Reporting-Pipeline: `ENHANCED_REPORTING.md`
- Backend-Roadmap: `docs/backend-implementation-roadmap.md`
- Desktop-Release-Pipeline: `docs/DESKTOP_RELEASE_PIPELINE.md`
- Desktop-Beta Import-/Scope-Graph: `docs/DESKTOP_BETA_IMPORT_GRAPH.md`
- Desktop-Beta-Status: `docs/DESKTOP_BETA_STATUS.md`
- Desktop-Beta-Release-Notizen: `docs/RELEASE_0.0.2-beta.17.md`
- Desktop-Beta manuelle QA: `docs/DESKTOP_BETA_MANUAL_QA.md`

## UI-Folgepunkte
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
- Automatisierung und Deployment-Skripte: `DEPLOYMENT_GUIDE.md`
- Umgebung und Fehlersuche: `ENVIRONMENT_CONFIG.md`
- Fuer UI-Regressionen einen Smoke-Test-Eintrag unter `docs/smoke-tests/`
  ergaenzen.

Bereit zur Auslieferungspruefung: `npm run build` ausfuehren und danach
`./deploy.ps1` fuer gefuehrte Deployment-Schritte nutzen.
