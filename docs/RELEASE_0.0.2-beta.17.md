# Release 0.0.2-beta.17

## Ziel

`0.0.2-beta.17` ist ein lokaler Windows/Electron-Beta-Kandidat fuer Bauplan
Buddy. Der Beta-Scope ist local-first und benoetigt keine Cloud-, Supabase-,
Backend- oder Multi-Tenant-Infrastruktur.

## Stabiler Beta-Scope

- Dashboard
- Projekte
- Angebote
- Rechnungen
- Kalender
- Kunden
- Dokumente
- Einstellungen

Nicht Teil dieser Beta sind produktive Cloud-Team-Nutzung, produktive
Backend-Integration, Admin-Spezialbereiche, unfertige Integrationen und
Realtime-/AI-Demo-Flaechen.

## Abnahme-Status

- Das Desktop-Installer-Gate `npm run quality:desktop-beta:installer` wurde am
  14.06.2026 nach dem `changeset:beta:diff`-Gate, der Release-Doku-
  Aktualisierung und dem Vite-Chunk-Split erneut vollstaendig gruen
  ausgefuehrt.
- Das Desktop-Installer-Gate `npm run quality:desktop-beta:installer` wurde am
  06.07.2026 erneut vollstaendig gruen ausgefuehrt. Der Lauf deckte
  `quality:beta`, unpacked Windows-Build/-Smoke, unsigned Installer-Build,
  Authenticode-`NotSigned`-Pruefung, VersionInfo, Installer-Smoke und
  Release-Doku-Abgleich ab.
- Automatisiert geprueft sind TypeScript, Lint, `scope:desktop-beta`,
  `artifact:hygiene`, `changeset:beta`, `changeset:beta:diff`, `audit:security`,
  `audit:prod`,
  `test:inventory`, Jest,
  Playwright-Beta-Smoke, Vite-Build, `bundle:beta`, Kernmodul-Persistenz, Drucklayout-Persistenz,
  lokale Kunde/Projekt/Angebot-Beziehungen,
  Bereinigung lokaler Kunden-/Projektverweise beim Loeschen,
  Angebots-/Rechnungs-Export und Druckansicht mit Kunde/Projekt-Kontext,
  optionales Drucklogo inklusive Logogroesse, Logo-Position, alter
  Speicherstaende ohne Logo, Drucklayout-Reset und verworfener ungueltiger
  Logo-Daten,
  lokaler Dokumentimport, importierte und verlinkte Dokument-Neuzuordnung,
  Missing-File-Zustand, Backup-Export, Backup-Import mit Bestaetigung und
  Supportbericht ohne Rohdaten.
- Der Produktionsbuild trennt React und grosse optionale Bibliotheken in
  stabile Vendor-Chunks. Der Haupt-JavaScript-Chunk bleibt dadurch unter der
  Vite-Warngrenze von 500 kB; `npm run bundle:beta` blockiert Regressionen.
- Der lokale Build-/Desktop-Stack wurde fuer diesen Kandidaten konservativ
  aktualisiert: Vite `7.3.5`, Electron `40.10.3`, Electron-Builder `26.15.3`
  und Electron-Updater `6.8.9`. Major-Upgrades bleiben fuer eine separate
  Produktphase ausgeklammert.
- Nachkontrolle vom 09.07.2026: `npm run quality:beta` lief nach den
  Cleanup-, Security- und CI-Gate-Commits erneut vollstaendig gruen, inklusive
  Jest (3 Suites, 21 Tests), Playwright-Beta-Smoke (20/20), Vite-Build und
  Bundle-Budget (`index-Bi04NI1T.js`, 439624 Bytes).
- Der lokale unsigned Windows-Build nutzt `CSC_IDENTITY_AUTO_DISCOVERY=false`:
  Der Beta-Installer bleibt unsigned, aber EXE-Icon und
  VersionInfo-Ressourcen werden weiter geschrieben. Das Release-Verify prueft
  ProductName, FileDescription und CompanyName gegen `Bauplan Buddy`.
