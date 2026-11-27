# Vollständiger Beta-Testlauf

> **Pruefprotokoll mit Verlauf.** Der aktuelle Standblock steht am Anfang.
> Aeltere Zahlen und Erfolgsmeldungen gelten fuer ihren damaligen Stand.
> Weitere Einordnung: [Dokumentation](README.md).

## Abschlussprüfung vom 27.11.2026

Bezug: [verbindlicher Abschlussplan](MARKTREIFE_MASTERPLAN.md#verbindlicher-abschlussplan-ab-27112026).
Dieser Nachlauf arbeitet auf dem aktuellen Arbeitsverzeichnis einschließlich
bereits vorhandener, noch nicht eingecheckter Änderungen. Er ist keine
Produktions-, Firmen- oder Installerfreigabe.

Bereits ausgeführt und bestanden:

- Vollständiger Frontendlauf mit
  `node scripts/run-beta-tests.cjs --maxWorkers=2 --silent`: **222 Testsuiten,
  3.352 Tests bestanden**, keine ausgelassenen Tests; Laufzeit 243,781 Sekunden,
  Exitcode 0. Die Inventarprüfung bestätigt zusätzlich 80 außerhalb dieses
  Beta-Befehls geführte Legacy-/Gesamtsuiten. Diese 80 Suiten wurden nicht als
  Teil dieses Nachweises ausgeführt.
- Der aktuelle vollständige Lauf enthält die Speicherwahl und den neuen
  API-Client. Separat bestanden 41 UI-/Clienttests: Pflichtauswahl, nur
  angebundene Modi, Betreiber-/Standort-/Dokumenten-/Anmeldeangaben,
  Speicherung, fehlende Konfiguration, Migrationserfordernis, Antwortverlust,
  Bestätigung vor Firmenprofil-Speicherung und Verwerfen alter Firmensitzungen.
  Der Client sendet nur den öffentlichen überprüften Installationsstand;
  Datenbankadressen oder Zugangsdaten werden nicht angenommen.
- Der neue `npm run test:e2e:planning` verwendet einen eigenen Vite-Build und
  Preview-Server im Testprozess. `defineConfig(base, overrides)` hätte den
  alten Shell-Testserver zusätzlich übernommen; stattdessen wird eine einzelne
  Konfiguration aufgebaut und der Vite-Server über `close()` geschlossen.
  Der aktuelle Lauf bestand mit **11 Browserfällen**, ohne Auslassungen,
  unerwartete Fehler oder Flaky-Ergebnisse, in 34,921 Sekunden und mit
  **Exitcode 0**. Zusätzlich zur Planung wird die lokale Speicherwahl im
  echten Einrichtungsdialog gespeichert und nach Neuladen wiedergefunden;
  es entstehen keine zentralen Speicher-Anfragen.
  Der JSON-Bericht liegt unter `playwright-report/planning/results.json`.
- Die explizite Produktzuordnung wurde um bestehende Archiv-/Kosten-/Zeichnungs-,
  Angebotsübergabe-, Dashboard-/Such- und Entwurfsfunktionen sowie die bereits
  vorhandene Passwortanzeige ergänzt. Zwölf bisher nicht zugeordnete Tests
  gehören jetzt zu konkreten Quellen mit dokumentierten Grenzen. Die Prüfung
  `--check-import-closure` bestand für 518 erreichbare Quellen, ebenso die
  dokumentierte Changeset-Differenzprüfung. Keine automatischen Pauschalfreigaben.
- `npm run typecheck:beta` und `npm run lint`; zusätzlich ESLint für die
  geänderte Seitensuche und ihre Regressionstests ohne Warnungen.
- `npm run scope:desktop-beta` einschließlich der fünf Prüfungen der zentralen
  Arbeitsbereichsgrenze und der konfigurierten Lintlisten.
- `npm run build` und `npm run bundle:beta`: 117 JavaScript-Dateien, größte
  Datei 499.549 Bytes bei einem Grenzwert von 512.000 Bytes. Der Build meldet
  Hinweise zu Kommentaranmerkungen einer Abhängigkeit und gemischten
  statischen/dynamischen Imports; diese verhindern den Build nicht.
- Im Projekt-Dienst: `node --import tsx --test test/projectDrawing.test.ts
  test/dashboardPreferences.test.ts test/sectionResponsibilityAndChain.test.ts`
  (11 Tests). Geprüft sind Eingabevalidierung, Rollen-/Freigaberegeln,
  Dashboardrechte, Abschnittszuständigkeit, Teilrücklauf und mehrstufige
  Terminabhängigkeiten. Keine Prüfung der produktiven HTTP-/Datenbankwege.
- Gateway: 14 Domänen-/Readiness-Tests bestanden; Typprüfung des Gateway und
  erneute Prisma-Client-Erzeugung bestanden. Die bestätigte Installation muss
  exakt dem zuvor gelesenen Stand entsprechen. Admin-Rolle, Wiederholung,
  unvollständige Angaben, verbotene Zielwechsel und vorgeschaltete
  Einrichtungs-API-Ausnahmen sind geprüft. Aktive gebundene Sitzungen werden
  im Code bei abweichender Installation blockiert. Neue registrierte Firmen
  erhalten `storageSelectionRequired=true`; bestehende Firmen werden weder
  umgestellt noch rückwirkend ohne Prüfung gebunden.
- `backend/scripts/test-company-storage-isolated.ts` bestand mit eigener
  nativer PostgreSQL-18-Instanz: additive Migration, vorhandene Firmen und
  ungebundener Altbestand erhalten, Speichern und Lesen, getrennte Firmen,
  unveränderte Wiederholung, Ablehnung von Leeren/Zieländerung und ungültiger
  Erstbelegung. Temporäre Datenbank wurde gestoppt und entfernt. Dies war ein
  minimaler synthetischer SQL-Bestand, kein vollständiges Firmenschema-Upgrade.
- Erweiterte Abschlussprüfung am 27.11.2026 (Host-Umgebung mit Docker Desktop,
  lokalem Supabase Auth, Python `pdfplumber 0.11.6` und nativer Windows-Ausführung):
  - Produktzuordnung & Freigabewerkzeuge: `npm run test:beta-product-scope`
    (**14/14 bestanden**, einschließlich der zuvor wegen `EPERM` blockierten
    beiden Verzeichnisverknüpfungs-/Junction-Selbsttests), `npm run test:inventory`
    (**12/12**), `npm run changeset:beta:imports` (518 Quellen),
    `npm run artifact:hygiene`, `npm run audit:prod` (Frontend: **0** offene
    moderate/high/critical Schwachstellen), `npm run test:desktop-api-proxy`
    (**7/7**), `npm run test:local-desktop-build-guards` (**5/5**),
    `node --test infra/cloudflare-gate/worker.test.mjs` (**4/4**).
  - Backend-Dienste & Sicherungen: `test:pilot-preflight` (13/13),
    `test:migration-preflight` (6/6), `test:messaging-readiness` (2/2),
    `test:pilot-copy-guards` (8/8), alle sechs Backup-Testsuiten (43/43),
    `quality:delivery-service` (12/12), `quality:project-service` (**150/150**
    Tests + Typprüfung bestanden nach Korrektur dreier Express-Testtypen in
    `backend/services/project-service/test/projectTasks.test.ts`),
    `quality:quote-service` (124/124), `quality:procurement-service` (260/260),
    `api-gateway test` (55/55), `invoice-service test` (235/235).
  - Neuer HTTP-/JWT-Integrationsnachweis zur Speicherwahl:
    `pnpm --dir backend test:company-storage:http-jwt` bestanden gegen lokales
    Supabase Auth + frisch migriertes PostgreSQL + Express `api-gateway`:
    Vorab-Sperre (`409 storage_selection_required`), Einrichtungs-Ausnahmen,
    Rollenabgrenzung (`ADMIN` vs. `MANAGER`/`USER`), idempotente Bestätigung +
    genau ein AuditLog-Eintrag, Laden durch zweites angemeldetes Firmenkonto
    (`MANAGER`), strikte Firmentrennung und Installationswechsel-Sperre
    (`409 storage_migration_required`).
  - Lokale Auth- & Browser-E2E-Läufe: `npm run test:local-auth`,
    `pnpm --dir backend test:local-auth-gateway`,
    `pnpm --dir backend test:invoice-xml-artifact-browser --invoice-release-email-evidence`
    (Angebot → AB → Rechnung → KoSIT/Mustang-XML → Loopback-SMTP-Versand mit
    bytegleichen PDF-/XML-Anhängen), `pnpm --dir backend test:local-beta-core`
    (Einkauf/PDF/AB-Abweichung/Teilwareneingang/Projektkosten/Arbeitsstunden/Agenda),
    `pnpm --dir backend test:project-task-presence-browser` (Mehrbenutzer-Präsenz
    und Versionskonflikt), `npm run test:e2e:planning` (11/11),
    `npm run test:e2e:session-cache` (6/6) und `npm run test:e2e:release` (2/2).
  - Sicherung, Upgrade & Windows-Desktop: `test:central-backup` (125 Tabellen
    zweifach unabhängig wiederhergestellt, verschlüsselt v1/v2),
    `test:central-upgrade` (36 → 133 Migrationen inkl.
    `20261127120000_company_storage_confirmation`), `test:pilot-upgrade-copy`,
    `preflight:desktop-release:win`, `verify:desktop-release:win:unpacked`,
    `smoke:desktop:win:unpacked` (`Bauplan Buddy.exe` gestartet,
    Audit-Anchor/IPC/HTTP/Permission/CSP geprüft) und
    `verify:desktop-release:win:unsigned` (`Bauplan Buddy Setup 0.0.2-beta.17.exe`,
    SHA256 `2B5BB9F12A48D9C320BE42E1CCA45040FC071451EED43763600FE94ECF64C959`).
  - Live-Hosting-Bestandsaufnahme (lesend): Cloudflare-Zone `bauplanbuddy.com`
    aktiv (Free Plan, 0 DNS-Einträge, 0 Workers, 0 Pages); Supabase 1 pausiertes
    Projekt (`INACTIVE`); Railway 3 andere Projekte ohne Bauplan-Buddy-Anbindung.
  - Verbleibende offene Befunde / Grenzen (Nachlauf 27.11.2026 aktualisiert):
    - **Behoben & bestanden:** `npm run audit:security` (**0** Schwachstellen),
      `npm run audit:prod` (**0** Schwachstellen), `backend` `pnpm audit:prod`
      (**0** Schwachstellen); `test:e2e:workspace-isolation` (**6/6** nach
      Vite-Warmup-URL); alle 7 Fach-E2E-Suiten aus `test:e2e` (**20/20** nach
      Offline-Env-Schutz + Browser-Warmup in `playwright.config.ts` /
      `scripts/beta-e2e-warmup.mjs` und lokalem Setup-Fixture in den vier
      Fach-Specs); Windows-Desktop mit Electron `45.5.0` neu gebaut und per
      `verify:desktop-release:win:unpacked` + `smoke:desktop:win:unpacked`
      bestanden (inkl. `ERR_ABORTED`-Schutz in `electron/main.cjs`).
    - **Weiterhin offen:** Vollständiger 299-Fälle-Lauf von
      `e2e/beta-smoke.spec.ts` (Kernfälle Login/Tastaturfokus bestanden);
      `smoke:desktop:win:installer` verweigert absichtlich die Überschreibung
      einer vorhandenen lokalen Windows-Installation (benötigt sauberen
      Benutzer oder VM); produktive Hosting-Entscheidung, Code-Signing und
      realer Firmenpilot.

**Noch nicht freigegeben:** Neue zentrale Speicherwahl gegen tatsächliche
Cloud-/Firmenserver und mit echten JWTs über HTTP. Die Migration
`20261127120000_company_storage_confirmation` wurde in keiner vorhandenen
Firmendatenbank angewendet. Vor Deployment müssen diese Migration und die
sechs zutreffenden `DATA_STORAGE_*`-Angaben eingerichtet werden. Readiness
verlangt jetzt die neue Migration. Datenübernahme zwischen Betriebsarten,
Bestätigung auf einem zweiten Arbeitsplatz und externe Hostingprüfung bleiben
offen; ein lokaler Projektordner ersetzt keine zentrale Datenbank.

Befunde und Korrekturen:

- Die lokale Seitensuche bot bei fehlenden Treffern fälschlich Hinweise zur
  zentralen Belegsuche. Der Hinweis unterscheidet jetzt beide Betriebsarten;
  der bestehende Tastatur-/Navigationsfall und ein zusätzlicher zentraler
  Leertrefferfall sichern das Verhalten ab.
- Der Archivtest verglich einen ausgewählten Windows-Pfad mit dem von der
  Anwendung kanonisierten Pfad bytegenau. Unterschiedliche Großschreibung
  eines übergeordneten Verzeichnisses führte zu einem falschen Fehler.
  Der erwartete Archivpfad wird nun aus dem tatsächlichen kanonischen
  Stammverzeichnis aufgebaut. Dateiinhalt, Ablageort, Wiederaufnahme und
  Schutz vorhandener Dateien werden weiter tatsächlich geprüft.
- Die ersten vollständigen Läufe blieben wegen dieses Tests rot, teilweise
  durch Zeitüberschreitung unter Last. Ein nur versuchsweise erweitertes
  Zeitbudget wurde wieder entfernt. Der vollständige Nachlauf wird direkt
  über den Teststarter mit expliziter Begrenzung auf zwei Worker
  (`node scripts/run-beta-tests.cjs --maxWorkers=2 --silent`) gestartet, um die
  Last unabhängig von der npm-/PowerShell-Argumentübergabe zu begrenzen. Ein
  serieller Diagnoselauf wurde vor Abschluss beendet und zählt nicht als
  Gesamtnachweis. Der anschließende begrenzte vollständige Lauf bestand wie
  oben dokumentiert; keine Testzeitbudgets erweitert oder Fälle ausgelassen.

Frühere Browserbefunde vor dem jetzt bestandenen Planungslauf:

- Der erste Versuch fand den Browser nicht im temporären Standardpfad.
  Mit `PLAYWRIGHT_BROWSERS_PATH=C:\Users\menke\AppData\Local\ms-playwright`
  ließ sich der vorhandene Chromium erfolgreich starten.
- Der anschließende Entwicklungs-Browserlauf überschritt bereits beim
  Aufruf der Loginseite die 60-Sekunden-Frist. Er wurde zur Diagnose beendet;
  die restlichen Fälle gelten ausdrücklich nicht als bestanden.
- Eine Gegenprobe nutzt ein separat gebautes Offline-Frontend, eigene
  Ausgabeordner und Port 4187. Der erste Build lief im Produktionsmodus und
  verweigerte die lokale Ersatzanmeldung wie vorgesehen. Das ist kein Nachweis
  eines fehlerhaften produktiven Logins. Die lokalen Bedienfälle werden mit
  `NODE_ENV=development`, `--mode development`, `VITE_USE_API=false` und
  `VITE_AUTH_MODE=offline` wiederholt. Dieses Artefakt ist ausschließlich ein
  lokales Testartefakt und darf nicht veröffentlicht werden. Die Probe ersetzt
  keine zentrale Anmeldung oder gemeinsame Firmenabnahme.
- Der Entwicklungsbuild erreichte die Planungsoberfläche. Die bisherigen
  Planungsfixtures ließen jedoch den neuen Einrichtungsdialog offen, der die
  Bedienelemente verdeckte. Projektplanung, Kapazität und Angebotsübernahme
  starten jetzt wie andere vorhandene Fachtests ausdrücklich mit einer bereits
  eingerichteten lokalen Testfirma. Die eigentlichen Onboardingprüfungen bleiben
  unverändert aktiv.
- Im letzten Nachlauf meldete der Listenreporter alle **zehn ausgewählten
  Browserfälle einzeln mit `ok`**: Projektphasen und mobile Bedienung,
  Mitarbeiterzuordnung und Engpässe, Ist-Stunden, direkte Kosten und
  Eingabevalidierung, idempotente Angebotsübernahme sowie Kapazität und
  Abwesenheiten. Nach dem letzten Fall fehlte jedoch der Abschlussbericht;
  der weiterhin laufende Testprozess wurde beendet. Einzelne Bedienfälle sind
  damit belegt, damals aber kein sauber beendeter vollständiger Browserlauf.
  Der Prozessabschluss ist inzwischen für den neuen Planungslauf nachgewiesen;
  der normale Entwicklungsstart und andere Browserprofile bleiben separat.
- Ein separater Diagnoseversuch mit Server und Browser in unterschiedlichen
  Ausführungen konnte die Loopback-Adresse nicht erreichen und wurde nach
  zwei Verbindungsfehlern beendet. Der oben beschriebene letzte Versuch nutzte
  wieder Server und Browser innerhalb desselben Testprozesses.

Noch offene Grenze der Freigabewerkzeuge:

- Von 14 Selbsttests der Produktzuordnung bestanden zwölf, einschließlich
  aktuellem Kandidatenumfang und echtem CLI-Ablehnungs-/Annahmefall. Zwei
  Prüfungen konnten ihre benötigte Windows-Verzeichnisverknüpfung nicht
  anlegen (`EPERM`). Die Fälle wurden weder entfernt noch übersprungen oder
  als bestanden gewertet. Ihre echte Ausführung mit zulässigen
  Dateisystemrechten und das gesamte `quality:beta`-Gate bleiben offen.

Die Laufprotokolle liegen unter `tmp/masterplan-*.log` beziehungsweise
`tmp/planning-browser-cleanup.log`; diese temporären
Diagnosedateien sind keine dauerhaft versionierten Releaseartefakte.

## Prüfstand vom 14.11.2026

- E-Rechnungsentwürfe: KoSIT akzeptierte alle 16 gültigen Musterfälle und
  lehnte alle 10 gezielt ungültigen Fälle ab. Darunter sind Entwürfe aus
  Auftragsbestätigungen mit Rabatt oder Zuschlag. Prüfergebnisse:
  `tmp/invoice-adjustment-xml-2026-11-14/result.json`.
- 128 gezielte Frontend-Tests zu Rechnungen, Bankimport und Projektplanung,
  111 Tests zu Kalkulation und Angebotspipeline, 243 Tests des Einkaufsdienstes
  sowie neun Tests zur Verschlüsselung und Prüfung von Sicherungen bestanden.
- Im Rechnungsdienst bestanden 188 von 204 Tests. Die übrigen Fälle betreffen
  HTTP-Verbindungen zu lokalen Testservern. Ein separater Verbindungsversuch
  zu einem eigenen Loopback-HTTP-Server wurde mit `EACCES` abgewiesen.
- Der Browserlauf vom Angebot bis zum simulierten Versand stoppte beim Abruf
  des lokalen Supabase-Status. Der Docker-Zugriff wurde in dieser Umgebung
  abgewiesen. Der separate Einkaufslauf startete seine Testdatenbank, konnte
  sich wegen `EACCES` nicht verbinden und entfernte den Testcluster wieder.
- Beim Windows-Testinstaller `Local-Auth-Test-Setup.exe` stimmen Version,
  Dateigröße und Prüfsumme mit den Paketmetadaten überein. Das Paket ist
  unsigniert. Im entpackten Paket wurden die Desktop-Module, OCR-Dateien
  und die Laufzeit für die E-Rechnungsprüfung geprüft. Die temporäre
  Installation stoppte beim Prozessstart mit `spawn UNKNOWN`.
  Installation und Programmstart bleiben damit offen.
- Der Frontend-Produktionsbuild und die Größenprüfung für alle 103
  JavaScript-Dateien bestanden. Lint und die Abgrenzungsprüfungen der
  Desktop-Beta bestanden ebenfalls. Der vollständige Frontend-Nachlauf
  bestand mit 209 Testsuiten und 3.192 Tests ohne Auslassungen. Im ersten
  Lauf klickte der Test für die XML-Prüfkopie mitunter auf eine noch
  deaktivierte Schaltfläche. Der Test wartet jetzt vor dem Klick auf die
  Freigabe und kontrolliert das anschließende asynchrone Neuladen.
  Zwei separate Selbsttests der Bestandsprüfung konnten unter Windows die
  benötigten Testverzeichnisse nicht verknüpfen (`EPERM`).
- 27 Tests zur Vorprüfung von Pilotbetrieb, Migration und Kopierprobe sowie
  fünf Tests für den isolierten Desktop-Build bestanden. Beim Desktop-Proxy
  scheiterten fünf HTTP-Tests am Zugriff auf ihre lokalen Testserver.

Als Nächstes den vollständigen Browserlauf in einer Umgebung mit Zugriff auf
das lokale Anmeldelabor und die Testdatenbank wiederholen. Danach folgt die
fachliche Abnahme mit einem repräsentativen Musterauftrag und dem
Firmen-Mailserver. Die Sicherungsprüfungen oben belegen noch keine
Datenbank-Rücksicherung.

Wiederaufnahme im Projektordner unter Windows mit laufendem Docker Desktop
und Python mit `pdfplumber`:

```powershell
npm run local-auth:start
$env:CUSTOMER_REFERENCE_QA_PYTHON = (Get-Command python).Source
pnpm --dir backend test:invoice-xml-artifact-browser --invoice-release-email-evidence
```

Der Browserlauf verwendet synthetische Daten, ein eigenes Testkonto, eine
temporäre Datenbank und einen lokalen Test-Mailserver. Zu prüfen sind die
Belegbeträge und Kundenreferenz, die KoSIT-Prüfung, die interne Freigabe und
die Übereinstimmung der vom Testserver empfangenen PDF- und XML-Anhänge mit
den freigegebenen Dateien. Das Ergebnis liegt bei erfolgreichem Lauf unter
`tmp/invoice-einvoice-release-email-<Datum>/browser/`.

## Gezielte Abnahme der zentralen Suche nach Auftragsbestätigungen · 05.11.2026

Browser und separates Windows-Testpaket bestanden die Suche und Seitennavigation
mit 105 Belegen im gleichen Firmenkonto und einem Treffer in einem zweiten Konto. Ein früherer
echter Testbeleg wurde hinter 104 neueren Belegen über seine gespeicherte
Kundenbestellnummer gefunden und geöffnet. Fünf Seiten lieferten alle Belege
einmal, auch bei identischen Anlagezeiten. Umlaute, Prozentzeichen und
Unterstrich, Rollen- und Firmengrenzen sowie ein ungültiger Seitenzeiger
wurden geprüft.

109 gezielte Frontend-Tests und 161 Tests des Rechnungsdienstes bestanden.
Handyansicht und Prüfnachweise liegen unter
`tmp/confirmation-search-2026-11-05/`.

## Gezielte Abnahme der Zeiträume im Aufgaben-Zeitstrahl · 05.11.2026

Der Zeitstrahl zeigt den gesamten Plan oder einen Ausschnitt von 30 oder 90
Kalendertagen. Der erste Tag des Ausschnitts ist voreingestellt und lässt
sich ändern. Beginn und Ende der Achse zählen mit. Die Darstellung begrenzt
Planzeit und Puffer jeweils auf den gewählten Ausschnitt. Aufgaben mit
sichtbarem Puffer sind auch nach ihrem geplanten Endtermin erreichbar.

Browser und separates Windows-Testpaket bestanden mit zwei Konten je neun
Prüfgruppen, darunter ein Ausschnitt mit reinem Puffer, ein leerer Zeitraum
und der Sprung vom gefilterten Balken zur Aufgabenkarte. 145 gezielte
Frontend-Tests, Typprüfung, Lint und die Abgrenzungsprüfungen bestanden.
Die Handyaufnahmen und Prüfnachweise liegen unter
`tmp/project-task-timeline-range-2026-11-05/`.

## Gezielte Abnahme der Zeitstrahl-Navigation und des Projektmenüs · 05.11.2026

Die Projektbereiche stehen im Fensterkopf oberhalb des scrollbaren Inhalts.
Die Auswahl eines Balkens fokussiert den Titel der passenden Aufgabenkarte.
Am Balken bleiben Termin, Puffer und bestätigte Bearbeiter für Screenreader
beschrieben. Browser und separates Windows-Testpaket bestanden je acht
Prüfgruppen. Darunter sind der Sprung per Tippen bei 390 Pixeln und per Enter
sowie das Weitergehen zur Kartenaktion mit Tab.

124 gezielte Frontend-Tests bestanden. Die Handyaufnahmen und Prüfnachweise
liegen unter `tmp/project-task-timeline-navigation-2026-11-05/`.

## Gezielte Abnahme der Mitarbeiteranzeige im Aufgaben-Zeitstrahl · 05.11.2026

Der Zeitstrahl rahmt die aktuell umgeplante Aufgabe ein und zeigt den Namen
der Bearbeiter. Der Rahmen umfasst die dargestellte Planzeit und den
gestrichelten Puffer. Eine zugängliche Beschreibung verbindet den Namen
mit dem Balken. Zeitstrahl und Aufgabenliste verwenden denselben Abruf.

177 gezielte Frontend-Tests, Typprüfung, Lint und die Abgrenzungsprüfungen
bestanden. Browser und separates Windows-Testpaket bestanden mit zwei
Konten je sechs Prüfgruppen. Darunter sind Handybreite, Rollen- und
Projektgrenzen sowie synchrones Ausblenden und Wiederanzeigen in
Zeitstrahl und Aufgabenliste. Die Nachweise liegen unter
`tmp/project-task-timeline-presence-2026-11-05/{browser,desktop}/`.

## Gezielte Abnahme der Mitarbeiteranzeige in der Aufgabenliste · 05.11.2026

Die zentrale Aufgabenliste zeigt berechtigten Planern bis zu drei bestätigte
Bearbeiter pro Aufgabe. Im schmalen Projektfenster steht der Hinweis in einer
eigenen Zeile. Der Browser und das separate Windows-Testpaket bestanden mit
zwei Konten je fünf Prüfgruppen. Darunter sind die Handyansicht bei 390 Pixeln,
Firmen-, Projekt- und Rollengrenzen, archivierte Projekte sowie
Verbindungsabbruch, Wiederverbindung und Schließen.

Die drei Übersichten bestimmen den Zeitpunkt für die Gültigkeit nach dem
Datenbankabruf. Damit bleiben zwischenzeitlich erneuerte Sitzungen gültig und
abgelaufene Sitzungen werden aus der Antwort entfernt. 160 gezielte
Frontend-Tests und 384 Diensttests für Projekte, Angebote und Rechnungen
bestanden. Die Nachweise liegen unter
`tmp/project-task-overview-presence-2026-11-05/{browser,desktop}/`.

## Gezielte Abnahme der Mitarbeiteranzeige in der Rechnungsübersicht · 05.11.2026

Berechtigte Rollen sehen bis zu drei andere bestätigte Bearbeiter auf der
Karte eines zentralen Rechnungsentwurfs. Der Hinweis bezieht sich auf die
Grunddaten. Die Vorprüfung ist ein Lesevorgang. Die Rechnungsübersicht
verwendet dieselbe Anzeige und Aktualisierung wie die Angebotsübersicht.

Browser und isoliertes Windows-Testpaket prüften je fünf Gruppen mit zwei
getrennt angemeldeten Konten. Darunter sind Handyansicht bei 390 Pixeln,
Firmen- und Rollengrenzen, Verbindungsabbruch, Rückkehr zur Vorprüfung und
Schließen des Editors. Die Tests bestätigten null Änderungen an Grunddaten,
Beträgen und Versandaufträgen. 156 gezielte Frontend-Tests und 161 Tests
des Rechnungsdienstes bestanden. Die Nachweise liegen unter
`tmp/invoice-einvoice-presence-overview-2026-11-05/{browser,desktop}/`.

## Gezielte Abnahme der Mitarbeiteranzeige in der Angebotsübersicht · 05.11.2026

Angebotskarten zeigen bis zu drei andere bestätigte Bearbeiter am jeweiligen
Entwurf. Beim Verbindungsverlust verschwindet der Hinweis. Die Übersicht
liest vorhandene Bearbeitungssitzungen und prüft die aktive Firmenzugehörigkeit.
Der Browser bestand 16 Prüfgruppen, darunter die Handyansicht bei 390 Pixeln,
Firmen- und Rollengrenzen sowie die Wiederverbindung. Das isolierte
Windows-Testpaket bestand 17 Prüfgruppen. Die zusätzliche Prüfung bestätigte,
dass der Hinweis in der Windows-Übersicht nach Schließen des fremden Editors
verschwindet. Die Windows-Bildaufnahme erreichte das Zeitlimit.
75 gezielte Frontend-Tests, 105 Tests des Angebotsdienstes, Typprüfung, Lint
und die Abgrenzungsprüfungen bestanden. Die Nachweise liegen unter
`tmp/quote-overview-presence-2026-11-05/{browser,desktop}/`.

## Letzter dokumentierter Gesamtlauf

### Mitarbeiteranzeige an Eingabefeldern gespeicherter Angebotspositionen · 05.11.2026

**199 Suiten und 3.066 Frontend-Tests bestanden**, ohne ausgelassene Faelle.
**105 Tests des Angebotsdienstes** und **192 gezielte Frontend-Tests** bestanden.
Die gezielten Frontend-Tests sind im Gesamtlauf enthalten. Typpruefung,
Lint und die Abgrenzungspruefungen sind gruen.

Gespeicherte Positionen koennen sieben Eingabefelder mit Namen und farbigem
Rahmen markieren. Die Zuordnung verwendet Positions- und Feldkennung.
Beim Umsortieren bleibt sie am selben Feld derselben Position. Neue
Positionen verwenden bis zum Speichern den gemeinsamen Positionsbereich.
Version 1 behaelt den Bereichs- und Positionsrahmen fuer aeltere Clients
und ergaenzt den Fokus auf dem Eingabefeld mit eigenem Ablauf.

Browser und Windows-Testpaket mit getrenntem Browserkonto bestanden je 14
lokale Pruefgruppen. Darunter sind der Wechsel von Menge zu Basispreis,
Umsortieren, Handyansicht, SQL-Zugriffsgrenzen und ein echter Versionskonflikt.
Der eigene Entwurf blieb erhalten. Die 117 Rendererdateien stimmen mit
dem Windows-Testpaket ueberein. Die Bild- und JSON-Nachweise liegen unter
`tmp/quote-field-presence-2026-11-05/{browser,desktop}/`.
Das lokale Testlabor wurde nach der Abnahme bereinigt und gestoppt.

## Voriger Gesamtlauf fuer gespeicherte Angebotspositionen

### Mitarbeiteranzeige an gespeicherten Angebotspositionen · 05.11.2026

**199 Suiten und 3.065 Frontend-Tests bestanden**, ohne ausgelassene Faelle.
Der Gesamtlauf mit zwei Workern dauerte 360,554 s.
**104 Tests des Angebotsdienstes** und **191 gezielte Frontend-Tests** bestanden.
Die gezielten Frontend-Tests sind im Gesamtlauf enthalten. Typpruefung und
Lint sind gruen. Die Typbindung und Bibliothekskompatibilitaet der
Projektaufgabenanzeige sind korrigiert.

Im Angebotsentwurf folgt der benannte Rahmen der gespeicherten Position
beim Umsortieren. Neue lokale Positionen verwenden den gemeinsamen Bereich.
Der Server prueft die Positionskennung gegen das aktuelle Angebot und
filtert zentral geloeschte Positionen aus laufenden Sitzungen.
Version 1 liefert weiterhin die Bereichskennung positions und ergaenzt
optional praezise Positionsmarkierungen. Die Versionspruefung beim Speichern
sichert den zentralen Stand und den lokalen Entwurf.

Die Browserprobe mit zwei getrennten Anmeldungen und die Probe im separaten
Windows-Testpaket mit einem Browserkonto bestanden je 14 Pruefgruppen.
Dazu gehoeren Umsortieren, neue lokale Positionen, Fremd- und geloeschte
Positionen, Handyansicht, Rollenentzug, Verbindungsverlust und ein echter
Speicherkonflikt. Das Testpaket enthaelt die 117 geprueften Rendererdateien.
Die Nachweise liegen unter `tmp/quote-position-presence-2026-11-05/{browser,desktop}/`.
Das lokale Testlabor wurde nach der Abnahme bereinigt und gestoppt.

## Voriger Gesamtlauf fuer Projektaufgaben

### Mitarbeiteranzeige beim Umplanen von Projektaufgaben · 05.11.2026

**199 Suiten und 3.063 Frontend-Tests bestanden**, ohne ausgelassene Faelle.
Der Gesamtlauf mit zwei Workern dauerte 410,781 s.
**117 Tests des Projektdienstes** und **126 gezielte Frontend-Tests** bestanden.
Die gezielten Frontend-Tests sind im Gesamtlauf enthalten.

Die Anzeige ist an eine vorhandene Aufgabe im Formular „Umplanen“ und an
ADMIN/MANAGER gebunden. Drei Bereiche zeigen Profilnamen und Fokusrahmen
fuer Titel und Beschreibung, Termine und Puffer sowie Zustaendigkeit und
Vorgaenger. SQL bindet die Sitzung an Firma, Projekt, Aufgabe und Mitarbeiter.
Uebertragen werden feste Fokuskennungen. Die 30-Sekunden-Sitzung wird alle
fuenf Sekunden erneuert. Archivierte und stornierte Projekte verweigern
neue oder erneuerte Sitzungen.

Zwei echte Anmeldungen im Browser sowie im Windows-Testpaket mit einem
separaten Browserkonto bestanden je acht Pruefgruppen. Darunter sind der
Firmen- und Aufgabenbezug, alle drei Fokusbereiche, Handybreite, Rollenentzug,
Verbindungsverlust, Ablauf und Wiederverbindung. Beim echten Versionskonflikt
blieben der lokale Entwurf und der zentral gespeicherte Stand erhalten.
Die Anwesenheitsanzeige allein veraenderte weder Aufgabe noch Historie.

155 zugeordnete Frontend-Quellen, 116 Testbelege, 417 Dateien in der
Importclosure. Das getrennte Windows-Paket enthaelt die 117 geprueften
Rendererdateien. Bild- und JSON-Nachweise liegen unter
`tmp/project-task-presence-2026-11-05/{browser,desktop}/`.
Das lokale Testlabor wurde nach der Abnahme bereinigt und gestoppt.

## Voriger Gesamtlauf: Angebotsentwuerfe

### Mitarbeiteranzeige in Angebotsentwuerfen · 04.11.2026

**199 Suiten / 3.062 Frontend-Tests bestanden**, nichts ausgelassen, zwei
Worker und unveraenderte Zeitgrenzen (592,889 s). Log:
`output/quote-presence-full-frontend-2026-11-04.log`.
**103 Tests des Angebotsdienstes und 161 des Rechnungsdienstes bestanden**.
95 gezielte Frontend-Tests sind im Gesamtlauf enthalten. Zwei neue Pflicht-
suiten fuer Angebotsanzeige/Protokoll; bisherige Tests bleiben erhalten.
Typpruefungen, gezielter Lint ohne Warnung und beide Dienstbauten gruen.

Angebotsentwuerfe zeigen andere Mitarbeiter und drei benannte Fokusbereiche:
Angebotsbezug, Positionen als ganzen Bereich und Konditionen. ADMIN/MANAGER/
USER nach bestehenden Angebotsrechten, gepruefte aktuelle Firmenmitgliedschaft
und Provider-zu-User-Zuordnung. Eigene angebotsgebundene SQL-Sitzungen mit
30s Ablauf, 5s Erneuerung, monotonen Sequenzen und geschlossenen Nonces.
Der gemeinsame Frontendkern bedient jetzt auch die bisherigen Rechnungs-
fenster; keine zweite unabhaengige Fokus-/Sitzungslogik. Nur feste Kennungen,
keine eingegebenen Texte, Mengen, Preise oder behaupteten Namen/Firmen.

Je **elf echte Angebots-Pruefgruppen** bestanden in zwei Browserkonten
sowie frischem separatem Windows-Programm plus Browser. Echte MANAGER-/USER-
Anmeldung, gesperrter GUEST, fremde Firma/Sitzung, SQL-Feld-/Firmenbindungen,
veraltete Sequenz, Schliessen vor Join, vier aktive eigene Sitzungen und
serverseitig schreibgeschuetztes weiterverwendetes Angebot geprueft.
Alle drei Fokusbereiche, Blur, mehrere Bereiche derselben Person und 390px-
Ansicht bestanden. Eigener Eingabeknoten, Wert und Auswahl bleiben erhalten.
Realer Netzabbruch entfernt Rahmen und Gewissheit; natuerliche unveraenderte
30s Gueltigkeit, Wiederverbindung, Rollenentzug und bestaetigter Close mit
SQL-null aktiver Sitzungen bestanden. Ein echter konkurrierender Quote-PATCH
liefert 409 und behaelt eigenen ungespeicherten Text. Anwesenheit allein
veraendert weder Quote-updatedAt noch Positionen/Summen. Keine externe Mail.

Zusaetzlich je **22 bisherige Rechnungs-Pruefgruppen**, darin elf Anwesenheits-
/Bereichsgruppen, gegen denselben gemeinsamen Kern erneut bestanden. Je acht
authentifizierte PDFs der Belegketten-Basis. Je ein synthetischer Rechnungs-
Versandauftrag prueft den vorhandenen Freeze ohne Mail-Worker.
154 zugeordnete Frontend-Quellen / 116 verschiedene Testbelege, 416 Dateien
in der Importclosure, 14 Zuordnungswaechter gruen; 80 Legacy-Suiten unveraendert.
Drei neue Frontend-Quellen; additive Quote-Migration und Backend-Dateien
exakt zugeordnet. Alle 117 Rendererdateien passen zum neuen separaten
Windows-Paket, vier normale Artefakte und Worker unveraendert.

Eigene Testdatenbanken und Anmeldekonten entfernt; Labor mit Sicherungsvolume
gestoppt, normale Backend-Container erhalten. Keine neue MD-Datei.
Normale Firmendatenbank und installierte Beta nicht aktualisiert.
Belege: `output/quote-presence-final-2026-11-04.json` und
`tmp/quote-presence-2026-11-04/{browser,desktop}/result.json`.
[Vertrag](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#gemeinsame-bearbeitung-von-angebotsentwuerfen-04112026).
Keine Einzelpositions-/Zellmarkierung, Planungs-/Uebersichts-Anwesenheit,
exklusive Sperre, gemeinsame Wertbearbeitung oder gehostete Freigabe.

## Voriger Gesamtlauf: Rechnungsbereiche

### Benannte Eingabebereiche an Rechnungen · 04.11.2026

**197 Suiten / 3.024 Frontend-Tests bestanden**, nichts ausgelassen, zwei
Worker und unveraenderte Zeitgrenzen (425,292 s). Log:
`output/invoice-presence-fields-full-frontend-2026-11-04.log`.
**161 Tests des Rechnungsdienstes bestanden**. 80 gezielte Frontend-Tests
sind im Gesamtlauf enthalten. Bestehende Suiten erweitert, keine neue
Frontend-Produktquelle oder Pflichtsuite. Typpruefungen, gezielter Lint ohne
Warnung, Rechnungsdienstbau und Zuordnungs-/Scope-/Diff-Waechter gruen.

Fuenf Bereiche der Rechnungsgrunddaten zeigen einen farbigen Rahmen mit
Profilname: Leistung, Kaeuferreferenz, Zahlung, elektronische Adressen und
Kontaktstelle. Nur feste Fokuskennungen; keine Eingabewerte oder Auswahl-
inhalte im Anwesenheitskanal. API und neue additive SQL-Migration begrenzen
die Kennungen auf editing. Alter V1-Vertrag ohne Feldmetadaten bleibt lesbar.
Gezielte Tests decken unabhaengigen Bereichsablauf, Kontowechsel, Ausfall,
schnelle Fokuswechsel waehrend laufender Anfrage und alte Antworten ab.
[Vertrag und Grenzen](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#benannte-aktive-eingabebereiche-04112026).

Je **22 echte lokale Pruefgruppen**, darin **elf Anwesenheits-/Bereichsgruppen**,
bestanden mit zwei getrennt angemeldeten Mitarbeitern: zwei Browserkonten
sowie frisches Windows-Testprogramm plus separates Browserkonto. Alle fuenf
Fokusbereiche, Blur, mehrere aktive Bereiche derselben Person, SQL-Guards
und Sequenzen geprueft. Markierungen ersetzen weder Eingabeelement noch
Textauswahl. Echte konkurrierende Speicherung erhaelt den eigenen Text bei
409. Netzabbruch, natuerliche unveraenderte 30s Gueltigkeit, Wiederverbindung,
Rollenentzug und bestaetigtes Schliessen mit SQL-null aktiver Sitzungen
bestanden. Keine gemockten fachlichen Antworten oder externe Zustellung.
Je acht authentifizierte PDFs der Belegketten-Basis; je ein synthetischer
Versandauftrag ohne Mail-Worker prueft den bestehenden Freeze.
Schmale Browser- und native Bereichsansicht visuell geprueft.

151 zugeordnete Frontend-Quellen / 114 verschiedene Testbelege, 413 Dateien
in der Importclosure, 14 Zuordnungswaechter; 80 Legacy-Suiten unveraendert.
Alle 117 Rendererdateien passen zum separaten Windows-Paket. Worker und
vier normale Release-/Dist-Artefakte unveraendert. Eigene Testdatenbanken
und Provider-Nutzer entfernt; Labor mit Sicherungsvolume gestoppt,
normale Backend-Container erhalten. Keine neue MD-Datei. Normale
Firmendatenbank und installierte Beta nicht aktualisiert.

Belege: `output/invoice-presence-fields-final-2026-11-04.json` und
`tmp/invoice-einvoice-presence-fields-2026-11-04/{browser,desktop}/presence-result.json`.
Rahmen sind Hinweise mit 5s-Abfrage, keine exklusiven Feldsperren oder
gemeinsame Wertbearbeitung. Angebote/Planung, Positionsfelder und gehostete
Mehrgeraeteabnahme bleiben offen. Die alte Presence-Demo bleibt deaktiviert.

## Voriger Gesamtlauf: reine Rechnungsanwesenheit

### Echte Mitarbeiteranzeige an Rechnungsfenstern · 04.11.2026

**197 Suiten / 3.010 Frontend-Tests bestanden**, nichts ausgelassen, zwei
Worker und unveraenderte Zeitgrenzen (388,251 s). Log:
`output/invoice-presence-full-frontend-2026-11-04.log`.
**158 Tests des Rechnungsdienstes bestanden**, darunter fuenf neue Tests des
Anwesenheitsvertrags. 66 gezielte Frontend-Tests bestanden ebenfalls und sind
im Gesamtlauf enthalten. Zwei neue Pflichtsuiten mit 22 Faellen; exaktes
Inventar und Quellzuordnung angepasst, keine bestehenden Tests entfernt.
Typen, gezielter Lint ohne Warnung und kompletter Rechnungsdienstbau gruen.

Ein eigener erster Baustein zeigt echte Profilnamen und viewing/editing in
zentraler Rechnungspruefung und Grunddatenfenster. Nur gepruefte Firmenanmeldung
mit ADMIN/MANAGER. Gemeinsame SQL-Sitzungen, Datenbankzeit, monotone Sequenzen,
30 Sekunden Ablauf, fuenf Sekunden Erneuerung und maximal vier aktive eigene
Fenster je Rechnung. Geschlossene Nonces koennen durch spaete Anfragen nicht
wiederbelebt werden. Namen und Rechte werden serverseitig aufgeloest; keine
Clientidentitaet oder eingegebenen Belegwerte. [Vertrag und Grenzen](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#mitarbeiteranzeige-an-rechnungsfenstern-04112026).

Je **18 echte lokale Grunddaten-/Finanz-Pruefgruppen**, darin je **sieben neue
Anwesenheitsgruppen**, bestanden mit zwei getrennt angemeldeten Mitarbeitern:
zwei Browserkonten sowie Windows-Testprogramm plus separates Browserkonto.
Beide sehen einander am gleichen Beleg; der Editorstatus erscheint nach dem
Wechsel in die Grunddaten. Parallele Anmeldungen, fremde Rollen/Firmen/Sitzungen,
Sequenzreihenfolge, Schliessen vor Join und das aktive Sitzungslimit sind
geprueft. Natuerlicher Ablauf mit unveraenderten echten 30 Sekunden nach
unterbrochenem Transport; eigene Unsicherheit, Entfernen beim anderen Konto
und Wiederverbindung belegt. Ein Rollenentzug entfernt den Mitarbeiter.

Ein echter Schreibkonflikt zeigt 409 und erhaelt die eigene ungespeicherte
Eingabe. Beim regulaeren Schliessen wird DELETE 204 beobachtet und SQL bestaetigt
null aktive eigene Sitzungen; anschliessend aktualisiert sich die andere
Ansicht. Je sieben Anwesenheitsgruppen plus bestehende acht authentifizierte
PDF-Ausgaben der Belegketten-Basis, unveraenderte Finanzwerte und null externe
Zustellungen. Je ein synthetischer Versandauftrag prueft nur den bestehenden
Grunddaten-Freeze; kein Mail-Worker. Schmale Browser- und native Ansicht
visuell geprueft. Keine erfundenen API- oder Anwesenheitsantworten.

Die erste echte Probe deckte die zunaechst falsche Gleichsetzung von
Provider-Subject und interner User-ID auf. Jetzt wird supabaseId eindeutig
aufgeloest und Mitgliedschaft nach der User-Sperre erneut geprueft. Ein
Test erwartete nach Anmeldung irrtuemlich den Einkauf statt der tatsaechlichen
Dashboard-Route; korrigiert ohne Produktumleitung. Die neue Schliessprobe
wartet nach bestaetigtem DELETE und SQL-null auf den Peer-Abgleich: fuenf
Sekunden Poll plus acht Sekunden Requestgrenze rechtfertigen ihre eigene
15-Sekunden-Grenze. Die vorherige implizite 5-Sekunden-Erwartung war dafuer
zu kurz; bestehende Pflicht- oder Browserfristen bleiben unveraendert.

151 zugeordnete Frontend-Quellen / 114 verschiedene Testbelege, 413 Dateien
in der Importclosure und 14 Zuordnungswaechter gruen; 80 Legacy-Suiten
unveraendert. Zwei neue Frontend-Quellen und zwei Pflichtsuiten; ein eigener
Backend-Router, Domaenen-/Testdatei, Laborhelfer und additive Migration.
Keine neue MD-Datei. Alle 117 Rendererdateien passen zum frisch gebauten
separaten Windows-Paket. Worker und vier normale Release-/Dist-Artefakte
unveraendert. Eigene Testdatenbanken und Provider-Nutzer entfernt, Labor mit
Sicherungsvolume gestoppt, normale Backend-Container erhalten. Die normale
Firmendatenbank und installierte Beta wurden nicht aktualisiert.

Belege: `output/invoice-presence-final-2026-11-04.json` und
`tmp/invoice-einvoice-presence-2026-11-04/{browser,desktop}/presence-result.json`.
Keine Feldumrandungen, Planung/Angebots-Anwesenheit, exklusive Bearbeitungssperre,
gemeinsame Textsynchronisierung oder gehostete Mehrgeraete-/Mehrinstanzfreigabe.
Die alte Presence-Demo und das globale showPresence bleiben deaktiviert.

## Voriger gezielter Nachlauf: kompakte Auswahlfelder · 04.11.2026

Die Handy-Regeln behandeln native Checkboxen/Radios und Radix-Checkboxen,
Radiobuttons und Schalter jetzt getrennt von normalen Schaltflaechen und
Textfeldern. Auswahlzeichen behalten ihre vorgesehene Groesse ohne grosse
Mindesthoehe oder Innenabstand; umschliessende bzw. direkt zugeordnete
Beschriftungen in flexiblen Zeilen erhalten eine gut antippbare Hoehe.
Sowohl index.css als auch die beiden vorhandenen mobilen/Accessibility-
Stildienste sind beruecksichtigt. Keine neue Produktquelle oder Pflichtsuite.

Eine echte Chromium-Darstellungsprobe mit den originalen Komponenten,
index.css und tatsaechlich geladenen Stildiensten belegt den Fehler vorab:
80 fehlgeschlagene Groessen-/Beschriftungspruefungen in acht Kombinationen.
Nach der Korrektur bestehen alle acht Kombinationen mit 320, 390, 768, 769,
1.024 und 1.440 Pixeln, Touch sowie zusaetzlichen Mausfaellen. Native und
Radix-Felder, Radio und Schalter, deaktivierter Zustand, antippbare Labels,
Tastaturbedienung, unveraenderte Notiz und fehlender horizontaler Ueberlauf
geprueft. Zwei schmale Ansichten visuell kontrolliert. Keine API-Antworten
erfunden; die isolierte Probe veraendert keine Geschaeftsdaten.

70 vorhandene Tests in vier gezielten Suiten bestanden; Typpruefung, gezielter
Lint ohne Warnung sowie Import-/Scope-/Diff- und Dokumentationswaechter gruen.
Der letzte volle Frontendlauf mit 195 Suiten / 2.988 Tests bleibt unten als
eigener Nachweis stehen und wurde fuer diese Stilkorrektur nicht wiederholt.
Die Grenze zur installierten Beta und das separate Paket stehen im Endnachweis.
Belege: `output/checkbox-phone-final-2026-11-04.json` und
`tmp/checkbox-phone-qa/{before,after}/result.json`.

Die angefragte Excel-aehnliche Mehrbenutzer-/Feldanzeige ist damit nicht
implementiert. Die vorhandenen Presence-Bausteine sind Demo und in der Beta
nicht aktiv. Echte berechtigte Anwesenheit und spaetere Feldumrandungen sind
im [Team-Vertrag](MARKTREIFE_MASTERPLAN.md#gemeinsames-arbeiten-anwesenheit-und-feldmarkierungen)
festgehalten; vorhandener Versionsschutz bleibt davon getrennt.

## Voriger dokumentierter Gesamtlauf

### Gespeicherte XML-Pruefkopien · 04.11.2026

**195 Suiten / 2.988 Frontend-Tests bestanden**, nichts ausgelassen, zwei
Worker und unveraenderte Zeitgrenzen. Starter:
`node scripts/run-beta-tests.cjs --maxWorkers=2`.
Log: `output/invoice-xml-artifact-full-frontend-stable-2026-11-04.log`.
**153 Tests des Rechnungsdienstes bestanden**, darunter fuenf neue Tests des
Speicher-/Hashvertrags. 67 gezielte Frontend-Faelle nach der letzten kleinen
Checkbox-Groessenanpassung ebenfalls gruen; diese sind im Gesamtlauf enthalten.
17 neue Frontend-Faelle, keine neue Pflichtsuite. Typen, gezielter Lint ohne
Warnung, kompletter Rechnungsdienstbau und separates Windows-Paket bestanden.

Ein eigener bewusster Vorgang prueft den aktuellen Entwurf erneut mit KoSIT
und speichert nur akzeptierte XML als unveraenderbare versionierte Pruefkopie
mit Originalbytes, Berichten, Quellfingerprint, Regelstand, Benutzer und Zeit.
Die kurze SQL-Transaktion nach dem Validatorlauf sperrt und liest die Quelle
erneut. Ein stabiler Speicherschluessel bindet Wiederholungen an genau diesen
Vorgang. Historische Kopien bleiben zugeordnet; Downloads pruefen alle
gespeicherten Hashes und liefern die gespeicherten Bytes. Der Client prueft
zusaetzlich den XML-Hash. [Speichervertrag und Grenzen](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#ergaenzung-gespeicherte-xml-pruefkopien-04112026).

Die echten lokalen Browser- und Windows-Proben bestehen mit je 33 Grunddaten-/XML-Pruefgruppen,
darunter neun neue Speichergruppen: Rollen/Firmen/Eingaben; verlorener
Speichererfolg und fehlgeschlagene Rueckfrage ohne zweite Anlage; parallele
Wiederholungen und SQL-Aenderungs-/Loeschsperren; Wiederladen und echter
authentifizierter UI-Download; Quellaenderung waehrend KoSIT ohne Speicherung;
neue Version bei unveraendertem altem Nachweis und Finanzwerten; feste AB-
Nachlaesse, bestaetigtes AE mit Nachlass sowie echte KoSIT-Abweisung ohne
gespeicherte Kopie oder Nachberechnung. Sieben positive AB-XML-Faelle und
die unveraenderte Belegketten-Basis mit acht authentifizierten PDF-Ausgaben
bleiben aktiv. Schmale Webansicht und finale native Ansicht visuell geprueft;
beide echten UI-Downloads stimmen bytegenau mit der gespeicherten Kopie
ueberein. Der erste native Versuch verwendete irrtuemlich den Browser-
Downloadbeobachter. Danach pruefte der bestehende Electron-will-download/
done-Weg Dateiname, vollstaendiges Speichern und Bytes im eigenen Testordner.
Keine Produkt-Aenderung oder verlaengerte Browserfrist fuer diese Korrektur.
Eigene Testdatenbanken und Provider-Nutzer sind entfernt; das Labor ist mit
Sicherungsvolume gestoppt, normale Backend-Container bleiben erhalten.

Die erste Browserprobe deckte eine falsche Schliesswarnung auf: Eine erst
spaeter aktivierte Bestaetigungsbox wurde als ungespeicherte Eingabe erfasst.
Der neue Bereich ist jetzt wie bestehende reine Aktionsbestaetigungen von
der Formularsicherung ausgenommen. Ein Test im echten DocumentDialog
prueft das Schliessen nach asynchronem Laden/Pruefen ohne Rueckfrage.
Ein weiterer Test verlangt nach neuem Quellfingerprint eine neue Bestaetigung
und einen passenden neuen Speicherschluessel. Eine alte Seitentest-Erwartung
„Kein XML-Export“ wurde durch die ausdrueckliche Trennung zwischen Pruefkopie
und endgueltiger Freigabe ersetzt. Danach Gesamt- und gezielter Lauf gruen.

Eine additive Migration und eine Backend-Domaenendatei mit eigener Testdatei;
keine neue Frontend-Produktquelle, Pflichtsuite oder MD-Datei. Normale
Release-/Dist-Artefakte und Worker unveraendert. Keine Bestandsmigration,
endgueltige Rechnungsfreigabe, externe Zustellung oder gehostete Bereitstellung.
Die installierte Beta wurde nicht aktualisiert. Belege:
`output/invoice-xml-artifact-final-2026-11-04.json`,
`tmp/invoice-einvoice-xml-artifact-2026-11-04/{browser,desktop}/`.

<a id="aktueller-gezielter-nachlauf-ab-konditionen-im-xml-entwurf--04112026"></a>

## Voriger gezielter Nachlauf: AB-Konditionen im XML-Entwurf · 04.11.2026

Der nur lesende zentrale XML-Prueflauf erkennt nun feste/prozentuale
Nachlaesse und Zuschlaege aus genau einer intakten Format-1-AB-Verknuepfung
mit einem Steuersatz. Originalpreise, Positionsnetto und gespeicherte
Endbetraege bleiben erhalten. Eigener UBL-AllowanceCharge und ausdrueckliche
Header-Summen bilden die Kondition ab. Die bestehende Dokumentberechnung
wird auch bei einem auf null gerundeten Konditionsbetrag erhalten; der
konditionslose AB-Weg behaelt seine zeilenweise Steuer-Rundung.
[Vertrag und Grenzen](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#ergaenzung-dokumentweiter-nachlass-und-zuschlag-im-xml-entwurf-04112026).

Acht gueltige Referenzfaelle scheiterten vor dem Fix an der alten Sperre.
**148 Tests des Rechnungsdienstes bestanden**, nichts ausgelassen; die
**31 gezielten XML-/Vorpruefungstests sind darin enthalten**, nicht zusaetzlich.
Zehn neue Regressionstests umfassen acht unabhaengige Positivwerte, zwoelf
Manipulationen trotz neu berechnetem Quellhash sowie Fingerprint-/Quellgrenzen.
Produktionsdateien und Standalone-Labor streng typgeprueft, Rechnungsdienst
vollstaendig gebaut. Bestehende allgemeine Rechenfunktionen unveraendert.

Der echte gepinnte KoSIT-Korpus besteht mit **26 Faellen: 16 akzeptiert,
zehn wie erwartet abgewiesen**. Darin acht neue Positivfaelle: feste und
prozentuale Nachlaesse/Zuschlaege, bestaetigtes AE, Vollnachlass und ein
auf null gerundeter Nachlass. Drei neue XML-Negativfaelle pruefen falsche
Konditionssumme, fehlenden Grund und widerspruechliche AE-Steuerkategorie.
Die bestehende grosse AB-Steuerrundungsdifferenz bleibt korrekt abgewiesen.
Regelstand unveraendert: XRechnung 3.0.2, KoSIT 1.6.3, Konfiguration
2026-08-31, CEN 1.3.16, Java 21.0.12+8; vier offizielle Artefakte geprueft.

Je **24 echte lokale Grunddaten-/XML-Pruefgruppen** in Chromium und im
separaten Windows-Testprogramm bestanden, darunter je sieben aus realen
Angebot -> Projekt -> AB -> Rechnung erzeugte und von KoSIT akzeptierte
XML-Faelle. Vier davon pruefen die neue Konditionsunterstuetzung: Festnachlass,
Prozentzuschlag, AE-Nachlass und Null-Rundung. Rechnungs-/AB-Werte und
generischer Rechensnapshot unveraendert; Rollen-/Firmengrenzen, fehlerhafte
Eingaben, Speicherabbrueche, Revisionen und Quellaenderungen weiter geprueft.
Die bestehende Belegketten-Basis mit acht authentifizierten PDF-Ausgaben
je Variante bestand ebenfalls; eine native XML-Ansicht visuell geprueft.
Je ein synthetischer Versandauftrag prueft nur das Einfrieren, **null externe
Zustellungen**, kein Mail-Worker. Kein finaler XML-Download oder Freigabestatus.

Der erste Browserversuch stoppte an fehlendem PDF-Auslesewerkzeug im Suchpfad;
die vorhandene gebuendelte Python-Laufzeit loeste dies ohne Installation.
Eine alte Vorpruefungs-Erwartung fuer gueltige AB-Konditionen wurde an den
neuen Vertrag angepasst; fehlende explizite Grunddaten bleiben gesperrt.
Der danach vollstaendige Browserlauf und der native Lauf bestanden.

Alle **117 Rendererdateien bytegleich** zum vorherigen Bau und separaten
Paket, Worker und vier normale Release-/Dist-Artefakte unveraendert. Kein
Frontend-Laufzeitcode, keine neue Produktquelle/Pflichtsuite/MD-Datei oder
Migration. Deshalb kein neuer voller Frontendlauf; **195 Suiten / 2.971 Tests**
bleiben der letzte unten dokumentierte Gesamtlauf. 19 bestehende Smoke-Faelle,
Import-/Scope-/Diff-/Artefakt- und Dokumentationswaechter gruen. Eigene
Testdatenbanken und Provider-Testnutzer 0, Labor mit Sicherungsvolume
gestoppt, normale Backend-Container erhalten. Keine gehostete, steuerliche,
Auslieferungs- oder Installerfreigabe; installierte Beta unveraendert.

Belege: `output/invoice-adjustment-xml-final-2026-11-04.json`,
`tmp/invoice-adjustment-xml-2026-11-04/result.json` und
`tmp/invoice-einvoice-adjustment-xml-2026-11-04/{browser,desktop}/result.json`.

## Voriger gezielter Nachlauf: Startvorbereitung und Ladediagnose · 04.11.2026

Der Entwicklungsserver bereitet jetzt ausschliesslich den gemeinsamen
Programmeinstieg und die Haupt-CSS-Datei vor. Neun frische lokale Starts mit
leeren Server-/Browsercaches blieben unter der bestehenden Navigationsgrenze.
Im alternierenden Vergleich mit drei Laeufen je Variante lag der Median bis
zur Anmeldemaske bei 3.898 ms ohne und 3.478 ms mit Vorbereitung; einschliesslich
Server-/Browserstart bei 5.291 bzw. 4.922 ms. Moderate lokale Differenz, keine
Feldmessung oder statistische Geschwindigkeitsgarantie. Der historische
einzelne Navigationsabbruch wurde nicht reproduziert; seine Ursache bleibt offen.

Die Laboranmeldung zeichnet jetzt vor der Eingabe Ladeereignisse, wartende/
langsame/fehlgeschlagene Dateipfade und begrenzte Laufzeitfehler auf. Keine
Antwortinhalte, Header oder eingegebenen Zugangsdaten. Originaler Erfolg oder
Fehler und vorhandene Zeitgrenzen bleiben erhalten. Drei echte Browserproben
belegen die Aufzeichnung einer zurueckgehaltenen Programmdatei an der
20-Sekunden-Grenze, spaetes Weiterladen ohne Reload/Entwurfsverlust sowie
Erfolg/Verbindungsabbruch ohne zurueckbleibende Beobachter.

Ein weiterer kontrollierter Versuch reproduziert eine Test-Uhrenrace:
das Vorziehen der Uhr konnte vor Ausfuehrung der Inline-Startueberwachung
erfolgen. Die Verzoegerungsprobe wartet jetzt auf fertig gelesenes HTML,
waehrend das Modul weiterhin zurueckgehalten wird, und prueft danach die
unveraenderten 15 Sekunden. Zwei Browserfaelle belegen genau diesen Ablauf;
er erklaert nicht den frueheren historischen Navigationsabbruch.

**19 bestehende Smoke-Faelle bestanden**, Konfiguration und Laborhelfer
streng typgeprueft, Konfigurations-Lint ohne Warnung, Import-/Scope-/Diff-/
Artefaktwaechter gruen. Je **sechs Startgruppen** in frischem Chromium gegen
Entwicklungsserver und gebauten Windows-Renderer; danach je **neun echte
lokale Provider-/JWT-/Gateway-Sitzungsgruppen**, nativ auch nach Neustart.
Keine fachliche Mutation oder erfundene API-Antwort. Zwei Ansichten geprueft.
Alle **117 neu gebauten Rendererdateien bytegleich** zum vorherigen Stand
und zum separaten Paket. Deshalb gezielter Nachlauf; der unten dokumentierte
Gesamtlauf **195 Suiten / 2.971 Tests** bleibt unveraendert und wurde nicht
erneut ausgefuehrt. Kein Frontend-Laufzeitcode, Produktquellpfad, Pflichtsuite,
MD-Datei oder Migration hinzugefuegt. Inventar 149 Quellen / 112 Testbelege,
Importclosure 411 / 14 Zuordnungswaechter, 80 Legacy-Suiten unveraendert.

Worker und vier normale Release-/Dist-Artefakte unveraendert. Testdatenbanken
und Provider-Testnutzer 0; Labor mit Sicherungsvolume gestoppt, normale
Backend-Container erhalten. Zehn Release-Dokumentationswaechter sind keine
Freigabe. Belege: `output/navigation-startup-final-2026-11-04.json`,
`tmp/navigation-acceptance-2026-11-04/`, `tmp/navigation-auth-2026-11-04/`.
Die installierte Beta und gehostete Dienste wurden nicht aktualisiert.

## Voriger dokumentierter Gesamtlauf

### Provider-Erneuerung im aktiven Arbeitsplatz · 04.11.2026

**195 Suiten / 2.971 Tests bestanden**, nichts ausgelassen, zwei Worker,
unveraenderte Zeitlimits (456,670 s). Starter:
`node scripts/run-beta-tests.cjs --maxWorkers=2`.
Log: `output/auth-active-refresh-full-unit-2026-11-04.log`.
Sechs bestehende gezielte Suiten / 90 Faelle ebenfalls gruen. Acht neue
Regressionsfaelle: ein vorab scheiternder Fall belegte den alten API-Token
nach erfolgreicher Provider-Erneuerung. Weitere Faelle sichern abweichende
Benutzer/Firmen/Rollen, fehlende Daten, alte Listener und geaenderte Revisionen.
Beleg: `output/auth-active-refresh-before-fix-2026-11-04.log`.

TOKEN_REFRESHED aktualisiert nun den API- und Kontext-Token des aktiven
unveraenderten Firmenkontos. Synchroner Callback ohne SDK-Aufruf; kein
Wechsel der Arbeitsplatzgeneration. Offene Formulare, ihre DOM-Instanzen
und Query-Cache bleiben erhalten. Benutzer, vertrauenswuerdige Firma/Rolle
und Sitzungsrevision muessen passen. Abmeldung/neue Anmeldung sperren alte
Meldungen. Der bisherige konservative Vertrag fuer bereits gestartete
Anfragen bleibt erhalten; keine automatische Wiederholung fachlicher Writes.

Je **21 reale lokale Provider-/JWT-/Gateway-Gruppen** in Chromium und frischem
separatem Windows-Paket bestanden. Die bisherigen 18 Gruppen bleiben aktiv.
Drei neue Gruppen pruefen zwei tatsaechliche automatische SDK-Erneuerungen,
jeweils unterschiedliche echte JWT und nachfolgende UI-Abfragen mit genau
diesem neuen Token. Eine ungespeicherte Bestellnotiz bleibt im offenen Dialog
erhalten; sie wird vor dem Schliessen geleert, keine Bestellung gespeichert.
Neuladen und nativer Prozessneustart zeigen weiterhin nur die eigene Firma.
Kontrollierte Uhr vor neuem Laden installiert; ausschliesslich Ablaufzeitpunkt
im eigenen Testprofil geaendert. Keine direkte injizierte SDK-Anweisung,
erfundene Auth-Antwort, fachliche UI-Mutation oder Rendererfehler. Beide
Formularansichten visuell geprueft.

Frontend-Typen, gezielter Lint ohne Warnungen und strikter CommonJS-Laborhelfer
bestanden; Import-/Scope-/Diff-/Artefaktwaechter gruen. Inventar unveraendert:
149 Produktquellen, 112 verschiedene Testbelege, 195 Pflicht-/80 Legacy-Suiten,
Importclosure 411 und 14 Zuordnungswaechter. Keine neue Produktquelle,
Pflichtsuite, MD-Datei oder Migration. Alle 117 Rendererdateien stimmen mit
dem frischen Paket ueberein. Worker und vier normale Release-/Dist-Artefakte
unveraendert. Testdatenbanken und Provider-Testnutzer 0; Labor mit Sicherungs-
volume gestoppt, normale Backend-Container erhalten. Zehn Release-Dokumentations-
waechter sind keine Freigabe. Nachweis: `output/auth-active-refresh-final-2026-11-04.json`,
`tmp/auth-active-refresh-2026-11-04/{browser,desktop}/`.

Ein erster Entwicklungs-Navigationsversuch brach vor der Anmeldung ab;
seine Ursache ist nicht festgestellt. Spaetere erfolgreiche Starts loesen
diesen offenen Punkt nicht rueckwirkend. Eine weitere Probe traf korrekt
auf das wegen fehlender Testartikel gesperrte Bestellformular; anschliessend
wurde vor dem finalen Lauf ein Artikel im eigenen Testbestand vorbereitet.
Serverweiter Widerruf, weitere Rechte-/Fehlerszenarien, Betriebsnetz und
Firmenabnahme bleiben getrennt. Die installierte Beta wurde nicht aktualisiert.

## Vorheriger Gesamtlauf: Automatische Sitzungspruefung ohne spaeten Kontowechsel · 02.11.2026

**195 Suiten / 2.963 Tests bestanden**, nichts ausgelassen, zwei Worker,
unveraenderte Zeitlimits (444,245 s). Starter:
`node scripts/run-beta-tests.cjs --maxWorkers=2`.
Log: `output/auth-restore-full-unit-2026-11-02.log`.
Vier bestehende gezielte Suiten / 53 Faelle ebenfalls gruen. Die vier neuen
Regressionsfaelle scheiterten vor der Korrektur: spaete Anbieter-Nutzer-/
Sitzungsdaten, spaeter API-Nutzer und ein alter Abschluss waehrend neuer
Anmeldung. Beleg: `output/auth-restore-before-fix-2026-11-02.log`.

Die initiale Sitzungspruefung wird nach ihrem bisherigen 2,5-Sekunden-Budget
ungueltig. Die Anmeldung zeigt einen Hinweis und nimmt spaete Ergebnisse
nicht mehr als Firmenkonto an. Ihr Abschluss beendet keine neuere Anmeldung.
Keine Loeschung von Entwuerfen oder neue dauerhafte Abmeldesperre; die
Provideroperation selbst wird damit nicht global abgebrochen.

Je **18 reale lokale Provider-/JWT-/Gateway-Gruppen** in Chromium und frischem
separatem Windows-Paket bestanden. Die bisherigen 14 Gruppen bleiben aktiv.
Vier neue pruefen echte Erneuerungsantworten vor Headern/im Antwortkoerper:
Zeitbudget, bedienbare Eingaben, Formularerhalt nach spaeter Erneuerung,
ausdrueckliche Anmeldung bei Firma B waehrend alter Antwort von Firma A,
danach Freigabe und Neuladen weiterhin bei B. Nur der gespeicherte eigene
Ablaufzeitpunkt wird geaendert; echte Token/Signaturen bleiben unveraendert.
Keine erfundene Auth-Antwort, fachliche Mutation oder Rendererfehler. Native
Sitzung auch nach Prozessneustart korrekt; beide Hinweisansichten geprueft.

Frontend-Typen, gezielter Lint ohne Warnungen und strikter CommonJS-Laborhelfer
bestanden; Import-/Scope-/Diff-/Artefaktwaechter gruen. Inventar unveraendert:
149 Produktquellen, 112 verschiedene Testbelege, 195 Pflicht-/80 Legacy-Suiten,
Importclosure 411 und 14 Zuordnungswaechter. Keine neue Produktquelle,
Pflichtsuite, MD-Datei oder Migration. Alle 117 Rendererdateien passen zum
frischen separaten Paket; neue Meldung und bestehende Transportgrenze kompiliert.
Worker und vier normale Release-/Dist-Artefakte unveraendert. Testdatenbanken
und Provider-Testnutzer 0; Labor mit Sicherungsvolume gestoppt, normale Backend-
Container erhalten. Zehn Release-Dokumentationswaechter sind keine Freigabe.
Nachweis: `output/auth-restore-final-2026-11-02.json`,
`tmp/auth-restore-2026-11-02/{browser,desktop}/`.
Breite Provider-/Firmen-/Netzwerkabnahme und physische Windows-Bestaetigungen
bleiben eigene Punkte. Die installierte Beta wurde nicht aktualisiert.

## Vorheriger Gesamtlauf: Begrenzte Anbieterantworten und erhaltenes Anmeldeformular · 02.11.2026

**195 Suiten / 2.959 Tests bestanden**, nichts ausgelassen, zwei Worker,
unveraenderte Zeitlimits (437,122 s). Starter:
`node scripts/run-beta-tests.cjs --maxWorkers=2`.
Log: `output/auth-network-full-unit-final-2026-11-02.log`.
Vier gezielte bestehende Suiten / 49 Faelle ebenfalls gruen. Acht neue
Transportfaelle und ein neuer Formularfall, keine neue Pflichtsuite,
Produktquelle, MD-Datei oder Migration. Inventar unveraendert: 149 Produktquellen,
112 verschiedene Testbelege, 195 Pflicht-/80 Legacy-Suiten; Importclosure 411,
14 Zuordnungswaechter.

Der konfigurierte Anbieterfetch begrenzt Auth-HTTP bis zur komplett
uebertragenen Antwort auf zehn Sekunden. Eine vollstaendig gelesene Kopie
stellt sicher, dass das Sitzungs-SDK keine partielle oder nach Abbruch noch
eintreffende Antwort erhaelt; die Originalantwort bleibt erhalten. Caller-
Abbruch und no-store, andere Urspruenge/Pfade unveraendert. Tests pruefen
haengende Header/Antwortkoerper, spaete Ergebnisse, Wiederholung und Abbruch.
Keine globale Zeitgarantie fuer SDK-Initialisierung, Locks oder alle Retries.
Verbindungsfehler erhalten einen verstaendlichen deutschen Text.

Die erste echte Browserprobe fand zusaetzlich den bestehenden Formularfehler:
der Loginbeginn erneuerte die Arbeitsplatzgeneration, setzte die Eingaben
zurueck und liess deshalb den Anmeldeknopf nach dem Fehler mangels gueltiger
Eingaben gesperrt. Ein vorab scheiternder DOM-Fall bestaetigte den Verlust.
Die Generation steigt jetzt erst nach bestaetigter Anmeldung. Anonyme
Fehlversuche erhalten ihr Formular; alte angemeldete Identitaeten/Arbeitsplaetze
werden weiterhin sofort getrennt. Erfolgreiche Wiederanmeldung derselben Person,
Abmeldung, Rollen-/Firmenwechsel und alte asynchrone Antworten bleiben geprueft.
Keine neue Kennwortablage; Erhaltung nur im laufenden Formular.

Je **14 reale lokale Provider-/JWT-/Gateway-Gruppen** in Chromium und dem
frischen separaten Windows-Paket bestanden. Neun bestehende Sitzungsgruppen
bleiben aktiv; fuenf neue Netzfaelle umfassen Verbindungsabbruch und tatsaechlich
erfolgreiche Anbieterantworten, die vor Headern bzw. nach ersten Antwortbytes
zurueckgehalten werden. Zeitgrenze gibt Formular frei, ohne Firmen-Bootstrap.
Danach ausdrueckliche Anmeldung bei Testfirma B, spaete Freigabe der alten
Antwort von Firma A und Neuladen weiterhin in Firma B. Zwei spaete Freigaben
je Modus, keine erfundene Auth-Antwort und keine fachliche Mutation.
Antwortinhalte/Zugangsdaten werden nicht in die Nachweise geschrieben. Native
Sitzung auch nach Prozessneustart korrekt. Finale Browser-/Desktopbilder
zeigen Fehlermeldung, erhaltene Eingaben und wieder bedienbare Anmeldung.

Frontend-Typen, gezielter Lint ohne Warnungen, strikter CommonJS-Laborhelfer,
Scope-/Import-/Diff-/Artefaktwaechter geprueft. Alle 117 aktuellen Rendererdateien
passen zum frischen separaten Paket; Transport und Meldung kompiliert. Worker
und vier normale Release-/Dist-Artefakte unveraendert. Eigene Testdatenbanken
und Provider-Testnutzer 0; Labor mit Sicherungsvolume gestoppt, normale Backend-
Container erhalten. Zehn Release-Dokumentationswaechter sind keine Freigabe.
Nachweis: `output/auth-network-final-2026-11-02.json`,
`tmp/auth-network-2026-11-02/{browser,desktop}/`.
Breite Provider-/Firmen-/Netzwerkabnahme und physische Windows-Bestaetigungen
bleiben eigene Punkte. Keine installierte Beta oder bestehende Firma aktualisiert.

## Vorheriger gezielter Nachlauf: Entwicklungseinstieg vom Archiv getrennt · 02.11.2026

Stand vor der Anbieter-/Formularerweiterung; aktueller Gesamtlauf steht am
Anfang dieses Protokolls.

Die Entwicklungsoptimierung in vite.config.ts verwendet nun ausschliesslich
index.html als Einstieg. Ein kontrollierter Vorlauf belegte den Stoerpfad:
die automatische Suche erfasste auch eine eigene archivierte HTML-Datei mit
nicht aufloesbarem Paketimport. Der scheiternde Abhaengigkeitsscan fuehrte zum
20-Sekunden-Navigationstimeout; das Anmeldefeld erschien erst spaeter. Mit
explizitem App-Einstieg blieb dieselbe Archivdatei ohne Einfluss.

| Kontrollierter Vergleich | Gescannte HTML-Dateien | Scanfehler | Navigation |
| --- | --- | --- | --- |
| Automatische Suche mit Archivprobe | 41 | Nicht aufloesbarer Archivimport | 20-Sekunden-Grenze ueberschritten |
| Expliziter App-Einstieg, gleiche Archivprobe | 1 | Keine | Ohne Fehler abgeschlossen |

Beleg: `tmp/entry-scan-diagnosis-Wkk9gl/result.json`. Die Fehlerprobe wurde
anschliessend als inaktive Textdatei erhalten. Damit ist ein konkreter
Stoermechanismus mit dem alten Fehlersymptom reproduziert, nicht rueckwirkend
die Ursache aller historischen Abbrueche bewiesen.

Aktuell **19 bestehende Smoke-Faelle bestanden**, dazu strikter Vite-Konfigurations-
und Laborhelfer-Typcheck, Import-/Scope-/Diff-/Artefaktwaechter. Keine neue
Produktquelle, Testdatei, MD-Datei oder Migration. Keine Frontend-Laufzeitlogik
geaendert; alle **117 neu gebauten Rendererdateien bytegleich** mit dem vorigen
Stand und dem frischen separaten Windows-Paket. Deshalb gezielter Nachlauf;
der letzte vollstaendige Frontendlauf vom 01.11.2026 steht unveraendert unten.
Es wird kein neuer Gesamtlauf behauptet. Quellen-/Testzuordnung unveraendert:
149 Produktquellen, 112 verschiedene Testbelege, 195 Pflicht-/80 Legacy-Suiten,
411 erreichbare Quellen und 14 Zuordnungswaechter.

Nach dem isolierten Paketbau bestanden **sieben reale Web-Startgruppen** mit
leerem eigenem Entwicklungscache und **sechs Gruppen am gebauten Renderer**
in normalem Chromium. Die zusaetzliche Entwicklungsprobe verwendet die normale
Vite-Konfiguration, legt eine tatsaechlich vorhandene fehlerhafte HTML-Datei
neben den Cache und protokolliert den echten Scan: genau index.html, keine
Archivdatei, kein Scanfehler. Die bisherigen Fehler-/Verzoegerungs-, Eingabe-,
Speicher- und bewussten Neuladefaelle bleiben unveraendert. Danach je **neun
reale lokale Provider-/JWT-/Gateway-Sitzungsgruppen** in Web und Windows:
Mandanten, zwei Fenster, unterbrochene Abmeldung, Reload/Neustart und bewusster
Wiedereinstieg. Keine fachliche Mutation, keine erfundene API-Antwort;
native Sitzung auch nach Prozessneustart korrekt. Keine Zeitgrenze angehoben.

Der erste Lauf bestand die fachlichen Gruppen, scheiterte aber an einem
Pfadschutz in der neuen Testdatei-Bereinigung: der Projektpfad war ausserhalb
seines Blocks nicht verfuegbar. Korrigierter absoluter Bezug, wiederholter
Gesamtablauf erfolgreich. Testdatenbank und Provider-Nutzer wurden auch im
Vorlauf entfernt; die verbliebene eigene HTML-Probe wurde als Text gesichert.
Die akzeptierte Wiederholung belegt auch die automatische Probe-Bereinigung.

Eigene Testdatenbanken, Provider-Testnutzer und aktive HTML-Fehlerproben jeweils
0. Labor mit Sicherungsvolume gestoppt; zuvor laufende Backend-Container
erhalten. Docker wurde fuer die lokalen Tests gestartet und bleibt verfuegbar.
Worker und vier normale Release-/Dist-Artefakte SHA256-unveraendert. Zehn
Release-Dokumentationswaechter sind keine Produktfreigabe. Keine installierte
Beta oder bestehende Firma aktualisiert. Nachweise:
`output/entry-scan-final-2026-11-02.json`,
`tmp/web-entry-isolation-2026-11-02/{dev-web,packaged-web}/` und
`tmp/web-entry-isolation-auth-2026-11-02/{browser,desktop}/`.
Breite Browser-/Netzwerk-/Firmenabnahme und physische Windows-Bestaetigung
bleiben offen.

## Fruehere Gesamtlaeufe

### Verstaendlicher Web-Start und sichere Wiederholung vom 01.11.2026

**195 Suiten / 2.950 Tests bestanden**, nichts ausgelassen, zwei Worker,
unveraenderte Zeitlimits (395,237 s). Starter:
`node scripts/run-beta-tests.cjs --maxWorkers=2`.
Log: `output/web-startup-full-unit-2026-11-01.log`.
Gezielter Nachweis: bestehende Smoke-Suite mit 19 Faellen, davon vier neue
Verhaltensfaelle fuer den Starteinstieg. Keine neue Produktquelle, Testdatei,
MD-Datei oder Migration. Zuordnung unveraendert: 149 Produktquellen,
112 verschiedene Testbelege, 195 Pflicht-/80 Legacy-Suiten; Importclosure 411,
14 Zuordnungswaechter.

Der Vorlauf mit absichtlich nicht ladbarer App-Einstiegsdatei zeigte einen
dauerhaften Ladehinweis ohne Handlung. index.html zeigt nun eine lesbare
Fehlermeldung und "Erneut laden"; bei noch laufendem Start nach 15 Sekunden
Weiterwarten oder bewusstes Neuladen. Nach React-Aufbau werden Beobachter und
Timer beendet. Keine automatische Wiederholung, Speicherloeschung oder
Ersetzung laufender Eingaben. Die alte zeitgesteuerte Notfallueberwachung mit
leerem-Root-Neuladen und deaktiviertem Ersatz-HTML ist entfernt. Nativer
Desktop-Start bleibt beim vorhandenen Wiederherstellungsablauf.

Je **sechs neue Startgruppen** in frischen Chromium-Kontexten mit deaktiviertem
HTTP-Cache und blockierten Serviceworkern bestanden. Entwicklung: zusaetzlich
ein eigener leerer Vite-Cache. Gebauter Web-Stand: frisches isoliertes Windows-
Paket ueber den eigenen Loopback-Server, in normalem Chromium ohne Desktop-API.
Nur die echte App-Einstiegsdatei wird in zwei Gruppen verzoegert/abgebrochen;
API-Antworten bleiben echt. Fehlermeldung und Aktion bei 1440/390 px, spaeter
erfolgreicher Abschluss nach Verzoegerung und nach bewusstem Retry; Route,
Speicherwert und bereits gemountete Eingabe erhalten. Je genau zwei Dokument-
abrufe (Initialstart plus Nutzerklick), ein interner History-Wechsel separat.
Keine fachliche Mutation. Acht finale Bildschirmbilder sowie lesende
Zugaenglichkeits-Snapshots geprueft.

Danach je **neun bestehende reale Provider-/JWT-/Gateway-Sitzungsgruppen** in
Web und separatem Windows-Paket bestanden: eigene Firma, abgelehnte echte
Zugangsdaten, Firmenwechsel, zwei Fenster, Abmeldung, unterbrochene Provider-
Verbindung mit noch gueltiger Sitzung, blockierter Neustart und bewusster
Wiedereinstieg. Geschaeftsdaten unveraendert; native Sitzung auch nach
Prozessneustart geprueft. Getrennte Baselines erhalten alte Belege.

| Lokale Startmessung | Bis zum sichtbaren Anmeldefeld | Einordnung |
| --- | --- | --- |
| Leerer Entwicklungs-/Browsercache | 8.722 ms | Enthaelt lokale Entwicklungskompilierung. |
| Frisch gebauter Web-Stand, leerer Browsercache | 152 ms | Einzelne Loopback-Messung, kein Internet-SLA. |
| Core Web Vitals im Feld | Nicht erhoben | Keine Aussage ueber LCP/INP/CLS bei echten Kunden. |

Die zwei alten sporadischen Entwicklungsabbrueche bleiben ursachenseitig
unaufgeklaert; die neuen wiederholten Startproben reproduzierten sie nicht.
CDP-Performance-Traces und Netzwerklisten des Vorlaufs liegen unter
`tmp/web-startup-diagnosis-LJj9BQ/`. Testvorlaeufe zaehlten erst interne Routen
wie volle Navigationen und waehlen nun explizit den App-Einstieg statt des
Vite-Clients. Korrigierte Messung und Zielauswahl, keine gelockerte fachliche
Assertion oder Zeitgrenze. Alte Fehlerlogs bleiben erhalten.

Frontend-Typen, gezielter Lint, strikter CommonJS-Check des Sitzungs-/Starthelfers,
Scope-/Import-/Diff-/Artefaktwaechter geprueft. Alle 117 Rendererdateien passen
zum aktuellen separaten Paket; Startschutz stimmt mit der HTML-Quelle ueberein.
Worker und vier normale Release-/Dist-Artefakte unveraendert. Eigene Testnutzer
und Testdatenbanken 0; Labor mit Sicherungsvolume gestoppt, normale Backend-
Container erhalten. Zehn Release-Dokumentationswaechter sind keine Freigabe.
Gesamtnachweis: `output/web-startup-final-2026-11-01.json`; reale Einzelbelege:
`tmp/web-startup-2026-11-01/{dev-web,packaged-web}/` und
`tmp/web-startup-auth-baseline-2026-11-01/{browser,desktop}/`.
Breite Kaltstart-/Netzwerk-/Firmenabnahme und physische Windows-Bestaetigung
bleiben offen. Keine installierte Beta oder bestehende Firma aktualisiert.

### Kontaktansicht, Entwurfserhalt und Fensterwechsel vom 01.11.2026

Vorheriger Erweiterungsstand; aktueller Pruefstand steht darueber.

**195 Suiten / 2.946 Tests bestanden**, nichts ausgelassen, zwei Worker,
unveraenderte Zeitlimits (417,192 s). Fester Inventarstarter:
`node scripts/run-beta-tests.cjs --maxWorkers=2`.
Log: `output/contact-review-full-unit-accepted-2026-11-01.log`.
Zuvor zwei gezielte bestehende Suiten / 77 Faelle und der neue gemeinsame
Fenster-Regressionsfall geprueft; der abschliessende Gesamtlauf umfasst alles.
Inventar unveraendert: 149 Produktquellen, 112 verschiedene Testbelege,
195 Pflicht- und 80 getrennte Legacy-Suiten; Importclosure 411,
14 Zuordnungswaechter. Keine neue Produktdatei, Suite, MD-Datei oder Migration.

Bestandsnamen, E-Mail-Hinweise und moegliche Dubletten oeffnen eine lesende
Ansicht mit Rollen, Status, Firmenkontakt, Anschriften und Ansprechpartnern.
Das neue Formular und die Signaturvorschau bleiben montiert. Zurueck fuehrt
keine Datenuebernahme aus und bestaetigt keine weitere Anlage. Aktualisierte
geladene Eintraege werden neu aufgeloest; entfernte Eintraege erhalten keine
eingefrorene Ersatzansicht. Verwerfende Wechsel fragen vorher nach, auch bei
bisher nur eingefuegtem Signaturtext. Abgelehnte Preis-/Statusspeicherung
schreibt nichts; Abbrechen erhaelt das begonnene Formular.

Der Stammdatendialog ist explizit skalierbar. Im gemeinsamen alten Dialog
haben Maximieren/Minimieren Vorrang vor gespeicherten Normalmassen. Die reale
Erweiterungsprobe fand danach einen zweiten Fehler: die Bildschirmbegrenzung
speicherte beim Wiederherstellen ein animiertes Zwischenmass (768 statt zuvor
760 px). Geometrie wird deshalb nicht mehr animiert; Farben und Schatten
behalten ihre Uebergaenge. Exakte Groessen-/Hoehenassertionen bleiben erhalten.
JSDOM unterstuetzt dvh nicht; die volle Maximierhoehe wird deshalb im echten
Browser-/Windowslauf geprueft, nicht durch eine unbelegte CSSOM-Behauptung.

Je **sechs neue reale lokale JWT-/Gateway-/SQL-Pruefgruppen** in Chromium und
dem frisch isoliert gebauten Windows-Paket bestanden. Die vorhandenen
Kalkulations-, Onboarding-, Signatur- und Dublettenproben laufen vorher mit
eigenen Baselinepfaden. Bei festem 1440-px-Viewport: echtes Ziehen auf 520/760 px
mit einer/zwei Adressspalten; anschliessend volle Maximierhoehe, Wiederherstellen
auf 760 px, Minimieren und Wiederherstellen auf 750 px Hoehe. Separate
390-px-Ansicht passt; acht finale Adress-/Kontaktbilder gesichtet. Formular,
Signaturtext und Vorschlagsauswahl bleiben erhalten; Dublettenfreigabe wird
nicht durch Ansehen erteilt. Echte Browser-Wechselbestaetigung abgelehnt und
Entwurf erhalten. Keine fachliche Mutation in der neuen Ansichtsprobe;
vorhandene SQL-Datensaetze und Verknuepfungen unveraendert, keine Zustellung.
Windows-Sitzung nach Prozessneustart wiederhergestellt. Finale Logs:
`output/contact-review-browser-accepted-2026-11-01.log` und
`output/contact-review-desktop-accepted-2026-11-01.log`.

Frontend-Typen, gezielter Lint ohne Warnungen, strikter CommonJS-Check des
Laborhelfers mit bestehender Express-Identitaetserweiterung sowie Scope-/
Import-/Diff-/Artefaktwaechter bestanden. Dies ist keine Behauptung eines
vollen strikten Backend-Checks. Alle 117 Rendererdateien passen zum frischen
isolierten Paket, Worker zur Quelle; vier normale Release-/Dist-Artefakte
SHA256-unveraendert. Eigene Testdatenbanken und Provider-Testnutzer 0; Labor
mit Sicherungsvolume gestoppt, normale Backend-Container erhalten. Zehn
Release-Dokumentationswaechter belegen alte Artefaktbeobachtungen, keine
Produktfreigabe.

Zwei vorherige Browserstarts brachen bereits beim Laden von Login ab. Die
Ursache ist nicht belegt; Zeitlimits wurden nicht gelockert. Ein anschliessender
Lauf erreichte den fachlichen Ablauf und machte den 768-px-Fehler sichtbar.
Auch diese Vorlaeufe bleiben als getrennte Logs erhalten. Eine lokale
Wiederholungsprobe ersetzt keine breite Kaltstart-/Firmenabnahme. Native
Bestaetigungsknoepfe bleiben physisch unter Windows abzunehmen.

Nachweis: `output/contact-review-final-2026-11-01.json`; Einzelbelege in
`tmp/contact-review-2026-11-01/{browser,desktop}/`. Eigene Baselines fuer
Kalkulation, Onboarding, Signatur und Dubletten bleiben getrennt vom bisherigen
Nachweis. Reine Ansichts-/Rueckkehrerhaltung in derselben laufenden Maske,
kein neuer dauerhafter Backup- oder Syncvertrag. Keine serverweite Eindeutigkeit,
automatische Zusammenfuehrung, neue Bearbeitungsberechtigung oder Firmenfreigabe.
Keine installierte Beta oder bestehende Firma aktualisiert.

### Hinweise vor neuer Kontaktanlage vom 01.11.2026

Vorheriger Erweiterungsstand; aktueller Pruefstand steht darueber.

**195 Suiten / 2.939 Tests bestanden**, nichts ausgelassen, zwei Worker,
unveraenderte Zeitlimits (419,737 s). Fester Inventarstarter:
`node scripts/run-beta-tests.cjs --maxWorkers=2`.
Log: `output/contact-duplicates-full-unit-2026-11-01.log`.
Zusaetzlich zwei gezielte bestehende Suiten / 71 Faelle gruen. Frontend-
Typen, gezielter Lint, strikter CommonJS-Laborcheck, Scope-/Diff-/Artefakt-
waechter bestanden. Inventar unveraendert: 149 Produktquellen, 112 verschiedene
Testbelege, 195 Pflicht- und 80 getrennte Legacy-Suiten; Importclosure 411,
14 Zuordnungswaechter. Keine neue Produktdatei, Suite, MD-Datei oder Migration.

Neue Kunden-/Lieferantenentwuerfe zeigen nach manuellen Eingaben oder
Signaturuebernahme passende geladene eigene E-Mail-/Namensangaben. Gleiche
vollstaendige Anschrift praezisiert den Namenstreffer; gemeinsame Domain oder
Anschrift allein erzeugt keinen Identitaetsschluss. Rolle, Nummer, Status,
Anschrift und Grund bleiben sichtbar, auch bei gesperrten/archivierten Kontakten.
Kunden-/Lieferantenquellen mit gleicher Nummer haben eindeutige Feldnamen.
Reine Lieferantenrollen erhalten in der Kundenansicht keinen falschen Filterlink.
Bestand filtern ueberschreibt keine Eingaben. Weitere Anlage erst nach bewusster
Pruefung; Eingabe- oder geladene Trefferaenderung hebt die Bestaetigung auf.
Auch direktes Formular-Submit wird abgefangen. Review wird nicht gespeichert
oder als Dialogfreigabe wiederhergestellt. Bearbeitung vorhandener Datensaetze,
Preis/Status, Artikel und Read-only behalten ihren bisherigen Ablauf.

Je **sechs neue echte lokale JWT-/Gateway-/SQL-Gruppen** in Chromium und
frischem separatem Windows-Paket bestanden; Kalkulations-, sechs Onboarding-
und sechs Signaturgruppen vorher enthalten, mit getrennten datierten Nachweisen.
Ein unmittelbar vorher erzeugter eigener Testlieferant wird im Fixture gesperrt.
Die Signatur zeigt diesen Eintrag bei einer Kundenanlage; keine HTTP-/SQL-
Anlage vor der ausdruecklichen Pruefung. Manuelle Aenderung setzt Review zurueck.
Erst danach genau ein bewusst neuer Testkunde, bestehende Datensaetze und
Verknuepfungen unveraendert, alter Lieferant weiterhin gesperrt. Keine automatische
Zusammenfuehrung, Rollenumschreibung oder externe Zustellung. Baselines erzeugen
ihre eigenen geprueften Testdatensaetze. Windows-Sitzung auch nach Prozessneustart
geprueft; native Schliesswarnung bleibt manuell. Acht finale Treffer-/Reviewbilder
bei 1440/390 px gesichtet, sichtbare Feldgrenzen geprueft.

Renderer und Worker passen zum frischen isolierten Paket. Vier normale Release-/
Dist-Artefakte SHA256-unveraendert. Eigene Testdatenbanken und Provider-Testnutzer
0, Labor mit Sicherungsvolume gestoppt, normale Backend-Container erhalten.
Zehn Release-Dokumentationswaechter bestaetigen nur alte Artefaktbeobachtungen,
keine Produktfreigabe. Nachweis: `output/contact-duplicates-final-2026-11-01.json`.

Grenze: UI-Pruefung ueber den geladenen eigenen Datenstand, keine serverweite
E-Mail-Eindeutigkeit oder Sperre konkurrierender anderer Neuanlagen. Gemeinsame
Postfaecher und gleiche Firmennamen koennen berechtigt sein. Eine zusaetzliche
Anlage bleibt eine bewusste Nutzerentscheidung. Aktuelle zentrale Vorpruefung,
Konkurrenzfaelle und Firmenabnahme bleiben eigene Ausbaustufen im
[Stammdatenplan](KALKULATION_ASSISTENT_PLAN.md#kontakthinweise-vor-neuanlage-01112026).
Keine installierte Beta oder bestehende Firma aktualisiert.

### Textsignatur-Vorschau fuer neue Kontakte vom 30.10.2026

Vorheriger Erweiterungsstand; aktueller Pruefstand steht darueber.

**195 Suiten / 2.931 Tests bestanden**, nichts ausgelassen, zwei Worker,
unveraenderte Zeitlimits (592,156 s). Fester Inventarstarter:
`node scripts/run-beta-tests.cjs --maxWorkers=2`.
Log: `output/contact-signature-full-unit-2026-10-30.log`.
Zusaetzlich zwei gezielte Suiten / 63 Faelle gruen, einschliesslich des letzten
Nachlaufs zum Aufheben der Signatur-Prueffreigabe bei Formularaenderung.
Diese Abschlussaenderung ist ausserdem in beiden echten UI-Proben enthalten.
Typenpruefung, gezielter Lint und strikter CommonJS-Laborcheck bestanden.
14 Zuordnungswaechter mit jetzt exakt 149 Produktquellen und 112 unterschiedlichen
Testbelegen; 195 Pflicht- und weiterhin 80 getrennte Legacy-Suiten, Importclosure
411. Eine neue Parserquelle und direkte Suite exakt aufgenommen, Testinventar
und deklarierte Zahlen angepasst; keine neue MD-Datei oder Migration.

Neue Kunden-/Lieferantenanlage: **Neue Kontaktdaten aus einer Signatur
vorbereiten**. Begrenzte lokale Textauswertung mit Fundstellen fuer Firmenname,
E-Mail, Telefon, Webseite und einfache zusammenhaengende Anschrift. Mehrdeutige
Angaben bleiben ungewaehlt; unbekanntes Land braucht eine bewusste Eingabe.
Gepruefte Auswahl ergaenzt ausschliesslich leere Felder. Bereits teilweise
gefuellte Partneranschrift bleibt insgesamt erhalten. Lieferantenanschrift
mehrzeilig; Ansprechpartner nur fuer das entsprechende Lieferantenfeld.
Keine Rueckschluesse auf Firmenidentitaet aus Maildomain und keine Uebernahme
von Bank-/Steuerdaten. Quell-/Auswahl-/Land-/Formularaenderung hebt Review auf.
Schreibschutz, Artikel und vorhandene Partnerbearbeitung bieten diese Anlage
nicht an. Quelltext/Review werden nicht in kommerzielle API-Daten geschrieben.

Je **sechs neue echte lokale JWT-/Gateway-/SQL-Gruppen** in Chromium und
frischem separatem Windows-Paket bestanden; Kalkulations- und sechs Onboarding-
Kontaktgruppen vorher enthalten. Vorschau/Uebernahme schreiben keine Daten.
Danach normale Anlage genau eines Testlieferanten und Testkunden je Variante,
mit bewusst gewaehlter mehrdeutiger E-Mail und erhaltener manueller Telefonnummer.
Alle bestehenden kommerziellen SQL-Datensaetze vorher/nachher unveraendert;
keine externen Anreicherungs-/Postfachanfragen oder Zustellung. Die Baseline
legt jeweils ihren eigenen unversendeten Angebotsentwurf und ihr geprueftes
Test-Firmenprofil an. Windows-Sitzung auch nach Prozessneustart geprueft;
native Schliesswarnung bleibt manuell. Acht finale Abschnittsbilder bei
1440/390 px gesichtet, sichtbare Feldgrenzen geprueft.

Renderer/Worker entsprechen dem frischen isolierten Paket. Vier normale
Release-/Dist-Artefakte SHA256-unveraendert. Testdatenbanken und eigene
Provider-Testnutzer 0; eigenes Labor mit Sicherungsvolume gestoppt, normale
Backend-Container erhalten. Zehn Release-Dokumentationswaechter bestaetigen
nur Artefaktbeobachtungen, keine Produktfreigabe.
Nachweis: `output/contact-signature-final-2026-10-30.json`,
`output/contact-signature-artifact-proof-2026-10-30.json`,
`tmp/contact-signature-2026-10-30/{browser,desktop}/`.

Begrenzter synthetischer Textkorpus, keine allgemeine Signatur-/Adress-
Erkennung, Registerverifikation, physische Zwischenablagen-/Geraeteabnahme,
Datei-/Visitenkartenanalyse oder gehostete Firmenfreigabe. Weitere Formate
und externe Quellen bleiben im [Stammdatenplan](KALKULATION_ASSISTENT_PLAN.md#freiwilliger-einstieg-und-weniger-stammdateneingabe).
Keine Aktualisierung einer installierten Beta oder bestehender Firmendaten.

### Freiwillige Starthilfe und E-Mail-Kontakte vom 30.10.2026

Vorheriger Erweiterungsstand; aktueller Pruefstand steht darueber.

**194 Suiten / 2.919 Tests bestanden**, nichts ausgelassen, zwei Worker,
unveraenderte Zeitlimits (400,188 s). Fester Inventarstarter:
`node scripts/run-beta-tests.cjs --maxWorkers=2`.
Log: `output/onboarding-contacts-full-unit-final-2026-10-30.log`.
Vorheriger gezielter Lauf: zwei bestehende Suiten / 76 Faelle; der finale
Gesamtlauf enthaelt auch eindeutiges Auswahlfeld und lesbare Kontaktstatus.
Frontend-Typen, strikter CommonJS-Laborcheck, gezielter Lint, 14 Zuordnungs-
waechter, Scope-/Diff-/Artefaktpruefungen bestanden. Inventar unveraendert:
148 Produktquellen, 111 unterschiedliche Testbelege, 194 Pflicht- und
80 getrennte Legacy-Suiten, Importclosure 410. Keine neue Produktdatei,
Pflichtsuite, MD-Datei oder Migration.

Die zentrale Firmeneinrichtung fragt im letzten Schritt freiwillig nach dem
naechsten Bereich: spaeter, Kunden, Lieferanten oder Material/Lohn/Transport.
Nur nach bestaetigtem Firmenprofil-Speichern dorthin wechseln; keine Kontakte,
Preise oder Lohngruppen automatisch anlegen. Die Auswahl bleibt Navigation.
E-Mail-Kontakthinweise durchsuchen ausschliesslich den geladenen eigenen
Bestand, bei Partnern auch Ansprechpartner. Name, Anschrift, Nummer und
Status vorlegen; mehrdeutige Treffer nicht entscheiden. Bestand anzeigen
filtert nur die Liste, begonnene Formularwerte bleiben erhalten.

Je **sechs neue echte lokale JWT-/Gateway-/SQL-Gruppen** in Chromium und
frischem separatem Windows-Paket bestanden; bestehende Kalkulations- und
Sitzungsbaseline enthalten. Reale ADMIN-Anmeldung nach abgestimmtem Provider-/
SQL-Rollenwechsel, echte Firmenprofilbestaetigung vor Katalognavigation,
Kunden-/Kontakt-/Lieferantenhinweise und unveraenderte kommerzielle SQL-Daten.
Ein neuer fachlicher PATCH des bewusst geprueften Test-Firmenprofils;
keine Kontakt-/Lieferantenschreiboperation, automatische Verbindung, externe
Anreicherung oder Zustellung. Die vorherige Kalkulationsbaseline erzeugt
jeweils ihren eigenen unversendeten Testentwurf. Windows-Sitzung auch nach
Prozessneustart bestaetigt. Native Schliesswarnung bleibt eine manuelle Abnahme.

Acht neue Abschnittsansichten bei 1440/390 px visuell geprueft; Abschnitts-
und Fenstergrenzen gegen den sichtbaren Seitenbereich kontrolliert. Renderer
und Worker stimmen mit dem frischen isolierten Windows-Paket ueberein.
Vier normale Release-/Dist-Artefakte SHA256-unveraendert. SQL-/Provider-
Testzaehler 0; eigenes Labor mit Sicherungsvolume gestoppt, normale Backend-
Container erhalten. Zehn Release-Dokumentationswaechter erteilen weiterhin
keine Produktfreigabe. Nachweis: `output/onboarding-contacts-final-2026-10-30.json`.

Keine Internet-Firmensuche, neue Kontaktdatenextraktion aus Signaturen oder
Postfachverbindung implementiert. Diese Schritte mit Quellen-/Feldvorschau
und ausdruecklicher Uebernahme stehen im
[Stammdatenplan](KALKULATION_ASSISTENT_PLAN.md#freiwilliger-einstieg-und-weniger-stammdateneingabe).
Installierte Beta und bestehende Firmendaten werden nicht umgestellt.

### Katalog und Lohnsaetze vom 30.10.2026

Vorheriger Erweiterungsstand; aktueller Gesamtlauf steht darueber.

**194 Suiten / 2.912 Tests bestanden**, nichts ausgelassen, zwei Worker,
unveraenderte Jest-Zeitlimits (284,640 s). Direkter fester Inventarstarter:
`node scripts/run-beta-tests.cjs --maxWorkers=2`.
Log: `output/calculation-catalog-full-unit-final-2026-10-30.log`.
Zusaetzlich vier gezielte bestehende Suiten mit 83 Faellen bestanden.
Typenpruefung, strikter CommonJS-Labor-Typecheck, gezielter Lint,
14 Import-/Zuordnungswaechter und Scope-/Diff-/Artefaktpruefungen gruen.
Inventar unveraendert: 148 Produktquellen, 111 unterschiedliche Testbelege,
194 Pflicht- und 80 getrennte Legacy-Suiten, Importclosure 410.
Keine neue Produktdatei, Pflichtsuite, MD-Datei oder Datenbankmigration.

**Angebote -> Kalkulation -> Firmenkatalog oeffnen** ergaenzt auf ausdrueckliche
Auswahl neue Positionen mit kundenlesbarem Text und Verkaufspreis. Interne
Katalogkosten/-notizen werden nicht kopiert. ADMIN/MANAGER-Auswahl und
vorhandene USER-Kostenredaktion bleiben getrennt. Dieser Angebotsweg nimmt
hier nur 19-%-Vorlagen an; er erweitert keine steuerlichen Anwendungsfaelle.
Jede Position kann einen eigenen internen Lohnkostensatz verwenden. Leeres
Feld erbt den gemeinsamen Entwurfssatz; ungueltige Eingaben werden nicht
durch einen Ersatzsatz verdeckt. Alte Zwischenentwuerfe bleiben lesbar.

Je **sechs neue echte lokale JWT-/Gateway-/SQL-Pruefgruppen** in Chromium
und frischem separatem Windows-Paket bestanden; zusaetzlich der bestehende
Kalkulations-/Vergleichs-/Recovery-Ablauf. Keine simulierten Fachantworten.
Festes Beispiel: 200,00 EUR Verkauf, 153,00 EUR geplante Kosten, 47,00 EUR
Differenz. Unterschiedliche Lohnsaetze bleiben nach Renderer-Neuladen erhalten,
spaetere Katalogpreisaenderungen veraendern kopierte Positionen nicht.
Ein neuer unversendeter Angebotsentwurf je Katalogprobe speichert nur
Verkaufswerte, keine privaten Kosten-/Lohnsatzmetadaten. Der vorgeschaltete
bestehende Ablauf legt jeweils seinen eigenen unversendeten Testentwurf an.
Keine externe Zustellung oder Firmendatenmigration. Native Sitzung auch nach
Prozessneustart geprueft. Schliesswarnung im nativen Fenster bleibt manuell;
Recovery hier ueber interne Navigation und Renderer-Neuladen.

Vier finale Positionsansichten bei 1440/390 px und beide schmalen Fensterbilder
gesichtet; Feldgrenzen gegen den tatsaechlich sichtbaren Seitenbereich geprueft.
Renderer und Worker stimmen mit dem isolierten Testpaket ueberein. Vier
normale Release-/Dist-Artefakte SHA256-unveraendert. Eigene SQL-/Provider-
Zaehler 0, Labor mit Sicherungsvolume gestoppt, normale Backend-Container
erhalten. Zehn Release-Dokumentationswaechter bestaetigen nur die bisherigen
Artefaktbeobachtungen und erteilen keine Produktfreigabe.

Nachweise: `output/calculation-catalog-final-2026-10-30.json`,
`output/calculation-catalog-artifact-proof-2026-10-30.json` und
`tmp/calculation-catalog-2026-10-30/{browser,desktop}/`.
Volle Lohngruppen-Stammdaten, Preisgueltigkeit, zentrale Kostenrezepte und
deren dauerhafte Herkunft, zentraler PDF/X83-Ablauf sowie echtes Diktieren
bleiben im [Kalkulationsplan](KALKULATION_ASSISTENT_PLAN.md) offene Ausbaustufen.
Keine Aktualisierung der installierten Beta oder gehostete Firmenabnahme.

### Vorherige AB-XML-Ergaenzung vom 30.10.2026

AB-XML-Ergaenzung vom 30.10.2026: **138 Invoice-Service-Tests** und
**50 gezielte UI-/API-Tests** bestanden. Ein eigener nur lesender Adapter
prueft Rechnungen gegen ihre gespeicherte fakturierte Format-1-AB.
Originalpreise, Steuer-Rundung und Betraege bleiben erhalten; kein generischer
Backfill. Echte KoSIT-Probe: acht akzeptierte und sieben abgewiesene Faelle.
Die App-Quellen sind unveraendert, der letzte volle Frontendlauf bleibt der
Lauf vom 29.10.2026. Eine Backend-Quelle exakt zugeordnet, keine neue
Pflichtsuite, MD-Datei oder Migration. Frontend-Inventarzahlen unveraendert.
[AB-Nachweis und Grenzen](#echte-lokale-ab-xml-entwurfspruefung).
Je 20 echte lokale Pruefgruppen in Chromium und frischem separatem Windows-
Paket bestanden, Windows auch nach Prozessneustart mit gespeicherter Sitzung.
Sechs neue AB-Ansichten gesichtet. Aktuelle generierte XML-Dateien stimmen
byte- und hashgleich mit sieben tatsaechlich validierten Quelldateien ueberein.
Normale Release-/Dist-Artefakte unveraendert, eigene SQL-/Provider-Zaehler 0,
Labor mit Sicherungsvolume gestoppt. Nachweis: `output/invoice-order-xml-final-2026-10-30.json`.

### Vorherige Reverse-Charge-Ergaenzung vom 30.10.2026

Backend-Ergaenzung vom 30.10.2026: Der temporaere XML-Prueflauf unterstuetzt
jetzt ausdruecklich belegtes/bestaetigtes § 13b. **134 Invoice-Service-Tests**
und **50 gezielte UI-/API-Tests** bestanden; die App-Quellen sind unveraendert.
Der letzte volle Frontendlauf bleibt der unten dokumentierte Lauf vom
29.10.2026. Er wird nicht als neuer Gesamtlauf ausgegeben. Keine neue
Produktquelle, Pflichtsuite oder Migration; Inventarzahlen unveraendert.
Echte KoSIT-Probe: fuenf akzeptierte Varianten und sechs korrekt abgewiesene
Mutationen. [Umfang und Grenzen](#echte-lokale-reverse-charge-xml-entwurfspruefung).
Je 16 echte lokale Pruefgruppen in Chromium und frischem separatem Windows-
Paket bestanden, Windows auch nach Prozessneustart mit gespeicherter Sitzung.
Vier neue Reverse-Charge-Erfolgs-/Fehleransichten gesichtet. Normale
Release-/Dist-Artefakte bleiben SHA256-gleich. Eigene SQL-/Provider-Zaehler
sind 0, Testlabor mit Sicherungsvolume gestoppt, normale Backend-Container
erhalten. Nachweis: `output/invoice-reverse-xml-final-2026-10-30.json`.

### Vollstaendiger Frontendlauf vom 29.10.2026

XML-Entwurfsnachlauf 29.10.2026: **194 Suiten / 2.903 Tests bestanden**,
nichts ausgelassen, zwei Worker und unveraenderte Jest-Zeitlimits (383,596 s).
Log: `output/invoice-xml-preview-unit-verified-2026-10-29.log`.
Aufruf: `node scripts/run-beta-tests.cjs --maxWorkers=2`, derselbe feste
Inventarstarter wie npm test; direkte Ausfuehrung wegen der in dieser Shell
nicht uebergebenen npm-Option. Keine Einschraenkung auf einzelne Suiten.
Zusaetzlich 131 Invoice-Service-Tests und 60 gezielte UI-/API-Faelle gruen.
Ein ausdruecklicher temporaerer XML-Prueflauf verwendet den echten KoSIT-
Validator und verwirft relevante Aenderungen waehrend der Pruefung.
Endgueltiger XML-Download und dauerhaft gespeicherte Freigabe bleiben offen.
[XML-Pruefnachweis und Grenzen](#echte-lokale-xml-entwurfspruefung).
Inventar: 148 Produktquellen, 111 unterschiedliche Testbelege, 194 Pflicht-
und 80 getrennte Legacy-Suiten, Importclosure 410. Zwei neue Pflichtsuiten
sind in Testkonfiguration und Inventar ausdruecklich aufgenommen.
Typen-/Laborpruefung, Servicebuild, gezielter Lint und 14 Zuordnungswaechter
bestanden. Keine neue MD-Datei oder Datenbankmigration.
Je 13 echte lokale Pruefgruppen in Browser und frischem separatem Windows-
Paket bestanden, Windows auch nach Prozessneustart. Drei eigenstaendige
KoSIT-Varianten akzeptiert, zwei fehlerhafte Mutationen korrekt abgewiesen.
Vier finale Erfolgs-/Fehleransichten gesichtet. Normale Release-/Dist-
Artefakte unveraendert, eigene SQL-/Provider-Zaehler 0 und Testlabor mit
Sicherungsvolume gestoppt. Nachweis: `output/invoice-xml-preview-final-2026-10-29.json`.

### Vorheriger PDF-Lauf vom 29.10.2026

PDF-Nachlauf 29.10.2026: **192 Suiten / 2.887 Tests bestanden**,
nichts ausgelassen, zwei Worker und unveraenderte Zeitlimits (405,194 s).
Log: `output/invoice-details-pdf-unit-final-2026-10-29.log`.
Zusaetzlich 126 Invoice-Service-Tests und 23 gezielte Editor-/API-Faelle gruen.
Neue PDF-Ausgaben zeigen die intakten gespeicherten Leistungs-, Referenz-,
Zahlungs- und Kontaktdaten. Eine ausdrueckliche Druckversion erhaelt den
bisherigen Aufbau alter Versand-Snapshots. Keine Aenderung der Rechenwerte.

Je 13 echte lokale Pruefgruppen bestehen in Chromium und im separaten
Windows-Paket. 20 eigenstaendige PDF-Varianten mit 39 Seiten sowie zehn
tatsaechlich geladene/gefrorene PDFs mit 14 Seiten wurden inhaltlich,
geometrisch und nach Poppler-Rendering visuell geprueft.
[PDF-Nachweis und Grenzen](#echte-lokale-pdf-grunddatenabnahme).
Quellinventar unveraendert: 146 Produktquellen, 109 unterschiedliche Testbelege,
192 Pflicht- und 80 getrennte Legacy-Suiten, Importclosure 408.

### Vorheriger Kontaktlauf vom 29.10.2026

Kontakt-Nachlauf 29.10.2026: **192 Suiten / 2.887 Tests bestanden**,
nichts ausgelassen, zwei Worker und unveraenderte Zeitlimits (304,890 s).
Log: `output/einvoice-contacts-unit-final-2026-10-29.log`.
Zusaetzlich 124 Invoice-Service-Tests und die 23 gezielten Editor-/API-Faelle
bestanden. Datenformat 1 bleibt lesbar; die vollstaendige optionale Ergaenzung
nutzt Datenformat 2 und verhindert den Verlust gespeicherter Kontaktdaten.
Frontend-/Labor-Typecheck, Service-/Commonbuild, gezielter Lint und
Importclosure 408 gruen. Inventar unveraendert: 146 Produktquellen,
109 unterschiedliche Testbelege, 192 Pflicht- und 80 getrennte Legacy-Suiten.
Keine neue MD-Datei oder zusaetzliche Tabellenmigration.
Je elf lokale Pruefgruppen bestehen in Chromium und dem frischen separaten
Windows-Paket; Windows besteht auch den Prozessneustart.
[Kontaktnachweis und Grenzen](#echte-lokale-e-rechnungs-kontaktabnahme).

### Vorheriger Grunddatenlauf vom 29.10.2026

Grunddaten-Nachlauf 29.10.2026: **192 Suiten / 2.880 Tests bestanden**,
nichts ausgelassen, zwei Worker und unveraenderte Zeitlimits (585,142 s).
Log: `output/einvoice-details-unit-final-2026-10-29.log`.
Zusaetzlich 120 Invoice-Service-Tests bestanden; Frontend-/Labor-Typecheck,
Service-/Common-/Datenbankbuild, gezielter Lint, Scope und Importclosure 408
gruen. Inventar: 146 Produktquellen, 109 unterschiedliche Testbelege und
weiterhin 80 getrennte Legacy-Suiten. Die zwei neuen Pflichtsuiten sind im
Konfigurations- und Starterinventar ausdruecklich enthalten.

Echte lokale Grunddatenabnahme: acht neue Pruefgruppen je Chromium und
frischem separatem Windows-Paket bestanden, einschliesslich gespeicherter
Versionen, Verbindungsabbruechen und Versand-/Schreibsperre.
[Umfang und Grenzen](#echte-lokale-e-rechnungs-grunddatenabnahme).
Die vier normalen Release-/Dist-Artefakte bleiben unveraendert.

### Vorheriger Steuer-/Zahlenlauf vom 29.10.2026

Steuer-/Zahlen-Nachlauf 29.10.2026: **190 Suiten / 2.864 Tests bestanden**,
nichts ausgelassen, zwei Worker und unveraenderte Zeitlimits (355,207 s).
Log: `output/commercial-tax-unit-final-2026-10-29.log`.
Die Formularsperre fuer Standard-0-Prozent ohne Steuerhinweis und ungueltige
Steuersaetze ist enthalten; 83 gezielte Belegkomponentenfaelle bestanden.
Typecheck, gezielter Lint, Labor-Typecheck, Scope und Importclosure 405 gruen.

### Vorheriger Speicherlauf vom 29.10.2026

Speicher-Nachlauf 29.10.2026: **190 Suiten / 2.859 Tests bestanden**,
nichts ausgelassen, zwei Worker und unveraenderte Zeitlimits (301,408 s).
Log: `output/commercial-recovery-unit-final-2026-10-29.log`.
Zusaetzlich zur Belegkette wird der gespeicherte Stand nach unbestaetigter
Anlage, Freigabe und Rechnungsuebernahme ausdruecklich gelesen. Eingaben und
Schreibaktionen bleiben bis zur Klaerung gesperrt. Zwoelf neue gezielte
Regressionsfaelle sind in der Belegkomponentensuite enthalten.

### Vorheriger Beleglauf vom 29.10.2026

29.10.2026: **190 Suiten / 2.847 Tests bestanden**, nichts ausgelassen,
unveraenderte Zeitlimits (472,465 s). Log:
`output/commercial-chain-unit-final-2026-10-29.log`.
Die Navigationskorrektur nach dem Erstellen einer Auftragsbestaetigung ist
enthalten. 100 gezielte Komponentenfaelle bestanden; Typecheck, gezielter
Lint, Importclosure 405 sowie Diff-/Artefaktpruefungen gruen.
Der passende separate Windows-Testbau ist erfolgreich geprueft; der normale
Installer wurde nicht ersetzt. Die echte lokale Belegabnahme steht unten.

### Vorheriger Gesamtlauf vom 28.10.2026

Abmelde-Nachlauf 28.10.2026: Gespeicherte gemeinsame und tabbezogene
Abmeldesperre verhindert eine automatische Wiederanmeldung nach fehlender
Serverbestaetigung. Nur gepruefte ausdrueckliche Anmeldung gibt sie frei;
Revisionen, Speicherereignisse und Fensterfokus verwerfen ueberholte Sitzungen.
Eigene API-Anfragen haben eine Zehn-Sekunden-Grenze inklusive JSON-Lesen.
Provider-Fehlerobjekte werden ausgewertet; neutrale Abmeldeinformation und
dauerhaft sichtbarer Anmeldefehler sind getrennt. 59 gezielte Faelle, sechs
zentrale Chromium-Faelle und zwei regulaere App-Startfaelle bestanden.
Inventar: 143 Quellen, 107 Testbelege, 190 Pflicht- und 80 Legacy-Suiten,
Importclosure 405. Typecheck, Lint und Desktop-Scope gruen.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#abmeldung-bei-verbindungsproblemen-vom-28102026).

Abschliessender Gesamtlauf: **190 Suiten / 2.845 Tests bestanden**, nichts
ausgelassen, zwei Worker und unveraenderte Zeitlimits (406,940 s).
Log: `output/auth-logout-unit-final-2026-10-28.log`.
Sechs zentrale Browserfaelle bestanden (15,5 s), regulaerer App-Start und
Einrichtungsfenster 2/2 (12,5 s). Kein vollstaendiges Release-/Installer-Gate.
Isolierter API-Web-Produktionsbuild unter `tmp/auth-logout-build-2026-10-28`
bestanden (15,43 s); passender Worker enthalten. Vier vorhandene
Release-/Dist-Artefakte SHA256-gleich, kein neuer Installer oder Deployment.

## Echte lokale AB-XML-Entwurfspruefung

30.10.2026: Der separate Backend-Adapter liest genau eine hashgepruefte,
fakturierte Format-1-AB und bindet Firma/Kunde/Projekt/Rechnung/Angebot,
Referenzen, Positionen und Originalbetraege. Metadaten allein reichen nicht.
Die generische V1-Rechenversion bleibt unveraendert; AB-Rechnungen behalten
ihren NULL-Rechensnapshot. Die Ausgabeprojektion kopiert die zeilenweise
AB-Steuer-Rundung und vertraut weder aktuellen Stammdaten noch einem neuen
Angebotsstand. Der Fingerprint bindet auch die AB-Revision und deren Hashes.
[Ausgabevertrag und Primaerregeln](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md).

Der echte KoSIT-Korpus hat 15 Faelle: die elf vorherigen Standard-/Reverse-
Charge-/Fehlerfaelle sowie AB-Standard, AB-§-13b, kleine und grosse Rundung.
Die ersten drei AB-Ausgaben werden akzeptiert. Zwei Zeilen zu je 0,03 EUR
behalten netto 0,06, Steuer 0,02 und brutto 0,08 EUR; kein Wechsel zur
generischen Gruppenrundung. 300 solche Zeilen behalten 9,00 / 3,00 / 12,00
EUR und werden vom gepinnten Validator mit BR-S-09 abgewiesen. Keine
stillschweigende Korrektur. Das ist keine allgemeine steuerliche Freigabe
einer Rundungsmethode. Echte Berichte und unveraenderte Eingaben unter
tmp/invoice-order-xml-2026-10-30/.

Neue explizite Laborbefehle aus backend/: pnpm test:invoice-order-xml,
pnpm test:invoice-order-xml-browser und nach isoliertem Build
pnpm test:invoice-order-xml-desktop. Alte Laborvarianten/Nachweise werden
nicht ersetzt. Aktuelle Kettenproben liegen unter
tmp/invoice-einvoice-order-xml-2026-10-30/{browser,desktop}/.

Die echten Proben in Chromium und frischem separatem Windows-Paket bestehen
je 20 Gruppen. Sie erzeugen die drei passenden Belegketten von Angebot
ueber AB-Freigabe zur Rechnung, speichert ausdrueckliche Grunddaten und
startet die sichtbare externe XML-Pruefung. Vorher/nachher bleiben Rechnung,
Rechensnapshot und eingefrorene AB identisch. Nachlass-/Zuschlagskontexte
bleiben mit erkennbarem Grund gesperrt. Der bestehende Rollen-, Firmen-,
Quellaenderungs- und Queue-Schutz wird in derselben Probe erneut ausgefuehrt.
Die native Wiederholung verwendet dieselben Pruefungen und dasselbe Paket
und besteht auch Prozessneustart/Sitzungsrestore. Sechs neue finale AB-
Ansichten sind gesichtet. Ein voriger nativer Lauf scheiterte an einer
Bildaufnahme mit 15-Sekunden-Limit; nicht als gruen gezaehlt. Unveraenderte
Wiederholung bestanden, keine Assertions oder Zeitlimits gelockert.

Keine neue Schreibaktion, Migration, Bestandsumrechnung oder Produktivdaten.
Temporaere Diagnose ohne dauerhaften Freigabestatus/Archivierung/XML-Download.
Andere Nullsteuerkategorien und Konditions-/Teilabrechnungskontexte bleiben
offen. Das regulaere installierte Programm wird nicht ersetzt.

## Echte lokale Reverse-Charge-XML-Entwurfspruefung

30.10.2026: Der bestehende Ausgabeweg codiert jetzt ausdrueckliches
REVERSE_CHARGE_13B als AE mit VATEX-EU-AE, gespeichertem Steuerhinweis und
eingefrorener deutscher Kunden-USt-ID. Gespeicherter Nachweis, Bestaetiger,
gueltiger Zeitpunkt und ausschliesslich 0-Steuersaetze werden verlangt.
Die intakte generische V1-Rechenversion bleibt massgeblich. Andere
0-Prozent-Faelle werden weder aus Freitext noch aus aktuellen Stammdaten
abgeleitet. Andere legale Identifikationsalternativen sind in diesem engen
deutschen Ausgabeweg noch nicht modelliert; keine steuerliche Fallfreigabe.
[Feldvertrag und Primaerregeln](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md).

Die eigenstaendige echte KoSIT-Probe umfasst elf Faelle: bisherige drei
positive Standardvarianten, zwei bestaetigte §-13b-Varianten mit einer bzw.
zwei Positionen/Barzahlung/Ueberweisung sowie sechs fehlerhafte Mutationen.
Neben fehlender Kaeuferreferenz und falschem Zahlbetrag werden bei § 13b
fehlende Kundenkennung (BR-AE-02), fehlender Grund (BR-AE-10), falsche
Positionskategorie (BR-S-05) und Steuerbetrag ungleich 0 (BR-AE-09) abgewiesen.
Die erwarteten Regelcodes werden aus den echten Berichten geprueft.
Nachweise: tmp/invoice-xml-preview-2026-10-30/ und
output/invoice-reverse-xml-validator-2026-10-30.log.

Die realen lokalen Proben in Chromium und dem frisch gebauten separaten
Windows-Paket bestehen je 16 Gruppen. Die drei neuen Reverse-Charge-Gruppen
pruefen auch unvollstaendige Anlage ohne Nachweis
oder Bestaetigung, eingefrorene Kundenkennungen trotz spaeterer Stammdaten-
aenderung und unveraenderte Rechnungsbetraege. Die bestehende SQL-Sperre
weist eine nachtraegliche Nachweisaenderung ab; sie wird nicht abgeschaltet.
Eine erlaubte neue Grunddatenrevision nach beobachtetem Validatorstart
verwirft das laufende Ergebnis mit 409. Zusaetzliche Unitproben binden den
Nachweis/Bestaetiger/Zeitpunkt auch bei identischem XML an den Fingerprint.
Windows besteht den Prozessneustart mit gespeicherter Anmeldung. Die vier
neuen Erfolgs-/Fehlerbilder sind visuell gesichtet. Je ein synthetischer
Queue-Auftrag prueft den vorhandenen Versand-/Grunddatenschutz; kein Mail-
Worker oder externer Versand.

Geaendert sind nur Backend-Generator, bestehende Tests/Proben und zugehoerige
Dokumentation/Zuordnung. Keine App-/API-Schemaaenderung, neue Migration,
Nachberechnung von Alt-/AB-Belegen, finale XML-Datei oder gespeicherte
Freigabe. Vorherige Nachweise vom 29.10.2026 bleiben unveraendert erhalten.
Aktuelle Proben: tmp/invoice-einvoice-xml-preview-2026-10-30/{browser,desktop}/.

## Echte lokale XML-Entwurfspruefung

29.10.2026: Ein ausdruecklicher serverseitiger Prueflauf baut eine temporaere
UBL-Datei aus einer intakten gespeicherten generischen V1-Rechnung und
Grunddatenformat 2. Er kopiert die geprueften Rechenwerte; kein alternativer
Browser-Rechenweg. Unterstuetzt sind unbenutzte EUR-Entwuerfe mit deutschen
Anschriften, gespeicherter deutscher Aussteller-USt-ID und positiven
Standardsteuersaetzen. Die USt-ID ist eine Implementierungsgrenze dieses
ersten Vertrags, keine allgemeine Aussage ueber alle zulaessigen Rechnungen.
Alt-/AB-Rechenversionen, § 13b, Nullsteuer und Nachlass-/Zuschlagskontexte
bleiben gesperrt. [Vertrag](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#externer-xml-prueflauf-fuer-entwuerfe).

Die eigenstaendige echte KoSIT-Probe akzeptiert drei synthetische Varianten:
Standardsteuer, gemischte positive Saetze und Barzahlung/Leistungsdatum.
Zwei gezielt beschaedigte Ausgaben werden abgewiesen: Kaeuferreferenz fehlt
und Zahlbetrag um einen Cent falsch. Regelcodes/Klartext stammen aus dem
echten Bericht, XML-/Berichthashes sind geprueft. Keine Datenbank verwendet.
Nachweise: tmp/invoice-xml-preview-2026-10-29/result.json und Berichte dort.

Je 13 echte lokale Pruefgruppen bestehen in Chromium und im frischen separaten
Windows-Paket mit unveraenderten Rechnungswerten,
Rollen-/Firmentrennung, abgewiesenem fremden XML und veraltetem Fingerprint.
Eine Aenderung wird erst nach beobachtetem Start des echten Validators
gespeichert: Der Server verwirft den Prueflauf anschliessend mit 409.
Die UI entfernt alte Erfolge und verlangt erneutes Laden; Schliessen und
Firmen-/Rollenwechsel behalten keine Ergebnisse. Berichte werden als
Klartext angezeigt, kein HTML ausgefuehrt. Windows besteht auch den echten
Prozessneustart mit gespeicherter Sitzung. Je ein synthetischer Queue-Auftrag
prueft die vorhandene Versand-/Grunddatensperre; kein Mail-Worker oder
externer Versand. Alle vier finalen Erfolgs-/Fehlerbilder wurden gesichtet.

Befehle aus backend/: pnpm test:invoice-xml-preview sowie mit eigenem
Auth-Labor pnpm test:invoice-xml-preview-browser und nach isoliertem Build
pnpm test:invoice-xml-preview-desktop. Reale Proben nutzen nur eigene
migrierte Testdatenbanken und synthetische Provider-Konten. Nachweise unter
tmp/invoice-einvoice-xml-preview-2026-10-29/{browser,desktop}/ und
output/invoice-xml-preview-*.json/log. Die urspruenglichen PDF-Nachweise
bleiben getrennt erhalten.

Der Prueflauf schreibt weder Beleg noch Grunddatenrevision, Zahlung oder
Versand. Endgueltiger XML-Export bleibt gesperrt, Ergebnis nicht gespeichert;
eine dauerhafte Freigabe mit Archivierung und Norm-/Steuerfallabnahme bleibt
offen. Keine neue Migration, Produktivdatenbank, gehostete Abnahme oder
Aktualisierung des normalen Installers. Ein akzeptierter Entwurf belegt
keine Zustellung oder steuerliche Richtigkeit.

## Echte lokale PDF-Grunddatenabnahme

29.10.2026: Neue Downloads lesen die letzte intakte Grunddatenrevision mit
dem gespeicherten Aussteller. Neue Queue-Snapshots halten die Druckversion
fest; alte Snapshots ohne Marker behalten ihr bisheriges Ausgabeformat.
Je 13 lokale Fallgruppen pruefen Web und separates Windows-Paket mit echtem
Supabase/JWT/Gateway/PostgreSQL, einschliesslich vier tatsaechlicher
Oberflaechen-Downloads pro Variante (Hoch/Quer, mit/ohne Briefpapier).
Ein weiterer PDF-Beleg je Variante entsteht aus dem lokalen eingefrorenen
Queue-Snapshot; spaeter geaenderte Firmenkontakte werden nicht eingesetzt.
Rollen-/Firmengrenzen, gespeicherte Datenhashes und unveraenderte finanzielle
Kernbelege bleiben geprueft. Kein Mail-Worker und keine externe Zustellung.
Windows besteht auch den nativen Neustart mit eigener Sitzung.

Der eigenstaendige synthetische Korpus umfasst 20 Varianten / 39 Seiten:
Datenformat 1 mit Barzahlung, Datenformat 2 mit Kontakt/SEPA-Ueberweisung,
alte Audit-Snapshots ohne Druckmarker, Altbelege ohne Grunddaten sowie
200-Zeichen-Referenzen, 254-Zeichen-E-Mails und lange Mehrseitenbelege mit
zulaessigen individuellen Papierabstaenden. Alle Kombinationen aus
Hoch/Quer und digitalem/vorbedrucktem Papier. Legacy-Audit/ohne-Daten liefern
dieselben Texte und Wortpositionen. Unbekannte Druckversion, fehlende oder
widerspruechliche Grunddaten und nicht passende Aussteller-IBAN sperren die
Ausgabe. Unabhaengige Dezimalpruefung bestaetigt die Korpussummen.

Saemtliche 53 Seiten aus Korpus und zehn echten Labor-PDFs sind auf
Seitenraender/Wortueberlagerung geprueft und mit Poppler gerendert/gesichtet.
Der kompakte normale Hochformat-Musterbeleg bleibt auf einer Seite; Quer-
und Langbelege paginieren mit wiederholtem Tabellenkopf/Firmenfuss.
Die zwei finalen Muster sind reine Layoutbeispiele, keine Normfreigabe.
Keine neue MD-Datei, Tabellenmigration, bestehende Firma oder normaler
Installer aktualisiert. Dieser damalige PDF-Nachlauf gab weder XML-Export
noch externe Validierung frei. Der spaetere temporaere XML-Prueflauf ist
oben getrennt dokumentiert; ein endgueltiger Export bleibt gesperrt.

Nachweise: `output/invoice-details-pdf-real-browser-2026-10-29.log`,
`output/invoice-details-pdf-real-desktop-2026-10-29.log`, die Ergebnisse unter
`tmp/invoice-einvoice-pdf-2026-10-29/`,
`output/invoice-details-pdf-visual-2026-10-29.json`,
`output/invoice-details-pdf-real-visual-2026-10-29.json` und
`output/invoice-details-pdf-artifact-proof-2026-10-29.json`.
[Druckvertrag](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#pdf-ausgabe-der-gespeicherten-grunddaten).

## Echte lokale E-Rechnungs-Kontaktabnahme

29.10.2026: Der opt-in Kontakt-Nachlauf erweitert die bestehende Abnahme auf
je elf Pruefgruppen mit echter lokaler Supabase-/JWT-/Gateway-/SQL-Anbindung
in Chromium und dem frisch gebauten separaten Windows-Paket. Datenformat 1
bleibt unveraendert; die sichtbare Ergaenzung erzeugt ausdruecklich einen
vollstaendigen EM-Adress-/Kontaktstand in Datenformat 2. Fehlende oder
nicht unterstuetzte Angaben werden vor dem Speichern abgewiesen.

Nach echtem SQL-Commit verworfene Erfolgsantwort, gescheiterte GET-Abfrage,
erhaltene gesperrte Kontaktfelder und bewusster Abgleich sind geprueft.
Eine alte V1-Wiederholung liest den aktuellen V2-Stand ohne neue Revision;
ein neuer Versuch, V2 auf V1 zurueckzusetzen, scheitert. Die Vorpruefung
erkennt Adressen und Kontaktstelle nur aus intakten gespeicherten V2-Daten.
Die synthetische Queue friert die gesamte passende Revision ein. Preise,
Rechnungspositionen, Summen und Zahlungsstand bleiben unveraendert.

Die 390px-Browseransicht ist auf Dialogbreite/inneren Ueberlauf und visuell
geprueft. Kompakte Kontrollkaestchen besitzen weiter eine ausreichend grosse
klickbare Beschriftung; Fussaktionen brechen um. Windows besteht den
Prozessneustart mit eigener Sitzung. Renderer/Worker stimmen mit dem
separaten Testpaket ueberein, vier normale Release-/Dist-Artefakte hashgleich.
Nur eigene Testdatenbanken/Konten verwendet und entfernt (beide Zaehler 0).

Grenzen: nur ausdrueckliche E-Mail-Kennungen, keine Erreichbarkeitspruefung
oder Peppol-Registrierung, keine zusaetzliche Datenbankmigration oder
automatische Ergaenzung alter Daten. Zum damaligen Stand dieser Kontaktprobe
erschienen die Angaben noch nicht im PDF/XML; externe Validierung war
NOT_RUN. Spaetere PDF-/XML-Nachlaeufe sind oben getrennt dokumentiert.
Pro Variante nur ein lokaler
synthetischer Queue-Auftrag, kein Mail-Worker oder externer Versand.
Kein bestehender Firmenbestand und kein normaler Installer aktualisiert.

Nachweise: `output/einvoice-contacts-real-browser-final-2026-10-29.log`,
`output/einvoice-contacts-real-desktop-2026-10-29.log`, beide `result.json`
unter `tmp/invoice-einvoice-contacts-2026-10-29/` und
`output/einvoice-contacts-artifact-proof-2026-10-29.json`.
[Bedien- und Datenvertrag](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#ergaenzung-elektronische-adressen-und-kontaktstelle).

## Echte lokale E-Rechnungs-Grunddatenabnahme

29.10.2026: Je acht neue Pruefgruppen bestehen mit echtem lokalem
Supabase-/JWT-/Gateway-/SQL-Weg in Chromium und im frisch gebauten separaten
Windows-Paket. Ausdrueckliche Leistungsangaben, Kaeuferreferenz und Zahlungsart
werden versioniert gespeichert; IBAN und Historie bleiben an den gespeicherten
Beleg gebunden. Parallele Wiederholungen, veraltete Versionen, direkte
SQL-Aenderungs-/Loeschversuche und Firmen-/Rollengrenzen sind geprueft.

Der sichtbare Editor erhaelt Eingaben nach echtem SQL-Commit mit danach
unterbrochener Antwort. Auch eine anschliessend gescheiterte Abfrage entsperrt
nichts. Erst ausdruecklicher lesender Abgleich uebernimmt den Serverstand,
ohne zweiten POST; erneutes Oeffnen und Neuladen zeigen dieselbe Version.
Schliesswarnung und Sperre nach Versandauftrag bestehen. Ein gleichzeitiger
lokaler Queue-Auftrag friert exakt die dazugehoerige Grunddatenversion ein.
Rechnungspositionen, Betraege und Zahlungsstand bleiben unveraendert.

Pro Variante wurde nur ein synthetischer Versandauftrag gespeichert:
kein Mail-Worker und keine externe Zustellung. Windows besteht auch den
Prozessneustart mit eigener Sitzung. Kein Backfill, keine neue PDF-Ausgabe
dieser Felder, keine zentrale XML-/Normfreigabe. Die Migration lief nur in
eigenen frisch angelegten Testdatenbanken, nie in einer bestehenden Firma.
Die vier normalen Release-/Dist-Artefakte sind SHA256-gleich; das neue
Testpaket stimmt mit Renderer und Worker ueberein. Eigene Testdatenbanken
und Providerkonten entfernt (beide Zaehler 0).

[Details, Befehle, Fehlversuche und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#versionierte-e-rechnungs-grunddaten-vom-29102026).
Nachweise: `output/einvoice-details-real-browser-2026-10-29.log`,
`output/einvoice-details-real-desktop-2026-10-29.log`, beide `result.json`
unter `tmp/invoice-einvoice-details-2026-10-29/` und
`output/einvoice-details-artifact-proof-2026-10-29.json`.

## Lokale Sitzungsabnahme mit echtem Provider

28.10.2026: Zusaetzlich bestehen neun gezielte Faelle im echten lokalen
Supabase-/JWT-/Gateway-Labor je in Chromium und im frisch gebauten separaten
Windows-Paket. Zwei Firmen, parallele Fenster, falsches Passwort,
unterbrochene Abmeldung, Neuladen, nativer Prozessneustart und bewusste
Neuanmeldung sind belegt. Der Server akzeptiert nach dem unterbrochenen
Logout noch die alte Sitzung; die lokale Sperre verhindert deren automatische
Uebernahme. Keine Geschaeftsmutation oder Rendererabsturz im geprueften Ablauf.
[Details, Befehle, Fehlversuche und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#echte-lokale-sitzungsabnahme-in-web-und-windows-vom-28102026).
Kein neuer Frontend-Gesamtlauf, normales Installerartefakt unveraendert;
gehostete Provider-/Cookie-API-/physische Mehrgeraeteabnahme bleibt offen.

## Echte lokale Belegabnahme in Web und Windows

29.10.2026: Je acht gezielte Belegpruefgruppen bestehen in Chromium und im
frisch gebauten separaten Electron-Paket mit echter lokaler Anmeldung,
JWT-/Gateway-/SQL-Wegen und sichtbaren Uebernahmeschaltflaechen. Angebot und
Projekt werden zentral angelegt; AB-Entwurf, Freigabe und Vollabrechnung
bleiben getrennte Schritte. Wiederholungen/Parallelversuche erzeugen pro
Projekt genau eine Rechnung. Gespeicherte Preise, Rabatt, Kundennummern,
Ansprechpartner und Anschriften bleiben nachvollziehbar; spaetere
Stammdatenwechsel veraendern den freigegebenen Stand nicht.

Der unabhaengig nachgerechnete Referenzfall ergibt 701,05 EUR netto,
133,20 EUR Steuer und 834,25 EUR brutto. USER-/Fremdfirmenzugriffe,
manipulierte Header und die aeltere Rechnungsumgehung werden abgewiesen.
16 authentifiziert geladene PDFs sind inhaltlich geprueft; die acht aus
den sichtbaren Uebernahmen entstandenen PDFs wurden auf allen zwoelf Seiten
in Hoch-/Querformat gerendert und visuell geprueft. Kein E-Mail-Versand.
Windows besteht anschliessend auch den Prozessneustart mit eigener Sitzung.

[Details, Befehle, Fehlversuche und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#echte-lokale-belegkette-vom-29102026).
Es handelt sich um einen lokalen EUR-/19-Prozent-/Vollabrechnungsfall mit
synthetischen Firmen; kein Nachweis fuer zentrale XML-Ausgabe, Normfreigabe,
gehosteten Betrieb, physische Mehrgeraete, Teilabrechnung oder Installerupdates.

## Speicherabnahme bei unterbrochener Verbindung

29.10.2026: Je 13 Pruefgruppen bestehen in Chromium und im frisch gebauten
separaten Electron-Paket. Zusaetzlich zur Belegkette werden die Verbindungen
vor einer AB-Anlage sowie nach erfolgreichem SQL-Speichern von AB, Freigabe
und Rechnung unterbrochen. Keine Geschaeftsantwort wird erfunden. Der
ausdrueckliche lesende Abgleich findet denselben zentralen Beleg; es erfolgt
kein automatischer erneuter Schreibversuch. Ein fehlgeschlagener Abgleich
haelt Eingaben und Uebernahme gesperrt. Windows besteht danach auch den
Prozessneustart mit eigener Anmeldung.

Zwoelf neue Komponentenfaelle sind im obigen Gesamtlauf enthalten. Sie pruefen
unter anderem unveraenderten Versuchsschluessel, erneute bewusste Pruefung,
fehlende Belege, Abfragefehler, Schliessen/erneutes Oeffnen und veraltete
Antworten nach Firmenwechsel. Typecheck, Lint und Labor-Typecheck bestanden.
Nachweise: `output/commercial-recovery-real-browser-final-2026-10-29.log`,
`output/commercial-recovery-real-desktop-final-2026-10-29.log` und
`output/commercial-recovery-artifact-proof-2026-10-29.json`.
[Details und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#unbestaetigte-speichervorgaenge-vom-29102026).
Dies ist eine gezielte lokale Transportunterbrechung, keine Abnahme aller
Betriebsnetze, entfernter Datenbanken, Offline-Warteschlangen oder Mehrgeraete.
Der normale Installer bleibt unveraendert.

## Technische Rechnungs-Sonderfallabnahme

29.10.2026: Sieben API-Zahlenfaelle und zwei vollstaendige UI-Uebernahmen
bestehen jeweils mit echtem lokalem JWT-/Gateway-/SQL-Weg in Chromium und
im frisch gebauten separaten Windows-Paket. Geprueft: § 13b mit erforderlicher
Nachweisangabe/Bestaetigung, Standard-0-Prozent mit Hinweis, feste Nachlaesse,
prozentuale Zuschlaege, kombinierte Positions-/Belegkonditionen und halbe
Centbetraege. Die Referenz wird unabhaengig mit Python Decimal nachgerechnet.
Fehlende Angaben und Steuerkontextwechsel werden serverseitig abgewiesen;
parallele Rechnungsanfragen ergeben denselben Entwurf. Der native Neustart
mit eigener Anmeldung besteht ebenfalls. Die bisherige Belegkette bleibt aktiv.

16 authentifizierte Sonderfall-PDFs inhaltlich geprueft; die acht Browser-
PDFs auf allen zwoelf Seiten visuell geprueft. Keine PDF-Renderer geaendert,
keine steuerliche Anwendbarkeit automatisch entschieden, kein E-Mail-Versand.
Der zentrale E-Rechnungsexport bleibt `false` / `NOT_RUN`; ein Standard-
Nullsteuerhinweis begruendet noch keine maschinenlesbare Steuerkategorie.
[Referenzfaelle, Fehlversuche und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#technische-steuer--und-zahlenfaelle-vom-29102026).
Logs: `output/commercial-tax-real-browser-final-2026-10-29.log`,
`output/commercial-tax-real-desktop-2026-10-29.log`,
`output/commercial-tax-artifact-proof-2026-10-29.json`.
Keine bestehende Firma migriert und kein normaler Installer ersetzt.

## Einordnung und weitere Abnahme

Das obige Ergebnis ist der letzte dokumentierte vollstaendige Quellcode-Testlauf.
Eine spaetere Dokumentationsbereinigung erzeugt keine neue App-, Geraete- oder
Installerabnahme. Aktuelle Testauswahl und ausfuehrbare Befehle stehen im
[Produktumfang](BETA_PRODUCT_SCOPE.md#geltender-umfang) und in [package.json](../package.json).
Die [naechsten Abnahmeschritte](MARKTREIFE_MASTERPLAN.md#naechste-abnahmeschritte)
werden an einer Stelle gepflegt.

## Fruehere Pruefstaende

Die frueheren Pruefberichte bleiben unveraendert erhalten. Unterschiedliche
Zahlen sind Ergebnisse ihrer jeweiligen Revisionen, kein heutiger Parallelstand.

<details>
<summary>Fruehere Testlaeufe und Pruefweg-Entstehung anzeigen</summary>

Vorheriger Ansichten-/Fenster-Nachlauf 28.10.2026: Der bisher globale Query-Client und
Fenstermanager liegen nun innerhalb einer eigenen Anmeldung. Firma,
Mitarbeiter, bekannte Rolle/Berechtigungen, Kontostatus und neue Anmeldung
trennen Cache und Fensterzustand. Gueltiger Token-Refresh erhaelt die
Bearbeitung; eigene Entwuerfe bleiben bewusst wiederherstellbar.
Zentrale Schreibversuche werden standardmaessig nicht bis zur naechsten
Verbindung vorgemerkt. 55 gezielte Faelle und drei Chromium-Faelle bestanden;
echter AuthProvider/API-Client mit synthetischem HTTP, Worker separat.
Inventar: 142 Quellen, 106 Testbelege, 189 Pflicht- und 80 Legacy-Suiten,
Importclosure 404. Typecheck, gezieltes ESLint und Desktop-Scope gruen.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#ansichten-und-fenster-je-anmeldung-vom-28102026).

Abschliessender Gesamtlauf nach der Navigationskorrektur:
**189 Suiten / 2.819 Tests bestanden**, nichts ausgelassen, zwei Worker,
unveraenderte Zeitlimits (276,988 s).
Log: `output/workspace-isolation-unit-verified-2026-10-28.log`.
Regulaeres Lint, Inventar, Importclosure 404, Diffpruefung und
Artefakthygiene bestanden. Keine pauschale Release-/Installerfreigabe.

Zwei echte App-Startfaelle gruen (9,8 s): eingerichtete Firma anmelden und
Ersteinrichtungsfenster per Tastatur bedienen. Der erste Versuch stoppte am
korrekten Setup-Dialog; der zweite zeigte einen echten Routerwechsel beim
Anmelden. Der HashRouter liegt nun ausserhalb des getrennten Workspace.
Die beiden Fehlversuche sind dokumentiert und keine Freigabenachweise.
Finaler isolierter API-Web-Build unter
`tmp/workspace-isolation-final-build-2026-10-28` gruen (14,21 s), passender
Worker enthalten; vier bestehende Release-/Dist-Artefakte hashgleich.

Vorheriger Cache-/Sitzungs-Nachlauf 28.10.2026: Serverdaten werden mit `no-store`
angefordert und nach einem Konto-/Sitzungswechsel verworfen. Die lokale
Abmeldung wirkt sofort; verzoegerte Sitzungs- und Tokenantworten duerfen
keinen alten Benutzer wieder einsetzen. Der Worker v3 speichert nur
oeffentliche Programmdateien, entfernt alte eigene API-/Token-Caches und
uebertraegt keine unbekannten Offline-Auftraege. Eigene Entwuerfe, Backups
und fremde Programm-Caches bleiben erhalten. 62 gezielte Faelle und sechs
echte Chromium-Worker-Faelle bestanden, inklusive Reproduktion des alten
Fehlers und anschliessendem Worker-Update. Reproduzierbar mit
`npm run test:e2e:session-cache`; im Release-Gate ergaenzt.
Inventar: 141 Quellen, 105 Testbelege, 188 Pflicht- und 80 Legacy-Suiten,
Importclosure 403. Frontend und aktivierter Worker muessen zusammenpassen;
der vorhandene Installer enthaelt diese Aenderung noch nicht. Reale
Provider-/Geraeteabnahme und kontobezogene Offline-Uebernahme bleiben offen.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#servercache-und-sitzungsgrenzen-vom-28102026).

Abschliessender Gesamtlauf: **188 Suiten / 2.803 Tests bestanden**, nichts
ausgelassen, 559,734 s mit zwei Workern und unveraenderten Zeitlimits.
Log: `output/session-cache-unit-final-2026-10-28.log`. Typecheck, regulaeres
und gezieltes ESLint, Desktop-Scope, Importclosure 403 sowie Inventar- und
Artefakthygienepruefungen bestanden. Das gesamte Release-Gate und die
installierte Desktop-Version wurden in diesem Nachlauf nicht abgenommen.

Isolierter API-Web-Produktionsbuild unter
`tmp/session-cache-build-2026-10-28` erfolgreich (24,95 s); ausgelieferter
Worker ist SHA256-gleich mit `public/sw.js`. Vier vorhandene Release-/
Dist-Artefakte hashgleich; kein neuer Installer und kein Deployment.

Vorheriger Stammdaten-Nachlauf 28.10.2026: eigener zentraler Dialog fuer Firma,
Anschrift und Logo nach der Ersteinrichtung. Nur beruehrte Felder werden
geschrieben und beim SQL-Update mit ihrem Ausgangswert verglichen. 50 direkte
Pruefungen, 14 Backendfaelle und die echte PostgreSQL-Probe mit zwoelf
Pruefgruppen bestanden. Browser 11/11, Logo-Sichtnachlauf 2/2; vier Dialogbilder
kontrolliert. Aktuelles Inventar: 140 Quellen, 103 Testbelege, 186 Pflicht-
und 80 Legacy-Suiten, Importclosure 403. Ein erster stark paralleler
Gesamtlauf wurde nach Arbeitszettel-Timeouts abgebrochen; der kontrollierte
Gesamtlauf verwendet unveraenderte Tests und Zeitlimits mit zwei Workern.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#firmenstammdaten-und-logo-nach-der-einrichtung-vom-28102026).

Abschliessend **186 Suiten / 2.768 Tests bestanden**, keine ausgelassen;
230,650 s mit `npm test -- --maxWorkers=2`. Unveraenderte Testzeitlimits.
Typecheck, gezieltes ESLint, Desktop-Scope, Importclosure 403 und die
Frontend-/Backend-Diffpruefungen gruen. Common und Invoice-Service bauen.
Web-Produktionsbuild erfolgreich ausschliesslich unter
`tmp/company-profile-build-2026-10-28` (rund 1 min 55 s).
Die vier vorhandenen Release-/Dist-Artefakte sind per SHA256 unveraendert.

Vorheriger CI-Nachlauf 28.10.2026: Die Firmenkarte laedt den aktuellen Firmenauftritt,
sendet ausschliesslich die drei Farben und uebernimmt die Darstellung erst
nach bestaetigtem Speichern. Unbekannte Antworten verlangen bewusstes
Neuladen; Firmenwechsel und Teamrollen sind abgesichert. 48 gezielte
Profil-/Einrichtungs-/CI-Faelle und 12 gemeinsame Chromium-Faelle bestanden,
einschliesslich sechs neuer CI-Faelle. Zwei neue Ansichten kontrolliert;
die beiden Briefpapierbilder sind zu den vorherigen Bildern hashgleich.
Inventar: 138 Quellen, 100 Testbelege, 183 Pflicht- und 80 Legacy-Suiten.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#firmenauftritt-nach-der-einrichtung-vom-28102026).

Finaler Gesamtlauf: **183 Suiten / 2.743 Tests**, alle bestanden und nichts
ausgelassen (344,694 s). Gemeinsamer Browserlauf **12/12** (69,544 s).
Typecheck, gezieltes ESLint, regulaeres Lint, Desktop-Scope, Importclosure
401 und die Inventar-/Zuordnungspruefungen gruen. Isolierter Produktionsbuild
unter `tmp/company-branding-build-2026-10-28` bestanden (19,36 s).
Die vier vorhandenen Release-/Dist-Artefakte sind per SHA256 unveraendert.

Vorheriger Nachlauf 28.10.2026: atomare Firmenbriefpapier-Uebernahme fuer alle
vier Belegarten, Versionsschutz gegen konkurrierende Einzel-/Gesamtaenderungen
und bewusstes Neuladen nach unbestaetigtem Ergebnis. Eigene Belegtexte bleiben
erhalten. Sechs neue Chromium-HTTP-Fixtures sind gruen; zwei Ansichten bei
900/320 px kontrolliert. Echte PostgreSQL-Rollback-/Parallelitaetsprobe und
18 Service-/Vorlagenfaelle bestanden. Zuordnung: 138 Quellen, 99 Testbelege,
182 Pflicht- und 80 Legacy-Suiten. Die folgenden Zahlen vom 27.10. beschreiben
den vorherigen Stand. [Aktueller Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#atomare-firmenbriefpapier-uebernahme-vom-28102026).

Finaler Gesamtlauf nach den letzten UI-/Kundenauswahlkorrekturen:
**182 / 2.725 bestanden, keine ausgelassen** (261,635 s). Browser **6/6**
(32,582 s), keine Wiederholung oder unerwarteten Faelle im finalen Lauf.
Typecheck, gezieltes ESLint, regulaeres Lint, Desktop-Scope und Importclosure
401 gruen. Produktionsbuild separat unter
`tmp/company-stationery-final-build-2026-10-28` erfolgreich (19,54 s).
Vorhandener Installer, Update-Manifest, dist/index.html und app.asar sind
per SHA256 unveraendert. Kein neuer Installer und keine Firmeninstallation.

Vorherige Briefpapierintegration 27.10.2026: Eigene PDF-/PNG-/JPG-Vorlagen,
Papierwahl und Firmen-/Belegwechsel sind direkt geprueft. Alte Import-
und Speicherantworten koennen nach A-B-A oder Schliessen keine andere
Vorlage mehr veraendern. Speichern wartet in der Vorlagenverwaltung auf
den Import; ungespeicherte Belegtexte bleiben beim Verteilen von
Briefpapier und Abstaenden erhalten. Drei Quellen und drei Testsuiten
wurden exakt zugeordnet: 138 gruppierte Quellen, 98 Testbelege,
181 Pflicht- und 80 separate Legacy-Suiten. Importclosure 401 gruen;
die bisherigen drei Briefpapier-Zuordnungsluecken sind geschlossen.
Normaler Gesamtlauf 181 / 2.702 gruen (333,942 s), abschliessend alle
71 gezielten Faelle (3,825 s), 15 Backendfaelle und 256 gemeinsame
Chromium-Faelle (301,412 s) gruen. Isolierter Produktionsbuild samt
realem PDF-Worker-Import geprueft, zwoelf finale neue Bilder kontrolliert.
Die kleine abschliessende Textschutz-Korrektur ist gezielt, nicht durch
einen weiteren kompletten Jest-Lauf abgesichert. Echte zentrale Firmen-/
JWT-/Mehrgeraete-/Druckabnahme und Installerfreigabe bleiben offen.
[Umfang und Pruefgrenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#briefpapierintegration-und-sichere-dateiuebernahme-vom-27102026).

Vorheriger Firmen-Onboarding-Nachlauf 27.10.2026: eigene Firmendaten, Logo/CI und
Belegvorgaben in vier Schritten mit Abschlusspruefung. Der ausgewaehlte
kostenfreie Weg oeffnet das offizielle Registerportal; die Angaben werden
bewusst selbst eingetragen. Kein automatischer Registerabruf.
Kontobezogener Abschluss und geschuetzte Profiluebernahme, einschliesslich
A-B-A und Spaetantworten. Ein Fehler in der serverseitigen Logo-Laengengrenze
ist behoben. Neue automatisch gebildete Briefkoepfe verwenden die eigene
Firma und Anschrift; ihre Fortschreibung wurde nach dem Gesamtlauf nochmals
gezielt abgesichert. Manuell abweichende Koepfe bleiben erhalten.
30 direkte Profil-/Onboardingfaelle und vier Parserfaelle bestanden.
Normaler Gesamtlauf: 178 Pflichtsuiten / 2.662 Tests gruen (390,056 s);
nach dem kleinen Briefkopf-Folgenachlauf erneut alle 30 gezielten Faelle
gruen. Final alle 248 gemeinsamen Chromium-Faelle gruen (311,815 s),
14 finale Einstiegsbilder kontrolliert.
Normales und gezieltes Lint, Typecheck und 41 Guard-Regressionen gruen.
Die Importzuordnung bleibt wegen drei separat entstandener Briefpapierdateien
offen. Echte zentrale Firmen-/JWT-/Mehrgeraete-/Belegabnahme weiterhin offen;
kein neuer Installer und keine Veroeffentlichung.
[Umfang, Verlauf und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#firmen-onboarding-und-eigenes-logo-vom-27102026).

Vorheriger UI-Nachlauf Bestellablehnung und Storno 27.10.2026: beide
bestehenden Formulare mit gemeinsamem Fensterrahmen, kompakter Startbreite,
festen destruktiven Formularaktionen und mehrzeiliger Begruendung.
Folgen der jeweiligen Aktion klar benannt; Schliessschutz, Fehlerfokus,
Erfolgsrueckmeldung und synchrone Eingabe-/Abgabe-/Schliesssperren.
Die optionale Rahmenbreite aendert die bisherigen Standardbreiten nicht.
24 neue direkte Faelle, alle 88 gezielten Faelle bestanden. Der erste
Browserlauf zeigte zu wenig Inhaltsplatz bei grosser Schrift; kuerzere
Kopfhinweise beheben dies ohne Abschwaechen der Pruefung. Danach alle
16 neuen Browserfaelle gruen, alle 24 neuen Bildanhaenge kontrolliert.
Final alle 176 Pflichtsuiten / 2.630 Tests im normalen Gesamtlauf mit zwei
Workern bestanden (248,446 s), keine ausgelassen; darin alle 134 Arbeits-
bereich-UI-Faelle. Alle 240 gemeinsamen Chromium-Faelle gruen (344,238 s);
24 finale neue Anhaenge kontrolliert, 23 identisch zum gezielten Lauf,
eine abweichende Ansicht erneut angesehen. Typecheck und gezielter/normaler
Lint dieses Nachlaufs bestanden. Scope-/Importpruefung war vor parallelen
Briefpapierarbeiten gruen; die abschliessende Importpruefung ist aktuell
wegen zweier noch nicht zugeordneter Briefpapierdateien blockiert.
Artefaktpruefungen gruen. Quellrevision,
500-Zeichen-Grenze, Normalisierung, Bestaetigungen und Schreibvertraege
erhalten; keine neue Ablage, API-Schreibart oder fachliche Rechenregel.
Echte zentrale API-/Mandanten-/Beleg-/Geraete-/Screenreaderabnahme offen;
kein neuer Installer oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellungen-ablehnen-und-stornieren-nachlauf-vom-27102026).

Abschlussgrenze: Im gleichzeitig aktiven Chat „Briefpapier-Layout ansehen“
wurde derselbe Arbeitsordner waehrend des Browserlaufs erweitert.
LetterheadPicker.tsx und letterheadImport.ts fehlen der Beta-Zuordnung.
Die Testzahlen belegen die ausgefuehrten Pruefungen dieses Nachlaufs;
sie sind keine Freigabe des weiter veraenderten Gesamtbestands. Fuer ihn
ist nach Abschluss der Briefpapierarbeiten eine eigene Integrationspruefung
einschliesslich Scope-/Importzuordnung erforderlich.

Vorheriger UI-Nachlauf verknuepfte Nachbestellung 27.10.2026: gemeinsamer
Fensterrahmen mit festen Formularaktionen, vollstaendiger Artikelauswahl
und mehrzeiliger Begruendung/Notiz. Schliessschutz, Fehlerfokus, synchrone
Feld-/Struktur-/Abgabe-/Schliesssperren und klare Rueckmeldung nach Anlage.
Nettovorschau mit zwei Stellen, Mengen-/Preispraezision und Schreibvertrag
erhalten. Hinweis zur erhaltenen Menge/Preislage und aktualisierten
Quellrevision praezisiert. Vierzehn neue direkte Faelle, alle 63 gezielten
bestanden; nach Textkorrektur zuletzt alle 18 Nachbestellfaelle gruen.
Final alle 176 Pflichtsuiten / 2.606 Tests im normalen Gesamtlauf mit zwei
Workern bestanden (392,664 s), keine ausgelassen; darin alle 134 Arbeits-
bereich-UI-Faelle. Final alle 224 gemeinsamen Chromium-Faelle bestanden
(302,305 s), zwoelf finale neue Bildanhaenge kontrolliert. Zwei vorzeitige
Lesevergleiche in bestehenden Historienproben wurden auf exaktes Warten
umgestellt; gleiche Erwartungen, keine Produkt-/API-Aenderung oder Retry-
Freigabe. Beide vorherigen unvollstaendig gruenen Laeufe dokumentiert,
anschliessend alle zehn Historienvarianten und der volle Browserlauf gruen.
Typecheck, gezielter/normaler Lint und Scope-/Inventar-/Artefaktpruefungen
gruen. Keine neue Ablage, API-Schreibart oder fachliche Rechenregel.
Echte zentrale API-/Mandanten-/Beleg-/Geraete-/Screenreaderabnahme offen;
kein neuer Installer oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#verknuepfte-nachbestellung-nachlauf-vom-27102026).

Vorheriger UI-Nachlauf Bestellnachtrag 27.10.2026: gemeinsamer Fensterrahmen,
feste Aktionen, getrennte Positionsgruppen mit alten/neuen Mengen und
Nettopreisen sowie mehrzeilige Begruendung. Schliessschutz, Fehlerfokus
und synchrone Eingabe-/Schreib-/Schliesssperren. Nettovorschau mit zwei
Nachkommastellen; Mengen bis drei und Eingabepreise bis vier Stellen
bleiben unveraendert. Fehlende/ungueltige Waehrung verursacht keinen
Absturz; ungueltige Vorschau und leere Bestellung bleiben eindeutig.
Vierzehn neue direkte Faelle; alle 63 Faelle der zwei gezielten Suiten
bestanden, zuletzt alle 18 Nachtragsfaelle nach der finalen Leersperre.
Final alle 176 Pflichtsuiten / 2.592 Tests im normalen Gesamtlauf mit zwei
Workern bestanden (420,485 s), keine ausgelassen; darin alle 134 Arbeits-
bereich-UI-Faelle. Alle 216 gemeinsamen Chromium-Faelle gruen (322,319 s),
zwoelf neue finale Bildanhaenge SHA1-identisch zu den kontrollierten
gezielten Aufnahmen. Der Gesamtlauf vom Vortag hatte kein Abschlussergebnis
und gilt nicht als bestanden; vollstaendiger neuer Nachweis vom 27.10.
Typecheck, gezielter/normaler Lint und Scope-/Inventar-/Artefaktpruefungen
gruen. Bestehende Dezimalpruefung, Summenrechnung, Revision und vollstaendige
Positionsnutzlast unveraendert; keine neue Ablage oder Backend-Schreibart.
Echte zentrale API-/Mandanten-/Beleg-/Geraete-/Screenreaderabnahme offen;
kein neuer Installer oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellnachtrag-erfassen-nachlauf-vom-27102026).

Vorheriger UI-Nachlauf Bestell-E-Mail 26.10.2026: gemeinsamer Fensterrahmen,
feste Aktionen, mehrzeilige Begleitnotiz und volle Empfaenger-/Betreffpruefung.
Erfolg bestaetigt Auftragserfassung und verweist auf den Versandstatus,
ohne Zustellung zu behaupten. Vorhandener Schliessschutz vereinheitlicht;
Fehlerfokus, synchrone Sperren und einmalige Schluesselerzeugung ergaenzt.
Zwoelf neue direkte Faelle, alle 74 Faelle der drei gezielten Suiten gruen.
Final alle 176 Pflichtsuiten / 2.578 Tests im normalen Gesamtlauf mit zwei
Workern bestanden (436,676 s), keine ausgelassen; darin alle 134 Arbeits-
bereich-UI-Faelle. Final alle 208 gemeinsamen Chromium-Faelle gruen
(320,064 s), zwoelf finale neue Bildanhaenge kontrolliert. Der erste
Browserlauf hatte einen Ladefehler beim letzten Exportfall; isolierter
Export und kompletter frischer Wiederholungslauf bestanden ohne Code-/
Konfigurations-/Testaenderung. Ursache des einmaligen Fehlers nicht bewiesen.
Typecheck, gezielter/normaler Lint und Scope-/Inventar-/Artefaktpruefungen
gruen. Eingaberegeln, Druckvoreinstellung, Auftragsschluesselformat,
Bestellrevision und API-Nutzlast unveraendert; keine neue Ablage oder
SMTP-Regel. Echte zentrale API-/Mandanten-/Beleg-/Mail-/Geraete-/
Screenreaderabnahme offen; kein neuer Installer oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellung-per-e-mail-beauftragen-nachlauf-vom-26102026).

Vorheriger UI-Nachlauf manuelles Versandprotokoll 26.10.2026: gemeinsamer
Fensterrahmen mit festen Formularaktionen, mehrzeilige Notiz und volle
Empfaengeranzeige. Klarer Hinweis auf bereits extern erfolgten Versand;
kein E-Mail-Auftrag aus diesem Formular. Gemeinsamer Schliessschutz,
Fehlerfokus, Erfolgshinweis und synchrone Eingabe-/Schreib-/Schliesssperren.
Zwoelf neue direkte Faelle, alle 74 Faelle der drei gezielten Suiten gruen.
Final alle 176 Pflichtsuiten / 2.566 Tests im normalen Gesamtlauf mit zwei
Workern bestanden (424,258 s), keine ausgelassen; darin alle 134 Arbeits-
bereich-UI-Faelle. Alle 200 gemeinsamen Chromium-Faelle gruen (327,772 s),
zwoelf finale neue Bildanhaenge kontrolliert. Typecheck, gezielter/normaler
Lint und Scope-/Inventar-/Artefaktpruefungen gruen. Bestehende Versandwege,
Empfaenger-/Notizgrenzen, Druckvoreinstellung, Bestellrevision und API-
Nutzlast unveraendert; keine neue Ablage oder Versandart.
Echte zentrale API-/Mandanten-/Beleg-/Geraete-/Screenreaderabnahme offen;
kein neuer Installer oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellversand-protokollieren-nachlauf-vom-26102026).

Vorheriger UI-Nachlauf Lieferterminaenderung 26.10.2026: gemeinsamer
Fensterrahmen mit festen Formularaktionen, beschrifteter Vergleich von
bisherigem/geplantem Termin und mehrzeilige Begruendung. Fehlender Termin
und bewusste Entfernung klar unterschieden. Gemeinsamer Schliessschutz,
Fehlerfokus, Erfolgshinweis und synchrone Eingabe-/Schreib-/Schliesssperren.
Zwoelf neue direkte Faelle, alle 61 Faelle der beiden gezielten Suiten
gruen. Final alle 176 Pflichtsuiten / 2.554 Tests im normalen Gesamtlauf
mit zwei Workern bestanden (436,019 s), keine ausgelassen; darin alle
134 Arbeitsbereich-UI-Faelle. Alle 192 gemeinsamen Chromium-Faelle gruen
(351,067 s), zwoelf finale neue Bildanhaenge kontrolliert. Typecheck,
gezielter/normaler Lint und Scope-/Inventar-/Artefaktpruefungen gruen.
Bestehende Datums-/Begruendungsregeln, Schreibvertrag, Rollen und
Bestellrevision unveraendert; keine neue API-Abfrage oder Ablage.
Echte zentrale API-/Mandanten-/Beleg-/Geraete-/Screenreaderabnahme offen;
kein neuer Installer oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#liefertermin-aendern-nachlauf-vom-26102026).

Vorheriger UI-Nachlauf Lieferantenbestaetigung 26.10.2026: gemeinsamer
Fensterrahmen, feste Formularaktionen, lesbarer Versandbezug und mehrzeilige
Hinweise. Schliessschutz fuer bearbeitete Angaben, Fehlerfokus und
Erfolgshinweis; Felder/Schliessen waehrend des Schreibens gesperrt.
Pflichtfeld erst nach fehlgeschlagener Validierung als ungueltig markiert.
13 neue direkte Faelle, alle 15 Bestaetigungsfaelle gruen. Erster gezielter
Drei-Suiten-Lauf mit 70 Faellen gruen; der anschliessende Datumsfall ist
ebenfalls bestanden. Final alle 176 Pflichtsuiten / 2.542 Tests im normalen
Gesamtlauf mit zwei Workern bestanden (414,437 s), keine ausgelassen;
darin alle 134 Arbeitsbereich-UI-Faelle. Alle 184 gemeinsamen Chromium-
Faelle gruen (293,227 s), zwoelf finale neue Bildanhaenge kontrolliert.
Typecheck, gezielter/normaler Lint und Scope-/Inventar-/Artefaktpruefungen
gruen. Die vorherigen gruenen Gesamtlaeufe belegen den Stand vor der letzten
Pflichtfeldkorrektur. Unveraenderter Schreibvertrag, Rollen und Mengen-/
Preis-/Steuerregeln; keine neue API-Abfrage oder Ablage. Echte zentrale
API-/Mandanten-/Beleg-/Geraete-/Screenreaderabnahme offen; kein Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#lieferantenbestaetigung-erfassen-nachlauf-vom-26102026).

Vorheriger UI-Nachlauf responsive Lieferuebersicht 26.10.2026: Karten in
schmalen Inhaltsbereichen, Tabelle mit Tastatur-Scroll bei ausreichender
Breite. Bestellt/bestaetigt/angekommen/offen einzeln beschriftet; Wunsch-
und bestaetigte Termine klar unterschieden. Such-/Statusfilter mit Reset,
Trefferzahl und getrennten Leerzustaenden; Filter bleiben bei Resize und
neuen Lesestaenden erhalten. Neun neue direkte Faelle, alle 126 Faelle
der vier gezielten Suiten gruen. Final alle 176 Pflichtsuiten / 2.529 Tests
im normalen Gesamtlauf mit zwei Workern bestanden (434,090 s), keine
ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Alle 176 gemeinsamen
Chromium-Faelle gruen (307,647 s), 14 neue finale Bildanhaenge kontrolliert.
Typecheck, gezielter/normaler Lint und Scope-/Inventar-/Artefaktpruefungen
gruen. Zwei fruehere Gesamtlaeufe und ein Browserlauf wurden fuer letzte
Layoutkorrekturen beendet und sind keine Abschlussbelege. Mengen-/Datums-
/AB-Zuordnung unveraendert; keine neue API-Abfrage, Schreibregel oder Ablage.
Reale zentrale API-/Mandanten-/Beleg-/Geraete-/Screenreaderabnahme offen;
kein neuer Installer oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#responsive-lieferuebersicht-nachlauf-vom-26102026).

Vorheriger UI-Nachlauf zentrale Einkaufsanzeige 25.10.2026: deutsche Beleg-
und gespeicherte Abgleichstatus, Nettoanzeige in der API-Belegwaehrung mit
zwei Nachkommastellen. Keine pauschale EUR-Annahme oder Scheinsumme bei
gemischten/unvollstaendigen Angaben. Benannte Belegartikel, umbrechende
Aktionen und lesbare Dunkelmodusfarben; Rollen/Schreibvertraege unveraendert.
15 neue direkte Faelle; alle 107 Faelle zweier gezielter Suiten gruen.
Final alle 176 Pflichtsuiten / 2.520 Tests im normalen Gesamtlauf mit zwei
Workern bestanden (432,612 s), keine ausgelassen; darin alle 134 Arbeits-
bereich-UI-Faelle. Alle 168 gemeinsamen Chromium-Faelle gruen (297,440 s),
14 neue finale Bildanhaenge kontrolliert. Typecheck, gezielter/normaler Lint
und Scope-/Inventar-/Artefaktpruefungen gruen. Der erste Gesamt-/Browserlauf
wurde vor der letzten Kontrastkorrektur beendet und ist kein Abschlussbeleg.
Keine Waehrungsumrechnung oder geaenderte serverseitige Berechnung/Ablage.
Reale zentrale API-/Mandanten-/Beleg-/Geraete-/Screenreaderabnahme offen;
kein Installer oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#zentrale-einkaufsanzeige-nachlauf-vom-25102026).

Vorheriger UI-Nachlauf Bestellhistorie 25.10.2026: gemeinsamer Fensterrahmen
mit festen Leseaktionen und vollstaendigen Hinweisen im Inhalt. Bestellwechsel
zeigt keine alten Ereignisse unter neuer Nummer. Ladefehler fokussieren ihre
Meldung vor erhaltenen Eintraegen; Wiederholen behaelt denselben Cursor.
Mehrzeilige Begruendungen/Versandfehler und lange Nachweisreferenzen lesbar.
Zwoelf neue direkte Faelle; alle 19 Faelle der bestehenden Suite gruen.
Final alle 176 Pflichtsuiten / 2.505 Tests im normalen Gesamtlauf mit zwei
Workern bestanden (388,045 s), keine ausgelassen; darin alle 134 Arbeits-
bereich-UI-Faelle. Alle 160 gemeinsamen Chromium-Faelle gruen (244,860 s),
14 neue Bildanhaenge kontrolliert. Typecheck, gezielter/normaler Lint und
Scope-/Inventar-/Artefaktpruefungen gruen. Historische Status-, Revisions-,
Preis-, Mengen- und Terminwerte unveraendert; keine neue Schreib-/Rundungs-/
Steuerregel oder Ablage. Reale zentrale API-/Auditdaten-/Geraete-/Screenreader-
abnahme offen; kein Installer oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellhistorie-nachlauf-vom-25102026).

Vorheriger UI-Nachlauf Rechnungshistorie 25.10.2026: gemeinsamer Fensterrahmen
mit festen Leseaktionen, vollstaendigen Hinweisen im Inhalt und lesbaren
mehrzeiligen Begruendungen/Dateinamen. Rechnungswechsel zeigt keine alten
Eintraege unter neuer Nummer; Ladefehler erhalten den Fokus vor dem
erhaltenen Verlauf. Nachladen behaelt Cursor und bisherige Deduplizierung.
Zwoelf neue direkte Faelle; alle 17 Faelle der bestehenden Suite gruen.
Final alle 176 Pflichtsuiten / 2.493 Tests im normalen Gesamtlauf mit zwei
Workern bestanden (412,914 s), keine ausgelassen; darin alle 134 Arbeits-
bereich-UI-Faelle. Alle 152 gemeinsamen Chromium-Faelle gruen (239,839 s),
14 neue Bildanhaenge kontrolliert. Typecheck, gezielter/normaler Lint und
Scope-/Inventar-/Artefaktpruefungen gruen. Weiter rein lesende Einsicht,
keine neue Schreib-/Preis-/Mengen-/Steuerregel oder Ablage. Reale zentrale
API-/Auditdaten-/Geraete-/Screenreaderabnahme offen; kein Installer/Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungshistorie-nachlauf-vom-25102026).

Vorheriger UI-Nachlauf bewusste Rechnungsauswertung 25.10.2026: Dateiauswahl
und Auslesen sind getrennt. Bearbeitete Rechnungsfelder werden erst nach
Bestaetigung ersetzt; Dateiwechsel und Lesefehler erhalten manuelle Werte.
Gemeinsamer Fensterrahmen mit festem Formular-Footer, Fehlerfokus und
Erfolgshinweis; synchrone Sperren und Schutz vor spaeten Antworten.
21 neue direkte Faelle; alle 47 Faelle der bestehenden Suite gruen.
Final alle 176 Pflichtsuiten / 2.481 Tests im normalen Gesamtlauf mit zwei
Workern bestanden (404,449 s), keine ausgelassen; darin alle 134 Arbeits-
bereich-UI-Faelle. Alle 144 gemeinsamen Chromium-Faelle gruen (241,618 s),
14 neue Bildanhaenge kontrolliert. Typecheck, gezielter/normaler Lint und
Scope-/Inventar-/Artefaktpruefungen gruen. Die vorhandenen Positionsvorschlaege
nach Reihenfolge sind keine neue semantische Zuordnung oder OCR-Abnahme.
Keine neue Mengen-/Preis-/Steuer-/Serverregel oder Ablage. Reale Beleg-/
zentrale API-/Geraete-/Screenreaderabnahme offen; kein Installer oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#lieferantenrechnung-bewusst-auslesen-nachlauf-vom-25102026).

Vorheriger UI-Nachlauf manueller Wareneingang 25.10.2026: gemeinsames Fenster
mit festem, nativ formulargebundenem Footer und kompakter Kopfzeile.
Mehrzeilige Liefernotizen, sichtbare/fokussierte Validierungsfehler und
eigener Erfolgshinweis; gesperrte Eingaben werden gegen spaete Ereignisse
geschuetzt. Mengen-/Datumsregeln und Schreibvertrag bleiben unveraendert.
15 neue direkte Faelle; alle 45 Faelle der bestehenden Suite gruen.
Final alle 176 Pflichtsuiten / 2.460 Tests im normalen Gesamtlauf mit zwei
Workern bestanden (431,781 s), keine ausgelassen; darin alle 134 Arbeits-
bereich-UI-Faelle. Alle 136 gemeinsamen Chromium-Faelle gruen (226,727 s),
14 neue Bildanhaenge kontrolliert. Der vor der letzten Textkorrektur
gestartete Lauf wurde beendet und nicht als Abschlussnachweis gewertet.
Keine neue Ablage, Mengen-/Preis-/Steuer-/Serverregel oder Route.
Reale Geraete-/Screenreader-/zentrale API-Abnahme bleibt offen; kein Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#manueller-wareneingang-nachlauf-vom-25102026).

Vorheriger UI-Nachlauf vollstaendige Zuordnungsauswahl 23.10.2026: native
Projektauswahl und Sammel-Bestellpositionen zeigen vollstaendige lesende
Auswahlbloecke. Projekt-Lieferadresse und Menge laut Auswahlstand bleiben
auch bei gesperrten Feldern pruefbar; Feldnamen/Schreibvertraege unveraendert.
15 neue direkte Faelle; alle 80 Faelle beider gezielten Suiten gruen.
Alle 176 Pflichtsuiten / 2.445 Tests im normalen Gesamtlauf mit zwei Workern
bestanden (394,535 s), keine ausgelassen; darin alle 134 Arbeitsbereich-UI-
Faelle. Alle 128 gemeinsamen Chromium-Faelle gruen (213,759 s), 14 neue
Bildanhaenge kontrolliert. Lange/ungetrennte Texte, Zeilenumbrueche, 320 x
480, grosse Schrift, Fehler-/Warte-/Erfolgspfade und deutsche Mengenanzeige
geprueft. Keine neue Berechnungs-/Zuordnungs-/Speicher-/Serverregel.
Reale Geraete-/Screenreader-/zentrale API-Abnahme bleibt offen; kein Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#vollstaendige-zuordnungsauswahl-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf kompakte Prueffensterkoepfe 23.10.2026: optionale
kurze Kopfzeile im gemeinsamen DocumentDialog; vollstaendige Beschreibung
sichtbar im scrollbaren Inhaltsbereich und weiterhin aria-describedby.
Vier Pruefbesitzer umgestellt, keine gekuerzten/versteckten Pflichttexte.
Elf neue direkte Faelle; alle 186 Faelle in fuenf gezielten Suiten gruen.
Alle 176 Pflichtsuiten / 2.430 Tests im normalen Gesamtlauf mit zwei Workern
bestanden (392,732 s), keine ausgelassen; darin alle 134 Arbeitsbereich-UI-
Faelle. Alle 120 gemeinsamen Chromium-Faelle gruen (186,220 s), 18 neue
Bildanhaenge und sechs bisherige Fehleransichten kontrolliert. Mindestens
100 Pixel Inhaltsbereich bei 320 x 480 und grosser Schrift fuer die vier
Pruefbesitzer. Keine neue Speicher-/Schreib-/Preis-/Steuerregel, kein Release.
Physische Geraete-/Screenreader- und zentrale API-Abnahme bleiben offen.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#kompakte-prueffensterkoepfe-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf Wareneingangspruefung 23.10.2026: Einzel- und Sammel-
Wareneingang behalten Pruefhaken und Zuordnung nach unbestaetigter Buchung
gesperrt sichtbar. Schliessschutz bleibt aktiv; Buchungsstand und alte
Restmengen werden nicht als bestaetigter aktueller Bestand ausgegeben.
15 neue direkte Faelle; alle 52 Fenster-/Zuordnungsfaelle bestanden.
Alle 176 Pflichtsuiten / 2.419 Tests im normalen Gesamtlauf mit zwei Workern
bestanden (250,855 s), keine ausgelassen; darin alle 134 Arbeitsbereich-UI-
und 52 Wareneingangsfaelle. Alle 111 gemeinsamen Chromium-Faelle gruen
(162,482 s), 14 neue finale Ansichten kontrolliert. Kein neuer Speicher,
keine neue Mengen-/Zuordnungs-/Preis-/Steuer- oder Serverregel. Kompaktere
Fensterkoepfe bei sehr kleiner Ansicht bleiben ein eigener UX-Nachlauf.
Echte Beleg-/zentrale API-/physische Geraeteabnahme offen; kein Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#wareneingang-nach-buchungsfehler-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf Bestellbelegpruefung 23.10.2026: Projektauswahl und
Pruefhaken bleiben nach einer nicht bestaetigten Uebernahme sichtbar und
gesperrt. Kopf, Fusszeile und Escape schuetzen lokale Pruefangaben weiterhin.
Kein blinder Wiederholungsaufruf; bestaetigter Erfolg schliesst ohne falsche
Verwerfenwarnung, auch bei anschliessendem Aktualisierungsfehler.
Zwoelf neue direkte Faelle; alle 49 Bestellbelegfaelle bestanden.
Alle 176 Pflichtsuiten / 2.404 Tests im normalen Gesamtlauf mit zwei Workern
bestanden (325,056 s), keine ausgelassen; darin alle 134 Arbeitsbereich-UI-
und 49 Bestellbelegfaelle. Alle 103 gemeinsamen Chromium-Faelle gruen
(153,287 s), 14 neue finale Ansichten kontrolliert. Keine neue Persistenz,
Zuordnung, Preis-/Termin-/Steuerregel oder Serverregel. Keine echte OCR-/
zentrale API- oder physische Geraeteabnahme; kein Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellbelege-nach-uebernahmefehler-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf Eingangspruefangaben 23.10.2026: Nach einer nicht
bestaetigten Uebernahme schuetzen Kopf, Fusszeile und Escape weiterhin die
lokalen Pruefangaben. Nachweistext bleibt schreibgeschuetzt markierbar;
Verteilungen und Bestaetigungen sind gesperrt, kein blinder zweiter Aufruf.
14 neue direkte Faelle; alle 52 Eingangsprueffaelle bestanden.
Alle 176 Pflichtsuiten / 2.392 Tests im normalen Gesamtlauf mit zwei Workern
bestanden (390,608 s), keine ausgelassen; darin alle 134 Arbeitsbereich-UI-
und alle 52 Eingangsprueffaelle. Alle 95 gemeinsamen Chromium-Faelle gruen
(162,839 s), 14 neue finale Ansichten kontrolliert. Keine neue Persistenz,
Belegzuordnung, Preis-/Steuerregel oder Freigabe. Echte OCR-/Norm-/zentrale
API-Abnahme und physische Geraeteabnahme bleiben offen; kein Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#pruefangaben-nach-uebernahmefehler-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf Revisionswiederaufnahme 23.10.2026: Begründung und
Anfrageschluessel einer angebotenen Sicherung bleiben bis zur bewussten
Auswahl geschuetzt. Wiederhergestellte unbestaetigte Anfragen koennen direkt
zentral geprueft oder mit identischem Schluessel ausdruecklich wiederholt
werden. Bestaetigte Erstellung erzeugt keine Geistersicherung.
24 neue direkte Faelle; alle 33 Revisionsfaelle bestanden.
Alle 176 Pflichtsuiten / 2.378 Tests im normalen Gesamtlauf mit zwei Workern
bestanden (384,075 s), keine ausgelassen; darin alle 134 Arbeitsbereich-UI-
und alle 33 Revisionsfaelle. Alle 87
gemeinsamen Chromium-Faelle gruen (155,101 s), 14 neue finale Ansichten
kontrolliert. Keine neue Preis-, Rollen- oder Serverregel, keine zentrale
API-/Deduplizierungsabnahme oder physische Geraeteabnahme; kein Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#revisionswiederaufnahme-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf Angebots-Zwischenentwurf 23.10.2026: vorhandene
Sitzungssicherung vor unbeabsichtigtem Ersetzen durch neue Eingaben geschuetzt.
Erst bewusst wiederherstellen oder verwerfen, danach bearbeiten/speichern.
In der Auswahlphase nur Schliessen statt verfruehter Speicheraktion und
Summenvorschau. Zehn neue direkte Faelle; alle 42 Editorfaelle bestanden.
Alle 176 Pflichtsuiten / 2.354 Tests im normalen Gesamtlauf mit zwei Workern
bestanden (392,826 s), keine ausgelassen; darin alle 134 Arbeitsbereich-UI-
und alle 42 Editorfaelle.
Alle 79 gemeinsamen Chromium-Faelle gruen (144,434 s), 13 neue finale
Ansichten kontrolliert, einschliesslich 320 x 480 und grosser Schrift.
Kein neuer Speicherhook, keine Preis-/Steuerregel, keine zentrale API-
Abnahme oder physische Geraeteabnahme; kein Installer oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#angebots-zwischenentwurf-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf Auftragsbestaetigung 22.10.2026: gemeinsamer
DocumentDialog statt direkt schliessender Fusszeile. Eingegebene Referenzen,
Termine, Konditionen und Vorlagenanpassungen bleiben nach einem abgelehnten
Schliessversuch erhalten; Kopf, Fusszeile und Escape verwenden denselben
Schutz. Waehrend einer offenen Speicherantwort ist Schliessen gesperrt,
nach bestaetigter Speicherung gibt es keine falsche Verwerfenwarnung.
20 neue direkte Faelle; alle 66 Auftragsbestaetigungsfaelle bestanden.
Abschluss am 23.10.2026: alle 176 Pflichtsuiten / 2.344 Tests im normalen
Gesamtlauf mit zwei Workern bestanden (402,873 s), keine ausgelassen.
Darin alle 134 Arbeitsbereich-UI-Faelle und alle 66 Auftragsbestaetigungsfaelle.
Alle 72 gemeinsamen Chromium-Faelle gruen (136,535 s), elf neue finale
Ansichten visuell geprueft. Keine neue Entwurfsablage oder zentrale
API-Abnahme, keine automatische Rechnung/Freigabe/E-Mail, kein Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#auftragsbestaetigung-erstellen-und-schliessschutz-nachlauf-vom-22102026).

Vorheriger UI-Nachlauf Geldanzeige 22.10.2026: gemeinsame Euroausgabe mit zwei
Nachkommastellen fuer lokale Listen, Konditionen, Druckansichten, Dashboard,
Monats-/Jahreszahlen und LV-Summen. Mengen und Eingaben bleiben getrennt.
Zusaetzlichen Centfehler der Monatssteuerung behoben: Geld rundet auf Cent,
Stunden weiterhin auf Zehntel. 28 neue direkte Faelle; alle 51 gezielten
Domain-/Smoke-Faelle und drei gezielte UI-Faelle bestanden. Intrinsische
Kennzahlenkarten und Text-/Aktionsumbruch bei grosser Schrift.
Final alle 176 Pflichtsuiten / 2.324 Tests im normalen Gesamtlauf mit zwei
Workern bestanden (406,045 s), keine ausgelassen; darin alle 134 Arbeits-
bereich-UI-Faelle. Alle 66 gemeinsamen Chromium-Faelle bestanden
(129,634 s), zehn neue finale Ansichten visuell geprueft.
Kein neuer Installer oder Release, keine physische Geraete-/API-Abnahme.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#geldanzeige-und-monatswerte-nachlauf-vom-22102026).

Vorheriger UI-Nachlauf Eintragseditor 22.10.2026: dauerhaft sichtbare Labels,
intrinsische Feldbreiten und getrennte, umbrechende Speicheraktionen.
Unbeabsichtigte Rundung beim Oeffnen bestehender Betraege entfernt;
Speicher-/Positions-/Steuerberechnung nicht geaendert. 13 neue direkte
Faelle gruen. Alle 61 gemeinsamen Chromium-Faelle bestanden (125,963 s),
darunter sechs neue Fensterproben und der echte lokale Cent-Speicherablauf.
16 neue finale Ansichten visuell geprueft; Fehlerkontrast mindestens 4,5:1
in Hell und Dunkel geprueft. Alle 176 Pflichtsuiten / 2.296 Tests im normalen
Gesamtlauf mit zwei Workern bestanden (405,241 s), keine ausgelassen.
Darin alle 131 Arbeitsbereich-UI-Faelle. Keine physische Mobil-/Windows-
Paket- oder zentrale API-Abnahme, kein neuer Installer/Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#eintragseditor-und-centbetraege-nachlauf-vom-22102026).

Vorheriger UI-Nachlauf Kundendaten 21.10.2026: sechs bestehende Felder mit
sichtbaren Labels in Kontakt und Anschrift gegliedert. Intrinsisches Raster
und volle Strassenbreite; rohe Stringwerte, Laenderlaenge und Speichervertrag
unveraendert. Zehn neue direkte Faelle gruen. Alle 54 gemeinsamen Chromium-
Faelle bestanden (110,916 s), einschliesslich sechs neuer Fensterproben und
eines lokalen Speichern-/Neuladen-/Abbrechen-Ablaufs. 14 neue finale Ansichten
visuell geprueft. Keine echte Mobil- oder zentrale API-Abnahme.
Alle 176 Pflichtsuiten / 2.283 Tests im normalen Gesamtlauf mit zwei Workern
bestanden (396,518 s), keine ausgelassen. Darin alle 118 Arbeitsbereich-UI-Faelle.
Keine neue Validierung, Route, Schemaaenderung, Paketpruefung oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#kundendaten-und-anschrift-nachlauf-vom-21102026).

Vorheriger UI-Nachlauf Kalkulationseingaben 21.10.2026: Firmenwerte und
Positionskosten mit benannten Gruppen, gut lesbaren Labels, intrinsischen
Rastern und getrennten Nettosummen. Alle 44 direkten Assistentenfaelle,
darunter 16 neue Eingabefaelle, bestanden. Alle 47 gemeinsamen Chromium-
Faelle gruen (100,110 s), darin sechs neue Kalkulationsproben und der lokale
Angebots-/Rechnungsexport. 14 neue finale Ansichten visuell geprueft.
Die neuen Browserproben verwenden synthetische Service-Leseantworten und
gesperrte Speicher-/HTTP-Zugriffe; kein zentraler API-Abnahmenachweis.
Alle 176 Pflichtsuiten / 2.273 Tests im normalen Gesamtlauf mit zwei Workern
bestanden (267,530 s), keine ausgelassen. Darin alle 44 Assistentenfaelle.
Keine Fachregel, Sicherheitsrichtlinie oder bestehende Lint-Warnung im
Kontowechsel-Effekt veraendert. Kein neuer Installer oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#kalkulationseingaben-und-positionskosten-nachlauf-vom-21102026).

Vorheriger UI-Nachlauf Rechnungsangaben 20.10.2026: 29 bestehende Felder mit
sichtbaren Labels in vier benannten, intrinsisch umbrechenden Gruppen.
Feldschluessel, String-Callbacks, native Attribute und stabile Draft-Erkennung
unveraendert. Alle 176 Pflichtsuiten / 2.257 Tests im normalen Gesamtlauf
mit zwei Workern bestanden (389,844 s), keine ausgelassen. Darin alle 108
Arbeitsbereich-UI-Faelle mit 33 neuen Rechnungsfaellen. Alle 41 gemeinsamen
Chromium-Faelle gruen (86,366 s), einschliesslich sechs neuer Formularproben
und des lokalen Angebots-/Rechnungsexports. Die veraltete Testvorbereitung
dieses Exportfalls wurde an Ersteinrichtung und Pflicht-Kundenauswahl
angepasst, ohne Produktregeln, Assertions oder Testfristen abzuwaendern.
14 neue finale Rechnungsansichten visuell geprueft. Kein neuer Windows-
Installer, zentrale API-Abnahme oder Veroeffentlichung.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsangaben-und-feldgruppen-nachlauf-vom-20102026).

Vorheriger UI-Nachlauf native Belegeingaben 20.10.2026: zwoelf neue direkte
Formularfaelle gruen, ebenso alle 34 gemeinsamen Chromium-Faelle fuer die
letzte Produktquelle (81,598 s), einschliesslich der 29 bisherigen UI-Faelle.
Flexible Feldhoehen, sichere Breiten, adaptive Schrift statt fester 16 Pixel,
passendes natives Farbschema und sichtbare Konditionslabels im intrinsischen
Raster. Zehn neue finale Screenshots visuell geprueft. Der angefangene
Pflichtlauf vor der letzten Ueberschriftenkorrektur wurde beendet und nicht
als Erfolg gewertet. Der abschliessende normale Pflichtlauf mit zwei Workern
ist gruen: alle 176 Suiten / 2.224 Tests bestanden (390,626 s), keine
ausgelassen. Darin alle 75 Arbeitsbereich-UI-Faelle mit zwoelf neuen Faellen.
Keine neue Windows-Paketpruefung oder Veroeffentlichung.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#native-belegeingaben-nachlauf-vom-20102026).

Vorheriger UI-Nachlauf kompakte Popups 20.10.2026: alle 63 direkten
Arbeitsbereich-UI-Faelle und 29 gemeinsame Chromium-Faelle bestanden
(411,429 s / 69,703 s). Sechs neue Popup-Faelle: eigene Fensterebene,
begrenzte scrollbare Flaeche, Caller-Optionen, native Modal-/Nichtmodal-
Bedienung und Escape-Schutz ohne Fensterschluss. Datumswahl und Resize
bis 320 x 480 ebenfalls geprueft, zehn neue finale Screenshots visuell
kontrolliert. Auch der normale ungefilterte Pflicht-Gesamtlauf mit zwei
Workern ist gruen: alle 176 Suiten / 2.212 Tests bestanden (388,833 s),
keine ausgelassen. Typecheck, Lint und die bestehenden Grenzen/Gates gruen.
Keine neue Windows-Paketpruefung oder Veroeffentlichung.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#kompakte-popups-nachlauf-vom-20102026).

Vorheriger UI-Nachlauf Auswahlfelder 19.10.2026: Alle 176 Pflichtsuiten / 2.206
Tests im normalen Runner mit zwei Workern bestanden (243,695 s), keine
ausgelassen. Alle 57 Arbeitsbereich-UI-Faelle, davon acht neue Select-Faelle,
gruen. 24 gemeinsame Chromium-Faelle bestanden (55,7 s), dazu 10/10 gezielte
Wiederholungen. Kontextgebundene Fensterebene, lesbare lange Auswahltexte,
begrenzte scrollbare Liste. Ein reproduzierter mobiler Escape-Fehler wurde
mit eigener Popup-Zustaendigkeit behoben und samt Caller-Veto getestet.
Zehn finale Screenshots visuell geprueft. Erste rote Rollen-/Escape-/Float-
Diagnosen dokumentiert; keine Testfrist oder Zielgroessentoleranz erhoeht.
Kein neuer Windows-Paketlauf oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#auswahlfelder-und-fensterebenen-nachlauf-vom-19102026).

Vorheriger UI-Nachlauf Seitenkoepfe 19.10.2026: Alle 176 Pflichtsuiten / 2.198
Tests im normalen Runner mit zwei Workern bestanden (174,088 s), keine
ausgelassen. 65 direkte Arbeitsbereich-/zentrale Firmendatenfaelle sowie
19 gezielte Chromium-Faelle gruen (45,4 s), davon vier neue Kopf-Proben.
Flexible Hoehe langer Buttons/Steuerlinks, sichere Textbreiten, benannte
Kopf-/Aktionsbereiche und unveraenderte Lade-/Sperr-/Portalgrenzen.
Zehn finale Screenshots visuell kontrolliert. Die gemeinsame Komponente
wird im Browser isoliert mit echter App-CSS geprueft, kein zentraler
API-/Anmelde-End-to-End-Nachweis daraus. Rote Probe-Interop-/Locator- und
Pointer-Aufbaufaelle dokumentiert; keine Testfrist erhoeht. Kein neuer
Windows-Paketlauf oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#seitenkoepfe-und-lange-aktionen-nachlauf-vom-19102026).

Vorheriger UI-Nachlauf Listenleiste 19.10.2026: Alle 176 Pflichtsuiten / 2.192
Tests im normalen Runner mit zwei Workern bestanden (162,025 s), keine
ausgelassen. 43 direkte Arbeitsbereich-UI-Faelle und 15 gezielte Chromium-
Faelle gruen (36,8 s). Sichtbare Feldlabels, getrennte Anlage/Filter,
platzabhaengiger Umbruch und abgesicherte Enter-Anlage. Alle sechs lokalen
Module einschliesslich Pflicht-Kundenauswahl geprueft; schmale Karte auf
breitem Bildschirm ebenfalls. Neun finale Listenleisten-Screenshots in
Hell/Dunkel visuell kontrolliert. Erste rote Copy-/Login-/Routenvorannahmen
dokumentiert; bestehende Copy-Grenze und Testauswahl nicht abgeschwaecht.
Kein neuer gepackter Windows-Lauf oder Release.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#gemeinsame-listenleiste-nachlauf-vom-19102026).

Vorheriger UI-Nachlauf Navigation 19.10.2026: Alle 176 Pflichtsuiten / 2.177
Tests im normalen Runner mit zwei Workern bestanden (151,412 s), keine
ausgelassen. 51 direkte Faelle (28 Arbeitsbereich-UI, 23 Service) und zehn
gezielte Chromium-Faelle mit letzter Quelle gruen, davon vier neue
Navigationsbreiten in Hell/Dunkel. Aktueller Bereich und Text-/Steuerlinks
unterschieden; Strg/Cmd+B ohne Editor-/Altservice-Konflikt. Geschlossene
Navigation fokussiert den sichtbaren Menueknopf. Mobiles Menue deckend,
Startfokus auf aktuellem Bereich statt Abmelden; keine versteckten mobilen
Hover-Tooltips. Acht finale Navigations-Screenshots visuell geprueft.
Vorherige fehlgeschlagene Auswahl-/Timing-/Altservice-Proben sowie ein
gezielt beendeter eigener Jest-Lauf sind dokumentiert, nicht gruen gezaehlt.
Keine Testfrist/Clipping-Toleranz erhoeht. Kein neuer Windows-Paketlauf.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#navigation-link-stile-und-mobile-lesbarkeit-nachlauf-vom-19102026).

Vorheriger weiterer UI-Nachlauf 19.10.2026: Alle 176 Pflichtsuiten / 2.152
Tests im normalen Runner mit zwei Workern bestanden, keine ausgelassen.
19 Service-, 22 Fenster- und drei Login-Faelle darin enthalten; sechs
gezielte Chromium-Faelle separat gruen. Nativer Tastaturfokus statt
pauschaler Maus-Fokusklasse, keine zweite globale Tab-Falle, sichere
Alt+1/Alt+2-Grenzen auch fuer alertdialog und inaktive Ziele. Echte Radix-
Menue-/Dialogintegration mit deaktivierten Aktionen, Escape und Menue-
Fokus-Rueckgabe. Erster Menue-Timeout und act-Nachlauf dokumentiert;
keine Frist erhoeht, finale Pflichtauswahl weder verkleinert noch gefiltert.
Kein neuer gepackter Windows-Lauf oder allgemeiner WCAG-Nachweis.
[Pruefumfang](DIALOG_FENSTER_UND_ENTWUERFE.md#tastaturfokus-und-dialoggrenzen-nachlauf-vom-19102026).

Vorherige UI-Fortschreibung 19.10.2026: Alle 176 Pflichtsuiten / 2.139 Tests
im normalen Gesamtlauf bestanden (661,658 s), nichts ausgelassen. Acht
neue Service-Faelle fuer den nur bei Tastaturfokus sichtbaren Hauptinhalt-Link;
zusammen mit den drei Login-Faellen elf direkte Tests gruen. Drei gezielte
Chromium-Faelle mit finaler Gestaltung gruen, bei 1280/320 px, Hell/Dunkel,
grosser Schrift, Zeiger-/Tastaturwechsel und unveraenderter Hash-Route.
Finale vier Screenshots visuell geprueft; keine Unterstreichung/Blendanimation,
Textkontrast des fokussierten Links im Dunkeltest mindestens 4,5:1.
Kein allgemeiner WCAG-Nachweis. Typecheck, gezielter/normaler Lint,
Inventar-/Scope-/Importgraph-, Diff-, Release-Doku- und Artefaktpruefungen
gruen. Kein neuer gepackter Windows-Lauf fuer diese gemeinsame Renderer-
Aenderung; normale vier Releaseartefakte SHA256-unveraendert.
[Details und erste fehlgeschlagene Testannahmen](DIALOG_FENSTER_UND_ENTWUERFE.md#hauptinhalt-link-nur-bei-tastaturfokus-nachlauf-vom-19102026).

Vorherige Fortschreibung 19.10.2026: Alle 175 Pflichtsuiten / 2.131 Tests
ausgefuehrt und bestanden, keine ausgelassen. Die zentrale E-Rechnungs-
Datenpruefung ist ein lesender erster Integrationsschritt, kein fertiger
XML-Export/Validatornachweis. 45 direkte Frontend-Faelle (32 Rechnungsseite,
13 API), 101 Invoice-Service-Faelle sowie reale GET-/Unveraendertheits-
Pruefung separat gruen. Keine neue Migration oder pauschale Marktfreigabe.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#zentrale-e-rechnungs-vorpruefung-nachlauf-vom-19102026).
Letzte ganze Web-/frisch gebaute isolierte Windows-Probe bestanden, inklusive
neuem Datenpruefungsfenster bei fuenf Breiten und festem Fuss nach Scrollen.
Erster Windows-Abbruch wegen falscher Cache-Header-Annahme dokumentiert;
Server- und Proxy-Regeln danach exakt getrennt geprueft. Keine Cache-
Sperre, Autorisierung oder Assertion zum Summenstand entfernt.

Vorherige Fortschreibung 19.10.2026: Alle 175 Pflichtsuiten / 2.118 Tests
vollstaendig ausgefuehrt und bestanden, keine ausgelassen. 108 direkte
Frontend-Faelle (70 Dialog, 6 API, 32 Rundung), 95 Invoice-Service-Faelle,
1.000 unabhaengige Decimal-Vergleiche innerhalb einer Backend-Pruefung,
echte Vorgangswiederholung/Antwortverlust, additive Migration ohne
Altbeleg-Umschreibung und zwei unabhaengige SQL-Ruecksicherungen mit
versionierten Betraegen geprueft. PDF-Steuergruppen inklusive 40-Raten-
Belastungsfall haben geregelte Umbrueche. Kein Beleg fuer zentrale
E-Rechnungs-Normkonformitaet oder allgemeine Marktfreigabe; die veraltete
zusaetzliche Beschaffungsprobe bleibt ausdruecklich offen.
[Details und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#versionierte-rechnungsrundung-nachlauf-vom-19102026).
Finale ganze Web-Probe und frisch gebauter isolierter Windows-Paketlauf
einschliesslich Neustart/Sitzung, 200 Decimal-Stichproben und nativer PDF-
Dateiablage bestanden. Ein vorheriger paralleler Web-Abbruch bei 540-px-
Fensterpruefung ist im Detailprotokoll offengelegt, keine Assertion entfernt.
Normale Releaseartefakte unveraendert; Labor mit Backup-Volumes gestoppt.

Stand 09.10.2026. Nur lokale Prüfwerkzeuge und CI-Konfiguration geändert.
Keine normale Installation, Firmenmigration oder Veröffentlichung.

## Ursache und abgegrenzte Lösung

Die vorherige Jest-Auswahl deklarierte 146 Dateien, entdeckte im normalen
Dateisuchlauf aber nur 145. Die fehlende
`src/services/__tests__/invoiceGenerationService.test.ts` enthält 16 Tests und
war mit `--runTestsByPath` einzeln erfolgreich ausführbar.

Die lokale Windows-Prüfung zeigt den Grund: `fs.readdirSync` mit
`withFileTypes: true` meldet ihren Verzeichniseintrag als symbolische Verknüpfung.
`fs.lstatSync` meldet dagegen eine reguläre Datei; `realpathSync.native` bleibt
beim gleichen Pfad. Die Windows-Attribute enthalten ReparsePoint. Der tatsächlich
von Jest 29.7.0 verwendete Node-Crawler überspringt solche Verzeichniseinträge vor
der Einzeldateiprüfung. Das erklärt, warum ein frischer Cache die Lücke nicht
geschlossen hat. Der konkrete Reparse-Tag und dessen Anbieter wurden nicht geprüft.

`npm run test` verwendet nun `scripts/run-beta-tests.cjs`. Der Befehl prüft zuerst
das vorhandene, unveränderte Testinventar und reicht anschließend jede deklarierte
Datei ausdrücklich über `runTestsByPath` an die installierte Jest-API weiter.
Die Übergabe erfolgt im selben Node-Prozess und hängt nicht von der maximalen
Windows-Befehlszeilenlänge ab. Es wurde keine Testdatei verschoben, kein
Windows-Dateiattribut entfernt und kein Paket aktualisiert.

Das ist eine Absicherung des verbindlichen Beta-Prüfbefehls, keine Reparatur des
Jest-Crawlers: ein direkter `npx jest`-Suchlauf oder der bestehende Watch-Befehl
ist weiterhin nur eine Diagnose und kein vollständiger Freigabenachweis.

## Vollständigkeit ist Teil des Ergebnisses

Vor dem Lauf werden ausschließlich explizite `.test.ts`-/`.test.tsx`-Dateien aus
`src` akzeptiert. Globs, Traversal, Dubletten, fehlende Dateien und Verknüpfungen
aus dem Quellbaum heraus sind gesperrt. Auch `src` selbst darf nicht auf einen
externen Verzeichnisbaum umgelenkt sein. Die vorhandenen 81 Legacy-/Full-Suite-
Dateien bleiben außerhalb dieses bewusst begrenzten Beta-Inventars.

Nach dem Lauf muss die Ergebnismenge genau zum Plan passen. Fehlende,
unerwartete oder doppelte Dateipfade, ungültige Zähler, fehlgeschlagene,
übersprungene, Todo-, abgebrochene oder abgestürzte Tests führen zum Fehlerstatus.
Ein grünes Jest-Zwischenergebnis allein genügt nicht. Eine leere Auswahl ist
kein Erfolg. Der Prüfweg schreibt keine Snapshots um.

Der Beta-Befehl erlaubt nur Optionen für Ausführung und Berichte, etwa
`--runInBand`, `--maxWorkers=2`, `--ci` und die bisher in CI verwendeten
Coverage-Reporter. Optionen für Teilmengen, Konfigurationswechsel, Sharding,
Watch-Modus oder Snapshot-Updates sind dort nicht zulässig. Für gezielte
Entwicklerdiagnosen bleibt `npx jest` verfügbar.

## Einbindung und Aufrufe

```powershell
npm.cmd run test:inventory
npm.cmd run test -- --runInBand
```

`npm.cmd` umgeht die auf diesem Rechner beobachtete Weitergabe-Besonderheit von
`npm.ps1`: `npm test -- --runInBand` gab die Option hier nicht an das Script weiter.
Der Testlauf ohne Option blieb vollständig und wurde trotzdem erfolgreich geprüft.
Direkt ist auch `node scripts/run-beta-tests.cjs --runInBand` möglich.

`test:inventory` führt zusätzlich die Schutztests des Prüfwegs aus.
Das bestehende `quality:beta` nutzt weiterhin `test:inventory` und `test`.
Der Haupt-CI-Coverage-Schritt wurde auf denselben Beta-Befehl umgestellt;
der Desktop-Workflow nutzt ihn bereits über `quality:beta`. Die Änderungen sind
nur lokal vorbereitet: es wurde kein CI-Job gestartet oder Release ausgelöst.

## Abnahme und Grenzen

Zwei echte vollständige Läufe des neuen Befehls haben jeweils alle 146 Suiten /
1.086 Tests einschließlich der Rechnungserzeugung gemeinsam erfolgreich
ausgeführt; zuletzt ausdrücklich mit `--runInBand` und dem abschließenden
Ergebnismengencheck. Alle 12 ergänzten Schutztests bestehen. Sie
prüfen insbesondere ausgelassene Suiten trotz grünem Ergebnis, unerwartete und
doppelte Pfade, übersprungene oder abgebrochene Läufe, fehlerhafte Zähler,
unzulässige Optionen und externe Windows-Junctions.

Der reine Inventarcheck beweist weiterhin nur den Plan;
erst der vollständige Beta-Testlauf und sein abschließender Ergebnismengencheck
beweisen dessen tatsächliche Ausführung.

Diese Prüfung ersetzt keine Datenbank-/JWT-/Windows-Anwendungs- oder echte
SMTP-Abnahme. Ebenso wenig sind damit die gesamte Legacy-Suite, Browser-E2E,
der komplette Build-/Release-Rahmen oder Marktreife nachgewiesen.
`dist/index.html` und die normale `release/win-unpacked/resources/app.asar`
bleiben unverändert.

Historischer Zusatzstand vom 09.10.2026: Der nur lesende Release-Dokumentcheck
blieb rot: die vier vorhandenen
Release-/QA-Dokumente stimmen bei Installergröße, Installer-SHA256 und
`beta.yml`-Release-Date nicht mit dem vorhandenen Installer überein (12 Meldungen).
Diese alten Artefaktangaben wurden hier nicht automatisch überschrieben; der
vorhandene Installer enthält nicht die aktuellen Quellcode-Erweiterungen. Die
Release-Dokumentation muss separat mit klarer Trennung zwischen altem Artefakt
und neuem, künftig abgenommenem Paket korrigiert werden. Es gibt keine
vollständige Release-Freigabe.

Fortsetzung vom 12.10.2026: Der separate [Artefaktabgleich](DESKTOP_RELEASE_PIPELINE.md)
ist korrigiert und gruen. Vier ausdrueckliche Beobachtungsbloecke enthalten die
tatsaechlichen Installer-/Metadatenwerte; alte QA-Berichte bleiben als Historie
erhalten. Zehn neue Schutztests pruefen unter anderem beide SHA512-Felder,
Markergrenzen, unveraenderte historische Angaben, Wiederholbarkeit und die
Verweigerung saemtlicher Fixture-Updates bei einem Gate-Fehler. Das beseitigt
die Dokumentwidersprueche, ist aber keine neue Release-Freigabe. Installer
und normale App-Dateien wurden nicht neu gebaut oder installiert.

Erneuter vollstaendiger Lauf am 12.10.2026 mit `npm.cmd run test -- --runInBand`:
146/146 Suiten und 1.086/1.086 Tests bestanden, keine Auslassungen; auch die
zwoelf Testinventar-Schutztests bestehen. Artefakt-Hygiene und Changeset-Diff
sind gruen. Die separat ausgefuehrte Scope-Pruefung ist weiter rot (elf
Meldungen zu alten Produktseiten-/Quarantaene-Verweisen). Damit ist weder
`quality:beta` noch ein vollstaendiges Installer-Gate als gruen nachgewiesen.

Weitere Fortsetzung am 12.10.2026: Die elf Scope-Meldungen sind durch die
gemeinsamen Kontoseiten und die eng begrenzte zentrale Arbeitsbereichs-Bruecke
behoben; siehe [Modulgrenze](DESKTOP_BETA_IMPORT_GRAPH.md). Die beiden neuen
Suiten sind explizit in Jest und dem Inventarcheck aufgenommen (148 Suiten).
17 gezielte Frontend-Faelle sowie fuenf AST-Schutztests bestehen. Der gezielte
Lint-Lauf ist jetzt Teil von `scope:desktop-beta`. Keine bestehenden
Beta-Suiten wurden entfernt; die 81 Legacy-Suiten bleiben separat.
Typecheck, Scope, Lint und Release-Dokumentabgleich sind gruen. Der separat
ausgefuehrte Import-Closure-Releasecheck blieb zu diesem Zeitpunkt rot: 113 erreichbare
geaenderte Dateien fehlten noch in der historischen Release-Dateizuordnung.
Diese Dateien werden nicht pauschal freigegeben; das gesamte `quality:beta`
oder Installer-Gate ist damit weiterhin nicht als gruen nachgewiesen.

Der anschliessende vollstaendige Lauf am 12.10.2026 hat alle 148 Suiten /
1.103 Tests gemeinsam und ohne Auslassungen bestanden. Die 17 neuen
Frontend-Faelle sind damit nicht nur separat, sondern auch im verbindlichen
Gesamtlauf nachgewiesen. Fuenf AST-, zwoelf Inventar- und zehn Artefakt-
Schutztests bestanden; Installer, Metadaten, normaler Renderer und normale
App-Paketdatei blieben unveraendert. Keine echte Konto-/E-Mail-/Windows-
Abnahme oder Produktfreigabe daraus abgeleitet.

Nachfolgende Zuordnung am 12.10.2026: Der Import-Closure-Check ist jetzt
gruen (380 Quelldateien im konservativen Graphen). Die zuvor 113 fehlenden
Quellen und 57 bereits vorhandenen Testdateien sind einzeln dem Kandidaten
zugeordnet; elf Bereiche referenzieren zusammen 66 unterschiedliche Suiten.
Siehe [Produktumfang und konkrete Pruefluecken](BETA_PRODUCT_SCOPE.md).
14 neue Node-Schutztests bestehen, darunter ein echter CLI-Negativtest in
einem temporaeren Git-Fixture. Ein unbekannter Import muss dort scheitern;
die gleiche Umgebung ohne diesen Import muss bestehen. Der Windows-
Pfadtest deckte beim Entwickeln einen Case-Alias auf; die Pruefung verwendet
deshalb den nativen kanonischen Dateipfad und weist den Alias jetzt ab.
Alle 148 verbindlichen Beta-Suiten muessen ausserdem Teil der exakten
Kandidatenliste sein. Die zugehoerige Negativpruefung verhindert, dass ein
deklarierter Test bei der Dateizuordnung vergessen wird.

Das verbindliche Jest-Inventar bleibt unveraendert bei 148 Suiten; der
oben dokumentierte vollstaendige Lauf mit 1.103 Tests wurde in diesem
reinen Inventar-/Guard-Schritt nicht erneut ausgefuehrt. Inventar-Schutztests,
Artefaktabgleich und -Hygiene sowie die dokumentierte Changeset-/Diff-
Pruefung bestehen erneut. Kein neues Paket oder Windows-/DB-/Mailnachweis;
das gesamte `quality:beta` und Installer-Gate wurden nicht neu ausgefuehrt.

## Projekt-/Kontowechsel-Haertung vom 12.10.2026

Der nachfolgende verbindliche Gesamtlauf mit
`npm.cmd run test -- --runInBand` hat alle **152 Suiten / 1.178 Tests**
ausgefuehrt und bestanden, ohne uebersprungene Suiten oder Tests. Drei neue
Suiten fuer ProjectService, Projekt-API-Adapter und echtes Anlageformular
sowie die bisher separat gefuehrte Projekt-Hook-Suite sind jetzt in beiden
verbindlichen Inventaren enthalten. Keine bisherige Beta-Suite wurde entfernt;
die Zahl der separat verbleibenden Legacy-Suiten sinkt von 81 auf 80.

Die vier Projekt-Suiten und die erweiterte Projektseite pruefen unter anderem
API-Fehler ohne lokalen Ersatzspeicher, Verzicht auf automatische
Schreibwiederholung, Firmen-/Benutzer-/Rollen-Cachetrennung, gesperrte Zugriffe
ohne aktive Firmenanmeldung, schnelle doppelte Submits, Eingabevalidierung,
spaete Antworten nach Kontowechsel/Unmount und einen fehlgeschlagenen Refresh
nach bereits bestaetigter Speicherung. Eine nicht unterstuetzte zentrale
Archivierung zeigt einen Fehler statt eines Scheinerfolgs.

Typecheck, normaler Lint und das erweiterte Scope-Gate mit gezieltem
Projekt-Lint und fuenf AST-Schutztests bestanden. API, IndexedDB und Auth
werden in diesen Tests synthetisch ersetzt; ein echter Backend-/JWT-/
Mandanten-/Windows-/Versandnachweis ist das nicht. Insbesondere speichert
das Projekt-Backend bei Anlage Enddatum, Standort und Beschreibung noch
nicht vollstaendig. Status-/Nullbudget-/Statistik- und Archivvertraege bleiben
offen; siehe [konkrete Grenzen](BETA_PRODUCT_SCOPE.md#projektanlage-und-kontowechsel-nachfolgende-haertung).
Kein gesamtes `quality:beta` oder Installer-Gate ausgefuehrt und keine
Veroeffentlichung, Installation oder Firmenmigration vorgenommen.

Abschliessend bestanden die 14 Produktzuordnungs-, zwoelf Inventar- und zehn
Artefakt-Schutztests sowie Import-Closure (380 Quellen), Changeset-Diff,
Artefakt-Hygiene und der nur lesende Release-Dokumentabgleich. Der separate
Staging-Check meldet keine vorgemerkten Dateien, keine Commit-Abnahme.
SHA256 von Installer, `beta.yml`, `dist/index.html` und normaler `app.asar`
stimmen unveraendert mit dem vorherigen Stand ueberein. Das vorhandene Paket
enthaelt die hier geaenderten Quellen dadurch nicht automatisch.

## Nachfolgender Projekt-Backend-Vertrag vom 12.10.2026

Der nachfolgende vollstaendige Frontend-Lauf hat alle 152 Suiten / 1.187 Tests
ausgefuehrt und bestanden, ohne Auslassungen. Neun neue Anlage-/Anzeige-/
Validierungsfaelle erweitern die vorhandene Projekt-Suite; kein Test wurde
aus dem Inventar entfernt. Die fuenf gezielten Projekt-Suiten bestehen mit
90 Tests. Normaler und gezielter Lint, Typecheck und Scope-Gate bestehen.

Separat bestehen 35 Projektservice-Tests einschliesslich 23 neuer Domain-/
Produktionshandler-HTTP-Vertraege. `quality:project-service` prueft auch
Dienst, Testquellen und den isolierten DB-Pruefcode ohne Build-Ausgabe.
Zwei vollstaendige native PostgreSQL-Laeufe bestaetigen die additive Migration
mit erhaltenem historischem Testprojekt, echte Prisma-/HTTP-Schreib-/Lesewege,
fremde Firmenabweisung und unveraendertes Wiederholungs-Deploy. Run-eigene
Testcluster wurden entfernt; keine vorhandene Datenbank migriert. Details und
Grenzen: [Projektvertrag](PROJECT_DETAILS_CONTRACT.md).

Damit sind Enddatum, Standort/Beschreibung und Status-/Nullbudget-Vertrag im
Quellcode und isolierten DB-Lauf nachgewiesen. Archivierung, echte Aufgaben-
Statistik, JWT-/Gateway-, Browser-/Windows-/Telefon- und bestehende Firmen-
Upgrade-Abnahme bleiben offen. Kein gesamtes `quality:beta`/Installer-Gate,
kein neuer Build, keine externe CI-Ausloesung oder Veroeffentlichung.

## Nachfolgendes Projektarchiv und echte Nachweiszaehler vom 12.10.2026

Die fuenf Projekt-Suiten bestehen jetzt mit 126 Tests, der Projektservice mit
41 Tests. Neu geprueft sind reversible und wiederholungssichere Archivaktionen,
erhaltener kaufmaennischer Status, strikte Firmen-/Rollenbindung, Doppelklick,
Kontowechsel/Unmount, unbestaetigte Speicherung gegen bestaetigte Speicherung
mit Refreshfehler, Archivfilter/Wiederherstellung und persoenliche gegen
projektweite Termin-/Arbeitszeitzaehler. Unvollstaendige Statistikdaten werden
abgewiesen; fehlende Aufgaben-/Team-/Fortschrittswerte sind keine Nullen.

Zwei eigene native PostgreSQL-Prueflaeufe bestaetigen beide additiven Projekt-
Migrationen, unveraenderte Altspalten, echte HTTP-/Prisma-Archiv-/Restore-
Rundlaeufe, PROJECT-/SELF-Zaehler und unveraendertes Wiederholungs-Deploy.
Die temporaeren Cluster und synthetischen Testdaten sind entfernt.
Vorherige Fixture-/Dropdown-Testprobleme und Korrekturen sind im
[Projektvertrag](PROJECT_DETAILS_CONTRACT.md) dokumentiert. Keine Schutzregel
abgeschwaecht und kein Test aus der verbindlichen Auswahl entfernt.

Kein vorhandener Firmenbestand oder normales Installer-Paket wurde migriert
oder erneuert. JWT-/Gateway-, Browser-/Windows-/Telefon- und echte Firmen-
Upgrade-Abnahme bleiben offen. Zentrale Aufgaben-/Team-/Fortschrittsplanung
ist weiterhin nicht durch die Nachweiszaehler ersetzt.

Der abschliessende vollstaendige Nachlauf fuehrte alle 152 Beta-Suiten /
1.223 Tests erfolgreich aus, ohne uebersprungene Tests. Ein vorheriger
vollstaendiger Zwischenlauf bestand mit 1.221 Tests; die zwei zusaetzlichen
Gast-/Wiederherstellungsfaelle wurden im abschliessenden Lauf mitgeprueft.
Typecheck, normaler/gezielter Lint und Scope-Gate bestehen. Die Projektseite
selbst ist nun auch verbindlicher Teil von `lint:project-safety`.

Auch 14 Produktzuordnungs-, zwoelf Inventar- und zehn Artefakt-Schutztests,
Import-Closure mit 380 Quellen, beide Changeset-Diff-Pruefungen,
Artefakt-Hygiene und nur lesender Release-Dokumentabgleich bestehen.
SHA256 von Installer, `beta.yml`, `dist/index.html` und normaler `app.asar`
sind unveraendert. Keine Dateien vorgemerkt oder committed; kein gesamtes
Build-/Installer-/JWT-Gate oder externer CI-Lauf daraus abgeleitet.

## Zentrale Projektteams: Nachlauf vom 14.10.2026

Alle 153 verbindlichen Beta-Suiten / 1.253 Tests wurden erfolgreich und ohne
Auslassungen ausgefuehrt. Eine neue direkte Team-Oberflaechensuite mit 20
Faellen sowie zehn neue Faelle in vorhandenen Projekt-Suiten erweitern den
Plan; kein bisheriger Test wurde entfernt. Die sechs gezielten Projektsuiten
bestehen mit 156 Tests, der Projektservice mit 51 Tests einschliesslich zehn
neuer Produktionshandler-HTTP-Teamvertraege.

Geprueft sind echte zentrale Zuordnung, Entfernen/Wiederaufnehmen, aktuelle
Versionen, persoenliche Sicht statt fremder Mitglieder, Doppelklick und spaete
Schreibantworten nach Kontowechsel/Unmount. Unbestaetigte Schreibausgaenge
werden von bestaetigter Speicherung mit fehlgeschlagenem Neuladen getrennt.
Ungueltige Team-/Statistikantworten werden nicht als Null-Team ausgegeben.

Zwei vollstaendige eigene native PostgreSQL-Laeufe prueften die additive
Team-/Journal-Migration mit Altdatenerhalt, echte Prisma-/HTTP-Schreib-/Lesewege,
Wiederholungs-Deploy, Journal-UPDATE-/DELETE-Abweisung, Firmen-Fremdschluessel
und aktive Teamzaehler einschliesslich inaktivem Konto. Testcluster und
synthetische Daten wurden entfernt; keine vorhandene Firma migriert.

Frontend-/Dienst-/Test-/Pruefcode-Typecheck, normaler/gezielter Lint, Scope-Gate
mit fuenf AST-Schutztests, 14 Produktzuordnungs-, zwoelf Inventar- und zehn
Artefakt-Schutztests bestehen. Import-Closure: 381 Quellen; Produktzuordnung:
115 Quellen und 71 unterschiedliche Evidenz-Suiten. Beide Changeset-Diffs,
Artefakt-Hygiene und der nur lesende Release-Dokumentabgleich bestehen.

Kein normaler Build oder Installer erneuert; Installer, `beta.yml`,
`dist/index.html` und normale `app.asar` sind SHA256-identisch. Keine Dateien
vorgemerkt/committed, keine externe CI-Ausloesung oder Veroeffentlichung.
Dies ersetzt keine JWT-/Gateway-, reale Web-/Windows-/Telefon- oder bestehende
Firmen-Upgrade-Abnahme. Aufgaben-/Gantt-/Kapazitaetsplanung bleibt offen.

## Zentrale Aufgaben und Puffer: Nachlauf vom 14.10.2026

Alle 155 verbindlichen Beta-Suiten / 1.295 Tests wurden erfolgreich und ohne
Auslassungen ausgefuehrt. Zwei neue Suiten pruefen Aufgaben-API (13 Faelle)
und die zentrale Aufgabenoberflaeche mit echten scoped Hooks (23 Faelle).
Sechs weitere Faelle in vorhandenen Seiten-/API-Suiten pruefen Einstiege und
Statistikversion 3; kein bisheriger Test wurde entfernt. Acht gezielte
Projektsuiten bestehen mit 198 Tests, der Projektservice mit 61 Tests.

Geprueft sind Datums-/Kalendertagspuffer, aktive Projektteam-Zuordnung,
Anlage-Replay, versionierte Umplanung/Statuswechsel samt Historie, persoenliche
Sicht, fehlende/fremde Rechte, Archiv-Schreibsperre und ehrliche Aufgabenzaehler
statt erfundenem Baufortschritt. Die Clientpruefungen decken Entwurfs-
Wiederherstellung, Schliessen-Rueckfrage, Doppelklick, veraltete Versionen,
unklare Anlage gegen bestaetigtes Speichern mit Refreshfehler und spaete
Antworten nach Kontowechsel/Unmount ab. Ein einfacher Zeitstrahl trennt Plan
und Puffer; dies ist keine Abhaengigkeits-/Kapazitaets-Gantt-Abnahme.

Zwei vollstaendige eigene native PostgreSQL-Laeufe prueften additive Aufgaben-
und Journalmigrationen, historische Projektdaten, Prisma-/HTTP-Rundlaeufe,
Anlage-Idempotenz, PROJECT-/SELF-Zaehler, Firmen-/Projekt-Fremdschluessel,
Journal-UPDATE-/DELETE-Abweisung und unveraendertes Wiederholungs-Deploy.
Die temporaeren Cluster und synthetischen Daten sind entfernt. Der Prueflauf
nutzt nun ausdruecklich den aktuellen Projektservice-Quellpfad, damit keine
alte gebaute Datenbankbibliothek ohne neuen Task-Enum geladen wird; Details im
[Projektvertrag](PROJECT_DETAILS_CONTRACT.md#zentrale-aufgaben-und-puffer-vom-14102026).

Frontend-/Dienst-/Test-/Pruefcode-Typecheck, normaler/gezielter Lint, Scope-Gate
mit fuenf AST-Schutztests, 14 Produktzuordnungs-, zwoelf Inventar- und zehn
Artefakt-Schutztests bestehen. Import-Closure: 383 Quellen; Produktzuordnung:
117 Quellen / 73 unterschiedliche Evidenz-Suiten. 80 Legacy-Suiten bleiben
ausserhalb der verbindlichen Beta-Auswahl.

Kein gesamtes Build-/Installer-/JWT-Gate, keine neue Veroeffentlichung, keine
vorhandene Firma migriert. Echte JWT-/Gateway-, Web-/Windows-/Telefon- und
Firmen-Upgrade-/Restore-Abnahme bleiben offen. Die Kalenderplanung braucht
weiterhin Vorgaengerbeziehungen, Arbeitskalender und Kapazitaetspruefung.

Abschliessend bestehen beide Changeset-Diff-Pruefungen und die Artefakt-Hygiene.
Installer, `beta.yml`, `dist/index.html` und normale `app.asar` sind weiterhin
SHA256-identisch zum Ausgangsstand. Keine Dateien vorgemerkt oder committed.

## Aufgaben-Vorgaenger: Nachlauf vom 14.10.2026

Alle 155 verbindlichen Beta-Suiten / 1.315 Tests bestehen ohne Auslassungen.
20 neue Faelle erweitern die vorhandene Aufgaben-API-/Oberflaechensuite;
es wurde keine Suite entfernt, verengt oder uebersprungen. Drei gezielte
Suiten bestehen mit 78 Tests, der Projektservice mit 68 Tests, davon sieben
neue Vorgaenger-/Graph-/Statusfaelle. Aufgabenlisten-Vertrag jetzt Version 2;
Statistikversion 3 bleibt unveraendert. Quellzuordnung bleibt 117/73,
Import-Closure 383 Quellen und separates Legacy-Inventar 80 Suiten.

Geprueft: Puffer plus Folgetag, DST und Kalendergrenze, aktive/offene/stornierte
Vorgaenger, direkte/indirekte Kreise, Fremdprojekt/Firma, persoenliche
aggregierte Sicht ohne fremde IDs, Statusfreigabe, Journal-Snapshots,
unveraenderte Nachfolgertermine und -historie, Anlage-Replay, unveraenderte
Beziehung als No-op, eindeutige Auswahl/Entfernen und Entwurfswiederherstellung
auch bei einem inzwischen widerspruechlichen Graph.

Zwei abschliessende eigene native PostgreSQL-Laeufe prueften die additive
Beziehungsmigration, historische Projektdaten, echte Prisma-/HTTP-Aktionen,
SQL-Fremdschluessel-/Kreis-/UPDATE-Schutz, Repeatable-Read-Abweisung und
gleichzeitige gegensaetzliche Verknuepfungen (genau eine bestaetigt, eine
abgewiesen), Status-/Pufferregeln, persoenliche Sicht und unveraendertes
Wiederholungs-Deploy. Testcluster und synthetische Daten wurden entfernt.
Ein frueherer isolierter Zwischenlauf bestand ebenfalls; die zwei abschliessenden
Laeufe enthalten den ergaenzten Schutz gegen veraltete Repeatable-Read-Snapshots.

Frontend-/Dienst-/Test-/Pruefcode-Typecheck, normaler/gezielter Lint, Scope-Gate
einschliesslich fuenf AST-Schutztests, 14 Produktzuordnungs-, zwoelf Inventar-
und zehn Artefakt-Schutztests bestehen. Artefaktabgleich ist nur lesend;
Installer, `beta.yml`, `dist/index.html` und normale `app.asar` sind zum
Ausgangsstand SHA256-identisch. Keine Dateien vorgemerkt/committed, keine
vorhandene Firma migriert, keine externe CI-Ausloesung oder Veroeffentlichung.

Dies ersetzt weder Arbeitskalender/automatische Planung/kritischen Pfad/
Kapazitaeten noch gemessene Bauleistung, echte JWT-/Gateway-/Web-/Windows-/
Telefon- oder vorhandene Firmen-Upgrade-/Restore-Abnahme. Kein gesamtes
Build-/Installer-/Produktions-Gate aus den synthetischen Tests ableiten.

## Projekt-Arbeitskalender: Nachlauf vom 14.10.2026

Alle 155 verbindlichen Beta-Suiten / 1.339 Tests bestehen ohne Auslassungen.
24 neue Faelle erweitern die vorhandenen Aufgaben-API-/Oberflaechensuiten;
keine Suite entfernt, uebersprungen oder enger ausgewaehlt. Drei gezielte
Suiten bestehen mit 102 Tests. 77 Projektservice-Tests bestehen einschliesslich
neun neuer Kalender-Domain-/HTTP-Faelle und Dienst-/Test-/Pruefcode-Typecheck.

Geprueft sind explizite Wochen-/Datumsausnahmen, freie und zusaetzliche
Arbeitstage, DST/Schaltjahr/Kalendergrenze, alte Kalendertagsbedeutung,
Arbeitstagspuffer, gemischte Folgeaufgabenmodi, freie Start-/Endtagwarnungen,
veraltete Kalender-/Aufgabenversionen, Rollen-/Firmenbindung, unveraenderte
Aufgabentermine/-historie, Journal-Snapshots mit damaligem Kalenderstand
und Pufferende, Anlage-Replay und readonly Kalenderprojektion.

Die Kalenderoberflaeche verwendet echte scoped Hooks mit synthetischem API.
Tests decken staged Datumsausnahmen, Duplikate/fehlende Wochentage,
Schliessen-Rueckfrage, typisierten Zwischenentwurf, parallel gesperrte Formen,
Doppelklick, unbestaetigte Speicherung gegen bestaetigte Speicherung mit
Refreshfehler, veraltete Entwuerfe und spaete Antworten nach Kontowechsel/
Unmount ab. Ein aufgedeckter Fehler ist behoben: ein Refreshfehler unmountet
den Kalendereditor nicht mehr und verliert nicht dessen Speicherhinweis.
Letzter Firmenstand wird ausdruecklich als veraltet gezeigt, Eingaben bleiben,
Schreiben ist bis erfolgreichem Neuladen gesperrt. Der Test prueft das direkt.

Drei eigene native PostgreSQL-Laeufe bestehen. Der abschliessende prueft
alle ergaenzten SQL-Datums-/Archivfaelle. Echte Kalenderanlage/-pflege,
Prisma-/HTTP-Modus-/Pufferdaten, konkurrierende Kalender-/Graphaenderungen,
SQL-Fremdschluessel-/Plan-/Journal-Schutz, Altdatenerhalt und unveraendertes
Wiederholungs-Deploy sind nachgewiesen. Eigene Cluster und synthetische Daten
sind entfernt; keine vorhandene Firmen-/Auth-Datenbank angepasst.

Frontend-Typecheck, normaler/gezielter Lint, Scope-Gate mit fuenf AST-
Schutztests, 14 Produktzuordnungs- und zwoelf Inventartests bestehen. Neue
Kalenderquelle ist ausdruecklich zugeordnet und im Projekt-Lint enthalten:
118 Quellen / 73 unterschiedliche Evidenz-Suiten; Import-Closure 384 Quellen;
155 verbindliche und 80 separate Legacy-Suiten. Aufgabenlisten-Version 3,
Statistikversion 3 unveraendert. Installer, `beta.yml`, `dist/index.html` und
normale `app.asar` bleiben SHA256-identisch. Keine Dateien vorgemerkt/committed,
keine normale Build-/Installer-Erneuerung oder externe Veroeffentlichung.

Dies ersetzt keine reale JWT-/Gateway-/Web-/Windows-/Telefon- oder vorhandene
Firmen-Upgrade-/Restore-Abnahme, keinen automatischen Feiertagsimport,
Schicht-/Urlaubs-/Stundenkapazitaetsvertrag, kritischen Pfad oder gemessenen
Baufortschritt. Kein gesamtes Build-/Installer-/Produktions-Gate ableiten.

Abschliessend bestehen beide Changeset-Diff-Pruefungen, Artefakt-Hygiene und
der nur lesende Release-Dokumentabgleich einschliesslich zehn Schutztests.

## Planstunden und firmenweite Kapazitaeten: Nachlauf vom 14.10.2026

Alle 157 verbindlichen Beta-Suiten / 1.384 Tests bestehen ohne Auslassungen.
45 neue Faelle und zwei neue direkte Suiten erweitern die Auswahl; keine
vorhandene Suite entfernt, uebersprungen oder enger ausgewaehlt. Sechs gezielte
Frontend-Suiten bestehen mit 167 Tests. 91 Projektservice-Tests einschliesslich
14 neuer Planstunden-/Kapazitaetsfaelle und erweiterter Dienst-/Test-/
Pruefcode-Typecheck bestehen. Frontend-Typecheck, normaler/gezielter Lint,
Scope-Gate mit fuenf AST-Schutztests, 14 Produktzuordnungs- und zwoelf
Inventartests bestehen.

Geprueft sind unbekannte gegen ausdrueckliche Nullstunden, minutengenaue
Eingaben/Grenzen, alte Anlage-Fingerprints, unveraenderliche Snapshots,
firmenweit einmalige Tagesbudgets, Datumsausnahmen, zwei Projektlasten,
taegliche statt saldierte Ueberlastung und offene/unzugewiesene/nicht
terminierbare Arbeit. Die gleichmaessige Verteilung ist ueber den gesamten
Aufgabenzeitraum stabil: kleiner Fensterausschnitt, Wochenenden, Zusatz-/
Fehltage, Restminuten und DST aendern die Gesamtbedeutung nicht. Kalender
werden einmal je Projekt gebuendelt geladen; fehlende Quellen und Grenzen
fuehren zu Fehlern statt stiller Teilrechnung.

Die Kapazitaetsoberflaeche verwendet echte scoped Hooks mit synthetischem API.
Direkte Tests pruefen alle sieben bewussten Tageswerte ohne 40-Stunden-
Standard, staged Datumsausnahmen, Entwurfswiederherstellung/Schliessen-
Rueckfrage, parallele Formularsperre, Doppelklick, unbestaetigte Speicherung,
bestaetigte Speicherung mit Refreshfehler, Versionskonflikte und spaete
Antworten nach Kontowechsel/Unmount. Lesefehler lassen Eingaben stehen;
veraltete Antworten sind sichtbar markiert und nicht schreibbar. SELF gibt
weder fremde Personendaten noch Managementgruende frei. Aufgaben-, Kalender-,
Team-, Profil- und bestaetigte Archiv-/Restore-Aenderungen erneuern die
accountgebundenen firmenweiten Kapazitaets-Caches.

Vier eigene native PostgreSQL-Laeufe bestehen, der abschliessende mit
optimierter Minutenrechnung und gemischten Arbeits-/Kalendertagsaufgaben.
Echte Prisma-/HTTP-Planminuten, firmenweite Profile, Last aus zwei Projekten,
SELF, Archiv-/Restore-Auswirkung, konkurrierende Profilupdates (genau eine
Bestaetigung/ein Konflikt), SQL-Minuten-/Datums-/Firmen-/Journal-Schutz,
Altdatenerhalt und unveraendertes Wiederholungs-Deploy sind nachgewiesen.
Ein vorheriger isolierter Lauf scheiterte am falschen Team-Anlagewert des
Tests; das Fixture verwendet nun den vorhandenen Version-null-Vertrag.
Keine Schutzregel wurde abgeschwaecht. Eigene Cluster und synthetische
Daten sind entfernt; vorhandene Anwendungsdatenbanken blieben unangetastet.

Produktzuordnung jetzt 120 Quellen / 75 unterschiedliche Evidenz-Suiten,
Import-Closure 386 Quellen und weiterhin 80 separate Legacy-Suiten.
Aufgabenlisten-Version 4, eigener Kapazitaetsvertrag Version 1 und Statistik-
version 3 unveraendert. Migration, Backend und Client muessen vor einem
Firmen-Rollout koordiniert eingefuehrt werden. Keine normale Build-/Installer-
Erneuerung oder externe Veroeffentlichung.

Die Tagesverteilung ist eine Planannahme, keine exakte Schichtbelegung,
historische Personalabrechnung oder gemessene Ist-Leistung. Reale JWT-/
Gateway-/Web-/Windows-/Telefon-, fachliche Personal-/Plan-Ist- und vorhandene
Firmen-Upgrade-/Restore-Abnahme bleiben offen. Kein gesamtes Build-/Installer-/
Produktions-Gate und kein Fehlerfreiheitsversprechen aus den Tests ableiten.

Abschliessend bestehen beide dokumentierten Changeset-Diff-Pruefungen,
Artefakt-Hygiene und der nur lesende Release-Dokumentabgleich mit zehn
Schutztests. Installer, `beta.yml`, `dist/index.html` und normale `app.asar`
sind zum Ausgangsstand SHA256-identisch. Keine Dateien vorgemerkt/committed,
keine bestehenden Firmendaten migriert und keine externe CI ausgeloest.

## Projekt-Stundenbudget und Ist-Zeit: Nachlauf vom 15.10.2026

Alle 159 verbindlichen Beta-Suiten / 1.433 Tests bestehen ohne Auslassungen.
49 neue Faelle, darunter zwei neue direkte Suiten; keine vorhandenen Tests
entfernt, uebersprungen oder enger ausgewaehlt. Die Laufpruefung bestaetigt
die exakte deklarierte Ergebnismenge, nicht nur die Jest-Zusammenfassung.

Sechs gezielte Frontend-Suiten / 142 Tests bestehen, darunter zwei neue
direkte API-/UI-Suiten mit 44 Faellen und fuenf zusaetzliche Cache-/
Bestaetigungsfaelle. 101 Projektservice-Tests, davon zehn neue Domain-/HTTP-
Faelle, und erweiterter Frontend-/Dienst-/Test-/Pruefcode-Typecheck bestehen.
Der Stundenvergleich ist ein eigener nur lesender Vertrag Version 1 auf
vorhandenen Aufgaben-/Zeitmodellen, ohne neue Migration oder Firmen-Rollout.

Geprueft sind aktuelle vollstaendige/teilweise/fehlende/ausdruecklich null
Aufgabenbudgets, erledigte und zukuenftige Aufgaben, getrennte Freigabe-/
Offen-/Stornowerte, exakter Verbrauch/Restbudget/Abweichung, Werte ueber
100 Prozent, Monatsabstimmung nach Leistungsdatum, ungueltige Quellen/
Duplikate/harte Mengenlimits, Quellenmerkmale und Rollen-/Firmen-/Projektsicht.
USER sieht nur eigene aktuelle Aufgaben und eigene Projektzeiten, keine
fremden IDs/Titel/Personen oder Kostensaetze. Das Projektbudget ist kein
Soll bis heute, Restaufwand, Angebotsbaseline oder Baufortschritt. Es gibt
keine automatisch erfundene Aufgaben-Ist-Zuordnung.

Direkte Oberflaechentests pruefen fehlende Planwerte, explizite Nullwerte,
Monatsnachweise, SELF, Kontext-/Rollen-/Projektwechsel und spaete Antworten
nach Unmount, fehlerhafte Erstabfrage ohne Nullfallback, veraltet markierte
Weiteranzeige nach Refreshfehler sowie explizite Wiederherstellung.
Bestaetigte Task-Schreibvorgaenge und Zeiterfassung/Freigabe/Storno erneuern
den gleichen accountgebundenen Stundenvergleich. Bestaetigte Freigabe
erneuert auch bei nachfolgendem Arbeitszeit-Listenfehler; unbestaetigter
Storno behauptet keine Speicherung. Alte Callback-Kontexte erneuern nach
Kontowechsel/Unmount keinen fremden Cache.

Ein eigener nativer PostgreSQL-Lauf besteht: echte Prisma-/HTTP-Aufgaben-/
Zeitquellen, unterschiedliche Firmen/Projekte, unvollstaendiger und bekannter
Plan, freigegebene/offene/stornierte Zeiten, Monatswerte, SELF, Archiv/Restore
und die bestehende additive Upgrade-/Altdatenerhalt-/Repeat-Deploy-Strecke.
Eigener Cluster und synthetische Daten wurden entfernt. Vorhandene Firmen-/
Auth-Datenbanken, normale Build-/Installer-Artefakte blieben unangetastet.

Normaler/gezielter Lint und Scope-Gate mit fuenf AST-Schutztests, 14 Produkt-
zuordnungs- und zwoelf Inventartests bestehen. Produktzuordnung: 122 Quellen /
77 unterschiedliche Evidenz-Suiten, Import-Closure 388 Quellen, 159 explizite
Beta-Suiten und unveraendert 80 separate Legacy-Suiten. Beide Changeset-Diff-
Pruefungen, Artefakt-Hygiene und lesender Release-Dokumentabgleich mit zehn
Schutztests bestehen. Installer, `beta.yml`, `dist/index.html` und normale
`app.asar` sind zum Ausgangsstand SHA256-identisch. Keine Dateien vorgemerkt/
committet oder externe CI ausgeloest.

Die gezielten/synthetischen Pruefungen ersetzen keine echte JWT-/Gateway-/
Web-/Windows-/Telefon- oder vorhandene Firmen-Upgrade-/Restore-Abnahme,
keine kaufmaennische Stunden-/Kostenabstimmung, eingefrorene Planbasis,
aufgabenbezogene Zeiterfassung oder Restaufwandsprognose. Kein gesamtes
Build-/Installer-/Produktions-Gate oder Fehlerfreiheitsversprechen ableiten.

## Ausdrueckliche Aufgaben-Zeitzuordnung: Nachlauf vom 15.10.2026

Alle 161 verbindlichen Beta-Suiten / 1.481 Tests bestehen ohne Auslassung.
48 neue Faelle, darunter zwei neue direkte Suiten; keine bestehende Suite
entfernt oder enger ausgewaehlt. Sieben gezielte Suiten / 161 Tests bestehen,
auch nach der abschliessenden strukturellen Hook-Abhaengigkeitskorrektur.
111 Projektservice-Tests, davon zehn neue Domain-/Produktionshandler-HTTP-
Faelle, samt erweitertem Dienst-/Test-/Pruefcode-Typecheck bestehen.

Geprueft: ausdruecklicher optionaler Aufgabenbezug bei Anlage, kompatible
alte null/fehlend-Replays, geaenderter Bezug als Konflikt, kein Ueberschreiben
bei Freigabe/Storno, aktive eigene Aufgabe/Teamzuordnung fuer USER und
Fuehrungsnachtraege fuer andere aktive Mitarbeiter. Fremdprojekt/-firma,
stornierte Aufgaben, falscher Mitarbeiter, entfernte Mitgliedschaft, Archive,
mass assignment und fehlerhafte/uebergrosse Quellen bleiben gesperrt.

Aufgabenstunden stimmen mit sichtbaren, unzugeordneten und undurchsichtig
ausserhalb der aktuellen SELF-Sicht liegenden eigenen Zeiten exakt ab;
keine Doppelzaehlung oder fremden Aufgabenkennungen/Titel/Finanzdaten.
Fehlender Plan, explizite Null, Storno mit erhaltenem Nachweis und begrenzte
Tabellenanzeige sind geprueft. Eigene Zeiten sind ein Teilnachweis, kein
vollstaendiger Team-Ist-Vergleich oder Restaufwand.

Direkte UI-Tests pruefen bewusste Minuten/optional gewaehlte Aufgabe, keine
stornierten Optionen, erlaubte unzugeordnete Erfassung bei Aufgaben-Lesefehler,
geschuetzten Schliessvorgang, typed scoped Draft mit gleichem Anlageschluessel
nach unbestaetigter Anlage/Unmount, wiederhergestellte unverfuegbare Aufgabe,
bewusste Entfernung des Bezugs, synchrone Doppelklicksperre und spaete
Bestätigung nach Rollen-/Kontowechsel/Unmount. Finanzielle Erfassung ist in
der UI ADMIN/MANAGER vorbehalten; Mitarbeiter-Selbstbedienung bleibt offen.

Zwei eigene native PostgreSQL-Laeufe bestehen. Historische Arbeitszeit wurde
vor der Migration angelegt und bleibt danach null-zugeordnet/sonst unveraendert.
Echte Prisma-/HTTP-Aufgabenbindung, Freigabe/Storno, unveraenderliche Quelle,
zusammengesetzte Fremdschluessel/Loeschschutz, SELF nach Neuzuordnung und
Archivschutz sind nachgewiesen. Der letzte Lauf prueft gleichzeitige Anlage-
wiederholung (ein Datensatz, 201/200). Wiederholungs-Deploy veraendert weder
Migrationen noch historische/verknuepfte Nachweise. Cluster/synthetische Daten
entfernt; vorhandene Firmen-/Auth-Datenbanken blieben unangetastet.

Finanzielle Arbeitszeitliste Version 2, SELF-Liste unveraendert Version 1
ohne Aufgaben-ID/Finanzwerte. Aufgabenstundenvertrag Version 1; bisherige
Projektstunden-, Aufgaben-, Kapazitaets- und Statistikvertraege unveraendert.
Additive Migration, Backend und Client koordiniert ausrollen, nicht aus den
isolierten Pruefungen eine vorhandene Firmenfreigabe ableiten. Keine normale
Build-/Installer-Erneuerung oder externe Veroeffentlichung.

Produktzuordnung: 124 Quellen / 79 unterschiedliche Evidenz-Suiten, Import-
Closure 390 Quellen, 161 Beta- und unveraendert 80 separate Legacy-Suiten.
Ein angepasstes Arbeitszeit-Testfixture steht zusaetzlich in der Basisliste.
Lint-/Typecheck-/Scope-, Produkt-/Import-/Inventar-, Changeset- und Artefakt-
Pruefungen sowie echte JWT-/Web-/Windows-/Telefon- und Firmen-Upgrade-/
Restore-Abnahmen bleiben unterschiedlich zu bewerten. Synthetische Tests
sind kein Fehlerfreiheits- oder Marktfreigabeversprechen.

Abschliessend bestehen Frontend-Typecheck, normaler/gezielter Lint ohne neue
Warnungen, Scope-/Produkt-/Import-/Inventar-Gates, beide dokumentierten
Changeset-Diff-Pruefungen und Artefakt-Hygiene. Lesender Release-Dokument-
abgleich mit zehn Schutztests besteht. Installer, `beta.yml`, `dist/index.html`
und normale `app.asar` bleiben SHA256-identisch zum Ausgangsstand. Keine
Dateien vorgemerkt/committet, keine bestehende Firma migriert oder CI ausgeloest.

## Eigene Mitarbeiter-Zeiterfassung: Nachlauf vom 16.10.2026

Alle 163 verbindlichen Beta-Suiten / 1.540 Tests bestehen ohne Auslassung.
59 neue Faelle gegenueber 161 / 1.481, zwei neue explizite Suiten; keine
bestehende Suite entfernt. 80 Legacy-Suiten bleiben separat. Der erste
Gesamtlauf bestand mit 1.539 Tests; nach zusaetzlichem Inhaltsabgleich bei
Wiederherstellung besteht der abschliessende Gesamtlauf mit 1.540 Tests.
Vier gezielte API-/UI-/Aufgaben-/Hook-Suiten pruefen 127 Faelle.

Geprueft: exakter kostenfreier SELF-Vertrag, Firma/Betrachter/Projekt/Personal-
Identitaet, fremde/finanzielle Zusatzfelder, Summen/Status/Daten/Dubletten,
eigene optionale Aufgabenwahl, minutengenaue Eingabe ohne Pauschalstunden,
neue USER-Buchung nur mit aktiver Projektmitgliedschaft. Ungeklaerte Anlage
behaelt Inhalt/Schluessel, bewusste identische Wiederholung, Doppelklickschutz,
Nachweisabgleich nur bei gleichem Inhalt. Ein fehlender Nachweis entsperrt
nicht. Guarded Close/Restore, Stornoentwurf mit Grund/Version, veraltete
Freigabe, Lesefehler, bestaetigter Schreibvorgang bei Refreshfehler und spaete
Kontowechsel-/Unmount-Antworten sind enthalten. Eigene Erfassung blockiert
parallele Aufgaben-/Kalender-/Kapazitaetsformulare. Cache-Checks umfassen
Aufgaben-/Projektstunden, Statistik und persoenliche Auswahlmoeglichkeiten.

116 Projektservice-Tests bestehen, davon fuenf neue Produktionshandler-
HTTP-Faelle fuer persoenliche Projektion, aktive Identitaet, Auswahl/Summen,
Mitgliedschaft/Archiv, historischen Replay, eigene offene Stornierung,
fremde Personen, Fehler und Mengenlimits. Erweiterter Dienst-/Test-/Pruefcode-
Typecheck besteht. Ein erfolgreicher eigener nativer PostgreSQL-Lauf prueft
das Ganze gegen echte eigene Tabellen/Transaktionen/Fremdschluessel sowie
bestehende Upgrade-/Replay-/Planungssicherungen. Zwei vorherige Erweiterungs-
versuche stoppten an ungeltigen Testfixture-Kontexten/Payloads; die Fixtures
wurden korrigiert, Guards blieben unveraendert. Jeder Testcluster wurde
entfernt; vorhandene Anwendungsdatenbanken blieben unangetastet.

Aktuelles Inventar 126 Produktquellen / 81 unterschiedliche Evidenz-Suiten,
Import-Closure 392 Quellen. Frontend-Typecheck, normaler und gezielter Lint,
Scope-/Produkt-/Import-/Inventar-Gates, beide dokumentierten Diff-Pruefungen
und Artefakt-Hygiene bestehen. Lesender Release-Dokumentcheck mit zehn
Schutztests besteht. Installer, beta.yml, dist/index.html und normale
app.asar bleiben SHA256-identisch; keine Dateien vorgemerkt/committet.

Keine neue Migration, Firmen-Upgrade, normales Build-/Installer-Paket,
Veroeffentlichung oder echte Telefon-/Windows-/JWT-Abnahme. Responsive DOM-
Tests sind keine Geraeteabnahme, Sitzungsentwuerfe keine Offline-Loesung,
Projektstunden keine Lohnabrechnung/gesetzliche Arbeitszeitfreigabe.

## Praxispruefung und Projekt-Finanzschutz: weiterer Nachlauf vom 16.10.2026

163 Beta-Suiten / 1.543 Tests ohne Auslassung, unveraendert 80 separate Legacy-
Suiten. Drei weitere Faelle: USER/GUEST sehen keine Projektbudget-UI/Rechnungs-
aktion; automatische Fenster werden nach Handybreite wieder gross. Bestehender
Groessentest prueft nun ausdruecklich bevorzugte Breite sowie manuelles Skalieren,
nicht den bisher falschen schmalen Desktopzustand. Zwei gezielte Suiten / 33 Tests.
117 Projektservice-Tests, davon ein neuer Produktionshandler-HTTP-Fall gegen
finanzielle und kuenftige private Projektfelder, mit erhaltener Leitungssicht.
Keine Suite entfernt oder Auswahl eingeengt. Typecheck und Lint/Scope bestehen.

Echter lokaler Supabase-/Gateway-/Datenbank-/Browserlauf und eigener ungepackt
gestarteter Windows-Electron-Test bestehen. Neuer reproduzierbarer Pruefcode:
`backend/scripts/rehearse-personal-project-labor.ts`, zwei explizite Backend-
Pruefbefehle. Keine gemockten Geschaeftsantworten; ein gezielt nach echtem Commit
abgebrochener Antwortweg prueft verlorene Bestaetigung. Eigener 150-Minuten-
Nachweis bleibt genau einmal, eigener Storno erhalten, freigegebene 45 Minuten
zu 35,50 EUR/h erzeugen genau 26,63 EUR Kosten nur fuer die Leitung. USER-/
Firmen-/Aufgaben-/Entwurfstrennung, Ab-/Anmeldung und Desktop-Neustart enthalten.
Viewport-Screenshots sind keine echte Telefon-/Touch-Abnahme.

Sichtpruefung: automatische Fensterbreite und eigene Reiterspalten korrigiert;
Browser- und Electron-Renderer-Screenshots unter `tmp/personal-project-labor/`.
Native Windows-Sichtpruefung nur am eindeutig zugeordneten isolierten Testfenster.
CDP-Handyemulation wird vor der nativen Fensterpruefung aufgehoben. Ein frueher
Browserstart war noch kalt; weitere Laboranlaeufe wurden durch vorschnellen
Seiten-/Menuezugriff, Build-Datei-Watcher und widerrufene Testtoken abgebrochen.
Der Pruefcode wartet jetzt auf die echte Dashboardansicht, ignoriert generierte
Ausgaben und meldet die Leitung nach echtem Logout neu an. Keine Auth-Guards
abgeschwaecht und keine erzwungenen unsichtbaren UI-Klicks verwendet.

Native PostgreSQL-Probe erneut bestanden, einschliesslich Projekt-Finanzredaktion.
Bestehendes Beschaffungs-/Projektkosten-/Arbeitszeit-Gateway-Labor besteht nach
ergaenzter ausdruecklicher Teammitgliedschaft seiner USER-Testkonten weiter.
Testkonten, neue Datenbanken und Desktop-Testprofile jeweils entfernt. Nur
`release/local-auth-desktop` / `tmp/local-auth-desktop` erneuert. Ein zwischen-
zeitlicher Windows-EPERM beim Paketbau wurde durch erneuten isolierten Build
ueberwunden; finaler Build und dessen separate Artefaktpruefung bestanden.
Normaler Installer/Metadaten/Renderer/app.asar bleiben SHA256-identisch. Keine
bestehende Firma migriert, Dateien vorgemerkt/committet oder Beta veroeffentlicht.

## Konventioneller Fensterkopf: Nachlauf vom 16.10.2026

163 Beta-Suiten / 1.548 Tests ohne Auslassung; unveraendert 80 separate Legacy-
Suiten. Fuenf neue Faelle in den bestehenden Fenster-/Projekt-Suiten pruefen
getrennte Titel-/Steuerungs-/Werkzeugbereiche, Reihenfolge und Klickflaechen,
kontrolliertes Maximieren, minimierten Formularerhalt samt vorherigem Vollbild,
Wiederherstellung nach Handywechsel und deaktivierte Maximierung auch ueber
Tastatur/Doppelklick. Zwei gezielte Suiten / 38 Tests. Typecheck, Lint/Scope,
Inventar, Import-Closure und beide Changeset-Diff-Checks bestanden.

Echte lokale JWT-/Gateway-/Browser- und separate neu gebaute Windows-Electron-
Pruefung bestehen: rechte Ausrichtung ohne Titelueberlappung, 44-Pixel-X,
320/390/1440-Viewports, gemeinsamer kontrollierter Projektfenster-Modus und
erhaltene Eingaben nach Minimieren. Bestehender Kalkulations-/Arbeitszettel-
Browserlauf besteht einschliesslich Ziehen/Skalieren und Entwurf nach Reload.
Die native Sichtpruefung hebt Handyemulation auf, wartet auf die echte OS-
Groessenaenderung und vergleicht Renderer-/Fensterinhalt. Ein fehlgeschlagener
Zwischenversuch ist kein Nachweis; sein genau zugeordnetes Testlabor wurde
mit Herkunftspruefung bereinigt. Abschliessender Lauf und Bereinigung bestanden.
Das temporaere Profil des Abbruchs bleibt nach verweigerter Werkzeug-Loeschung
erhalten; keine Loeschrechte umgangen.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#konventioneller-fensterkopf-nachlauf-vom-16102026).
Keine pauschale Legacy-/Touch-/Telefon-/Mehrmonitor-Abnahme. Normale Artefakte
bleiben SHA256-identisch, lesender Release-Dokumentabgleich bestanden. Keine
Dateien vorgemerkt/committet oder Software veroeffentlicht.

## Inhalt nach Dialogbreite: Nachlauf vom 16.10.2026

Alle 163 Beta-Suiten / 1.550 Tests ohne Auslassung bestanden, unveraendert 80
separate Legacy-Suiten. Zwei neue gemeinsame Fenstertests pruefen benannte
Groessencontainer und die tatsaechliche CSS-Erzeugung der neuen Tailwind-
Varianten als Container- statt Bildschirm-Media-Queries. Umgestellte Formulare
richten Spalten/Spannen/Fussaktionen nach ihrem eigenen Platz aus.

Echte lokale JWT-/Gateway-Labore im Browser und in einem neu gebauten separaten
Windows-Testpaket bestehen fuer Arbeitszettel/Kalkulation und persoenliche
Projektzeiten. Neu: App bleibt 1440 Pixel breit, Arbeitszettel wird mit dem
Griff auf 520/820 x 650 Pixel, Projekt auf 540/900 Pixel verkleinert. Wirkliche
Feldpositionen, Fussaktionen, Ueberlauf, Maximieren/Wiederherstellen und erhaltene
Eingaben geprueft; bisherige Entwurf-/Kontowechsel-/Neustartproben bestehen weiter.
Ein `fieldset`-Messfehler im Test und eine parallel gesperrte native Labor-DLL
wurden vor den abschliessenden erfolgreichen Laeufen behoben bzw. seriell
umgangen. Keine Testauswahl verkleinert oder produktive Sicherheitspruefung
abgeschwaecht. Regulare Laborbereinigung erfolgreich.

Typecheck, Lint/Scope, Inventar-, Import-, beide Changeset-Diff-, Artefakt- und
lesender Release-Dokumentcheck bestanden. Erweiterter Lint hat zwei bestehende
Hook-Warnungen, keine Fehler. Die zwei Styles-/Konfigurationsdateien sowie der
erweiterte Fenster-Pruefcode sind jetzt im exakten Changesetplan enthalten.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#inhalt-nach-fensterbreite-nachlauf-vom-16102026).
Normaler Installer/beta.yml/dist/app.asar bleiben SHA256-identisch. Keine
Veroeffentlichung, bestehende Firmenmigration oder umfassende Legacy-/Telefon-
Abnahme. Das zuvor verweigert geloeschte Testprofil bleibt erhalten.

## Einheitliche Arbeitsbereiche: Nachlauf vom 16.10.2026

Alle 164 Beta-Suiten / 1.560 Tests ohne Auslassung bestanden; unveraendert 80
separate Legacy-Suiten. Die neue gemeinsame UI-Suite ist ausdruecklich in Jest,
Testinventar und Basis-Changeset aufgefuehrt. Produktumfang weiterhin 126 Quellen /
81 referenzierte Suiten, aktuelle Importclosure 390 Quellen. Gemeinsame Navigation,
mobile Menues, ein Erstellen-Einstieg, Erhalt/Verwerfen von Projekteingaben,
Rechnungs-Druckoptionen und neue Token-Verfuegbarkeit vor dem Kind-Effekt geprueft.
Unbelegte Angebots-Vorperioden-Trends entfallen, keine erfundene Erfolgsmessung.

Echte JWT-/Gateway-/Fachrouter-/PostgreSQL-Proben im Browser und frisch gebauten
separaten Windows-Testpaket bestehen. Elf Haupt-URLs, konsistente Navigation und
Firmenkennung, Desktop/390-Pixel-Layout, erhaltene nicht gespeicherte Projekt-/
Angebotseingaben, keine Tour-Schreibaufrufe und unveraenderte Beleganzahlen.
Kalkulation, persoenliche Zeiten, Kontowechsel und App-Neustart laufen zuvor im
selben isolierten Szenario. Ein Testfehler mit der alten Page-Referenz nach dem
Desktop-Neustart ist korrigiert; fehlgeschlagener Zwischenlauf zaehlt nicht als
Nachweis. Konten/temporare Profile/Wegwerfdatenbanken der regulaeren Laeufe entfernt.

Typecheck, regulaerer/gezielter Lint, Scope-, Inventar-, Import-, beide Changeset-,
Artefakt- und lesender Release-Dokumentcheck bestanden. Normale Artefakte sind
SHA256-identisch, keine Veroeffentlichung oder Firmenmigration. Lokale Kunden-/
Dokumentenansichten bleiben als solche gekennzeichnet und zentral noch offen.
Keine pauschale Abnahme aller Fachdialoge/Rollen oder nativer/physischer Telefone.
[Details und verbleibende Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#einheitliche-arbeitsbereiche-nachlauf-vom-16102026).

## Zentrale Lieferscheinanlage und kompakter Einkauf: Nachlauf vom 16.10.2026

Alle 164 verbindlichen Beta-Suiten / 1.566 Tests ohne Auslassung bestanden,
unveraendert 80 gesonderte Legacy-Suiten. 149 gezielte Einkauf-/Lieferscheintests
und sechs neue Auswahl-/Fehler-/Eingabeerhaltfaelle. Die zentrale Lieferscheinansicht
haengt weder bei der Anzeige noch bei Projekten/Kunden von lokalen Workspace-
Listen ab; Stammdaten stammen aus den echten Firmen-APIs. Seltene Bestellaktionen
bleiben hinter einer gemeinsamen Verwaltungsgruppe mit unveraenderten Sperren.

Reales JWT-/Gateway-/PostgreSQL-Browserlabor prueft elf Hauptansichten und neu
die zentrale Lieferscheinwahl mit zugehoerigem Kunden, erhaltener Position sowie
Formular-/Feldgrenzen bei 1440/390 Pixeln. Ein passender Seitenrahmen allein reicht
nicht: innerer Ueberlauf oder abgeschnittene Eingaben/Aktionen blockieren jetzt.
Keine lokale PRJ-001-Anfrage, API-Geschaeftsmutation oder geaenderte Projekt-/
Angebotsanzahl in der Tour. Typpruefung, regulaerer/gezielter Lint, Scope-, Inventar-,
Import-, Artefakt- und lesender Release-Check bestanden.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#zentrale-lieferscheinanlage-und-kompakter-einkauf-nachlauf-vom-16102026).
Keine Migration der separaten lokalen Kunden-/Dokumentenseiten, keine pauschale
Legacy-/Telefonabnahme, bestehende Firmenmigration oder Veroeffentlichung.

Nachlauf im frisch gebauten separaten Windows-Testpaket ebenfalls bestanden:
gleiche zentrale Lieferscheinwahl, Eingabeerhalt, 1440/390-Pixel-Feldgrenzen,
Kontowechsel und App-Neustart. Regulaere Laborbereinigung erfolgreich, beide
Changeset-Diffchecks bestanden. Normale Artefakte bleiben SHA256-identisch.

## Zentrale Kunden und Dokumente: Nachlauf vom 16.10.2026

165 verbindliche Beta-Suiten / 1.587 Tests ohne Auslassung bestanden; 21 neue
Faelle, unveraendert 80 separate Legacy-Suiten. Die neue Routen-Suite ist exakt
in Jest, Inventar und Produkt-Changeset aufgenommen. Produktinventar 127 Quellen /
82 unterschiedliche Evidenz-Suiten, Importclosure 391. 13 bestehende Backend-
Stammdaten-Domaenentests erneut bestanden. Keine reduzierte Testauswahl.

Reales lokales JWT-/Gateway-/PostgreSQL-Browserlabor prueft die zentralen aktiven
Kunden gegen die Wegwerfdatenbank und ihre Suche; /documents zeigt denselben
Eingang wie Einkauf, ohne doppelte Einkaufsaktionen. Elf Hauptansichten bei
1440/390 Pixeln, keine Tour-Geschaeftsmutation. Konto-/Rollengrenzen, Ladefehler,
Revisionen und unbestaetigtes Speichern sind direkt regressionsgeprueft.
Keine automatische Altdatenmigration, vollstaendiges Dateiarchiv oder neue
Mail-/OCR-Abnahme. [Details und verbleibende Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#zentrale-kunden-und-dokumente-nachlauf-vom-16102026).

Nachlauf im frisch gebauten separaten Windows-Paket ebenfalls bestanden, inklusive
App-Neustart, Kontowechsel und zentralen Kunden-/Dokumentenansichten. Regulaere
Laborbereinigung erfolgreich. Typecheck/Lint, Scope/Inventar/Import, beide Diff-
und Artefakt-/Release-Dokumentchecks bestanden. Normale Artefakte SHA256-identisch;
keine Veroeffentlichung oder bestehende Firmenmigration.

## Belegeingang mit Suche und klaren Aktionen: Nachlauf vom 16.10.2026

166 verbindliche Beta-Suiten / 1.617 Tests ohne Auslassung bestanden, 80 Legacy-
Suiten separat. 30 neue Faelle in der exakt aufgenommenen DocumentInboxPanel-
Suite. Suche/Status/Typ/Treffer, Ladefehler, direkte/buendelte Pruefaktionen,
unveraenderte Schreibsperren, Quarantaene und Filtererhalt direkt geprueft.
58 gezielte Panel-/Eingangs-/Firmenrouten-Tests nach dem Layoutnachlauf bestanden.
Produktinventar 128 Quellen / 83 Evidenz-Suiten, Importclosure 392 Quellen.
Eine API-Liste ist auf 200 begrenzt und wird nicht als Archiv-Vollsuche dargestellt.
[Details, Laborgrenzen und offene Abnahme](DIALOG_FENSTER_UND_ENTWUERFE.md#belegeingang-mit-suche-und-klaren-aktionen-nachlauf-vom-16102026).

Reales lokales JWT-/Gateway-/PostgreSQL-Labor im Browser und frisch gebautem
separatem Windows-Testpaket bestanden: elf Routen, kombinierte Filter und Erhalt
beim Aktualisieren, Quarantaene ohne Originaldownload, keine Fremdfirmen-Dokumente,
keine Tour-Geschaeftsmutation und unveraenderte Datensatzanzahlen nach Fixtureaufbau.
Kompakte Dateinamen, lange Namen/Hashes und aufgeklappte Aktionen bei 390 Pixeln
ohne horizontalen Panel-/Feldueberlauf. Nur Metadatenfixtures, kein neuer OCR- oder
Buchungsnachweis. Typecheck/Lint, Scope/Inventar/Import, beide Diffchecks und
Artefakt-/Release-Dokumentchecks bestanden. Labor regulaer bereinigt, normale
Artefakte SHA256-identisch. Keine Marktfreigabe, Migration oder Veroeffentlichung.

## Serverweite Belegsuche und Nachladen: Nachlauf vom 16.10.2026

168 verbindliche Beta-Suiten / 1.640 Tests ohne Auslassung bestanden, 23 neue
Faelle; 80 Legacy-Suiten weiter separat. 65 gezielte Hook-/API-/Panel-/Eingangs-
Tests, vier Backend-Domaenentests und Procurement-Service-Build bestanden.
Produktinventar 129 Quellen / 85 Evidenz-Suiten, Importclosure 393 Quellen.
Neue Quellen/Suiten exakt in Inventar und getrennten Changesets aufgenommen.
Server-Suche/Paging ersetzt im zentralen Eingang die lokale 200er-Suchbasis;
alte API bleibt kompatibel. Keine neue Freigabe, Buchung oder OCR-Automatik.
Reales Browser-/JWT-/PostgreSQL-Labor sucht Belege jenseits der alten 200,
prueft woertliche Sonderzeichen, Seiten bei gleichen Zeitstempeln/Neuzugang,
Firmen-/Rollen-/Cursorgrenzen und 50/100/150/200/226 UI-Treffer ohne Duplikate.
Nur Metadatenfixtures, kein OCR-/Original-/Buchungsnachweis. [Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#serverweite-belegsuche-und-nachladen-nachlauf-vom-16102026).

Frisch gebautes separates Windows-Paket besteht denselben Nachlauf mit alten
Belegen, Cursor-/Firmengrenzen, 226 UI-Treffern, Filtererhalt, 390-Pixel-Panelgrenzen,
Kontowechsel und App-Neustart. Regulaere Laborbereinigung erfolgreich. Typecheck,
Lint, Scope/Inventar/Import, beide Diffchecks, Artefakt- und lesender Release-Check
bestanden. Normale Artefakte SHA256-identisch; keine Veroeffentlichung oder
bestehende Firmenmigration. Dateien/OCR-Volltext, komplettes Projekt-/Mailarchiv,
grosse Datenmengen/Indexlast und reale Firmen-/Telefonabnahme bleiben offen.

## Beleg- und Projektbezug vom 17.10.2026

170 verbindliche Beta-Suiten / 1.672 Tests ohne Auslassung bestanden, 32 neue
Faelle. 80 Legacy-Suiten unveraendert separat. 65 gezielte Dialog-/API-/Paneltests,
fuenf neue Backend-Domaenentests und Procurement-Service-Build bestanden.
Produktinventar 131 Quellen / 87 Evidenz-Suiten, Importclosure 395 Quellen.
Kostenfreie Belegmetadaten fuer PROCUREMENT_READ, Kostenansicht nur mit dem
bestehenden PROJECT_COST_READ; keine Buchung und kein neues Schema. Aeltere ABs,
Sammelbestellungen, Firmenbestellungen, Fremd-/Fehlverweise, strikter API-Vertrag,
Abbruch/Kontowechsel und ausdrueckliche Lesewiederholung direkt geprueft.
Der Dialog wird erst beim Oeffnen geladen; bestehende Einkaufsdialog-Tests
muessen dafuer keine zusaetzliche Auth-/Berichtsimplementierung laden.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#beleg-und-projektbezug-nachlauf-vom-17102026).

Realer Browser- und frisch gebauter separater Windows-Lauf bestanden: fuenf
Beleg-Zielarten, 660-EUR-Sammelbeleg mit zwei Bauvorhaben/Firmenbestellung,
220-EUR-Projektanteil inklusive 20 EUR Ruestkosten. Echte USER-/Fremdfirmen-
Sitzungen bestaetigen Metadatenzugriff ohne Kosteneinsicht bzw. Firmen-404.
1440/390-Pixel-Dialog, Rueckweg und gesperrter Workspace-Refresh geprueft.
Revisionen, Status, aktualisierte Zeitstempel und Zuordnungs-/Auditzaehler
nach Fixture-Anlage unveraendert; keine Tour-Geschaefts-API-Mutation. Screenshots
visuell geprueft. Metadaten-/Fachfixtures sind kein OCR-/Original-/Freigabenachweis.
Typecheck, regulaerer/gezielter Lint, Scope/Inventar/Import, beide Diffchecks,
Artefakt-Hygiene und lesender Release-Check bestanden. Normale Artefakte
SHA256-identisch, kein Installer erneuert oder veroeffentlicht. Regulare
Labordaten/-konten/-profile bereinigt, Supabase mit Backup-Volumes gestoppt.

## Lieferscheintyp und passende Belegaktionen vom 17.10.2026

170 verbindliche Beta-Suiten / 1.688 Tests ohne Auslassung bestanden, 16 neue
UI-Faelle; unveraendert 80 Legacy-Suiten separat. 73 gezielte Panel-/Belegbezug-/
Such-API-Tests, fuenf Such-Domaenentests (ein neuer Aliasfall), Procurement-Build
und Typecheck bestanden. Inventar 131 Quellen / 87 Evidenz-Suiten, Closure 395.
Offene/uebernommene Lieferscheine finden sich gemeinsam nach deutschem Typ,
Filter, LINKED-Status und Cursor; nicht mehr unter Sonstige. Keine neue
Migration, Normfreigabe oder Buchungsberechtigung. Abgelehnte/verarbeitete/
verknuepfte Dokumente ohne erneute Uebernahmeaktion, XML-Readonly bleibt.
Reale Browser-/JWT-/Datenbankprobe sowie 390-Pixel-Sichtpruefung bestanden;
226-Belege-Tour weiterhin ohne Geschaefts-API-Mutation bzw. Aenderung der
gespeicherten Belegrevisionen, Status und Zuordnungs-/Auditzaehler.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#lieferscheintyp-und-passende-belegaktionen-nachlauf-vom-17102026).

Frisch gebautes separates Windows-Paket besteht denselben Nachlauf einschliesslich
Neustart, Alias-Suche/-Filter/-Paging, schmaler Ansicht und statusgerechten Aktionen.
Beide neuen Filter-Screenshots visuell geprueft. Typecheck, regulaerer/gezielter
Lint, Scope/Inventar/Import, beide Diffchecks, Artefakt-Hygiene und lesender Release-
Check bestanden. Regulaere Labordaten/-konten/-profile bereinigt; Supabase mit
Backup-Volumes gestoppt. Normale Releaseartefakte SHA256-identisch; nicht
veroeffentlicht, keine echte Telefon-/Firmen-/OCR-Abnahme daraus abgeleitet.

## Wareneingangsfenster und Restmengen vom 17.10.2026

170 verbindliche Beta-Suiten / 1.712 Tests ohne Auslassung, 24 neue Faelle;
37 gezielte Dialog-/Zuordnungstests bestanden. Keine Inventarerweiterung:
131 Quellen / 87 Evidenz-Suiten, Importclosure 395, 80 Legacy-Suiten separat.
Gemeinsamer fester Fensterrahmen, zeilennummerngenaue Restmenge, deutliche
Mehrbestellungspruefung, Schutz aller Schliesswege/ungewisser Buchungen und
spaeter Antworten. Keine gespeicherte Empfangsbestaetigung und kein neues
Schreibrecht. Serverregeln/Schema unveraendert.
Reale lokale Browser-OCR-/JWT-/Datenbankproben fuer Einzel- und Sammelbeleg
bestanden: Ueberlieferung gesperrt, Mengen/Revisionen/Hashes/Firma geprueft,
Busy-Fenster waehrend echter Buchungsanfrage geschlossen gesperrt, zweite
Sammelposition mit erzwungenem Fehler komplett zurueckgerollt. 540/900-Pixel-
Fenster bei fester Appbreite sowie 320/390/1440-Ansichten geprueft.
[Detaillierter Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#wareneingangsfenster-und-restmengen-nachlauf-vom-17102026).

Abschliessend nach letzter Positionsintegritaetspruefung erneut 170 Suiten /
1.712 Tests ohne Auslassung gruen. Browser und frisch gebautes separates
Windows-Paket bestehen jeweils Einzel- und Sammel-OCR-/Buchungslauf mit
Schliessschutz, echtem Busy-POST, atomarem Rollback und Neustart. 540/900-Pixel-
Fenster bei fester Appbreite und 320/390/1440-Pixel-Ansichten bestanden;
Screenshots gross/schmal visuell geprueft. Typecheck, regulaerer/gezielter Lint,
Scope/Inventar/Import, beide Diffchecks, Artefakt-Hygiene und lesender Release-
Check bestanden. Normale Artefakte SHA256-identisch; nur separates Testpaket
erneuert. Regulaere Labordaten/-konten/-profile bereinigt, Supabase mit erhaltenen
Backup-Volumes gestoppt. Kein Release und keine allgemeine OCR-/Firmenabnahme.

## Eingangsrechnungsfenster vom 17.10.2026

38 direkte Dialogtests (30 neu) und erster kompletter Lauf mit 170 Suiten /
1.742 Tests ohne Auslassung bestanden. Gemeinsames Fenster mit festem Kopf/Fuss,
kompakter Uebersicht und benannten Pruefabschnitten; keine erneute fachliche
Freigabe aus einem Entwurf. Verwerfungs-/Busy-/Doppelklickschutz, unsichere
Mutation ohne Blindretry, spaete Antworten/Belegwechsel, falsche Beleg-Id,
inkonsistente Positions-/Revisionsdaten, Nebenkostenwahl und alle dazu
gehoerigen Bestellrevisionen, Nullsteuerbestaetigung und Downloadfehler geprueft.
Browser-OCR-/XML-Proben mit echten lokalen Anfragen bestanden. Uebernahme
erzeugt PENDING_REVIEW, Freigabe/Zahlungsstatus bleiben eigene Aktionen.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#eingangsrechnungsfenster-nachlauf-vom-17102026).

Abschliessend erneut 170 Suiten / 1.742 Tests bestanden; echte Browser- und
frisch gebaute separate Windows-Scan-/XML-Proben gruen, inklusive Neustart,
540/900-Pixel-Fenster, 320/390/1440-Pixel-Ansichten und fester Schliesssteuerung
waehrend Uebernahme. Positionen/Abgleich gross/schmal auch gescrollt visuell
geprueft. Alle bestehenden statischen Gates bestanden, regulaere Release-
artefakte SHA256-identisch. Eigene Labordaten/-konten/-profile bereinigt,
Supabase mit Backup-Volumes gestoppt. Keine pauschale OCR-/Steuer-/Firmenabnahme.

## Rechnungsabgleich nach Uebernahme vom 17.10.2026

170 Suiten / 1.763 Tests ohne Auslassung bestanden; bestehende Dialogsuite
33 Faelle, 21 davon neu. Gemeinsamer Fensterrahmen, responsive Mengen-/Preis-
karten, erkennbare Trennung gespeicherter/aktueller Pruefstaende. Bestehende
Serversummenpruefung jetzt sichtbar: MATCHED bei Mengen/Preisen verschleiert
keinen Summenwiderspruch. Fehlende Daten/Waehrungszuordnung bleiben offen.
Keine neuen Rechenregeln, Freigaben, Schreibrechte oder Migrationen.
Echtes Browser-XML-Labor zeigt Summenwiderspruch und bestaetigt read-only
DB-/Request-Nachweis inklusive Schliessen waehrend zurueckgehaltenem GET.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsabgleich-nach-uebernahme-nachlauf-vom-17102026).

Browser-Scan/XML und frisch gebautes separates Windows-Paket mit beiden
Szenarien bestanden, Windows inklusive Neustart/Sitzungsrestore. Lesende
Abgleichfenster mit unveraendertem DB-Snapshot und null mutierenden Requests;
echte Summeninkonsistenz sichtbar, bestehende Zahlungssperre weiter wirksam.
Fenster 540/900 und Ansichten 320/390/1440 geprueft, Screenshots gross/schmal
visuell geprueft fuer diesen Laborumfang. Normale Releaseartefakte unveraendert,
eigene Testdaten bereinigt, Supabase mit Backup-Volumes gestoppt. Kein Release.

## Bestellbelege und Lieferanten-AB vom 17.10.2026

170 Suiten / 1.789 Tests ohne Auslassung bestanden; 37 direkte Dialogfaelle,
26 davon neu. Gemeinsamer Fensterrahmen, responsive Original-/Vergleichskarten,
Positionsnummer statt Arrayindex, schema-/zuordnungs-/versionsgebundene Aktion.
Schliess-/Doppelklick-/Ungewissheits-/Belegwechselschutz und Readonly-Fakten.
Keine neuen Serverrechte, automatische Kommerzaenderung oder Warenempfang.
Browserprobe mit digitalen PDF-Testbelegen bestanden: Originalpreis bei
Bestellimport, bewusst dokumentierte AB-Abweichungen, Firma/Projekt, echte
Busy-Anfragen, Originalintegritaet, unklarer Kalenderwochentermin gesperrt.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellbelege-und-lieferanten-ab-nachlauf-vom-17102026).

Abschliessend Browser und frisch gebautes separates Windows-Paket bestehen
die API-/UI-PDF-Proben, Windows auch mit Neustart/Sitzungsrestore. Eigene
Labordaten/-konten/-profile bereinigt, Supabase mit Backup-Volumes gestoppt.
Normale Releaseartefakte SHA256-identisch; keine Veroeffentlichung oder
pauschale OCR-/Norm-/Firmenabnahme. Screenshots gross/schmal visuell geprueft.

## REA und Kalkulationsvergleich: Nachlauf vom 17.10.2026

170 Suiten / 1.799 Tests ohne Auslassung bestanden; zentraler
Kalkulationsassistent 21 Faelle, davon zehn neu. Quellenkarten mit
Originalvergleich, Textscore ohne Freigabeversprechen, Mengen-/Altershinweisen,
vorhandenem Median/Ausreisser und erkennbarer bewusster Preisuebernahme.
Keine neue Preisformel, Rechteaenderung oder externe Datenquelle.

Echte lokale Browserprobe ohne Antwort-Mocks: eigene freigegebene Angebote,
fremder Mandant ausgeschlossen; 130/140/400 EUR erzeugen Median 140 EUR und
185,7 Prozent absolute Abweichung. Vollstaendiger Angebots-/Positionssnapshot
beim blossen Lesen/Vergleichen unveraendert. 1440/390/320 px ohne Ueberlauf
oder abgeschnittene Vergleichsaktionen; mindestens 200 px Quellkartenbreite.
Die visuelle Pruefung fuehrte zu reduzierten verschachtelten Mobilabstaenden,
anschliessend bestand die Probe erneut. Entwurfswiederherstellung und genau
ein bewusst gespeicherter, unversandter Angebotsentwurf mit 336,34 EUR netto
weiterhin bestanden. Eigene synthetische Konten und Testdatenbank bereinigt.

[Quellen, Codeabgleich, Entscheidung und Grenzen](OFFER_LV_CALCULATION_ROADMAP.md#rea-und-wettbewerbsvergleich-nachlauf-vom-17102026).
REA nur gelesen, nicht installiert oder ausgefuehrt; oeffentliche
Wettbewerberbeschreibungen sind keine eigene Abnahme fremder Produkte. Kein
automatisches Lernen fremder Preise und keine Garantie fachlicher Gleichheit.

Auch das frisch gebaute separate Windows-Paket besteht Vergleich, Entwurf,
Neustart und Sitzungswiederherstellung. Unter Windows wird die gemessene
reservierte Scrollleistenbreite bei der 200-px-Nestingpruefung separat
beruecksichtigt; Ueberlauf-/Aktionspruefungen bleiben bestehen. Der erste
Testabbruch verdeckte seine Breitenassertion durch einen nativen
Beenden-Dialogfehler. Sichere Fehleraufnahme und Verlassen nur der eigenen
synthetischen Maske verhindern dieses Verdecken; kein Abschalten des
Anwendungs-Schliessschutzes. Erste Testdatenbank und vier Auth-Testkonten
eindeutig identifiziert und bereinigt; temporaeres Profil `bauplan-central-test-dxRfkd`
nach verweigerter Loeschung erhalten, keine Umgehung. Native Beendenabfrage
bleibt manuelle Windows-Abnahme. Windows-Screenshots ebenfalls visuell
geprueft; normale Releaseartefakte unveraendert und nichts veroeffentlicht.
Bestehende Build-/Proxywarnungen sind keine Aussage eines vollstaendig
warnungsfreien Gesamtprodukts.

## Aufgeraeumte Kalkulation: UI-UX-Nachlauf vom 17.10.2026

170 Suiten / 1.806 Tests bestanden; zentraler Assistent jetzt 28 Faelle,
sieben neue UX-Faelle. Drei benannte Bereiche, ein Abschlussknopf, kompakte
Preisreferenzen und native Detailansicht. Mengen-/Alters-/Technik-/Ausreisser-
Warnungen sind nicht in den Details versteckt. Reine Darstellung: keine
Rechen-/Quellen-/Rechteaenderung und kein Zuruecksetzen der bewussten Pruefung
durch Lesen. Kontowechsel setzt auch offene Detailansichten zurueck.

Echte Browserprobe mit unveraenderten gespeicherten Angeboten beim Lesen,
geschlossenen Defaults und Enter/Leertaste bei 1440/390/320 px bestanden.
Geoeffneter und kompakter Zustand ohne Ueberlauf; bestehende Preis-/Median-/
Ausreisser-, Wiederherstellungs- und Entwurfsprobe weiterhin gruen. Screenshots
der ganzen Kalkulationskarte und der einzelnen Referenz gross/schmal geprueft.
[Quellen, Umfang und weitere UI-Arbeit](DIALOG_FENSTER_UND_ENTWUERFE.md#aufgeraeumte-kalkulation-und-ui-ux-vorbild-nachlauf-vom-17102026).
Kein allgemeiner Nachweis fuer eine neu gestaltete Gesamt-App oder komplette
Barrierefreiheit. REA nicht installiert oder ausgefuehrt; normale Installation
und Veroeffentlichung unveraendert.

Nach dem letzten Frontendstand erneut 170 / 1.806 gruen; echte Browserprobe
nochmals bestanden. Frisch gebautes separates Windows-Paket besteht denselben
kompakten/geoeffneten Vergleich mit Tastatur, Entwurf, Wiederherstellung und
Neustart/Sitzung. Windows-Screenshots visuell geprueft. Native Beendenabfrage
bleibt manueller Abnahmepunkt. Normale Releaseartefakte SHA256-identisch;
nur eigene neue Labordaten und Profile bereinigt, geschuetzte Altprofile
unveraendert, Supabase mit Backup-Volumes gestoppt. Bekannte Lint-/Build-/
Proxyhinweise sind kein Nachweis eines warnungsfreien Gesamtprodukts.

## Angebotsuebersicht und Zeilenaktionen: Nachlauf vom 17.10.2026

171 deklarierte Suiten / 1.834 Tests bestanden. Eine explizit inventarisierte
neue Karte und 28 direkte Faelle; keine Erweiterung der isolierten
Seiten-Hook-Zugriffe. Unit-Popup vereinfacht und nicht als echter Radix-Test
ausgegeben. Produktinventar 132 Quellen / 88 unterschiedliche Evidenz-Suiten,
Importclosure 396 und unveraendert 80 getrennte Legacy-Suiten.

Echte lokale Browserprobe mit `--calculation --browser --quote-overview-ui`
bestanden: drei direkte Aktionen, Kontaktdetails, Suche/Nulltreffer/Auswahl,
echtes Menue mit Fokus/Escape und Grenzen bei 1440/900/540/390/320 px.
Auswahl bleibt visuell kompakt mit mindestens 44-px-Klickflaeche. Reales
Bearbeiten und Versandvorbereitung geoeffnet/geschlossen, keine schreibende
Angebotsanfrage und kein geaenderter Angebots-/Versand-/Projektbestand.
Anschliessende vorhandene Kalkulations-/Restore-/Entwurfsprobe weiter gruen.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#angebotsuebersicht-und-zeilenaktionen-nachlauf-vom-17102026).
Keine allgemeine PDF-/Versand-/AB-/Projektfreigabe und keine Veroeffentlichung.

Auch frisch gebautes separates Windows-Paket besteht denselben echten
UI-Nachweis bei fuenf Breiten sowie Kalkulation, Wiederherstellung und
Neustart/Sitzung; Screenshots visuell geprueft. Native Beendenabfrage bleibt
manuell. Keine echte Mail, Freigabe oder Projektkonvertierung ausgefuehrt.

Abschliessend auch frischer Jest-Cache: 171 / 1.834 ohne Auslassung gruen.
Typecheck/Lint, Scope, beide Diff-Gates, Inventare und Artefakthygiene gruen;
Release-Dokumentcheck bleibt lesend erfolgreich. Normale Installer-/Metadaten-/
Renderer-/ASAR-Artefakte unveraendert. Eigene Labordaten/-konten/-laufprofile
bereinigt, geschuetzte Altprofile unberuehrt, Supabase mit Backup-Volumes
gestoppt. Keine Veroeffentlichung oder pauschale Produktfreigabe.

## Projektuebersicht: Nachlauf vom 17.10.2026

172 verbindliche Suiten / 1.866 Tests vollstaendig bestanden, keine
ausgelassen. Genau eine neue direkte Kartensuite explizit aufgenommen;
58 Karten-/Seitenfaelle pruefen Status, Callback-Zuordnung, Sichtbarkeit der
Finanzen, Archiv-/Restore-Aktionen, Favorit sowie Suche/Nulltreffer/Reset.
Unit-Popups sind vereinfachte Bedingungs-/Callback-Tests, keine reale
Portal-/Fokus-/Layoutabnahme. Neutraler Anzeigevertrag ohne neue
Quarantaene-Kante; Produktinventar 133 Quellen / 89 Evidenz-Suiten,
Import-Closure 397. Typpruefung, gezielter/regulaerer Lint und Scope gruen.
[Umfang und Nachweise](DIALOG_FENSTER_UND_ENTWUERFE.md#projektuebersicht-und-klare-aktionen-nachlauf-vom-17102026).

Realer Browserlauf mit lokalem JWT und frischer eigener Datenbank gruen:
Projektkarten bei fuenf Breiten, lange Inhalte/Favorit, Suche/Archiv/Reset,
native Details/Menues und Fokusrueckkehr sowie echter Detailfenstereinstieg.
Projektfelder/Archivzeitstempel bleiben identisch. Bestehende elf Routen,
Kunden-/Dokumentensuche, Entwurferhalt und zentrale Lieferscheinauswahl
weiterhin gruen. Das Menue ist keine Rechnung-/Chat-/Archiv-Fachfreigabe.

Frisch gebautes separates Windows-Paket besteht dieselbe reale
Projekt-/Elf-Routen-Probe plus vorhandene Kalkulations-/Mitarbeiterprobe
und Neustart/Sitzung. Normale Releaseartefakte bleiben SHA256-identisch.
Menue-Sichtkontrolle verschaerft: Deckkraft 1 und deckender heller
Hintergrund nach der Einblendung, Bilder ohne laufende Animation;
Browser damit nochmals vollstaendig gruen, kein Produktions-CSS geaendert.

Auch der verschaerfte Endzustandslauf im separaten Windows-Paket ist
vollstaendig gruen, einschliesslich der anschliessenden elf Routen.
Finale Bilder visuell geprueft. Eigenes Labor bereinigt und mit
Backup-Volumes gestoppt, geschuetzte Altprofile und fremde Dienste nicht
veraendert. Beide Diff-/Inventar-/Hygiene- und lesender Release-Dokumentcheck
gruen. Kein normaler Installer ersetzt und keine Veroeffentlichung.

## Projekt-Detailfenster und Kostenansicht: Nachlauf vom 17.10.2026

172 verbindliche Suiten / 1.887 Tests vollstaendig gruen, keine Auslassung.
162 direkte Detail-/Karten-/Seiten-/Kosten-/Zeit-/Aufgaben-/Fensterfaelle: Anzeigegrenzen,
Nachweiseinstieg, regulaerer Wiederaufruf im Ueberblick, Schutz eines bereits
offenen Projektbereichs, gemeinsames Kostenfenster, modale Semantik,
echte Dirty-Rueckfragen und keine falsche Dirty-Warnung fuer lesende Filter.
Keine neue Inventardatei, Suite oder erweiterte Quarantaene-Kante.
Typecheck, gezielter/regulaerer Lint und Scope-/Import-/Testinventar gruen.
[Details und reale Proben](DIALOG_FENSTER_UND_ENTWUERFE.md#projekt-detailfenster-und-kostenansicht-nachlauf-vom-17102026).
Reales Browserlabor inkl. Fensterziehen 540/900 px bei festem Monitor,
390/320 px, Kostenfilter/Reset und Rueckkehr ins Projekt gruen; vorhandene
Elf-Routen-/Entwurf-/Lieferscheinauswahlprobe weiterhin gruen.

Ergaenzte Regressionen: Arbeitszeiten-Statusfilter bleibt lesend; echte
Zeitformularaenderung bleibt bestaetigungspflichtig. Aufgabenbereich wird
im Projektfenster nicht doppelt generisch erfasst, sondern meldet seinen
eigenen validierten Dirty-Zustand. Tests fuer Lesen sowie Aufgaben- und
Kapazitaets-/Eigenzeit-Aenderungen unterscheiden beides. Reales Lesen,
Schliessen/Wiederoeffnen des Aufgabenbereichs und Arbeitszeitenfilter im
Kostenfenster im Browser bestanden, danach komplette Elf-Routen-Probe gruen.

Final auch im frisch gebauten separaten Windows-Paket komplett gruen,
einschliesslich 540/900-px-Fensterziehen, 390/320-px-Ansichten, lesendem
Arbeitszeitenfilter, Rueckkehr ins Projekt und vorhandener Elf-Routen-/
Kalkulations-/Eigenzeit-/Neustart-/Sitzungsprobe. Separate Direktpruefung:
6 Suiten / 162 Faelle. Normale Releaseartefakte unveraendert; eigene
Konten/Datenbanken/Laufprofile bereinigt, geschuetzte Altprofile unberuehrt,
Supabase mit Backup-Volumes gestoppt. Typecheck/Lint, Scope/Inventare,
beide Diff-Gates, Hygiene und lesender Release-Dokumentcheck gruen.
Keine Veroeffentlichung oder gesamte Produktfreigabe.

## Rechnungsliste und gemeinsame Belegaktionen: Nachlauf vom 17.10.2026

172 verbindliche Suiten / 1.908 Tests vollstaendig gruen, keine Auslassung.
Direktpruefung der beiden bestehenden Rechnungs-/Management-Seitensuiten:
47 Faelle gruen. Suche nach allen sieben sichtbaren Referenz-/ID-Feldern,
Statuskombination/Reset und Leerzustand, zwei direkte Aktionen,
Kundenreferenzen/zweistellige Betraege/fehlendes Datum, Zahlungsgate,
stornierte Rechnung, E-Mail nur vorbereitet, Kontowechsel, veraltete Antworten,
Hintergrundladefehler ohne Verlust des bereits offenen Rechnungsformulars,
explizite Druckparameter sowie spaete PDF-Antworten und Doppelaktivierung.

Testinventar, Scope-/Importgrenzen und Artefakthygiene bleiben unveraendert;
keine neue Suite, Quelle oder Kompatibilitaetsausnahme. Reale lokale
Browserprobe mit unveraenderten kaufmaennischen Daten, Original-PDF-Download,
Tastatur/Fokus und 1440/900/540/390/320 px gruen. Der Unit-Menue-Doppel ist
ausdruecklich kein Ersatz fuer diese Probe. Auch die vollstaendige Probe im
frisch gebauten separaten Windows-Paket ist gruen, inklusive nativer
Download-Sitzung, echten PDF-Bytes, Neustart und zentraler Sitzung.
[Details und Abgrenzung](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsliste-und-gemeinsame-belegaktionen-nachlauf-vom-17102026).

## Arbeitszettel und Auftragsbestaetigungen: Nachlauf vom 18.10.2026

172 verbindliche Suiten / 1.950 Tests vollstaendig gruen, keine Auslassung.
Zwei bestehende direkte Suiten mit 59 Faellen, davon 42 neu: Metadatensuche,
Statuskombination/Reset, geladener Bestand, getrennte Lade-/Fehler-/Leer-
zustaende, ehrliche Datumsanzeige, preisfreie Leistungsdetails und
status-/berechtigungsabhaengige naechste Schritte. Offene Editoren werden
nicht durch Hintergrundkarten ersetzt; AB-Fussschliessen verwendet den
gemeinsamen Dirty-/Busy-Schutz. Reine Druckoptionen bleiben lesend.
Spaete PDF-Antworten nach Unmount und doppelte Arbeitszettel-PDF-Aktivierung
abgefangen. Vorhandene Fachrechnung und Serverrechte nicht ersetzt.

Typecheck, gezielter/regulaerer Lint, Scope-/Import-/Testinventare sowie
beide Diff-Gates und Artefakthygiene gruen. Keine neue Suite, Produktquelle,
Quarantaene-Ausnahme oder Backend-Migration. 133 Quellen / 89 Evidenz-Suiten,
Closure 397 und genau zwei Kompatibilitaetsseiten unveraendert.

Reales Browserlabor ohne UI-/Antwort-Mocks gruen: 1440/900/540/390/320 px,
native Details, Radix-Mehr-Menue, Tastatur/Fokus, tatsaechliche PDF-Downloads
mit Querformat/Briefpapier und abgelehnte/angenommene JS-Schliessrueckfragen.
Die kaufmaennischen Beleg-/Signatur-/Preis-/Rechnungs-/Zahlungs-/Versanddaten
der Inspektionsphase bleiben unveraendert. Frischer USER-API-Aufruf liefert
keine Arbeitszettelpreise und keinen kaufmaennischen AB-Zugriff (403).
Bestehende Elf-Routen-/Entwurfs-/Kalkulations-/Eigenzeit-/Lieferscheinauswahl-
probe weiter gruen. Vereinfachtes Unit-Menue ist kein Geometrienachweis.
Die separate finale Windows-Probe im frisch gebauten isolierten Paket ist
vollstaendig gruen, einschliesslich nativer PDF-Dateien mit echten PDF-Bytes,
JS-Schliessrueckfragen, aller elf Arbeitsbereiche und Neustart/Sitzung.
Synthetische Layout-Fixtures sind keine echte Kundenunterschrift oder
Fachfreigabe. Reale
Handy-/Drucker-/Unterschriftsabnahme und native Beendenentscheidung bleiben
gesondert; keine pauschale Norm-/WCAG-/Produktfreigabe.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#arbeitszettel-und-auftragsbestaetigungen-nachlauf-vom-18102026).

## Firmenkatalog und Bearbeitungsfenster: Nachlauf vom 18.10.2026

172 verbindliche Suiten / 1.968 Tests im sequenziellen Gesamtlauf gruen,
keine Auslassung, 160,518 s. Drei vorhandene Katalog-/Picker-/Form-Suiten
mit 45 direkten Faellen, 18 davon neu im bestehenden Panel. Geladene
Suchfelder, kombinierte Filter/Reset, keine Suche in Kostennotizen,
volle Belegtexte, unbekannte/Null-/Vier-Nachkommastellen-Kosten,
Server-Preisflag, zwei direkte Kartenaktionen, geschuetzte Editoroeffnung,
unveraendertes/veraendertes Schliessen, Busy-Sperre, Konflikt/Reload ohne
stille Versionsuebernahme, Eingabenerhalt nach Ladefehler und spaete
Antworten/Konto-/Berechtigungswechsel geprueft. API-Vertraege unveraendert.

Ein erster paralleler Gesamtlauf waehrend des Paketbaus hatte zwei Fehler
in bestehenden Arbeitszettel-Faellen. Deren unveraenderte direkte 30-Fall-
Suite und danach alle 172 Suiten sequenziell gruen. Ursache damit nicht
bewiesen; kein Test, Timeout oder Schutzmechanismus abgeschwaecht.
Zusaetzlicher normaler Gesamtlauf ohne parallelen Paketbau ebenfalls gruen:
alle 172 Suiten / 1.968 Tests, 27,614 s, keine Auslassung.

Typecheck, gezielter/regulaerer Lint, Scope-/Import-/Testinventare gruen;
133 Quellen / 89 Evidenz-Suiten, Closure 397 und zwei Kompatibilitaetsseiten
unveraendert. Keine neue Quelle/Suite/Ausnahme oder Backend-Migration.
Vereinfachtes Unit-Menue ist kein Portal-/Geometrienachweis.

Tatsaechliche Browser- und frisch gebaute separate Windows-Probe vollstaendig
gruen: 1440/900/540/390/320 px, nativer voller 4.000-Zeichen-Belegtext,
echtes Radix-Menue/Tastatur/Fokus, Editor-Resize bei festem Monitor auf
540/900 px mit einer/zwei Feldspalten, Maximieren/Wiederherstellen,
390/320-px-Editor und echte abgelehnte/angenommene JS-Schliessrueckfragen.
Keine Aenderung der Katalog-/Preis-/Status-/Versions-/Belegpositionsdaten
in der Inspektionsphase. Echter USER-JWT-Aufruf liefert keine privaten
Preise/Kosten/Kostennotizen. Vorhandene Elf-Routen-/PDF-/Entwurfs-/Kalkulations-/
Eigenzeit-/Neustart-/Sitzungsprobe weiterhin gruen. Kein Ersatz fuer echte
Handy-/Unterschrifts-/Druckerabnahme, native Beendenentscheidung oder
pauschale Produkt-/WCAG-Freigabe. Eigene Testdaten/Laufprofile bereinigt,
geschuetzte Altprofile erhalten, eigenes Supabase mit Backup-Volumes gestoppt.
Vier normale Releaseartefakte SHA256-identisch; beide Diff-Gates, Hygiene
und lesender Release-Dokumentcheck gruen. Keine Veroeffentlichung.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#firmenkatalog-und-bearbeitungsfenster-nachlauf-vom-18102026).

## Auftragsbestaetigungs-Detailfenster: Nachlauf vom 18.10.2026

172 verbindliche Suiten / 1.985 Tests im normalen Gesamtlauf gruen, keine
Auslassung. Nach Korrektur eines Test-Kindbezeichners nochmals vollstaendig
gruen in 23,009 s. Zwei bestehende direkte AB-/Vorlagensuiten mit 50 Faellen,
17 davon neu. Der bisherige Dialog-Doppel wurde entfernt; diese Tests
benutzen echte Dialog-/Safety-Komponenten unter dem App-Provider.

Statusgerechte Hauptaktion, vier Belegbereiche, volle Positionstexte,
achtstellige Mengen/grosse vierstellige Einheitspreise, unveraenderte
gespeicherte Summen, getrennte Anschriften/Legacyadresse, eingefrorene
Belegtexte/Konditionen, Lesen/Drucken ohne Dirty-Warnung, echte Datum- und
Reviewaenderungen mit Schliessschutz, Busy-Sperre, nach Servererfolg keine
falsche Dirty-Warnung, Vorlagenabruf und Parser-/Pruefreset-Sperre sowie
Projekt-/Datums-/§-13b-/Mandanten-/Antwortschutz geprueft.

Typecheck, gezielter/regulaerer Lint, Scope-/Import-/Testinventare gruen;
133 Quellen / 89 Evidenz-Suiten, Closure 397 und zwei Kompatibilitaetsseiten
unveraendert. Keine neue Suite, Produktquelle oder Quarantaene-Ausnahme.
Gemeinsame Vorlagenfelder nur fuer Containerlayout/Buttonumbruch angepasst;
vorhandener Parser auch fuer den Rechnungsbutton, keine neue Steuerregel.

Reales Browserlabor und finale separate Windows-Probe im frisch gebauten
isolierten Paket vollstaendig gruen. Ein erster Browserlauf erreichte
lange AB-Texte, Resize/Drag/Druck-PDF und den echten Vorlagenabruf, scheiterte
aber an einer exakten impliziten Textarea-Beschriftung mit geladenem Text.
Das synthetische Fehlerbild zeigt das richtige Feld sichtbar. Testauswahl
auf den eindeutigen Textbox-Namen korrigiert, keine Produktinstrumentierung
oder Antwort-Mocks. Dieser Teilversuch gilt nicht als komplette Abnahme.
Der folgende ganze Browserlauf ist gruen: Drag/Resize, Vorlagenabruf und
ungueltige Millimeter, fuenf Breiten samt Aktionsfuss und vollem Langtext,
Schliessrueckfragen, PDF-Download, unveraenderte Inspektions-Snapshots und
vorhandene Elf-Routen-/Katalog-/Kalkulations-/Eigenzeit-/Entwurfsprobe.
Dieselben neuen Detail-/Vorlagen-/Schliesspruefungen im Windows-Paket gruen,
zusaetzlich native PDF-Dateien und Neustart/Sitzung. Eigene Testdatenbanken,
Konten und Laufprofile bereinigt, geschuetzte Altprofile erhalten; eigenes
Supabase mit Backup-Volumes gestoppt, fremde Docker-Dienste weiter gesund.
Vier normale Releaseartefakte SHA256-identisch. Beide Diff-Gates, Hygiene
und lesender Release-Dokumentcheck gruen. Keine gesamte Produktfreigabe.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#auftragsbestaetigungs-detailfenster-nachlauf-vom-18102026).

## Angebotsentwurf bearbeiten: Nachlauf vom 18.10.2026

Zwischenlauf vor finaler Ebenen-/Zahlungskorrektur: 172 verpflichtende Suiten /
2.003 Tests, keine Auslassung, 23,936 s. Finale normale Gesamtprobe nach allen
Korrekturen: 172 Suiten / 2.009 Tests, keine Auslassung, 179,933 s, gruen.
Vier vorhandene Editor-/Rechen-/Fenster-/Zahlungssuiten: 79 direkte Faelle,
24 neu (18 Editor, drei Kontext, drei Zahlungsschliessen). Vier Bereiche,
ein Zeilenmenue, aktive Anpassungen sichtbar, lesende Details nicht dirty,
volle Texte und acht-/vierstellige Eingaben, eine Nettovorschau, Zeilen-
IDs/Grenzen und Originalberechnung, Busy-/Zentralpruefung, Fehler/Retry,
anderer/gebundener Zentralstand, Entwurf/Unmount/Rechtewechsel geprueft.

Typecheck, gezielter/regulaerer Lint, Scope-/Import-/Testinventare gruen;
133 Quellen / 89 Evidenz-Suiten, Closure 397 und zwei Kompatibilitaetsseiten
unveraendert. Zwei bestehende Ebenenquellen explizit im Basis-Changeset/
Commit-Plan, keine neue Datei/Suite, breite Ausnahme oder Backend-Migration.
jsdom-UUID-Testgeber und Menue-Doppel sind keine Produktinstrumentierung
oder Geometrie-/Tastaturabnahme. Kein neuer Preisalgorithmus.

Vollstaendige reale Browserprobe und finale separate Windows-Probe gruen.
Erster Browser-Teilversuch
nach schmalen Ansichten erreichte eine unruhige Rueckwechsel-Geometrie vor
dem Ziehen. Jetzt auf die wirkliche 1024-px-Wiederherstellung warten; gleiche
540/900-px-Ziel- und Spaltenassertionen bleiben. Keine Ausnahme als gruen
gezaehlt. Weitere Probe deckte verdecktes Radix-Menue hinter dem Dialog auf:
Besitzerkontext bestimmt jetzt Portalschicht; elementFromPoint prueft echte
Anklickbarkeit statt nur Bounds/ARIA. Weitere Probe fand eine falsche
Schliesswarnung nach asynchronem Zahlungsdaten-Laden: alle eigenen Inputs
und ungewisse Vorgaenge werden nun explizit von gelesenen Daten getrennt.
Erst nach beiden Korrekturen ganze Browserprobe ueber elf Bereiche gruen,
einschliesslich Kalkulation, Eigenzeit, PDFs und Entwurfs-/Schliessschutz.
Anschliessend kompletten Ablauf im frisch gebauten isolierten Windows-Paket
wiederholt, ebenso gruen, einschliesslich Neustart/Sitzung. Vorherige Pakete
nicht als finale Abnahme verwendet; Sichtkontrolle der schmalen Menue- und
Fensterbilder ergaenzt. Keine parallele Datenbank-Codegenerierung.
Eigene Laborkonten, neue Datenbanken und Laufprofile bereinigt; Altprofile
erhalten, Supabase mit Backup-Volumes gestoppt, fremde Docker-Dienste gesund.
Vier normale Releaseartefakte SHA256-identisch; beide Diff-Gates, Hygiene
und lesender Release-Dokumentcheck gruen. Keine normale Installerfreigabe.

## Rechnungsanlage: Nachlauf vom 18.10.2026

82 direkte Faelle bestanden: 31 Editor, drei API-Vertrag, 22 dezimale
Vorschaurechnung, 26 zentrale Uebersicht. Darunter Kunden-/Projektbindung,
offene Parent-Refreshs, Pruefbestaetigung, Positionsuebernahme/Entwuerfe,
Rollen-/Kontowechsel, Dirty-/Busy-Schutz, POST/ACK-Ungewissheit, PDF-GET-
Wiederholung ohne weitere Anlage, gespeicherte Serverbetraege und vier-
stellige EPs. HALF_UP, Summierung vor Schlussrundung, gemischte Steuern,
Nullpreis, Grenzen/501 Positionen und ignorierte Cache-totals geprueft.
Zwischenversuche mit falschem Eingabelabel bzw. BigInt-Exponentiation unter
dem aelteren TS-Testziel sind nicht als Abnahme gezaehlt. Label korrigiert,
Power-Funktion ohne Math.pow(BigInt) verwendet; kein Testziel/Timeout/Skip
geaendert. Finaler normaler Gesamtlauf nach dem letzten Nebenaktionsstil:
175 Suiten / 2.066 Tests, 665,607 s, vollstaendig gruen und keiner uebersprungen.
Der davor fuer diese Korrektur abgebrochene Teilversuch zaehlt nicht als Abnahme.

Drei neue genau benannte Suiten und ein neuer Produktpfad: 175 Beta-Suiten /
80 Legacy-Suiten separat, 134 Quellen / 92 Evidenz-Suiten, Closure 398.
Typecheck, gezielter Lint, Inventar-/Produkt-/Import-/Desktop-Scope gruen.
Browserprobe nach finalem Nebenaktionsstil/200 Decimal-Paritaetsfaellen komplett
gruen; dieselbe finale Probe im danach frisch gebauten isolierten Windows-Paket
ebenfalls gruen, samt Neustart/Sitzung. Eine absichtliche synthetische
DRAFT-Anlage vor der bestehenden lesenden Tour separat beobachtet, keine
Aufweichung von deren mutations-leer-Pruefung. Kein Versand. Vorherige volle
Browserprobe bestanden; ersetzt nicht den finalen Stand. Beide finalen Laeufe
pruefen 200 Decimal-Paritaetsfaelle, genau eine bewusste DRAFT-Anlage,
unveraenderte bestehende Rechnungen und keinen Versand. Sichtpruefung der
schmalen Ansichten ergaenzt; normale Releaseartefakte SHA256-identisch.
Eigene Laborkonten/Datenbanken/Profile bereinigt; Supabase mit Backup-Volumes
gestoppt, fremde Docker-Dienste weiter gesund. Beide Diff-Gates, Hygiene und
lesender Release-Dokumentcheck gruen. Kein normaler Installer ersetzt.

Keine pauschale Freigabe: Raw-Serverparitaet loest nicht die additiv moegliche
Centabweichung unabhaengig gerundeter Netto-/Steuer-/Bruttoanzeigen. Gemeinsame
Backend-/PDF-/E-Rechnungs-Rundungspolitik, serverseitige Idempotenz bei verlorener
Anlageantwort und echte Firmen-/Geraeteabnahme bleiben vor Marktstart noetig.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsanlage-nachlauf-vom-18102026).
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#angebotsentwurf-bearbeiten-nachlauf-vom-18102026).

## Rechnungsanlage-Idempotenz: 18.10.2026

Server-/API-Haertung, keine Rundungs- oder Bestandsbelegaenderung.
POST /invoices verlangt eine gespeicherte Vorgangskennung; ein identischer
Mandant/Konto/JSON-Vorgang liefert denselben Beleg, geaenderte Daten/Konten
einen Konflikt. Migration additiv, Altbelege behalten NULL. Die vorhandene
UI-Sitzungssperre bleibt bei ungeklarten Antworten/Idempotenzkonflikten
erhalten; kein automatischer POST-Retry oder komfortabler Resume behauptet.

Finaler normaler Gesamtlauf: alle 175/175 Suiten und 2.069/2.069 Faelle
bestanden, 304,545 s, none skipped. Die zwei direkten geaenderten Suiten
umfassen jetzt 33 Dialog- und vier API-Faelle. Zusaetzlich 88 Backend-
Invoice-Service-Testfaelle bestanden, darunter sechs neue Hash-/Replayfaelle.
Echter Service-/PostgreSQL-Probelauf mit acht parallelen gleichen POSTs,
absichtlich nach Commit verworfener Antwort, Prozess-Kill/Neustart,
Mandanten/Konto/Rechten, Unique-/Unveraenderlichkeitsregeln sowie Upgrade
eines Altbelegs vom Vorgaengerschema gruen. Zwei verschluesselte echte
SQL-Restores erhalten Vorgangskennungen und Schutzregeln. Finale Browser-
Gesamtprobe mit echten JWTs, einer bewussten generischen Rechnungsanlage
und allen elf Bereichen gruen. Keine reale Rechnung versendet.

Die Angebots-/AB-/Rechnungs-/PDF-Kettenprobe wurde dem verpflichtenden
generischen Anlageschluessel angepasst, ohne die bisherige AB-Bypass-Sperre
abzuschwaechen. Nach einem zunaechst fehlenden Schluessel in dieser
Negativfixture und fehlendem pdftotext mit der vorhandenen Python-
pdfplumber-Alternative vollstaendig gruen. Keine Pruefung ausgelassen.

Finale gesamte Windows-Probe im frisch gebauten isolierten Paket gruen,
einschliesslich Rechnungsanlage, nativer PDF-Dateiablage, aller elf Bereiche
und Neustart/Sitzung. Abschliessender dedizierter Server-Nachlauf prueft
auch direkte unvollstaendige DB-Key-/Hashpaare, verbotene nachtraegliche
Legacy-Kennungen und Wiederholung eines ueber echten API-PATCH stornierten
Belegs. Komplett bestanden. Normale Releaseartefakte SHA256-identisch;
eigene Labordienste mit Backup-Volumes gestoppt, synthetische Ressourcen
bereinigt, geschuetzte alte Profile/fremde Dienste unveraendert. Beide
Diff-Gates, Hygiene und lesender Release-Dokumentcheck gruen. Kein normaler
Installer ersetzt, keine Migration der normalen Anwendungsdatenbank, kein
Deployment. Koordinierter Versionsrollout wegen des neuen Pflichtfelds,
explizite UI-Wiederaufnahme und gemeinsame Beleg-Rundung bleiben offen.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsanlage-idempotenz-nachlauf-vom-18102026).

Gesonderter offener Befund: Die zusaetzlich gestartete alte Probe
pnpm test:procurement-db:isolated bricht an ihrer seit 20260910010000
veralteten erwarteten Migrationsliste ab. Ihre nachfolgenden Fachtests
wurden nicht erreicht und gelten nicht als gruen. Keine Assertion zur
Umgehung entfernt; der eigene temporaere Cluster wurde bereinigt. Dies
begrenzt eine pauschale Backend-Gesamtfreigabe, nicht das vollstaendig
ausgefuehrte 175-Suiten-Gate oder den neuen dedizierten Server-Probelauf.

## Rechnungsanlage wiederaufnehmen: 18.10.2026

GET-only-Wiederaufnahme mit bestehender konto-/projektbezogener
Sitzungskennung. Kein Ersatz-POST, auch nicht nach 404, keine neuen Preise,
Stammdaten, Steuerfreigaben oder Versandaktionen. Gespeicherte Anschrift,
Positionen, Betraege und Status ersetzen lokale Vergleichseingaben erst
nach Antwort-/Scopepruefung. Storno erlaubt hier kein erneutes Erstellen
oder PDF-Laden. Fehlende alte/defekte Kennungen bleiben manuell zu pruefen.

Normaler Gesamtlauf: alle 175 Suiten / 2.101 Faelle bestanden, nichts
uebersprungen. Nach abschliessenden Hinweis-/Vorschau-Textklarstellungen
erneut alle 69 direkt betroffenen Faelle bestanden (63 Dialog, sechs API).
Inventar 175/80, Produktzuordnung 134/92 und Importclosure 398 unveraendert;
keine Testauswahl abgeschwaecht. Typpruefung und gezielter Lint bestanden.

89 Invoice-Service-Faelle und der vollstaendige dedizierte reale Server-
Probelauf bestanden. Dieser umfasst unveraenderte Belege durch GETs,
Kontext/Rechte/Parameter/Cache-Control, echte noch wartende POST-Transaktion
mit vorlaeufigem 404 und spaeterem 200, Antwortverlust und Prozess-Neustart
sowie die bisherigen Upgrade-/Idempotenz-/Storno-/DB-Invarianten.

Browser-/Windows-Labor erweitert um bewusst verworfene echte Commit-Antwort,
Schliessen/Wiederoeffnen, GET-only-Suche ohne lokale Wiederherstellung,
gespeicherte Anschrift trotz geaenderter synthetischer Live-Stammdaten und
PDF derselben ID. Mutationsbeobachter weiterhin exakt ein Rechnungs-POST,
kein Dispatch, alle alten Rechnungen unveraendert. Bestehende lesende
Elf-Bereiche-Tour nicht abgeschwaecht. Erster Fixturefehler beim adressierten
BusinessPartner wurde auf den echten organizationId_id-Schluessel korrigiert,
danach die gesamte Browserprobe bestanden. Nach Sichtpruefung und letzten
Hinweisklarstellungen finale Laeufe; Schlussstand siehe Fortschreibung.

Finale Browser-Gesamtprobe nach allen Klarstellungen komplett bestanden.
Danach frisch gebautes isoliertes Windows-Paket: ebenfalls komplette
Gesamtprobe gruen, inklusive Antwortverlust/Wiederfinden, zwei PDF-GETs
derselben ID, nativer Dateiablage und Neustart mit erhaltener Sitzung.
Sichtpruefung der finalen 320-px-Such-/Belegansichten in beiden Oberflaechen
ergaenzt. Keine alten Rechnungen/Versanddaten geaendert. Alle eigenen neuen
Testdatenbanken, synthetischen Konten, Profile und Migrationskopien
bereinigt; eigene Supabase-Dienste mit Backup-Volumes gestoppt. Fremde
Docker-Dienste und geschuetzte alte Profile unveraendert. Normale vier
Releaseartefakte SHA256-identisch. Beide Diff-Gates, Hygiene und lesender
Release-Dokumentcheck bestanden. Keine warnungsfreie/physische Abnahme
behauptet; bekannte Build-/DEP0060-/Proxy-Shutdown-Hinweise bleiben sichtbar.

Keine neue Migration, keine Produktivdatenbank, kein normaler Installer
oder Deployment. Server-/PDF-/E-Rechnungs-Rundung und die vorher dokumentierte
veraltete zusaetzliche Beschaffungsprobe bleiben offen, letztere nicht als
gruene Evidenz ausgegeben. Keine neue vollstaendige Backend-/Marktfreigabe.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsanlage-wiederaufnehmen-nachlauf-vom-18102026).

</details>