- `npm run artifact:hygiene` ist Teil von `quality:beta` und blockiert neue
  getrackte Build-/Release-/Playwright-/Test- und Coverage-Artefakte. Die 724
  historisch getrackten `coverage/`-Dateien wurden am 09.07.2026 in einem
  eigenen Cleanup-Block entfernt.
- Route- und Performance-Preloading akzeptieren die sichtbaren Desktop-Beta-
  Routen, importieren aber keine alten `src/pages/*`-Chunks mehr. Das
  reduziert Doppelstruktur-Risiko zwischen aktueller Desktop-Shell und alter
  Web-Seitenbasis.
- Das Desktop-Installer-Gate prueft zusaetzlich Desktop-Preflight, unpacked
  App-Smoke, unsigned Installer-Build, Release-Artefaktpruefung,
  Authenticode-`NotSigned`-Status, Default-Installationspfad,
  Silent-Install-Smoke, Start der installierten App, Login, echten
  App-Neustart, Projektpersistenz, nativen Update-Panel-Check, Bereinigung und
  Release-Doku-Aktualisierung mit anschliessendem Abgleich.
- Die Desktop-Sicherheitsbasis ist fuer diesen Kandidaten gehaertet:
  High/Critical-Dependency-Findings und nicht dokumentierte Moderate-Findings
  werden durch `npm run audit:security` blockiert, Electron-Datei-IPC ist auf
  erlaubte Benutzer-/App-Pfade begrenzt,
  Schreibvorgaenge pruefen Dateinamen und Payload-Groesse, externe Links sind
  auf HTTPS-Allowlist-Hosts reduziert, Datei-Dialogoptionen werden auf
  `openFile` und optional `multiSelections` begrenzt, neue Renderer-Fenster
  werden blockiert, Navigation bleibt auf dem App-Origin, und der lokale
  Renderer-Server setzt Security-Header inklusive CSP. Die alte
  `window.electron.openTearOffDialog`-Kompatibilitaet wurde aus dem normalen
  Desktop-Pfad entfernt; Pop-out-Fenster nutzen den typisierten
  `window.desktop.openTearOff`-Kanal.
  `npm run audit:security` blockiert High/Critical sowie nicht dokumentierte
  Moderate-Findings. Die einzige aktuelle Ausnahme ist die dev-only
  Jest/Istanbul-`js-yaml`-Kette `GHSA-h67p-54hq-rp68` mit Ablaufdatum
  `2026-07-31`; `npm audit fix --force` wird wegen brechendem
  `ts-jest`-Downgrade nicht verwendet. Am 18.06.2026 wurden neue
  Advisory-Meldungen ohne Force-Fix geschlossen: `dompurify` ist per Override
  auf `3.4.11`, `@electron/get` nutzt `undici@7.28.0`; produktive
  Dependencies melden mit `npm run audit:prod` wieder
  0 Vulnerabilities. Der GitHub-Haupt-CI-Workflow fuehrt
  `scope:desktop-beta`, `artifact:hygiene`, `changeset:beta`,
  `changeset:beta:diff`, `audit:security` und `test:inventory` vor Tests,
  Build, Bundle-Check und Playwright-Smoke aus; der Desktop-Release-Workflow
  fuehrt vor Preflight und Electron-Builder das komplette `quality:beta`-Gate
  aus.
- Die lokale Web/Desktop-Faehigkeitsschicht ist getestet: Dokumentimport,
  Dokumentverlinkung, Dokumentoeffnung, Backup-Restore und Desktop-Update-Check
  haengen an `src/utils/appCapabilities.ts` und werden durch
  `src/app-capabilities.test.ts` abgesichert.
- Das Jest-Beta-Gate ist bewusst eng gehalten und wird durch
  `npm run test:inventory` abgesichert: `npm run test` umfasst
  `src/app-capabilities.test.ts`, `src/beta-smoke.test.ts` und
  `src/electron-security.test.ts`; 83 weitere Legacy-/Full-Suite-Tests bleiben
  als separater Haertungsblock ausserhalb der lokalen Desktop-Beta-Abnahme.
- Sicherheits-Nachkontrolle vom 06.07.2026: Produktive Dependencies melden mit
  `npm audit --omit=dev --audit-level=moderate` weiterhin 0 Vulnerabilities.
  `npm run audit:security` bleibt gruen und erlaubt nur die dokumentierte
  dev-only Jest/Istanbul-`js-yaml`-Ausnahme bis `2026-07-31`.
- Sicherheits-Nachkontrolle vom 07.07.2026: Produktive Dependencies melden mit
  `npm audit --omit=dev --audit-level=moderate` weiterhin 0 Vulnerabilities,
  und `npm run audit:security` bleibt mit derselben dokumentierten Ausnahme
  gruen.
- Sicherheits-Nachkontrolle vom 09.07.2026: `npm audit --audit-level=high`
  meldet keine High- oder Critical-Findings. `npm run audit:security` bleibt
  gruen und erlaubt nur die dokumentierte dev-only Jest/Istanbul-`js-yaml`-
  Ausnahme bis `2026-07-31`.
- Das manuelle Abnahmeprotokoll liegt in `docs/DESKTOP_BETA_MANUAL_QA.md`.

## Artefakte

- Installer: `release/Bauplan Buddy Setup 0.0.2-beta.17.exe`
- Blockmap: `release/Bauplan Buddy Setup 0.0.2-beta.17.exe.blockmap`
- Updater-Metadaten: `release/beta.yml`
- Groesse: `120014645` Bytes
- SHA256: `94FD70F54B5F393A9431BAB3E765F81D8372A449DEC8ED498B00C59C2EA1E360`
- `beta.yml` Release-Date: `2026-07-09T14:44:26.599Z`

Nachkontrolle vom 15.06.2026: `npm run quality:desktop-beta:installer`
laeuft nach dem Desktop-/Build-Update und der Umstellung auf lokale unsigned
Builds ohne Zertifikat-Autodiscovery gruen. Das Installer-Artefakt wurde neu
gebaut, VersionInfo und unsigned Authenticode-Status wurden geprueft, die
Doku-Werte wurden aktualisiert und anschliessend abgeglichen.

Nachkontrolle vom 17.06.2026: `npm run quality:desktop-beta:installer`
laeuft nach der Env-/Auth-Korrektur, Changeset-Sortierung und Installer-Smoke-
Haertung erneut gruen. Der Browser-Teil des Installer-Smokes nutzt einen
lokalen Offline-User-Seed fuer Daten-, Projekt- und Backup-Flows; die echte
Electron-Login-/Updater-Pruefung im installierten App-Fenster bleibt erhalten.
Nachkontrolle vom 09.07.2026: Der Installer-Smoke wurde gegen bereits
vorhandene lokale Nutzerinstallationen gehaertet. Findet er
`%LOCALAPPDATA%\Programs\bauplan-buddy`, laesst er diese Installation
unangetastet und fuehrt den automatisierten Smoke ausschliesslich im
temporaeren Installationsverzeichnis aus.

Nachkontrolle vom 18.06.2026: `npm run quality:desktop-beta:installer`
laeuft nach den `dompurify`-/`undici`-Security-Overrides erneut gruen. Der
Installer wurde neu gebaut, SHA256 und `beta.yml`-Release-Date wurden auf die
aktuellen Artefakte aktualisiert und der Installer-Smoke hat Installation,
Start, Neustart, lokale Projektpersistenz, Backup/Restore und Update-Panel
geprueft.

## Lokale Konten

- `admin@bauplan.de` / `admin123`
- `manager@bauplan.de` / `manager123`
- `user@bauplan.de` / `user123`

Diese Konten sind nur fuer die lokale Desktop-Version vorgesehen.

## Bekannte Einschraenkungen

- Dokumente koennen lokal importiert oder verlinkt werden. JSON-Backups
  enthalten Metadaten, Dateipfade und verfuegbare lokale Dateiinhalte als
  lokale Archivdaten; Kunde/Projekt-Zuordnungen bleiben lokal erhalten; nicht
  lesbare Dateien werden als Warnung protokolliert.
- Reset und Backup-Import ueberschreiben lokale Daten nur nach sichtbarer
  Bestaetigung. Der Installer-Smoke akzeptiert diese Bestaetigungen im
  automatisierten Backup/Restore-Pfad.
- Der Supportbericht enthaelt sichere Summen zu Dokumenten und Drucklayout,
  aber keine Projekt-, Kunden-, Dokumenttitel, Dateipfade, Logo-Dateinamen oder
  Logo-Daten.
- `npm run audit:security` ist gruen. Die vorherige moderate
  `exceljs`/`uuid`-Finding-Kette wurde durch Entfernen der ungenutzten direkten
  `exceljs`-Dependency geschlossen; Excel-Export im bestehenden Code nutzt
  `@e965/xlsx`. Die verbleibende erlaubte dev-only Jest/Istanbul-`js-yaml`-
  Ausnahme ist bis `2026-07-31` dokumentiert.
- Logo, Logogroesse, Logo-Position, Briefkopf, Brieffuss, Papierformat,
  Ausrichtung und Raender sind lokale Drucklayout-Einstellungen. Das Logo kann
  als PNG, JPG oder WebP bis 1 MB hinterlegt, in Klein, Normal oder Gross
  angezeigt und neben oder ueber dem Briefkopf platziert werden. Angebote und
  Rechnungen koennen eine Druckansicht oeffnen. Unter `Einstellungen >
  Drucklayout` gibt es eine Drucklayout-Vorschau fuer Logo, Briefkopf,
  Brieffuss, Papierformat, Raender und native Druckdialog-Pruefung sowie einen
  bestaetigten Reset auf Standardwerte; produktive PDF-Nummernkreise, finale
  Pflichtangaben und GoBD-Pruefung werden in einem spaeteren Release ergaenzt.
- Update-Checks sind in dieser lokalen Desktop-Version derzeit deaktiviert.
- Der gepackte Desktop-Renderer verwendet einen stabilen lokalen Origin, damit
  die local-first Daten App-Neustarts ueberstehen.
- `npm run build:desktop:win` ist der normale Windows-Releasepfad und kann je
  nach Signing-/Windows-Umgebung zusaetzliche Voraussetzungen haben. Fuer die
  lokale unsigned Beta-Abnahme ist `npm run quality:desktop-beta:installer`
  der reproduzierbare Pfad; intern nutzt er
  `CSC_IDENTITY_AUTO_DISCOVERY=false`, prueft VersionInfo,
  `NotSigned`-Status, Installer-Smoke und Release-Doku-Abgleich.
- Der GitHub-Actions-No-Publish-Pfad fuer Windows nutzt denselben unsigned
  Build- und Verify-Pfad (`build:desktop:win:unsigned` und
  `verify:desktop-release:win:unsigned`), damit manuelle CI-Dry-Runs dieselbe
  Beta-Abnahme wie lokal pruefen.
- Der Windows-Beta-Installer nutzt explizit NSIS One-Click fuer die lokale
  per-user Installation.
- Die Desktop-Paketidentitaet ist `bauplan-buddy`; alte Template-Pfade wie
  `vite_react_shadcn_ts` gehoeren nicht zum Beta-Artefakt.
- Finale Freigabe benoetigt weiterhin die interaktive Windows-QA ueber den
  One-Click-Start aus Explorer, insbesondere fuer sichtbare
  SmartScreen-/Trust-Hinweise der unsigned Beta und die native
  Druckdialog-Pruefung.

## Relevante Dokumente

- `docs/DESKTOP_BETA_STATUS.md`
- `docs/RELEASE_v0.0.1_CHECKLIST.md` (historisch benannte lokale Beta-Checkliste)
- `docs/DESKTOP_BETA_MANUAL_QA.md`
- `docs/DESKTOP_RELEASE_PIPELINE.md`
