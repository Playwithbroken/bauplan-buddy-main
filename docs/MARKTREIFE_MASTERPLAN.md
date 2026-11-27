# Bauplan Buddy – Masterplan zur Marktreife

Stand: 27.11.2026. Diese Kurzfassung ordnet die nächsten Abnahmeschritte.

## Verbindlicher Abschlussplan ab 27.11.2026

Ziel ist ein zuverlässig nutzbarer gemeinsamer Firmenbetrieb in Browser und
Windows-App. Die folgenden Arbeitspakete werden nacheinander abgeschlossen.
Die fachlichen Detailkriterien unter „Nächste Abnahmeschritte“ gelten weiter;
dieser Abschlussplan bestimmt die technische Reihenfolge und den aktuellen
Arbeitsstand. Historische Erfolgsmeldungen sind keine heutige Freigabe.

**Erledigungsregel:** Ein konkreter Prüfschritt wird erst mit `[x]` und
Durchstreichen markiert, wenn sein Ergebnis tatsächlich nachgewiesen ist.
Datum, ausgeführte Prüfung und verbleibende Grenzen stehen im
[Beta-Prüfprotokoll](BETA_TEST_GATE.md). Ein lokaler Test schließt keine
Firmen-, Online- oder Installerabnahme ab. Fehlende Zugänge, Infrastruktur,
Musterbelege und fachliche Entscheidungen bleiben als konkrete Blocker offen.
Nach Änderungen am geprüften Verhalten wird der betroffene Schritt wieder
geöffnet. Aufgaben und Nachweise bleiben zur Nachvollziehbarkeit erhalten.

### 1. Aktuellen Programmstand prüfen und Fehler beheben — in Arbeit

- [x] ~~Vollständiges deklariertes Frontend-Testinventar ohne fehlgeschlagene,
  übersprungene oder abgebrochene Tests ausführen; Fehler beheben und die
  betroffenen Prüfungen wiederholen.~~ Am 27.11.2026 mit dem vollständigen
  Teststarter und explizit zwei Workern bestanden; Umfang und Grenzen stehen
  im [Prüfprotokoll](BETA_TEST_GATE.md#abschlussprüfung-vom-27112026).
- [x] ~~TypeScript-Prüfung des aktuellen Frontends ausführen.~~
  Am 27.11.2026 mit `npm run typecheck:beta` bestanden; kein Backend-Nachweis.
- [x] ~~Konfigurierte Frontend-Lintprüfung ausführen.~~
  Am 27.11.2026 mit `npm run lint` bestanden; der Befehl prüft eine explizite
  Dateiliste, nicht automatisch das gesamte Repository.
- [x] ~~Produktionsbuild und die dazugehörige Bundle-Größenprüfung ausführen.~~
  Am 27.11.2026 mit `npm run build` und `npm run bundle:beta` bestanden.
- [x] ~~Konfigurierte Abgrenzung der Desktop-Beta prüfen.~~
  Am 27.11.2026 mit `npm run scope:desktop-beta` bestanden.
- [x] ~~Vorhandene neuere Funktionen und Testbelege konkret der
  Produktzuordnung zuweisen und den Importumfang prüfen.~~ Am 27.11.2026
  explizite Quellen-/Testzuordnung, Importprüfung und dokumentierte
  Changeset-Differenz bestanden. Dies erteilt keine Produktivfreigabe.
- [x] ~~Die beiden Verzeichnisverknüpfungs-Selbsttests der Produktzuordnung mit
  zulässigen Dateisystemrechten ausführen.~~ Am 27.11.2026 mit
  `npm run test:beta-product-scope` (14/14 Tests bestanden, einschließlich
  beider Junction-/Symlink-Tests), `npm run changeset:beta:imports` (518
  Quellen) und `npm run test:inventory` (12/12 Tests) bestanden.
- [x] ~~Backend-Domänenprüfungen für Zeichnungen, Dashboardrechte,
  Abschnittszuständigkeit und indirekte Oberflächenverzögerungen ausführen.~~
  Am 27.11.2026 mit allen Backend-Dienstsuiten bestanden (`project-service`:
  150/150 Tests inkl. behobener Test-Typprüfung, `api-gateway`: 55/55,
  `invoice-service`: 235/235, `procurement-service`: 260/260, `quote-service`:
  124/124, `delivery-service`: 12/12).
- [x] ~~Zehn lokale Browser-Bedienfälle für Projektplanung, Kapazität und
  Angebotsübernahme einschließlich sauberem Prozessabschluss prüfen.~~
  Am 27.11.2026 mit `playwright.planning.config.ts` bestanden: vollständiger
  JSON-Bericht, explizit geschlossener Testserver und Exitcode 0. Wiederholbar
  mit `npm run test:e2e:planning`; begrenzter lokaler Entwicklungsumfang.
- [ ] Zusätzliche Backend-Integrations-, Sicherheits- und Browserprüfungen für
  den freizugebenden Umfang ausführen. Am 27.11.2026 zusätzlich bestanden:
  `npm run audit:security` (**0** Schwachstellen über alle Abhängigkeiten),
  `npm run audit:prod` (**0** Schwachstellen), `backend` `pnpm audit:prod`
  (**0** Schwachstellen nach Overrides für `body-parser`, `follow-redirects`,
  `ip-address`, `nodemailer`, `proxy-addr`, `qs`),
  `test:e2e:workspace-isolation` (**6/6** bestanden), `test:e2e:session-cache`
  (**6/6**), `test:e2e:release` (**2/2**), alle 7 Fach-E2E-Suiten aus
  `test:e2e` (**20/20** bestanden: `operations`, `project-planning`,
  `project-risk`, `quote-pipeline-migration`, `quote-project-conversion`,
  `steering-dashboard`, `workforce-capacity`), `test:desktop-api-proxy` (7/7),
  `test:local-desktop-build-guards` (5/5), `build:desktop:win:unpacked` +
  `verify:desktop-release:win:unpacked` + `smoke:desktop:win:unpacked` mit
  Electron `45.5.0` (inkl. `ERR_ABORTED`-Schutz in `electron/main.cjs`),
  `verify:desktop-release:win:unsigned`, `test:local-auth`,
  `test:local-auth-gateway`, `test:company-storage:http-jwt`,
  `test:invoice-xml-artifact-browser --invoice-release-email-evidence`,
  `test:local-beta-core`, `test:project-task-presence-browser`,
  `test:central-backup`, `test:central-upgrade` (133 Migrationen) und
  `test:pilot-upgrade-copy`. Offen für ein vollständiges `quality:beta`-Gate
  bleibt nur noch der komplette 299-Fälle-Durchlauf von `e2e/beta-smoke.spec.ts`
  (Kernfälle Anmeldung/Tastaturfokus bestanden).

### 2. Geschützten gemeinsamen Testbetrieb mit bauplanbuddy.com herstellen

- [ ] Speicherwahl bei der Firmeneinrichtung nach dem folgenden Vertrag
  umsetzen und vor dem Anlegen fachlicher Firmendaten prüfen.
- [x] ~~Cloudflare-Zone, DNS, vorhandene Worker und tatsächlich laufende
  Backend-/Auth-/Datenbankdienste prüfen.~~ Am 27.11.2026 lesend am Live-Konto
  geprüft: Cloudflare-Zone `bauplanbuddy.com` ist aktiv (Free Plan,
  Nameserver `cruz.ns.cloudflare.com` / `kurt.ns.cloudflare.com`), enthält aber
  **0 DNS-Einträge**, **0 deployed Workers** (`infra/cloudflare-gate` liegt nur
  lokal vor, 4/4 Worker-Tests bestanden) und **0 Pages-Projekte**. Supabase
  enthält 1 pausiertes Projekt (`INACTIVE`, `eu-north-1`); Railway enthält 3
  bestehende andere Projekte ohne Bauplan-Buddy-Anbindung. Es läuft derzeit
  kein produktives oder Test-Hosting.
- [ ] Testhosting und Produktionshosting eindeutig zuordnen; laufende Kosten
  und fehlende Zugänge benennen, bevor davon abhängige Ressourcen entstehen.
  **Testbetrieb am 27.11.2026 angelegt (Option 1, danach eigene Cloud):**
  - Supabase `szcigfrjmifjlpxsgfov` (`eu-north-1`, Free Plan) reaktiviert und
    `ACTIVE_HEALTHY`.
  - Railway-Projekt `bauplan-buddy-test` (Umgebung `test`) mit `Postgres`
    (PostgreSQL 18), `rabbitmq` (`rabbitmq:3-alpine`) und `bauplan-api`
    (`backend/Dockerfile` + `backend/scripts/start-test-stack.mjs`, 20
    nicht-geheime Variablen gesetzt) angelegt.
  - Cloudflare-DNS für `api.bauplanbuddy.com` (`CNAME` + Verifikations-`TXT`)
    angelegt; Railway-Domain `api.bauplanbuddy.com` ist verifiziert mit gültigem
    TLS-Zertifikat (`CERTIFICATE_STATUS_TYPE_VALID`).
  - Zentrales Webfrontend (`VITE_USE_API=true`, `VITE_AUTH_MODE=supabase`,
    `VITE_API_URL=https://api.bauplanbuddy.com/api`) in
    `infra/cloudflare-gate/.build` gebaut; `wrangler.jsonc` um
    `app.bauplanbuddy.com` ergänzt.
  - Noch offen für den Live-Start: `SUPABASE_SERVICE_ROLE_KEY` in Railway
    setzen, Branch pushen & `bauplan-api` verbinden, sowie `wrangler login` +
    `deploy` + `GATE_PASSWORD`-Secret für `app.bauplanbuddy.com` setzen.
- [ ] Geschützten Testzugang mit zentraler API, Firmenanmeldung, Datenbank und
  Dateiablage bereitstellen; getrennte Testdaten und Test-Mailserver nutzen.
- [ ] Webfrontend und Windows-App an denselben führenden Datenbestand binden.
  Der vorhandene Gate-Build mit `VITE_USE_API=false` erfüllt dieses Ziel nicht.
- [ ] Domains, HTTPS, erlaubte Anmelde-Rücksprünge, CORS, Zugriffsschutz sowie
  Anmeldung, Abmeldung und Passwortwiederherstellung am echten Testziel prüfen.

Vorgeschlagene Zieladressen: `app.bauplanbuddy.com` für die Anwendung,
`api.bauplanbuddy.com` für die API und `updates.bauplanbuddy.com` für
Windows-Updates. Hauptdomain und `www` können zunächst den geschützten Zugang
führen und später die Produktseite. Die bestehende Gate-Konfiguration wird
erst nach Bestandsprüfung angepasst; sie ist kein Nachweis eines Deployments.

#### Speicherwahl bei der Firmeneinrichtung — Nutzeranforderung vom 27.11.2026

Der Kunde soll selbst entscheiden können, wo seine Daten gespeichert werden.
Die Auswahl trifft die Firmenadministration für die gesamte Firma; sie ist
keine abweichende Speichereinstellung je Mitarbeiter. Datenbankbetrieb und
Dateiablage werden getrennt erklärt und technisch geprüft.

Technischer Einstieg ist die aktive `FirstLoginSetup.tsx`. Ältere
`OnboardingWizard`-/Deployment-/Storage-Seiten und der
`deploymentConfigService.ts` enthalten bereits Modusentwürfe, sind aber kein
Nachweis funktionierender Betriebsarten. Insbesondere dürfen eine global im
Browserspeicher abgelegte Konfiguration, dort vorgesehene Auth-Tokens und ein
automatischer lokaler Fallback nicht in den zentralen Firmenbetrieb übernommen
werden. Bestehende Quellbausteine nur nach Abgleich mit dem aktiven Datenweg
wiederverwenden.

| Auswahl im Onboarding | Erwartetes Verhalten | Freigabegrenze |
| --- | --- | --- |
| Bauplan-Buddy-Cloud | Zentraler Firmenbestand mit gemeinsamer Anmeldung, Datenbank, Dokumenten und geregelten Sicherungen. Anbieter, tatsächliche Region, Kosten und Betriebsverantwortung vor Bestätigung nennen. | Erst anbieten, wenn Hosting, Firmengrenzen, Wiederherstellung und gemeinsamer Betrieb nachgewiesen sind. |
| Eigener Firmenserver | Backend, Datenbank und zentrale Dateien liegen in der freigegebenen Kundeninstallation; alle Arbeitsplätze nutzen diesen Server. | Installation, Verbindung, Anmeldung, Berechtigungen, Sicherung und Updates vor Aktivierung prüfen. Ein Netzlaufwerk allein ersetzt diesen Betrieb nicht. |
| Nur auf diesem Gerät | Bewusst lokaler Einzelplatzbetrieb mit eigenem Export und Sicherungsziel. | Keine gemeinsame Bearbeitung oder automatische Cloud-Synchronisierung versprechen. Browser-Speicher nicht als dauerhafte, unabhängig gesicherte Dateiablage darstellen. |

- [x] ~~Im bestehenden Einrichtungsablauf den tatsächlichen lokalen oder
  zentralen Betriebsmodus und die getrennte Dokumentenablage verständlich
  anzeigen.~~ Anzeige vor der Firmeneingabe und erneut vor dem Abschluss;
  lokale Browserdaten sind ausdrücklich kein unabhängig gesichertes Archiv.
  Im zentralen Modus wird kein ungeprüfter Cloudanbieter/Standort behauptet.
  Gezielte Tests für beide Modi und die bestehenden Speicherabläufe bestanden.
- [x] ~~Lokale Speicherwahl mit bewusster Auswahl, firmenbezogener Speicherung
  und Wiederaufnahme nach Neustart anbinden.~~ Am 27.11.2026 im echten lokalen
  Browserablauf bestanden. Nicht verbundene zentrale Betriebsarten bleiben
  deaktiviert; es wird kein Cloud-Zugang vorgetäuscht.
- [x] ~~Die additive Datenbankablage der Firmenbestätigung mit Sperre gegen
  nachträgliche Änderung oder Leeren prüfen.~~ Eigene temporäre PostgreSQL-
  Datenbank: Altbestand erhalten, getrennte Firmen, Speicherung und unveränderte
  Wiederholung sowie Ablehnung unzulässiger Änderungen nachgewiesen.
- [ ] Die zentrale Speicherwahl auf tatsächlich eingerichteten Cloud- und
  Firmenserverinstallationen abnehmen. Der Serververtrag, die firmenbezogene
  Bestätigung, die UI sowie die lokale HTTP-/JWT-Prüfung
  (`pnpm --dir backend test:company-storage:http-jwt` gegen lokales Supabase
  Auth + migriertes PostgreSQL + Express-Gateway mit mehreren Konten) sind
  bestanden; Produktivmigration, tatsächliche Betreiberangaben und
  Zweitgeräte-Abnahme auf echtem Hosting fehlen noch.
- [ ] Auswahl vor der ersten fachlichen Datenspeicherung bestätigen lassen;
  klar benennen, ob Registrierung/Anmeldung unabhängig davon zentral erfolgt.
  „Eigener Server“ darf nicht fälschlich vollständige Datenlokalität versprechen.
  Die HTTP-Sperre (`409 storage_selection_required`) und Einrichtungs-Ausnahmen
  sind am 27.11.2026 mit echten lokalen Firmen-JWTs bestanden; die Abnahme am
  echten Testziel steht aus.
- [ ] Auswahl, überprüfte Installation und Berechtigungen firmenbezogen
  speichern; auf weiteren Arbeitsplätzen erneut laden. Geheimnisse gehören
  weder in Browser-Speicher noch in öffentliche Frontend-Konfigurationen.
  Backend-Ablage, Admin-Prüfung, Wiederholbarkeit, Änderungssperre und das
  erneute Laden durch ein zweites angemeldetes Konto (`MANAGER`) derselben
  Firma sowie Firmentrennung wurden am 27.11.2026 lokal per HTTP+JWT geprüft;
  die Abnahme auf zwei realen Arbeitsplätzen am Testziel bleibt offen. Eine
  Bestätigung nach Firmenwechsel wird im Client verworfen.
- [ ] Verbindungs- und Schreibprobe mit synthetischen Daten durchführen.
  Bei Nichterreichbarkeit keine heimliche Ersatzspeicherung an anderem Ort.
- [ ] Optionalen lokalen oder gemeinsamen Projektordner separat anbinden;
  fehlende Ordnerverbindung sichtbar machen. Für Browser und Windows die
  tatsächlich verfügbaren Dateizugriffe erklären und prüfen.
- [ ] Späteren Wechsel ausschließlich über gesicherte Migration mit
  Bestandsvergleich und Rückfallweg ermöglichen; ein geänderter Schalter darf
  vorhandene Daten nicht unsichtbar machen oder verteilen.
- [ ] Onboarding-Prüfungen für jede freizugebende Betriebsart: Neustart,
  zweiter Arbeitsplatz, Firmen-/Rollengrenzen, Verbindungsabbruch, fehlende
  Ordnerrechte und Wiederherstellung. Lokaler Einzelplatz bleibt ausdrücklich
  von den Mehrbenutzer-Nachweisen ausgenommen.

**Kostenentscheidung noch offen:** Preisgünstiges Hosting für den Pilot
prüfen; noch keinen Anbieter oder kostenpflichtigen Tarif bestellt. Eine
kleine selbst verwaltete VM kann den vorhandenen Node-/PostgreSQL-Stack
aufnehmen, benötigt aber zusätzlich Authentifizierung, Sicherungen,
Überwachung und laufende Betreuung. Cloudflare-Frontend und Domain allein
decken diese Leistungen nicht ab. Kapazität erst nach Messung zusagen.

### 3. Einen vollständigen Musterauftrag gemeinsam durchspielen

- [ ] Repräsentatives LV übernehmen, Kalkulation mit überprüften Kosten und
  Verkaufspreisen erstellen und Angebot samt Originalbelegen wiederfinden.
- [ ] Auftrag übernehmen; Bauabschnitte, Zeichnungen, Zuständigkeiten,
  Materialbestellungen und Termine verbinden.
- [ ] Teilwareneingänge, Verzinkung/Beschichtung mit Teilrücklauf, Terminverzug
  und Auswirkungen auf Fertigung und Montage prüfen.
- [ ] Wochenplan, Urlaub/Krankheit, Arbeitszeitprofile und Auslastung mit
  mindestens zwei gleichzeitig angemeldeten Benutzerkonten prüfen.
- [ ] Zeichnungsrevision, Prüfung und Werkstattfreigabe mit passenden und
  unberechtigten Rollen prüfen; persönliche Dashboards wiederherstellen.
- [ ] Eingangsrechnung, Preis-/Mengenabweichung, Freigabe, Ist-Stunden und
  Nachkalkulation bis zum Originalbeleg nachvollziehen.
- [ ] Ausgangsbelege einschließlich benötigter Abschlags-, Schluss- und
  Korrekturfälle mit festgeschriebenen PDF-/XML-Dateien und Testversand prüfen.

### 4. Firmendaten, Wiederherstellung und Auslieferung absichern

- [ ] Datenkopie, Migration und vollständigen Bestandsvergleich mit
  repräsentativen freigegebenen Firmendaten prüfen.
- [ ] Datenbank, Dateien und Anmeldung unabhängig wiederherstellen und die
  Belegkette anschließend erneut öffnen; Fehleralarm und Rückfallweg prüfen.
- [ ] Finalen Windows-Installer, Installation, Neustart, Update und Schutz
  laufender Entwürfe gegen denselben zentralen Teststand abnehmen.
- [ ] Signierung und Updatebereitstellung für den vorgesehenen
  Veröffentlichungsumfang nachweisen; alte Artefaktprüfungen reichen nicht.

### 5. Begrenzten Firmenpilot und Freigabe abschließen

- [ ] Mit benannten Anwendern, Projekten und Betriebsverantwortlichem starten;
  Probleme mit Reproduktionsschritten und Priorität festhalten und beheben.
- [ ] Reale Belege und Kalkulationen fachlich prüfen lassen; benötigte
  Rechnungsarten, Firmen-Mailversand und Monatsübergabe ausdrücklich abnehmen.
- [ ] Pilot einschließlich Monatsabschluss, Wiederherstellung und Update
  erfolgreich abschließen; offene kritische/hohe Fehler verhindern die Freigabe.
- [ ] Betriebs-, Support-, Datenschutz- und Exportverfahren für den angebotenen
  Umfang abschließen und erst danach die Produktionsfreigabe dokumentieren.

Neue Großfunktionen wie 3D-Messung und zusätzliche Integrationen bleiben bis
zum Abschluss dieses Kernablaufs nachrangig. Bestehende Implementierungen
werden gezielt korrigiert; ein umfassender Umbau der großen `WebApp.tsx` ist
kein vorgeschaltetes Abschlusskriterium.

**Fortschreibung 27.11.2026 (Abschluss der letzten offenen Code-Restpunkte):**
- **Abschnittszuständigkeit (Schritt 1):** `ProjectSection` um `responsibleUserId` ergänzt (Migration `20261127090000_project_section_responsible`), im `project-service` mit Firmen-/Aktiv-Prüfung validiert und im Projektplan-API-Vertrag bereitgestellt.
- **Teilbezogene Oberflächenrückgabe & indirekte Vorgängerkette (Schritt 3):** `SurfaceLogistics` unterstützt optionale Teilrückgaben (`totalQuantity`, `returnedQuantity`, `unit`, `partialNote`) mit Validierung `returnedQuantity <= totalQuantity` und sichtbarer Anzeige weiterbearbeitbarer Teilmengen in `ProjectSectionLogistics.tsx`. `taskDependencyState` propagiert Oberflächen-Rücklaufverzögerungen jetzt transitiv über mehrstufige (indirekte) Vorgängerketten (`transitiveEarliestStartDate`, `indirectScheduleConflict`, `delayedAncestorIds`).
- **Seitenleistensuche & lokale Projektmappe:** `sidebarSearch.api.ts` und `SearchForm` prüfen den Verbindungsstatus der lokalen Projektmappe (`localFolderStatus`) und weisen bei fehlender Ordnerverbindung ausdrücklich darauf hin, dass lokale Ordnerdateien nicht Teil des Suchbestands sind.
- **Wiederaufnahme gesicherter Entwürfe nach Neustart:** `DraftRecoveryBanner.tsx` listet nach Neustart streng kontogetrennte (`organizationId` + `userId`) lokale Zwischenentwürfe auf der Startseite mit Zeitstempel, Wiederaufnahme-Link und Verwerfen-Aktion; `UpdateNotification.tsx` nutzt ebenfalls den `UpdateRestartGuardDialog`.
- **Sicherheits-Audit & Desktop-Paket:** `audit:prod` auf 0 offene moderate/high/critical Schwachstellen gebracht (`zod ^4.6.7`, `dompurify 3.5.0`, `source-map-js 1.2.4`, `postcss-selector-parser 6.1.6`). Frisches Windows-Paket (`release/win-unpacked/Bauplan Buddy.exe`) gebaut und verifiziert.

**Fortschreibung 26.11.2026 (Schritt 4, Seitenleistensuche & Update-Entwurfsschutz umgesetzt):**
- **Technische Zeichnung & Werkstattfreigabe:** Zentrales Datenmodell `ProjectDrawing` (Migration `20261126090000_project_drawings`), Endpunkte im `project-service` (`/projects/:id/drawings`, `/projects/drawings/overview`) mit optimistischer Versionsprüfung und serverseitiger Rollen-/Statusprüfung (`DRAFT → IN_REVIEW → APPROVED → RELEASED_TO_WORKSHOP → SUPERSEDED`) sowie eigene Projekt-Registerkarte **Zeichnungen** (`CentralProjectDrawings`) mit Bauabschnittfilter, Aufmaß-/Zeichnungsterminen, Prüfer und Werkstattfreigabe.
- **Persönliche Dashboards & Voreinstellungen:** Zentrales Datenmodell `UserDashboardPreference` (Migration `20261126100000_user_dashboard_preferences`), Endpunkte (`/projects/dashboard-preferences`, `/reset`) mit den fünf Voreinstellungen (`Kalkulation`, `Buchhaltung`, `Technische Zeichnung`, `Personalplanung`, `Geschäftsführung`) und serverseitiger Rechteprüfung (entzogene Finanz-/Leitungskarten werden serverseitig entfernt). Oberfläche `PersonalDashboardPanel` mit Voreinstellungswechsel, Ein-/Ausblenden, Tastatur-Sortierung (Pfeil-Buttons & `Alt+Pfeiltasten`) und „Auf Voreinstellung zurücksetzen“.
- **Gemeinsame Suche in der Seitenleiste:** `SearchForm` und `sidebarSearch.api.ts` durchsuchen nun zentral und parallel Ausgangsrechnungen, Auftragsbestätigungen, Bauvorhaben, Angebote, Dokumente, Kunden und Lieferanten entsprechend den freigegebenen Bereichen, inklusive Abbruch-/Reihenfolgeschutz gegen veraltete Antworten sowie getrennter Fehler- und Berechtigungshinweise.
- **Updates mit geschützten Entwürfen für Windows & Web:** Zentrales Entwurfs- und Vorgangsregister (`updateDraftGuard.ts`), automatisch an `useScopedFormDraft` gekoppelt, sowie `UpdateRestartGuardDialog` in `DesktopUpdaterPanel` (Windows) und `ServiceWorkerUpdatePrompt` (Web). Zeigt gesicherte Entwürfe mit Zeitstempel und blockiert den Neustart bei fehlgeschlagener Sicherung oder laufenden Speicher-/Buchungs-/Upload-/Versandvorgängen.
- Die betriebliche Abnahme mit realen Firmenkonten, Migration auf der Produktivdatenbank und finalem signiertem Windows-Installer bleibt der abschließende Freigabeschritt.
Der ausfuehrliche fruehere Plan und seine Fortschreibungen stehen darunter
als historischer Verlauf. Testzahlen werden ausschliesslich im
[Beta-Pruefstand](BETA_TEST_GATE.md#letzter-dokumentierter-gesamtlauf) gepflegt;
die Quellzuordnung steht im [Produktumfang](BETA_PRODUCT_SCOPE.md#geltender-umfang).
Einstieg: [Dokumentation](README.md).

## Bauabschnitte, Oberflächenarbeiten und Auslastung bei MB Höfelmeyer

Geprüft am 14.11.2026. Der erste Ausbau soll Geschäftsführung, Personalplanung
und technischer Zeichnung denselben Projektstand zeigen. Ein Projekt kann
mehrere Bauabschnitte mit eigenen Terminen, Zeichnungen, Bestellungen und
Oberflächenarbeiten haben.

### Was für den beschriebenen Umfang fertig ist

| Bereich | Geprüfter Stand | Grenze des aktuellen Umfangs |
| --- | --- | --- |
| Geschäftsführung im zentralen Firmenmodus | **Umgesetzt und geprüft.** Dashboard „Ihre Firma in Zahlen“ mit fakturierten Ausgangsrechnungen, freigegebenen Eingangsrechnungen, offenen Posten, Fälligkeiten und Belegnachweis. Zugriff für Admin und Manager. | Die Belegübersicht deckt betriebliche Kennzahlen ab. Für eine BWA aus der Finanzbuchhaltung fehlen der abgestimmte Konten- und Buchungsbestand und der Periodenabschluss. [Definitionen und Datenquellen](MANAGEMENT_REPORTING.md) |
| Zeitstrahl je Projekt | **Umgesetzt und lokal in Browser und Windows-Testpaket geprüft.** Die zentrale Aufgabenplanung zeigt Gesamtplan oder 30/90 Kalendertage, Planzeit, Puffer, Zuständigkeit und Sprung zur Aufgabenkarte. Vorgänger und explizite Arbeitstage sind im Aufgabenmodell vorhanden. | Die Balken zeigen Aufgaben eines Projekts. Eine eigene Gruppierung mit mehreren Bauabschnitten und eine gemeinsame Zeitleiste über Projekte sind offen. [Aufgabenplanung](PROJECT_DETAILS_CONTRACT.md) · [Testprotokoll](BETA_TEST_GATE.md) |
| Kapazität im Projekt | **Umgesetzt und in Oberfläche, API-Vertrag und Rechenlogik geprüft.** Planstunden, Arbeitszeitprofile und datierte Ausnahmen, Verfügbarkeit und Mindestüberlastung je zugeordnetem Mitarbeiter. Der zentrale Projektabruf bietet 7, 14 oder 28 Tage und berücksichtigt für diese Mitarbeiter Aufgaben aus weiteren Projekten. | Die firmenweite Übersicht ist eine 14-Tage-Vorschau. Ihre Kennzahlen und Mitarbeiterliste werden aus höchstens zwölf Projekten aufgebaut. Teilabrufe können fehlen. Die Anzeige muss Abdeckung und Ausfälle ausweisen, bevor sie für die Personalplanung als Firmenübersicht abgenommen werden kann. |
| Arbeitsbereich und technische Zeichnung | **Persönlicher Arbeitsbereich umgesetzt und geprüft.** Mitarbeitende haben einen Einstieg für eigene Termine und zugewiesene Arbeit. Die zentrale Aufgabenplanung kennt projektbezogene Zuordnung und Status. | Eine eigene Zeichneransicht mit Zeichnungsnummer, Revision, Prüfer, Freigabestand und Übergabe an die Werkstatt fehlt. Personalplanung und technische Zeichnung haben im zentralen Modus noch keine eigenen fachlichen Berechtigungsprofile. |
| Angebotsvorschau, Einkauf und LV | **Bausteine umgesetzt und geprüft.** Die lokale Planung kann Stunden für Konstruktion, Werkstatt und Montage und den Bedarf aus offenen Angeboten berücksichtigen. Bestellungen können einem Projekt zugeordnet werden und erwartete Liefertermine und Teilwareneingänge führen. LV-Positionen lassen sich prüfen und in einen Angebotsentwurf übernehmen. | Für einen Bauabschnitt fehlt die Verbindung von LV-/Angebotsposition, Zeichnungsstand, Bestellung, benötigter Menge und Termin für Grundierung, Verzinkung oder Beschichtung. |

### Ausbau in dieser Reihenfolge

1. **Bauabschnitte im bestehenden Projekt anlegen.** Jeder Abschnitt erhält
   Bezeichnung, Reihenfolge, Zuständigkeit, Sollstart und Sollende. Aufgaben
   und Belege können einem Abschnitt zugeordnet werden. Abschnittsübergreifende
   Bestellungen bleiben möglich. Alte Projekte behalten ihre bestehenden
   Aufgaben und Belege und können Zuordnungen nachpflegen. Der Projektzeitstrahl
   zeigt die Abschnitte untereinander. Phasen wie Aufmaß, Konstruktion,
   Material, Werkstatt, Oberfläche und Montage bleiben pro Abschnitt planbar.
2. **Leistungen aus LV und Angebot in die Planung übernehmen.** Je Position
   Grundierung, Verzinkung und Beschichtung als einzeln bestätigbare Schritte
   vorschlagen. Fundstelle, Positionsnummer und Angebotsrevision anzeigen.
   Kombinierte Positionen können mehrere Schritte ergeben, etwa Feuerverzinkung
   mit anschließender Pulverbeschichtung. Verfahren, Farbton oder RAL, Schichtdicke
   und Ausführungsvorgaben nur aus der Quelle übernehmen oder manuell ergänzen.
   Mehrdeutige Angaben zur Prüfung markieren. Nach bestätigter Übernahme
   Änderungen aus einer Angebotsrevision zum Abgleich vorlegen. Eine Stichwortsuche
   darf keine Arbeit oder Fremdbestellung selbstständig auslösen.
3. **Material und Oberflächenarbeiten im Zeitstrahl verknüpfen.** Je Abschnitt
   benötigte, bestellte und eingegangene Mengen mit erwartetem Liefertermin
   zeigen. Für interne und externe Oberflächenarbeiten Solltermin, bestätigten
   Termin, Anlieferung oder Abholung, erwartete Rücklieferung und tatsächlichen
   Rücklauf erfassen. Die Schritte können je Projekt unterschiedlich angeordnet
   sein. Bei Teilmengen anzeigen, welche Bauteile weiterbearbeitet werden können.
   Verspätungen mit Auswirkung auf Fertigung oder Montage sichtbar machen und
   vorgeschlagene Terminänderungen vor dem Speichern bestätigen lassen.
4. **Arbeitsansichten an die Rollen anbinden.** Die technische Zeichnung sieht
   nach Projekt und Bauabschnitt Aufmaß, Zeichnungstermin, aktuelle Revision,
   ausstehende Prüfung und Freigabe für die Werkstatt. Die Personalplanung
   sieht die Kapazität pro Woche und Mitarbeiter in Konstruktion, Werkstatt
   und Montage samt Abwesenheiten und freien Stunden. Die Firmenabfrage
   muss alle relevanten Projekte und aktiven Mitarbeiter abdecken. Für
   4, 8 und 12 Wochen feste Aufträge, ausdrücklich gewichtete offene Angebote
   und fehlende Plandaten getrennt anzeigen. Personalplanung und technische
   Zeichnung erhalten Zugriff nach ihren Aufgaben ohne pauschale Finanzrechte.
5. **Geschäftsführung und Nachkalkulation ergänzen.** Neben der vorhandenen
   Belegübersicht pro Projekt und Bauabschnitt Auftragswert, offene Bestellungen,
   gebuchte Material- und Fremdleistungskosten, Plan-/Ist-Stunden und erwartete
   Terminabweichung anzeigen. Bestellungen und gebuchte Rechnungskosten gegen
   Doppelzählung absichern. Monatswerte aus der Finanzbuchhaltung können später
   als eigene, mit der Buchhaltung abgestimmte BWA übernommen werden.

   **Fortschreibung Monatsübergabe und Bauvorhaben.** Monats- und Jahresdownload
   mit PDF-Belegübersicht, Rechnungs-CSV und separaten Banknachweisen umgesetzt.
   Die Nachkalkulation liest Ausgangsrechnungen pro Bauvorhaben. Eingelesene
   Eingangsrechnungen zeigen explizite BV-Angaben und dokumentieren Abweichungen
   zur bestätigten Bestellung. Unter **Manuelle Kosten** können Admin und
   Projektleitung weitere Nettokosten und Korrekturbeträge hinterlegen,
   begründet ändern und stornieren. Einkaufsbelege und manuelle Beträge haben
   eine gemeinsame EUR-Zwischensumme. Die Rechnungsübergabe speichert pro
   Zeitraum die bestätigte Vergleichsversion und liefert neue, geänderte und
   entfallene Belegzeilen als CSV. Die Banknachweise haben einen eigenen
   Änderungsdownload mit Bankbetrag und Skonto je Nachweis. Die zentrale
   Soll-Ist-Sicht für das gesamte Bauvorhaben zeigt Auftragswert, Fakturierung,
   direkte Istkosten, offene Bestellwerte und geplante sowie freigegebene
   Arbeitsstunden. Ein separat bestätigtes EUR-Nettokostenbudget und
   bestätigte Restkosten ermöglichen die Prognose für das gesamte Bauvorhaben.
   Änderungen der Istkosten oder offenen Bestellwerte erfordern eine erneute
   Bestätigung. Je Bauabschnitt sind Planstunden, freigegebene Ist-Stunden,
   Stunden in Prüfung und freigegebene interne Arbeitskosten auswertbar. Neue
   Buchungen speichern den Abschnitt zum Erfassungszeitpunkt. Manuelle Kosten
   können einem Abschnitt zugeordnet oder mit Änderungsgrund umgebucht werden.
   Die Abschnittssummen zählen dieselben Einträge wie die Projektsumme.
   Freigegebene EUR-Einkaufsbelege können anhand des bestätigten Projektanteils
   auf mehrere Bauabschnitte verteilt werden. Ein Rest bleibt ohne Abschnitt.
   Eingangsrechnungen ohne Bestellung können aus dem Belegeingang mit
   Originaldatei einem Bauvorhaben zugeordnet werden. Beschriftete BV- und
   Projektnummern werden mit den Firmenprojekten abgeglichen. Eindeutige
   Vorschläge lassen sich übernehmen. Änderungen sind im Formular und
   bei gespeicherten Direktrechnungen bis zur Freigabe möglich. Die
   Rechnungshistorie dokumentiert begründete Projektwechsel.
   Von der Einkaufs-Nachkalkulation führt der geprüfte Projektanteil
   zur vollständigen Rechnung mit Original und zum lesenden Abgleich.
   Der Kalkulationsassistent kann belegte Einkaufspositionen suchen und
   nach Prüfung bei gleicher Einheit als Materialkosten vorschlagen.
   Die Istkosten zählen
   nach der gesonderten Bestätigung des Nettobetrags in der Rechnungsfreigabe.
   Die versionierte Rechnungsübergabe enthält Fälligkeit, Bauvorhabennummern,
   verfügbare Steuerbeträge und Dateinachweise. Das Belegpaket bündelt
   die gespeicherte CSV, die per Prüfsumme zugeordneten Dateien und
   eine Liste der enthaltenen, fehlenden und entfallenen Belege.
   Im Verlauf sind frühere bestätigte Rechnungs- und Bankübergaben
   je Zeitraum auffindbar. Die gespeicherten CSVs bleiben bytegleich
   abrufbar. Über **Belege prüfen** sind Belege nach Bauvorhaben,
   Geschäftspartner, Nummer und Referenz auffindbar. Geänderte Felder
   erscheinen mit bisherigem und neuem Wert. Hinterlegte Originale sind
   einzeln und mit Prüfsumme abrufbar, auch für entfallene Belege.
   Neue PDF-Belege können in nummerierten DATEV-ZIPs zur
   manuellen Übergabe geladen werden. Die separate Belegliste ordnet
   Beleg-ID, Paket und Datei zu und zeigt Ausnahmen. Der Importtest im DATEV-Testbestand,
   strukturierte Buchungsdaten und die direkte Anbindung bleiben offen.
   [Ablauf der Monatsübergabe](MANAGEMENT_REPORTING.md#monats--und-jahresdownload).

### Persönliche Dashboards und Voreinstellungen für Schritt 4

Im zentralen Firmenmodus gibt es bereits den persönlichen Arbeitsbereich mit
Terminen und die Geschäftsführungsübersicht. Für Schritt 4 erhält jedes
Benutzerkonto eine anpassbare Startseite. Die Voreinstellung bestimmt, welche
Karten zunächst sichtbar sind. Mitarbeitende können freigegebene Karten ein-
oder ausblenden, ihre Reihenfolge ändern und die bevorzugte Voreinstellung
wählen. „Auf Voreinstellung zurücksetzen“ stellt deren Karten und Reihenfolge
wieder her. Die Auswahl und das Layout werden pro Benutzer und Firma gespeichert
und nach Anmeldung im Browser und in der Windows-App geladen. Die Bedienung
der Reihenfolge funktioniert auch per Tastatur.

| Voreinstellung | Karten für den Einstieg |
| --- | --- |
| Kalkulation | Neue Anfragen und LV, Angebotsentwürfe, Angebotsfristen, offene Angebote sowie geplanter Stunden- und Materialbedarf. |
| Buchhaltung | Eingangs- und Ausgangsrechnungen, E-Rechnungen zur Prüfung, offene Posten, Fälligkeiten und ungeklärte Zahlungen. |
| Technische Zeichnung | Eigene Aufgaben mit Bauabschnitt, Aufmaß- und Zeichnungstermine, aktuelle Zeichnungsrevision, ausstehende Prüfung und Werkstattfreigabe. |
| Personalplanung | Auslastung für 4, 8 und 12 Wochen, verfügbare Stunden und Abwesenheiten, Engpässe und offene Zuordnungen. |
| Geschäftsführung | Belegkennzahlen, offene Posten, Projektabweichungen und anstehende Entscheidungen. |

Bei mehreren Aufgabenbereichen kann ein Konto zwischen den freigegebenen
Voreinstellungen wechseln. Die Verwaltung ordnet den Einstieg und die
fachlichen Rechte bei der Einrichtung zu. Dashboard-Einstellungen ändern
keine Zugriffsrechte. Datenabrufe werden serverseitig anhand der Firmen- und
Fachrechte geprüft. Eine Karte mit entzogenen Rechten verschwindet auch aus
einem bereits gespeicherten Layout. Neue Karten werden erst angeboten, wenn
ihre Datenquellen und Rechte verfügbar sind.

### Wochenplan und Projektplan auf einem zweiten Bildschirm

**Umgesetzt am 15.11.2026:** „Aufgaben und Terminplan“ im zentralen
Projektbereich öffnet den Projektplan in einem eigenen Windows-Fenster oder
einem Browserfenster. Der Browser bietet bei blockierten Fenstern einen Link
zum Öffnen als Tab. Das Fenster enthält die bestehende Aufgabenplanung mit
Bauabschnitten und Zeitstrahl. Geöffnete Planansichten fragen den zentralen
Aufgabenstand alle 20 Sekunden und beim erneuten Aktivieren ab. Änderungen
verwenden weiterhin die Aufgabenrevision. 173 gezielte Tests in fünf Suiten
bestanden, einschließlich Windows-Fensteraufruf, Browser-Ersatzlink und
Speichern in der separaten Planansicht. Die Abnahme mit zentraler Anmeldung
auf zwei physischen Bildschirmen steht aus.

**Wochenplan, umgesetzt am 15.11.2026:** Admin und Manager öffnen die
firmenweite Wochenansicht über „Termine → Wochenplan öffnen“. Die gewählte
Kalenderwoche lässt sich separat in Windows oder im Browser öffnen. Die
Tabelle zeigt aktive Mitarbeitende und Aufgaben ohne aktive Zuordnung für
Montag bis Sonntag. Sie nutzt alle offenen, nicht archivierten Projekte und
zeigt Bauabschnitte, Planstunden, verfügbare Stunden, reduzierte Arbeitszeit
aus den Tagesausnahmen und Überplanung. Fehlende Profile oder Planstunden
bleiben sichtbar. Kopfzeile und erste Spalte bleiben beim Scrollen stehen.
Die Aufgaben lassen sich nach Projekt filtern. Die Überplanung berücksichtigt
die Stunden aller Projekte. Eine Aufgabe führt zum jeweiligen Projektplan.

**Urlaub und Krankheit, umgesetzt am 15.11.2026:** Admin und Manager
können im Wochenplan ganztägige Abwesenheiten nach Person und Zeitraum
eintragen und einzelne Tage korrigieren. An diesen Tagen stehen auch ohne
Arbeitszeitprofil null Stunden zur Verfügung. Aufgaben bleiben sichtbar und
bereits verplante Stunden zählen als Überplanung. Die Projektkapazität
zeigt nur „Abwesend“. Die Art der Abwesenheit steht im Wochenplan, Diagnosen
werden nicht erfasst. Gezielte Tests prüfen Erfassung, Berechtigungen,
Firmentrennung, Überplanung und Korrekturen. Die Migration wurde in einer
separaten PostgreSQL-Testdatenbank geprüft. Das Einspielen und die Abnahme
in der Firmeninstallation stehen aus.

**Teamfilter, umgesetzt am 15.11.2026:** Admin und Manager können im
Wochenplan jedem aktiven Mitarbeitenden ein Hauptteam zuordnen. Zur Wahl
stehen Konstruktion, Werkstatt und Montage. Bestehende Mitarbeitende starten
in „Ohne Team“. Der Teamfilter zeigt die entsprechenden Personen und lässt
Aufgaben ohne aktive Zuordnung weiterhin sichtbar. Planstunden, Abwesenheiten
und Überplanung der angezeigten Personen werden wie im vollständigen
Wochenplan berechnet. Gezielte Tests prüfen Bedienung, Berechtigungen,
Firmentrennung und konkurrierende Änderungen. Die Migration wurde mit
vorhandenen Mitarbeiter- und Abwesenheitsdaten in PostgreSQL geprüft.
Das Einspielen und die Abnahme in der Firmeninstallation stehen aus.

**Firmenteams:** Im Wochenplan können Admin und Manager die vorhandenen
Teams umbenennen und eigene Teams wie Büro anlegen. Vorhandene
Mitarbeiterzuordnungen bleiben beim Umbenennen erhalten. Eigene Teams sind
im Wochenplan zuweisbar und in der Auslastungsvorschau filterbar. Unter
**Angebotsstunden zuordnen** lässt sich jeder Angebotsbereich einem
Firmenteam zuweisen. Mehrere Bereiche dürfen dasselbe Team belasten.
Die Standardzuordnung entspricht den drei Ausgangsteams. Die Vorschau
weist die gewichteten Stunden je Zielteam aus und zählt sie in der Firma
genau einmal.
Admin und Manager können ein Team archivieren und alle zugeordneten
Mitarbeitenden und Angebotsbereiche gemeinsam in ein aktives Zielteam
überführen. Aufgaben bleiben den bisherigen Personen zugewiesen. Das
archivierte Team verschwindet aus den Filtern und der Zuordnung. Über
**Archivierte Teams** lässt es sich wieder aktivieren. Die übertragenen
Zuordnungen bleiben beim gewählten Zielteam.

**Auslastungsvorschau, umgesetzt am 15.11.2026:** Im Wochenplan öffnen Admin
und Manager ab der gewählten Startwoche die Vorschau für 4, 8 oder 12 Wochen.
Sie zeigt die Firma gesamt oder ein Hauptteam. Pro Kalenderwoche sind
verfügbare Stunden, geplante Stunden aus offenen Projekten, mit der
gespeicherten Auftragswahrscheinlichkeit gewichtete Stunden aus zentralen
offenen Angeboten, rechnerischer Saldo und bekannte Überplanung an einzelnen
Personentagen sichtbar. Angebotsstunden werden gleichmäßig auf die Wochen der
gesamten Ausführung verteilt. Es zählen die aktuellen, versendeten Angebote
der offenen Pipeline. Angebote mit vorhandenem Projekt oder bestätigtem Auftrag
werden bei den gewichteten Stunden übersprungen. Fehlende Arbeitszeitprofile,
Planstunden, Aufgabenzuordnungen und unvollständige Angebotsdaten stehen als
Hinweise dabei. Lokal gespeicherte Angebotsdaten erscheinen nach Übernahme in
die zentrale Pipeline.

Die Kalenderwoche in der Vorschau öffnet den Wochenplan für das ausgewählte
Team. Dort führt die Liste überplanter Personentage zur betroffenen
Tageszelle mit den eingeplanten Aufgaben und den verfügbaren Stunden.
Die Vorschau behält Startwoche, Zeitraum und Team beim Zurückwechseln.
Ein Klick auf eine Aufgabe im Wochenplan springt direkt zu ihr im
Projektplan. Dort lässt sich die Aufgabe über das vorhandene Formular
umplanen. Die Rückkehr öffnet die vorherige Woche mit ihren Filtern
und fokussiert wieder den betroffenen Tag.
Vor dem Speichern zeigt **Kapazität prüfen** die verfügbaren und bereits
geplanten Stunden der gewählten Person im neuen Zeitraum sowie die
Stunden nach der vorgeschlagenen Änderung. Der Vergleich verwendet auch
Aufträge aus anderen Projekten, Abwesenheiten und Firmenschließtage.
Geprüft werden offene Aufgaben mit Planstunden und Zeiträume bis zu acht Wochen.
Über **Projektteam vergleichen** stehen aktive Mitglieder desselben Projekts
zur Auswahl. Der Vergleich zeigt geschätzte Überplanung und freie Stunden an
den Tagen, an denen die Aufgabe Kapazität beansprucht. Fehlende Planstunden
oder Arbeitszeitprofile werden sichtbar. Eine ausgewählte Person wird in
den Entwurf übernommen und erst mit der Aufgabe gespeichert.
Falls dieselbe Person zuständig bleiben soll, prüft **Spätere Termine suchen**
Starttage in den nächsten vier Wochen ab dem Entwurfstermin. Planstunden und
Zahl der Kalender- beziehungsweise Arbeitstage bleiben erhalten. Die Liste
berücksichtigt die im Projektplan erfassten Abhängigkeiten, Rücklaufdaten,
Puffer und das Projektende. Ein vorgeschlagener Zeitraum kann in den Entwurf
übernommen und anschließend geprüft und gespeichert werden.

**Firmenkalender, umgesetzt am 15.11.2026:** Admin und Manager wählen pro Firma
einen Standort für automatische Feiertage. Unterstützt werden Deutschland mit
allen 16 Bundesländern und Österreich mit den landesweit geltenden Feiertagen.
Wiederkehrende Feiertage werden ab 2026 aus den hinterlegten Regeln berechnet.
Betriebsferien und zusätzliche örtliche Feiertage lassen sich als Zeiträume
auch für spätere Jahre und über den Jahreswechsel eintragen. Neue Regeln oder
einmalige Feiertage können über einen zusätzlichen Eintrag abgebildet werden.
An Firmen-Schließtagen sinkt die verfügbare Kapazität im Wochenplan, in der
Vorschau und in der Projektkapazität auf null. Eingeplante Aufgaben bleiben
mit ihren Stunden sichtbar. Urlaubs- und Krankheitszeiten wirken auf die
Kapazität der jeweiligen Person.

Geprüft sind unter anderem die Vorschau an einer Jahresgrenze, die
Angebotsgewichtung bei einem angeschnittenen Ausführungszeitraum,
Feiertagsunterschiede zwischen Bundesländern, ein Feiertag 2046, Betriebsferien
2046/47, Firmentrennung und die Migration in einem PostgreSQL-Testschema.
Das Einspielen und die Abnahme in der Firmeninstallation stehen aus.
[Bundesbank, Feiertage in Deutschland](https://www.bundesbank.de/resource/blob/749314/df7b628542f7ec41a477d46130345c64/mL/feiertage-in-deutschland-1-data.pdf) ·
[Brandenburg, Feiertagsgesetz](https://bravors.brandenburg.de/gesetze/ftg_1998/5) ·
[Österreich, Arbeitsruhegesetz § 7](https://www.ris.bka.gv.at/NormDokument.wxe?Abfrage=Bundesnormen&Gesetzesnummer=10008541&Paragraf=7)

**Ansicht einstellen:** Wochenplan und Projektplan bieten Kompakt, Standard
und Breit. Im Wochenplan lassen sich Teamname sowie Projekt und Bauabschnitt
ein- oder ausblenden. Das Datum, die Aufgaben, verfügbare Stunden,
Abwesenheiten und Überplanung bleiben sichtbar. Im Aufgaben-Zeitstrahl lassen
sich Zuständigkeit, Status und Planstunden neben dem Balken einblenden.
Die App merkt sich die Einstellung je Ansicht, Firma und angemeldetem Konto
in der jeweiligen Browser- oder Windows-App-Installation. Separate Fenster
derselben Installation übernehmen Änderungen. „Standard wiederherstellen“
setzt die Ansicht zurück.

**Fensterpositionen in Windows:** Die Desktop-App speichert Position und
Größe im Fenstermodus getrennt für Wochenplan und Projektplan. Bei geändertem
Arbeitsbereich passt sie die gespeicherten Maße an. Fehlt der gespeicherte
Monitor, öffnet sich der Plan auf dem Bildschirm des aufrufenden Fensters.
Bei einer Änderung der Bildschirmkonfiguration holt die App offene
Planungsfenster im Fenstermodus in den sichtbaren Arbeitsbereich zurück.
Die Abnahme mit Firmenanmeldung auf zwei physischen Bildschirmen steht aus.

In Schritt 4 erhalten Wochenplan und Projektplan jeweils die Aktion „In
separatem Fenster öffnen“. Beide Ansichten bleiben im Hauptfenster verfügbar.
In der Windows-App öffnen sie über die vorhandene Electron-Fensterfunktion
ein verschiebbares, maximierbares Fenster. Im Browser öffnet die Aktion eine
eigene Planungsansicht, die sich auf einen anderen Bildschirm ziehen lässt.
Wochenplan und Projektplan können gleichzeitig geöffnet sein. Jede Ansicht
behält ihren Zeitraum und ihre Filter beim Wechsel zwischen den Fenstern.
Beim Öffnen des Wochenplans in einem separaten Fenster übernimmt dieses die
gewählte Kalenderwoche, Ansicht sowie die Personen-, Team- und Projektfilter.
Die Auslastungsvorschau übernimmt außerdem Zeitraum und Zielteam. Danach
können Hauptfenster und separates Fenster unabhängig gefiltert werden.
Die Übergabe ist kurzzeitig und an Firma und Konto derselben Installation
gebunden. Der Ersatzlink für blockierte Browserfenster übernimmt die
Einstellungen beim Öffnen als Tab ebenfalls.

| Ansicht | Tabellen und Darstellung |
| --- | --- |
| Wochenplan | Mitarbeitende oder Teams in den Zeilen, Arbeitstage der gewählten Kalenderwoche als Spalten. Aufgaben, geplante Stunden, Abwesenheiten und Engpässe sind je Tag sichtbar. Auswahl der Woche sowie Filter für Konstruktion, Werkstatt und Montage. |
| Projektplan | Bauabschnitte und Aufgaben als Zeilen auf einer gemeinsamen Zeitachse. Spalten für Zuständigkeit, Termin und Status. Materialwarnungen, Abgabe und Rücklieferung für Oberflächenarbeiten bleiben im Projektzusammenhang sichtbar. |

Die Ansichten nutzen die verfügbare Fensterbreite. Kopfzeile und erste Spalte
bleiben im Wochenplan beim Scrollen sichtbar. Spaltenbreiten und sichtbare
Zusatzangaben lassen sich je Ansicht und Firmenkonto speichern. Bei einem schmalen Fenster
bleiben Filter und Hauptaktionen erreichbar. Beide Fenster nutzen denselben
zentralen Planstand und dieselben Berechtigungen. Nach einer gespeicherten
Änderung wird der Stand im anderen Fenster aktualisiert. Bei gleichzeitiger
Bearbeitung greift die vorhandene Versionsprüfung. Abmeldung oder
Kontowechsel beendet den Zugriff auf den bisherigen Firmenstand.

Für die Abnahme Wochenplan und Projektplan gleichzeitig öffnen und eines der
Fenster auf einen zweiten Bildschirm ziehen. Breite und schmale Ansicht,
fixierte Spalten, unterschiedliche Filter und sichtbare Änderungen aus dem
anderen Fenster prüfen. Nach erneutem Öffnen bleiben die gespeicherten
Spalteneinstellungen erhalten. Bei abgezogenem Zweitmonitor öffnet die
Windows-App das Fenster im sichtbaren Bildschirmbereich. Die Browserprobe
deckt Öffnen, Bedienbarkeit und einen blockierten Fensteraufruf ab.

### Prüfkriterien je Ausbauschritt

**Schritt 1, Stand 14.11.2026:** Bauabschnitte mit Name, Reihenfolge und
Sollterminen sind in der zentralen Aufgabenplanung umgesetzt. Admin und
Manager können Abschnitte anlegen und ändern. Aufgaben können zwischen
Abschnitten verschoben oder wieder ohne Abschnitt geführt werden. Der Zeitstrahl
zeigt Abschnittstermine und Aufgaben auf derselben Achse. Mitarbeitende sehen
Abschnitte ihrer eigenen zugewiesenen Aufgaben. Die Migration erhält vorhandene
Aufgaben ohne Abschnitt und schützt die Verknüpfung an der Firmen- und
Projektgrenze. Typsicht, Frontend-Tests, Server-Handler und die Migration auf
einem isolierten PostgreSQL-18-Testschema wurden geprüft. Die Bedienabnahme
im Browser und im installierten Windows-Paket mit zentraler Anmeldung steht
noch aus. Die Zuständigkeit liegt derzeit an der Aufgabe. Eine eigene
Abschnittszuständigkeit und Belegzuordnungen folgen mit dem weiteren Ausbau.

**Schritt 2, Stand 14.11.2026:** In der zentralen Aufgabenplanung können Admin
und Manager Grundierung, Verzinkung und Beschichtung als Aufgaben aus einem
bereits verknüpften Angebot oder einer LV-Datei übernehmen. Die Vorschau zeigt
Quelle, Position, Textauszug und erkannte Angaben wie RAL und Schichtdicke.
Alternativen, Negationen und unsichere Auslesung müssen anhand der Fundstelle
geprüft werden. Die Auswahl und Solltermine werden vor der Anlage bestätigt.
Quelle und Angebotsstand werden an der Aufgabe gespeichert. Die Verknüpfung
von Positionen in einer Angebotsrevision und eine wiederverwendete LV-Kennung
erlauben den Vergleich mit früher übernommenen Arbeiten. Geänderte und
weggefallene Schritte werden zur Prüfung angezeigt. Bereits übernommene
Schritte werden im selben Bauabschnitt nicht doppelt angelegt. Die bestehende
Aufgabenplanung bleibt der Ort für Terminänderungen und die Stornierung.
Die gezielten Frontend- und Server-Tests sowie der Dublettenschutz in
isoliertem PostgreSQL sind geprüft. Die Browser- und Windows-Abnahme mit
zentraler Firmenanmeldung bleibt offen. Lieferant, Abgabe, Rücklieferung und
Auswirkung auf die Montage folgen in Schritt 3.

**Schritt 3, Stand 14.11.2026:** In „Material und Oberflächentermine“ lassen
sich zentrale Projektbestellpositionen anteilig Bauabschnitten zuordnen. Die
Ansicht zeigt Bedarf, bestellte und aus dem gebuchten Wareneingang zugeteilte
Menge, Fehlmenge und den erwarteten Liefertermin. Verteilungen über mehrere
Abschnitte werden serverseitig gegen Bestellmenge und Wareneingang geprüft.
Nach dem Laden des Materialstands weist der Zeitstrahl auf offene Positionen
je Abschnitt hin. An importierten Oberflächenaufgaben können ausführender
Betrieb, geplante und tatsächliche Abgabe sowie erwarteter und tatsächlicher
Rücklauf erfasst werden. Abgabe und Rücklauf erscheinen auf dem Zeitstrahl.
Eine direkt über einen Vorgänger verknüpfte Montage- oder Folgeaufgabe zeigt
eine Warnung und gegebenenfalls einen frühesten Start mit Arbeitstagskalender
und Puffer. Das Datum wird erst über die bestehende Umplanung geändert.
Wareneingänge werden manuell zugeteilt. Eine teilbezogene Oberflächenrückgabe
und eine automatische Kette über indirekte Vorgänger sind noch offen.
Die Prüfung mit zentraler Firmenanmeldung im Browser und unter Windows
steht weiterhin aus.

| Schritt | Wann der Schritt als umgesetzt und geprüft gilt |
| --- | --- |
| 1. Bauabschnitte und Zeitstrahl | Zwei Abschnitte mit eigenen Terminen in einem bestehenden Projekt anlegen. Aufgaben umhängen und unzugeordnete Altaufgaben wiederfinden. Den Zeitstrahl im Browser und in der Windows-App prüfen. |
| 2. LV und Angebot | Eine LV-Position mit Grundierung sowie eine Angebotsposition mit Verzinkung und Pulverbeschichtung übernehmen. Quellen und Änderungen bei einer neuen Angebotsrevision anzeigen. Eine wiederholte Übernahme erzeugt keine doppelten Schritte. |
| 3. Material und Oberfläche | Bestellte und gelieferte Mengen je Abschnitt vergleichen. Abgabe und Rücklauf bestätigen. Die verspätete Rücklieferung zeigt die Auswirkung auf den Montagetermin. |
| 4. Zeichnung und Personalplanung | Zeichnungsrevision und Werkstattfreigabe je Abschnitt aus den vorgesehenen Konten prüfen. Die 4-, 8- und 12-Wochen-Vorschau mit Arbeitszeit, Abwesenheiten und bestätigten Aufträgen abgleichen. Offene Angebote erscheinen als voraussichtlicher Bedarf. Fehlende Daten und Abruffehler sind sichtbar. |
| 5. Geschäftsführung | Auftragswert, offene Bestellungen, gebuchte Kosten und Plan-/Ist-Stunden an den zugehörigen Belegen nachvollziehen. Gebuchte Beträge fließen genau einmal ein. |

Für die Dashboards mit getrennten Firmenkonten prüfen, dass die fünf
Voreinstellungen ihre vorgesehenen Karten laden. Karte ausblenden, Reihenfolge
ändern, neu anmelden und Browser und Windows-App vergleichen. Ein anderes
Konto behält sein eigenes Layout. Voreinstellung wechseln und zurücksetzen.
Buchhaltungsrechte entziehen und bestätigen, dass die zugehörigen Karten und
ihre Daten auch nach erneutem Laden gesperrt sind.

### Abnahme mit zwei Bauvorhaben

Ein Bauvorhaben hat zwei Bauabschnitte. Abschnitt A wird feuerverzinkt und
anschließend pulverbeschichtet. Abschnitt B wird grundiert. Ein zweites
Bauvorhaben beansprucht in derselben Woche dieselben Mitarbeiter. Eine
Materialbestellung kommt teilweise, und der Verzinker verschiebt seine
Rücklieferung. Die Abnahme zeigt für jeden Abschnitt die bestätigten
LV-/Angebotspositionen, Zeichnungsrevision, fehlende Materialmenge, Abgabe,
Rücklauf und Auswirkung auf die Montage. Personalplanung und Geschäftsführung
erhalten dieselbe Terminlage und sehen Kapazität und Kosten gemäß ihren Rechten.
Zusätzlich prüfen, dass ein Projekt jenseits der ersten zwölf und ein Mitarbeiter
ohne aktuelle Projektzuordnung in der Firmenübersicht korrekt erscheinen.

### Nachweis der Bestandsprüfung

Die Belegübersicht, der persönliche Arbeitsbereich, die Aufgabenplanung,
Kapazität, Projektkalkulation und Angebotspipeline wurden über 243 gezielte
Frontend-Tests in zwölf Suiten geprüft. 15 weitere Tests für LV-Übernahme,
Angebotsumwandlung und lokale Geschäftsführungsübersicht bestanden.
19 Tests des Rechnungsdienstes für
Kennzahlen und Belegnachweise bestanden. Im Projektdienst bestanden zehn
Tests. 25 HTTP-Tests scheiterten beim Zugriff auf den lokalen Testserver
und bleiben für einen frischen Ende-zu-Ende-Nachweis offen. Für den
Projektzeitstrahl liegen zusätzlich die Browser- und Windows-Nachweise vom
05.11.2026 vor. Die oben beschriebenen Erweiterungen haben eine eigene Abnahme.

## Vereinbarter Weg

Bauplan Buddy soll als Programm und im Web dieselben freigegebenen
Geschaeftsablaeufe anbieten. Zuerst werden die lokalen Referenzablaeufe
abgenommen. Die Online-Beta ohne eigene Domain und moegliche Hostingkosten
bleiben bis dahin zurueckgestellt; siehe [Beta-Entscheidung](BETA_OHNE_EIGENE_DOMAIN.md).
Vorhandene Firmendaten und das normale Installationspaket werden durch
Dokumentationspflege nicht umgestellt.

Der Einstieg bleibt freiwillig: nach der Firmenpruefung Kunden, Lieferanten
oder Material/Lohn/Transport vorbereiten, mit direktem Weg zum vorhandenen
Bereich. E-Mail-Daten zuerst als pruefbare Hinweise im eigenen Bestand;
spaeter Signatur-/Quellvorschau statt erratener Firmenidentitaet. Umfang und
Abnahme im [Kalkulations- und Stammdatenplan](KALKULATION_ASSISTENT_PLAN.md#freiwilliger-einstieg-und-weniger-stammdateneingabe).
Vor neuen Kontakten zeigen lokale Hinweise bereits geladene passende Namen/
E-Mails und Rollen. Eine zusaetzliche Anlage braucht eine bewusste Pruefung;
serverweite Konkurrenz-/Dublettenkontrolle bleibt eine eigene Ausbaustufe.

## Gemeinsames Arbeiten: Anwesenheit und Feldmarkierungen

Nutzerwunsch vom 04.11.2026: sichtbar machen, wenn ein anderer Mitarbeiter
dieselbe Rechnung, dasselbe Angebot oder dieselbe Projekt-/Terminplanung
geoeffnet hat, einschliesslich farbig umrandetem aktivem Bereich wie in einer
gemeinsam genutzten Tabelle. Der erste begrenzte Baustein ist jetzt eine
eigene echte Anzeige in zentraler Rechnungspruefung und Grunddatenfenster:
Mitarbeitername aus dem Firmenprofil, "sieht den Beleg an" bzw. "bearbeitet
Grunddaten". Sie verwendet gepruefte Firmenanmeldung und kurzlebige gemeinsame
SQL-Sitzungen. Der Provider-Benutzer wird ausdruecklich auf den internen
Mitarbeiter abgebildet. Verbindungsausfall ergibt keine erfundene Abwesenheit.

Die alte PresenceIndicator-/TeamPresence-Demo und das globale showPresence
bleiben deaktiviert; keine simulierten Personen werden zugeschaltet. Die neue
Anzeige ist auf ADMIN/MANAGER an diesen zwei Rechnungsfenstern begrenzt.
Im Grunddatenfenster sind jetzt fuenf benannte Bereichsumrandungen angebunden:
Leistung, Kaeuferreferenz, Zahlung, elektronische Adressen und Kontaktstelle.
Uebertragen wird nur eine feste Fokuskennung mit Ablauf, keine Eingabewerte.
Mehrere Fenster derselben Person koennen verschiedene Bereiche anzeigen.
Der zentrale Angebotsentwurfs-Editor nutzt denselben Anzeigenkern fuer
Angebotsbezug, gespeicherte Angebotspositionen und Konditionen. Die Markierung
folgt der Positionskennung, auch wenn sich die angezeigte Nummer aendert.
Bei gespeicherten Positionen kann der Rahmen einzelne Eingaben markieren,
etwa Menge, Einheit, Basispreis oder Leistungsbeschreibung.
Neue Positionen im lokalen Entwurf verwenden den gemeinsamen Bereich.
Dort gelten
die Angebotsrechte ADMIN/MANAGER/USER. Der Server stuft weiterverwendete,
versendete, angenommene oder durch Revision/Umwandlung geschuetzte Angebote
auf viewing ohne Bereichskennung zurueck. Die Angebotsuebersicht erhaelt
dadurch keine appweite Anwesenheitsanzeige.
In der zentralen Projektplanung nutzen ADMIN und MANAGER die Anzeige beim
Umplanen einer vorhandenen Aufgabe. Die Markierungen folgen Titel und
Beschreibung, Terminen und Puffer sowie Zustaendigkeit und Vorgaengern.
Die bestehende Versionspruefung entscheidet weiterhin ueber das Speichern.
Uebersichtsanwesenheit und gemeinsames Schreiben von Werten sind weitere
Ausbaustufen.

Der weitere Team-Ausbau folgt diesem engen Vertrag:

1. Zuerst echte Anwesenheit je freigegebenem zentralem Beleg/Projekt: Name,
   "sieht an" oder "bearbeitet". Identitaet und Firmen-/Objektrechte kommen
   aus der geprueften Serversitzung; keine vom Client behauptete Benutzer-ID.
   Lokale, nicht gemeinsam synchronisierte Entwuerfe erhalten keine erfundene
   gemeinsame Anwesenheit.
2. Danach aktive Bereiche mit stabilen Feld-/Positionskennungen markieren:
   Farbe plus Name/Text, auch auf dem Handy und bei Tastaturbedienung lesbar.
   Keine eingegebenen Rechnungs-, Preis- oder Freitextinhalte ueber den
   Anwesenheitskanal uebertragen. Der Hinweis darf keine Belege oder Namen
   ausserhalb der tatsaechlichen Firmen-/Objektberechtigung verraten.
3. Gemeinsamer Serverzustand mit kurzlebigen Sitzungsnachweisen und
   regelmaessiger Erneuerung; Schliessen, Abmelden, Kontowechsel und
   Verbindungsabbruch raeumen die Anzeige auf. Bei unbestaetigter Verbindung
   steht "Anwesenheit derzeit nicht bestaetigt", niemals ein falsches
   "niemand arbeitet hier". Mehrere Serverprozesse brauchen denselben Zustand.
4. Anwesenheit ist ein Hinweis, keine exklusive Bearbeitungssperre und kein
   gemeinsames Live-Schreiben aller Werte. Jeder angebundene Schreibweg
   braucht weiterhin eine verbindliche Versionspruefung. Bei einem Konflikt
   bleiben eigene Eingaben erhalten und der aktuelle Stand wird zum Abgleich
   geladen; keine automatische Uebernahme fremder Rechnungswerte.

Abnahme: zwei echte Mitarbeiter in getrennten Browserprofilen sowie
Web/Windows auf demselben zentralen Beleg; Objekt-/Feldwechsel, abgelaufener
Nachweis, Offline/Rueckkehr, Abmeldung, geaenderte Rollen und fremde Firmen
pruefen. Ein gleichzeitiger Schreibversuch muss den Versionskonflikt ohne
Eingabeverlust zeigen. Der lokale Rechnungsteil ist jetzt mit zwei echten
Mitarbeitern in Browsern sowie Windows plus Browser durchlaufen, einschliesslich
natuerlichem Ablauf, Rollenwechsel und erhaltenem Konflikteingabetext.
[Aktueller Nachweis](BETA_TEST_GATE.md#letzter-dokumentierter-gesamtlauf).
Die appweite Feldanzeige und die gehostete Abnahme bleiben offen.

## Bestaetigter lokaler Sitzungsblock

Anmeldung, Firmen-/Kontowechsel und unterbrochene Abmeldung sind mit echtem
lokalem Supabase-Anmeldedienst im Browser und im frischen separaten
Windows-Paket einschliesslich Prozessneustart geprueft.
[Nachweis und Grenzen](BETA_TEST_GATE.md#lokale-sitzungsabnahme-mit-echtem-provider).
Der Nachlauf prueft nun auch automatische Provider-Erneuerung im aktiven
Arbeitsplatz: neue Zugangsschluessel werden fuer nachfolgende Firmenabfragen
verwendet, offene Formulare bleiben erhalten. Ein erster Entwicklungsstart
brach vor der Anmeldung ab; dessen Ursache bleibt nach frischen Vergleichs-
laeufen weiterhin offen. Entwicklungsdateien werden nun gezielt vorbereitet;
kuenftige Laborabbrueche zeichnen wartende Dateien und Ladeereignisse auf.
Die separat reproduzierte Test-Uhrenrace ist korrigiert und erklaert nicht
rueckwirkend den historischen Navigationsabbruch.
[Aktueller Nachlauf](BETA_TEST_GATE.md#letzter-dokumentierter-gesamtlauf).
Gehostete Provider, der alternative Cookie-API-Weg, physische Mehrgeraete
und serverweiter Sitzungswiderruf sind dadurch nicht abgenommen.

## Bestaetigter lokaler Belegblock

Angebot, Projekt, Kunden-Auftragsbestaetigung und Vollrechnungsentwurf sind
mit echtem lokalem JWT-/Gateway-/Datenbankweg in Browser und frischem
separatem Windows-Paket durchlaufen. Ein fester EUR-Referenzfall, parallele
Wiederholungen, gespeicherte Stammdaten und Rollen-/Firmengrenzen sind belegt.
Der direkte Link fuehrt jetzt zur passenden Registerkarte.
[Nachweis und Grenzen](BETA_TEST_GATE.md#echte-lokale-belegabnahme-in-web-und-windows).
Der Nachlauf deckt ausserdem gezielte Transportunterbrechung vor AB-Anlage
und nach SQL-Speichern von Anlage, Freigabe und Rechnung in beiden Varianten
ab. Lesender Abgleich findet den Beleg ohne erneute Anlage; ein Abfragefehler
haelt die Uebernahme gesperrt.
[Speichernachweis](BETA_TEST_GATE.md#speicherabnahme-bei-unterbrochener-verbindung).
Ein weiterer technischer Nachlauf belegt § 13b, manuell begruendete Standard-
Nullsteuer sowie Nachlass-/Zuschlags- und Rundungsfaelle in beiden Varianten.
Die steuerliche Anwendbarkeit und Musterfreigabe werden dadurch nicht entschieden.
[Sonderfallnachweis](BETA_TEST_GATE.md#technische-rechnungs-sonderfallabnahme).
Ein weiterer Nachlauf prueft versionierte E-Rechnungs-Grunddaten,
Speicherabbrueche und das Einfrieren beim Versandauftrag in beiden Varianten.
[Grunddatennachweis](BETA_TEST_GATE.md#echte-lokale-e-rechnungs-grunddatenabnahme).
Dieser begrenzte Nachweis ersetzt keine zentrale E-Rechnungs-, Sonderfall-,
steuerliche oder gehostete Freigabe und aktualisiert keinen Firmeninstaller.

## Naechste Abnahmeschritte

Diese Tabelle ist die aktuelle Reihenfolge der Abnahmebloecke. Detailvertraege
praezisieren den jeweiligen Umfang; alte Haken und "naechster Schritt"-Texte
im Verlauf sind keine weitere parallele Aufgabenliste. Ein bereits bestandener
Teilnachweis wird fuer seine konkrete Revision weiterverwendet. Eine erneute
Pruefung ist bei geaenderten beteiligten Quellen oder ungedeckten Faellen noetig.

| Reihenfolge | Block | Noch benoetigter Nachweis und zuständige Referenz |
| --- | --- | --- |
| 1 | Kundenbelege und Zahlen | Lokale Belegkette und interne Freigabe mit Original-XML und festgeschriebenem PDF in Web und Windows geprüft. Der Versand verwendet beide festgeschriebenen Anhänge im Testbetrieb. Offen sind die steuerliche und fachliche Musterfreigabe, Korrekturbelege und die Abnahme im Betriebsnetz mit Firmen-Mailserver. Für Teil-, Abschlags- und Schlussabrechnung gelten eigene Anforderungen. [Belegkette](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md), [Finanzgate](PRE_RELEASE_FINANCE_CALCULATION_GATE.md). |
| 2 | Einkauf und Eingangsdokumente | Der zentrale Rechnungsabgleich zeigt je Artikel die Nettopreisänderung zum letzten vergleichbaren Originalbeleg desselben Lieferanten aus den vorherigen 56 Tagen. Abweichende Mengen sind sichtbar. Preisänderungen werden vor der Freigabe am Anfang des Prüfdialogs zusammengefasst. Die betriebliche Abnahme umfasst diesen Preisverlauf sowie repräsentative Belege mit mehreren Bestellungen, Teil- und Sammellieferungen, fehlenden Mengen und gemeinsam verteilten Rüst- und Frachtkosten. [Dokumenteneingang](SUPPLIER_DOCUMENT_INTAKE.md), [Abgleichfälle](PROCUREMENT_BATCH_REGRESSION.md), [OCR-Korpus](../backend/quality/ocr-corpus/README.md). |
| 3 | Kalkulation und Nachkalkulation | Gemeinsamer Firmenkatalog, Lohngruppen mit gueltigen Kosten-/Verkaufssaetzen, Materialpreisquellen und zentrale Leistungsrezepte. Gepruefte Einkaufsbelege und Sollkosten sind am Angebot intern auffindbar. Vollstaendige Sollkosten eines angenommenen Angebots koennen als erstes Projekt-Kostenbudget bestaetigt werden. Arbeitsbuchungen und EUR-Rechnungsanteile mit Original lassen sich Angebotspositionen zuordnen und den Sollansaetzen gegenueberstellen. Gepruefte Arbeitszeit und Materialkosten je Einheit lassen sich aus abgeschlossenen Projekten mit Herkunft fuer neue Kalkulationen freigeben. Aus einer übernommenen LV- oder Diktatposition führt ein direkter Einstieg zur Prüfung dieser Werte. Diktierte Positionsnummern lassen sich gegen das geladene Kunden-LV abgleichen und nach Prüfung mit Originaltext und Menge übernehmen. Das Angebot hält die verwendeten LV-Originaldateien mit Prüfsumme über Revisionen hinweg zum internen Abruf bereit. Die Vorschau öffnet Text- und Scan-PDFs an der erkannten Seite. Lokal ausgelesene Scan-Positionen werden mit überprüfter Menge und Einheit bestätigt. Geprüfte LV-Positionen lassen sich gesammelt übernehmen. Bereits übernommene Positionen werden markiert. Passende historische Verkaufspreise werden je Position geprüft und gesammelt mit Quellenbezug übernommen. Nach dem LV-Import lassen sich belegte Arbeitszeit und Materialkosten in einem Fenster für mehrere Positionen einzeln vergleichen und übernehmen. Die Positionsübersicht führt zu offenen Eingaben. Ein kontogetrennter lokaler Zwischenentwurf steht bis zu 30 Tage nach dem letzten Bearbeiten im selben Browserprofil oder der Desktop-App bereit. Geprüfte Kalkulationen lassen sich je Jahr, Anfangsbuchstabe und Bauvorhaben mit Excel-Datei und LV-Originalen ablegen. Angenommene zentrale Angebote führen zu einem verknüpften Bauvorhaben und einem Entwurf der Auftragsbestätigung. Im Bauvorhaben öffnet Dokumente die lokale Projektmappe mit kategorieweisem Ablegen und Abrufen der Unterlagen. Offen ist die Betriebsabnahme mit realen Musterfaellen einschließlich unterschiedlich lesbarer LVs und Live-Diktat. Details im [Kalkulationsplan](KALKULATION_ASSISTENT_PLAN.md) und [Archivlernen](COMPANY_ARCHIVE_LEARNING.md). |
| 4 | Bauabschnitte und betriebliche Planung | Die Implementierungen für Bauabschnitte, Oberflächenlogistik einschließlich Teilrücklauf, Zeichnungsfreigaben, persönliche Dashboards und separate Planfenster sind vorhanden. Offen bleibt der zusammenhängende Nachweis mit aktuellem Backend, tatsächlichen Arbeitszeitprofilen und mehreren Konten: LV-/Angebotsbezug, Material, Verzögerungsketten, Auslastung über 4/8/12 Wochen und Kosten je Abschnitt. Die Fortschreibungen vom 26./27.11.2026 belegen Implementierungsstände, keine Firmenfreigabe. [Prüfkriterien](#prüfkriterien-je-ausbauschritt) |
| 5 | Datenuebernahme und Wiederherstellung | Mit freigegebenen repraesentativen Testdaten vollstaendige Kopie, Upgrade, Ruecksicherung sowie anschliessende Anmeldung, Firmenrechte, Dateien und Belegablaeufe nachweisen. Schema- oder synthetische SQL-Proben allein reichen dafuer nicht. [Recovery](CENTRAL_BACKUP_RECOVERY.md), [bisherige Kopierprobe](LOCAL_PILOT_COPY_REHEARSAL.md). |
| 6 | Auslieferung und begrenzter Pilot | Den finalen gemeinsamen Stand im Release-/Installer-/Update-Ablauf und anschliessend im vereinbarten Firmenpilot abnehmen. Signierung, Betrieb und externen Versand fuer den angebotenen Umfang gesondert belegen. [Release-Ablauf](DESKTOP_RELEASE_PIPELINE.md), [spaeterer Rollout](PRODUCTION_ROLLOUT_BAUPLANBUDDY.md). |
| P1 · eigener Pilot | Baustellenmonitor | Aufgaben-Zeitstrahl, freigegebene Baustellenmedien und Standortwetter im TV-Vollbild. Einstieg nach zentraler Rechte- und Datenabnahme mit einem Projekt und einem vorhandenen Bildschirm. [Baustellenmonitor](#baustellenmonitor-mit-zeitstrahl-medien-und-wetter). |
| P2 · nach Jahresende-Start | 3D-Modell & 3D-Messung | Echte 3D-Bauwerksmodelle (IFC, GLTF/GLB, OBJ) im Browser und Windows-Paket betrachten und Maße direkt aus Modellkoordinaten gegen LV-Positionen abgleichen. Startet bewusst **nach** der Marktreife für E-Rechnungen und Projekte zum Jahresende. [3D-Modell-Viewer](#3d-modell-viewer-und-3d-mengenmessung). |

### Updates mit geschützten Entwürfen für Windows und Web

**Offen für die Abschlussphase vor dem Firmenpilot.** Im Windows-Programm zeigt
ein Update-Symbol eine verfügbare geprüfte Version und ihre Änderungen. Der
Nutzer kann das Update später durchführen oder den Neustart auslösen. In der
Web-App informiert ein entsprechender Hinweis über die neue Version und bietet
das Aktualisieren an. Download, Installation und Fehler sind verständlich
erkennbar. Die vorhandene Desktop-Updatevorbereitung und die teilweise
vorhandene Entwurfssicherung bilden die Grundlage. Die vollständige Verbindung
und Abnahme stehen aus. [Release-Ablauf](DESKTOP_RELEASE_PIPELINE.md)

Vor Schließen, Installation und Neustart prüft die App alle offenen Fenster
und laufenden Vorgänge. Unterstützte Eingaben werden als Entwurf gesichert und
mit Zeitpunkt sowie Speicherstatus angezeigt. Dazu gehören insbesondere
Angebote, Kalkulationen, Rechnungen, Arbeitszettel und interne Prüfvermerke.
Ein laufender Speicher-, Buchungs-, Upload- oder Versandvorgang muss erst
bestätigt oder eindeutig geklärt sein. Bei fehlgeschlagener Sicherung oder
ungeklärtem Vorgang bleibt der Neustart stehen und die App zeigt die betroffenen
Fenster und eine Möglichkeit zur Klärung an.

Nach dem Neustart bietet die App die Wiederaufnahme der gesicherten Entwürfe
für dasselbe Konto und dieselbe Firma an. Falls der zentrale Beleg zwischenzeitlich
geändert wurde, wird der Konflikt vor einer Übernahme angezeigt. Lokale
Entwürfe bleiben an den jeweiligen Rechner beziehungsweise das Browserprofil
gebunden, solange keine zentrale Synchronisierung ausdrücklich umgesetzt ist.
Dateianhänge, Unterschriften, große Eingaben und geänderte Rechte müssen beim
Wiederherstellen gesondert geprüft werden. Buchung, Freigabe und Versand bleiben
ausdrückliche Aktionen des Nutzers.

**Abnahme:** Version mit geöffneten und geänderten Fenstern aktualisieren und
anschließend Inhalte und Dateibezüge prüfen. Zusätzlich Speicherfehler,
fehlende Verbindung, einen laufenden Vorgang, mehrere Fenster, Kontowechsel,
zwischenzeitlich geänderte Belege, abgebrochenes Update und Browser-Neuladen
prüfen. Den Ablauf in der installierten Windows-App und der bereitgestellten
Web-App mit Testdaten nachweisen. Der Umfang jedes unterstützten Fensters
wird vor Freigabe ausdrücklich dokumentiert.

### Gemeinsame Suche in der Seitenleiste

Die Suche oben links soll während der Eingabe passende Kunden, Lieferanten,
Bauvorhaben, Angebote, Auftragsbestätigungen, Ein- und Ausgangsrechnungen und
Dokumente als Vorschläge anzeigen. Ein Treffer zeigt Art, Namen und zugehöriges
Bauvorhaben oder Geschäftspartner und führt zum passenden Beleg. Die Suche muss
die Firmenzugehörigkeit und fachlichen Leserechte bei jedem Abruf durchsetzen.
Ladezustand, fehlende Berechtigung und Fehler bleiben erkennbar. Ein langsamer
älterer Abruf darf die Ergebnisse der aktuellen Eingabe nicht überschreiben.

Ein erster zentraler Suchabruf für Ausgangsrechnungen ist im Quellstand
angebunden. Er zeigt passende Rechnungsnummern mit Kunde und Bauvorhaben als
Vorschläge und führt in die gefilterte Rechnungsliste. Der Abruf ist auf die
Firma und die bestehenden Rechnungsleserechte begrenzt. Die Trennung zweier
synthetischer Firmen wurde über den Rechnungsdienst und eine isolierte
Testdatenbank geprüft. Die Abnahme mit echten Firmenkonten und die
Inbetriebnahme im Firmenbetrieb stehen aus.

Die bereichsbezogenen Suchfelder sind bereits vorhanden. Die Suche der lokalen
Projektmappe findet Dateinamen in ihren Unterordnern und zeigt den jeweiligen
Ordner an. Die gemeinsame Ergebnisliste und die verbindliche Einbindung von
Projektordnern in die Seitenleistensuche sind noch offen. Ordnerergebnisse
erfordern Zugriff auf den ausgewählten lokalen Speicherort und dürfen bei
fehlendem Zugriff nicht als vollständiger Suchbestand ausgegeben werden.
Abnahme in Web und Windows mit zwei Firmenkonten, verschiedenen Rollen,
Rechnungs- und Angebotsbelegen sowie fehlendem Ordnerzugriff.

### Aktueller Pflichtblock Kundenbelege

Die Suche nach Auftragsbestätigungen greift auf den Firmenbestand zu. Treffer
lassen sich seitenweise laden, auch wenn der gesuchte Beleg älter als die
100 zuletzt angelegten Bestätigungen ist. Bestellnummer und Ansprechpartner
werden aus dem gespeicherten Beleg gelesen. [Belegkette und Suchvertrag](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#zentrale-suche-in-auftragsbestätigungen).

Unter „E-Rechnung: Daten prüfen“ zeigt die App auf Anforderung, ob zum aktuell
gespeicherten Entwurf eine passende XML-Prüfkopie vorliegt. Der Server prüft die
Version sowie die Prüfsummen der XML-Datei und beider Prüfberichte. Die gespeicherte
XML-Datei muss der aktuell aus dem Entwurf erzeugten Datei entsprechen.
Die Ansicht zeigt fehlende Daten, fehlende oder frühere Kopien, unbestätigte
Nachweise und den bestätigten technischen Stand getrennt an.
Im lokalen Browser und im separaten Windows-Testpaket sind die Fälle ohne
Prüfkopie, mit gültiger Kopie und mit einer nachträglich geänderten Rechnung
mit echten KoSIT-Prüfberichten geprüft. Die Abfrage ändert den Entwurf nicht.

Die verbindliche Freigabe ist für einen separat aktivierten Testbetrieb
umgesetzt. Ein Firmenadmin bestätigt den gespeicherten Rechnungsstand und
wählt Hoch- oder Querformat für das PDF mit Briefpapier. Die Freigabe verwendet
den bereits geprüften Umfang für EUR-Entwürfe mit Standardsteuer oder
ausdrücklich belegtem § 13b. Der Server prüft die aktuelle Kopie, speichert das
PDF mit Prüfsumme und verknüpft die geprüfte XML-Originaldatei. Der Status
„Freigegeben“ entsteht gemeinsam mit diesem Nachweis. Änderungen an der
Rechnung und doppelte Freigaben werden gesperrt. Nach einem Verbindungsabbruch
lässt sich der gespeicherte Stand abrufen. Die Ausgabedateien stehen anschließend
unter „Freigegebene Dateien“ bereit. Eine intern freigegebene Rechnung fließt
erst nach dem separaten Versandvorgang in die Auswertung versendeter Belege ein.

Im Browser und im separaten Windows-Testpaket wurden Standardsteuer, belegter
§ 13b, geänderte Grunddaten, parallele Aufrufe, Wiederfinden nach verlorener
Antwort und der Abruf der festgeschriebenen Dateien mit Testdaten geprüft.

Der E-Mail-Versand freigegebener Rechnungen verwendet die gespeicherten
XML- und PDF-Dateien. Pro Freigabe gibt es einen Auftrag mit bestätigtem
Empfänger und sichtbarem Versandstand. Erst die Annahme durch den Mailserver
setzt den Beleg auf „Versendet“. Bei unklarer Annahme bleibt der Auftrag
prüfbar und wird nicht automatisch erneut gesendet. Nach der Annahme bleibt
die Rechnung festgeschrieben, und Zahlungseingänge können erfasst werden.
Browser und separates Windows-Testpaket wurden mit einem lokalen
Test-Mailserver geprüft. Beide empfangenen Anhänge waren bytegleich mit der
Freigabe. Der Test hat auch einen gespeicherten Auftrag nach verlorener
Antwort und den Versandstopp bei unklarer Annahme bestätigt.

Freigabe und Versand sind für den Testbetrieb separat aktivierbar. Der
Stornoentwurf ist der erste Schritt für Korrekturbelege. Firmenadmins können
ihn zu einer festgeschriebenen, nachweislich versendeten EUR-Rechnung ohne
aktive Zahlungserfassungen anlegen. Frühere Erfassungen müssen vollständig
mit passenden Korrekturbelegen aufgehoben sein. Er speichert einen Grund und zeigt die exakten
Gegenbeträge an. Die technische XML-Prüfung verwendet einen UBL-Beleg des
Typs 381 mit Referenz auf Nummer und Datum des Originals. Der Entwurf
bleibt getrennt von Buchung, endgültiger Ausgabe und Versand. Eine spätere
Zahlung sperrt die weitere Entwurfsprüfung.
Die isolierten Funktionsläufe im Browser und im Windows-Testpaket prüften
Originalbezug, Gegenbeträge, doppelten Aufruf, Wiederfinden nach verlorener
Antwort, KoSIT-Prüfung und den Sperrfall nach einem Zahlungseingang.

Im separat aktivierbaren Pilot kann ein Firmenadmin den geprüften
Stornoentwurf intern freigeben. Die App validiert die XML mit der eindeutigen
internen Stornonummer erneut und archiviert die Originalbytes samt beiden
Prüfberichten, Bearbeiter und Zeitpunkt. Sie prüft den Zahlungsstand vor
dem Speichern nochmals unter Sperre. Wiederholte Aufrufe zum geprüften
Stand öffnen dieselbe Freigabe. Die offene Forderung und der Status der
Originalrechnung werden bei dieser Freigabe nicht umgebucht.

Die interne Stornobuchung ist im separat aktivierten Testbetrieb möglich.
Sie setzt den offenen Posten der unveränderten Originalbeträge auf null und
speichert einen eigenen, festgeschriebenen Gegenbeleg. Monatswerte und
Belegnachweis führen die Originalrechnung zum Rechnungsdatum und den
Gegenbetrag zum Buchungsdatum. Der Server bucht nur einmal und prüft dabei
den Zahlungsstand sowie das archivierte Freigabedokument.
Browser und Windows-Testpaket bestätigten Gegenbeträge, offene Forderung,
Belegnachweis und Wiederfinden der Buchung nach einem Verbindungsabbruch.

Im separat aktivierten Testbetrieb können Firmenadmins und Manager das
archivierte Storno-XML nach der Buchung herunterladen. Server und App
prüfen, ob die Datei mit dem von KoSIT geprüften Original übereinstimmt.

Der gleiche Pilot bietet eine PDF-Druckansicht in A4 hoch oder quer. Sie
zeigt den Bezug zur Originalrechnung, die stornierten Positionen und die
gebuchten Gegenbeträge. Die Ausgabe prüft die zugrunde liegenden Daten
gegen das archivierte XML. Das PDF entsteht beim Download.

Im separat aktivierten Versandpilot können Firmenadmins und Manager nach
der Buchung einen Versandauftrag mit bestätigtem Empfänger und PDF-Format
anlegen. Der Server speichert die PDF für den Auftrag, sendet sie zusammen
mit dem archivierten XML und führt den Versandstand getrennt von der
Originalrechnung. Bei ungeklärter Annahme bleibt ein erneuter Versand gesperrt.
Der geöffnete Versanddialog aktualisiert laufende Aufträge und geplante
Wiederholungen automatisch. Auftragsdatum, Versuchszahl und nächster
Versuch sind sichtbar. Nach einem fehlgeschlagenen Abruf kennzeichnet die
App den zuletzt bestätigten Stand und bietet die erneute Prüfung an.

Bei gesperrten Rechnungskorrekturen liest die App den geprüften zentralen
Zahlungsstand. Sie unterscheidet Teilzahlungen, vollständig erfasste
Zahlungen, aufgehobene Zahlungserfassungen und Altbelege mit Bezahlt-Status
ohne Zahlungsnachweis. Die Prüfung zeigt belegte Eingänge und Restbetrag
und führt zur bestehenden Zahlungshistorie. Bei einem fehlenden Nachweis
werden offene Beträge ausdrücklich zur Prüfung gestellt. Die Zahlungshistorie
mit ihren Korrekturbelegen bleibt auch nach vollständig aufgehobenen
Erfassungen erhalten. Der Pilot unterstützt anschließend ein Vollstorno.
Server und Datenbank prüfen jeden Zahlungseintrag auf den passenden
Gegenbeleg. Die Zahlungshistorie bleibt nach der Stornobuchung lesbar.

Ein zusätzlicher, standardmäßig ausgeschalteter Pilot bereitet bei neuen
Stornoentwürfen auch den Vollstorno mit belegten Teil- oder Vollzahlungen vor.
Bei der Buchung wird der zu bestätigende Erstattungsanspruch mit dem aktuellen
Zahlungsstand unter Sperre verglichen und festgeschrieben. Die tatsächlichen
Zahlungseingänge bleiben bestehen. Kundenguthaben erscheinen auf den
Rechnungskarten, in der Zahlungshistorie und als eigene Kennzahl in der
Geschäftsführungsübersicht. Die PDF weist das vorgemerkte Guthaben aus.
Ältere Stornoentwürfe behalten ihre bisherige Abwicklungsfassung.

Der getrennt deaktivierte Rückzahlungs-Pilot erfasst bereits erfolgte
Rückzahlungen mit Betrag, Datum und Belegbezug. Teilbeträge und begründete
Erfassungskorrekturen verändern nur das noch offene Kundenguthaben. Die
Zahlungseingänge und Stornobelege bleiben unverändert. Es wird kein Geld
überwiesen. Doppelte Erfassung, veralteter Guthabenstand und Überschreitung
des Anspruchs werden unter Rechnungssperre abgefangen; die Datenbank schützt
die Erfassungen zusätzlich gegen Änderung und Löschung.

Der separat deaktivierte Bankabgleich für vorhandene Rückzahlungen schlägt
zu negativen importierten EUR-Buchungen passende, nicht korrigierte
Überweisungs-Rückzahlungen vor. Betrag und Datum müssen exakt passen;
Kunde, Belegbezug und Originaldatei werden vor einer ausdrücklichen
Zuordnung geprüft. Die Zuordnung erfasst keine zweite Rückzahlung und
verändert kein Guthaben. Gleichzeitige Doppelzuordnung wird gesperrt.
Verknüpfungen bleiben mit begründeter Aufhebung nachvollziehbar; vor der
Korrektur einer Rückzahlung muss ihre Bankzuordnung aufgehoben sein.
Eine bestehende Verknüpfung bleibt auch bei deaktivierten neuen Zuordnungen
aufhebbar. Importe und Rückzahlungen bleiben dabei erhalten.

Der zusätzlich deaktivierte Pilot zur Rückzahlungserfassung aus Bankbuchungen
übernimmt den vollständigen negativen EUR-Ausgang nach Prüfung von
stornierter Rechnung, Kunde, Bankoriginal und offenem Erstattungsanspruch.
Die Vorschau zeigt das bisherige und das anschließend verbleibende Guthaben.
Rückzahlung und Bankzuordnung werden gemeinsam mit gleichem Nachweis gespeichert;
die Datenbank verweigert eine Erfassung ohne passende Zuordnung. Die Herkunft
bleibt nach einer Aufhebung der Verbindung erhalten. Vor einer Neuerfassung aus
derselben Bankbuchung muss die ursprüngliche Erfassung begründet korrigiert sein.
Vorhandene Rückzahlungen mit gleichem Datum und Betrag sperren eine zweite
Bankerfassung und eine parallele manuelle Erfassung. Unbestätigte Antworten
werden mit derselben Vorgangskennung geklärt. Es wird keine Überweisung ausgelöst.

Die separat deaktivierte Verteilungsprüfung für Sammelrückzahlungen ist als
lesender Schritt ergänzt: 2 bis 20 unterschiedliche stornierte Rechnungen
desselben Kunden, centgenaue Teilbeträge, Summe des Bankausgangs und aktuelles
Guthaben je Beleg werden gemeinsam geprüft. Unpassende Datumswerte,
vorhandene Rückzahlungen, verschiedene Kunden und Betragsabweichungen
bleiben ausdrücklich klärungsbedürftig. Die Vorschau zeigt Restguthaben je
Beleg und verliert nach einer Eingabeänderung ihre Gültigkeit. Auch identische
Salden nach einer Erfassungskorrektur erzeugen einen neuen Prüfstand.
Die reine Prüfung speichert nichts. Die zusätzliche gemeinsame Erfassung ist
hinter `BANK_REFUND_ALLOCATION_BOOKING_PILOT_ENABLED=false` ergänzt: Sie bindet
den geprüften Stand, sperrt alle betroffenen Rechnungen in fester Reihenfolge
und erfasst sämtliche Rückzahlungen und Bankzuordnungen gemeinsam oder keine.
Eine gesamte Verteilung lässt sich mit Begründung gemeinsam korrigieren;
einzelne Teilkorrekturen und doppelte Einzelzuordnungen bleiben gesperrt.
Korrektur und identische Wiederholung sind auch bei deaktivierter Neuerfassung
möglich. Unterbrochene Antworten werden mit derselben Kennung geklärt.
Die SQL-Schutzregeln verlangen den vollständigen Nachweis und erhalten alle
ursprünglichen Einträge. Keine Überweisung und keine automatische Live-Freigabe.
Der Browser- und Windows-Lauf verwendet zwei echte synthetische Belegketten
mit KoSIT-Freigabe, lokalem SMTP-Versand, Zahlung und gebuchtem Vollstorno;
vor und nach jeder Verteilungsprüfung bleiben die Finanzdaten unverändert.

Die zusätzliche Sammelbuchungs-Abnahme ist in Chromium und im separat gebauten
Windows-Programm durchlaufen: 75 Euro werden exakt mit 50 und 25 Euro verteilt;
von je 119 Euro bleiben 69 beziehungsweise 94 Euro offen. Vollständige Korrektur
stellt beide Guthaben wieder her. Ein absichtlicher Fehler beim zweiten
Teilbetrag hinterlässt keinen Teilvorgang. Gleichzeitige Erfassung, veraltete
Prüfstände, unvollständige SQL-Nachweise und einzelne Teilkorrekturen bleiben
gesperrt. Verlorene Antworten bei Erfassung und Korrektur erzeugen bei identischer
Wiederholung keine weiteren Einträge. Rechnungsbeträge und Rechnungsstatus
bleiben unverändert; ausschließlich die vorgesehenen Rückzahlungs- und
Zuordnungsnachweise ändern sich. Die mobile Bildprüfung erfolgt in Chromium;
Windows prüft Bedienablauf, Datenbankwerte, Überlauf und Sitzungsneustart.
Auch der Schemawechsel ist transaktional abgesichert: Ein absichtlich später
Migrationsfehler lässt die bisherigen Schutzregeln erhalten. Die Buchungsfunktion
bleibt standardmäßig deaktiviert; keine Produktivmigration oder Aktualisierung
der installierten App ist Teil dieser isolierten Abnahme.

UI-Nachlauf: Die Historie zeigt Sammel- und Einzelzuordnungen eindeutig und
enthält genau eine gemeinsame Aktualisieren-Aktion. Ältere Sammeldetails sind
eingeklappt; eine erfasste Verteilung erzeugt keinen falschen Leerstand mehr.
Eine vollständig korrigierte Verteilung kann mit ihren Rechnungsnummern und
centgenauen Teilbeträgen als Eingabevorlage übernommen werden. Prüfstand,
Prüfvermerk und Zustimmung werden nicht übernommen. Die aktuellen Guthaben
müssen erneut geprüft und eine neue Erfassung ausdrücklich bestätigt werden.
Der Wechsel zur vorbereiteten Eingabe führt den Fokus zum Formular; Änderungen
bleiben vor versehentlichem Schließen geschützt. Nach dem Verwerfen startet
eine neue Verteilung wieder leer. Die Darstellungsprüfung verwendet synthetische
Browser-Antworten auf Desktop- und Handybreite und ist ein UI-Nachweis; die
vorherige echte Backend-Abnahme bleibt davon getrennt. Keine neue Migration
oder Freischaltung ist für diesen UI-Nachlauf erfolgt.

Im Stornopilot lässt sich ein Teilstorno für vollständige Positionen vorprüfen.
Der Server verwendet die festgeschriebene, versendete Rechnung und ihre
gespeicherte Rechenregel. Er zeigt Netto, Steuer, Brutto und die rechnerisch
verbleibende Forderung. Aktive Zahlungseingänge, ein vorhandener Stornoentwurf,
belegweite Konditionen und Rundungsdifferenzen sperren die Vorschau.

Firmenadmins können die geprüfte Auswahl mit Begründung als Teilstornoentwurf
festhalten. Der Server bestätigt die Berechnung unter Rechnungssperre und
speichert Positionen und Beträge zusammen mit der Prüfsumme der Originaldatei.
Die Datenbank schließt einen gleichzeitigen Vollstornoentwurf aus. Derselbe
Aufruf findet nach einer unterbrochenen Antwort den gespeicherten Entwurf
wieder. Admins und Manager öffnen ihn über die Originalrechnung. Die
rechnerische Restforderung dient der Prüfung vor der späteren Buchung.

Der gespeicherte Teilstornoentwurf kann als Korrektur-XML geprüft werden.
Das UBL-Dokument verweist auf Nummer und Datum der Originalrechnung und
enthält nur die gespeicherten Positionen mit ihrer ursprünglichen Nummer.
Der Server kontrolliert Original, Entwurf und Zahlungsstand vor und nach
der KoSIT-Prüfung. Nur akzeptierte XML-Dateien stehen als gekennzeichneter
Entwurf zum Download bereit. Die App prüft ihre Prüfsumme vor dem Download.

Im getrennt aktivierbaren Freigabepilot bestätigt ein Firmenadmin den geprüften
Teilstorno ausdrücklich. Der Server vergibt eine eigene ST-TEIL-Belegnummer,
prüft die nummerierte XML-Datei mit KoSIT und kontrolliert den Zahlungsstand
erneut unter Rechnungssperre. Die XML-Datei und beide Prüfberichte werden
unveränderlich mit Prüfsummen, Bearbeiter und Freigabezeit gespeichert.
Eine identische Wiederholung öffnet die bestehende Freigabe. Der freigegebene
Beleg ist der Ausgangspunkt für die spätere Buchung der Forderungskorrektur.

Im Buchungspilot bestätigt der Firmenadmin die korrigierte Forderung.
Unter Rechnungssperre prüft der Server die archivierte Freigabe und den
aktuellen Zahlungsstand. Die Datenbank speichert den Gegenbetrag einmalig
am Buchungstag. Der ursprüngliche Rechnungsbetrag bleibt in der Belegkette
sichtbar. Offene Posten, Zahlungshistorie, manuelle Zahlungen und Bankabgleich
verwenden die korrigierte Forderung. Die Monats- und Jahresübersicht zeigt
den Teilstorno mit eigener Belegnummer am Buchungstag.

Im Ausgabepilot können Firmenadmins und Manager gebuchte Teilstornos als
archivierte XML-Datei und als PDF herunterladen. Die Ausgabe prüft die
Belegnummer und die Prüfsummen der Datei und der Prüfberichte. Die PDF zeigt
Originalrechnung, ausgewählte Positionen, Gegenbetrag und korrigierte
Forderung vor Zahlungseingängen. Sie unterstützt A4 hoch und quer sowie
Druck mit und ohne Firmenbriefpapier.

Im Teilstorno-Versandpilot bestätigt der Bearbeiter den Empfänger und die
PDF-Ausrichtung. Der Auftrag enthält die PDF mit Firmenbriefpapier und die
archivierte XRechnung. Die Datenbank bindet den Auftrag an das gebuchte
Teilstorno und sperrt Änderungen an den Anhängen. Der Versandstand lässt
sich nach einer unterbrochenen Antwort erneut abrufen. Eine unklare Annahme
durch den Mailserver bleibt sichtbar und löst keinen automatischen Neuversand aus.
Im lokalen Test mit PostgreSQL und einem Test-Mailserver stimmten beide Anhänge
bytegenau überein. Zwei gleiche Aufträge ergaben einen Versand. Nach einem
Verbindungsabbruch vor der Annahmebestätigung blieb der Status ungeklärt.

Beim Bankabgleich warnt die Prüfung eines neuen Zahlungseingangs vor gleich hohen
Überweisungen derselben Rechnung bis sieben Kalendertage vor oder nach dem
Bankdatum. Eine Neuerfassung braucht eine ausdrückliche Bestätigung des
aktuellen Prüfstands. Ein separat schaltbarer Pilot verknüpft vorhandene Eingänge
bei gleicher Rechnung, gleichem Betrag und bis zu sieben Kalendertagen Abstand.
Die Historie zeigt beide Daten und den Prüfvermerk. Der Pilot ist standardmäßig
ausgeschaltet. Die fachliche Abnahme mit anonymisierten Kontoauszügen steht aus.

Die Vorschau für Sammelzahlungen prüft einen Bankeingang gegen bis zu zwanzig
Rechnungen desselben Kunden. Sie zeigt Differenzen auf den Cent genau und
berechnet den voraussichtlichen Restbetrag pro Rechnung. In einem separat
freischaltbaren Pilot werden die Verteilung und alle Rechnungsstatus gemeinsam
gespeichert. Die gesamte Erfassung kann begründet aufgehoben werden. Beide
Schalter sind standardmäßig aus. Die fachliche Abnahme steht aus.
Zahlungshistorie und Bankabgleich verlinken den konkreten Teilbetrag und den
Nachweis der Sammelzahlung in beide Richtungen, auch nach der Aufhebung.
Ein Teilbetrag kann schon für eine einzelne Rechnung geprüft und als
Firmenentwurf gespeichert werden. Die App zeigt den offenen Bankbetrag,
schützt neuere Entwürfe und prüft den Stand vor jeder Buchung erneut. Ein
separater Pilot erlaubt die Buchung eines Teilbetrags mit offenem Bankrest.
Weitere Zuordnungen beziehen sich auf andere Rechnungen desselben Kunden.
Die Aufhebung gibt den ausgewählten Teilbetrag wieder frei. Der Pilot ist
standardmäßig ausgeschaltet.
[Bankimport und Zuordnung](BANK_STATEMENT_REVIEW_IMPORT.md).

Für gespeicherte Bankausgänge können berechtigte Mitarbeitende
Lieferantenrechnungen anhand der Rechnungsnummer prüfen, den hinterlegten
Zahlungsstand sehen und die Originaldatei öffnen. Bei freigegebenen EUR-Belegen
mit Original können sie den ausgewiesenen Zahlbetrag bestätigen und begründet
korrigieren. Die App stellt ihn dem Bankbetrag gegenüber. Die Bestätigung ist an
das Original gebunden. Administratoren können bei aktiver Schreibfreigabe im
Einkauf eine passende vollständige Überweisung mit der Rechnung verknüpfen.
Die Historie erscheint an Bankbuchung und Rechnung. Eine begründete Aufhebung
führt die Rechnung wieder offen. Die fachliche Abnahme mit anonymisierten
Bankauszügen und Originalen steht aus.
[Lieferantenrechnung zum Bankausgang prüfen](BANK_STATEMENT_REVIEW_IMPORT.md#lieferantenrechnung-zum-bankausgang-prüfen).

Die Vorschau für Teil- und Sammelzahlungen zeigt die geplante Verteilung auf
Rechnungen desselben Lieferanten, den unverteilten Bankbetrag und offene
Rechnungsreste. Administratoren können den vollständig verteilten Bankausgang
buchen und die Verteilung begründet aufheben. Weitere Überweisungen reduzieren
den offenen Zahlbetrag derselben Rechnung. Skonto wird anhand der manuell
übernommenen Bedingungen aus dem Original geprüft. Berechtigte Administratoren
können eine passende Verteilung mit Skonto buchen und begründet aufheben. Die
Historie zeigt Überweisung und Abzug getrennt. Die fachliche Abnahme mit
anonymisierten Originalbelegen steht aus.
[Teil- und Sammelzahlungen prüfen und buchen](BANK_STATEMENT_REVIEW_IMPORT.md#teil--und-sammelzahlungen-prüfen-und-buchen).

Der zentrale Bankimport liest CAMT in Version `camt.053.001.08`. Er prüft die
IBAN und speichert gebuchte EUR-Einzel- und Sammelposten samt Original und
Prüfsumme. Sammelposten erscheinen einmal mit dem Gesamtbetrag. Einzelumsätze
mit ausgewiesenem Betrag lassen sich Kunden- und Lieferantenrechnungen zuordnen.
Die App protokolliert Zuordnung und Aufhebung. Kundenzahlungen aus
Einzelumsätzen lassen sich prüfen, als Teil- oder Vollzahlung erfassen und im
Zahlungsverlauf korrigieren. Bei Lieferanten sind geprüfte Teil- und
Vollzahlungen, Skonto bei vollständigem Ausgleich und Korrekturen je
Einzelumsatz möglich. Die Geschäftsführungsansicht zeigt abgeglichene
Kunden- und Lieferantenzahlungen, Kundenrückzahlungen und Skonto nach
Bankmonat und Jahr. Die Beträge öffnen die Einzelbuchungen mit Bankreferenz,
CAMT-Einzelumsatz und Rechnungsbezug. Das gilt auch für den Vorjahresvergleich.
Die Bankbuchung lässt sich mit Verwendungszweck und Importnachweis direkt prüfen.
Gespeicherte Bankimporte lassen sich durchsuchen und nach bestätigten Beträgen
oder Buchungen mit Restbetrag filtern.
Offen ist die fachliche Abnahme mit anonymisierten Firmenexporten.
[CAMT-Kontoauszug prüfen und speichern](BANK_STATEMENT_REVIEW_IMPORT.md#camt-kontoauszug-prüfen-und-speichern).

Offen sind die fachliche Musterfreigabe und der Test mit dem Firmen-Mailserver.
Die betriebliche Belegauswertung ist von
der Finanzbuchführung getrennt.
[Finanzgate](PRE_RELEASE_FINANCE_CALCULATION_GATE.md#muss-gate-b-normgerechte-rechnungen-schreiben).

Der zentrale Rechnungsweg bietet eine lesende E-Rechnungs-Vorpruefung sowie
eine getrennte, versionierte Grunddatenerfassung fuer EUR-Entwuerfe ohne
Versandauftrag. Leistungsdatum/-zeitraum, Kaeuferreferenz und Zahlungsart
werden ausdruecklich gespeichert; Belegsummen bleiben unveraendert. Neue
PDF-Ausgaben geben diese Angaben mit eigener Druckversion aus; alte
Versand-Snapshots behalten ihren bisherigen Aufbau.
[Feld- und Sperrvertrag](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#e-rechnungs-grunddaten-29102026).
Die getrennte Ergaenzung erfasst nun ausdrueckliche elektronische
Absender-/Empfaenger-E-Mail mit Kennung EM und eine vollstaendige eigene
Kontaktstelle. Die urspruenglichen Datenformate bleiben lesbar, ohne Backfill.
Weitere Kennungsschemata und eine Empfaenger-/Peppol-Anbindung sind nicht
enthalten. Ein ausdruecklicher zentraler Entwurfsprueflauf erzeugt nun fuer
einen begrenzten V1-/EUR-/Deutschland-Umfang mit positiver Standardsteuer
oder ausdruecklich bestaetigtem § 13b eine temporaere
UBL-Datei und prueft sie mit KoSIT. Er verwirft Ergebnisse bei Aenderungen,
bindet bei § 13b auch den gespeicherten Nachweis/Bestaetigungsstand,
speichert keine Freigabe und bietet keinen XML-Download. Andere Nullsteuer-
kategorien werden nicht aus Freitext geraten. Die explizit gepruefte
Format-1-AB-Verknuepfung ist nun ebenfalls lesbar. Gespeicherte Originalbetraege
und die Rechenregel des jeweiligen Belegstands bleiben erhalten. Neue zentrale
Auftragsbestaetigungen speichern die Umsatzsteuer auf der Nettosumme je Steuersatz.
Die externe Pruefung kann eine Ausgabe abweisen, ohne den Beleg zu aendern.
Gespeicherte feste/prozentuale Dokumentnachlaesse und Zuschlaege aus dieser
geprueften AB mit einem Steuersatz sind nun ebenfalls im temporaeren Prueflauf
unterstuetzt. Originalpreise und Endbetraege bleiben erhalten; ein eigenes
UBL-AllowanceCharge bildet die Kondition ab. Die vorhandene Dokumentberechnung
bleibt einschliesslich Null-Rundung erhalten. Unbekannte Konditionen, gemischte
Steuersaetze in diesem AB-Weg und weitere Rechenvertraege bleiben offen.
[Konditionsvertrag](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#ergaenzung-dokumentweiter-nachlass-und-zuschlag-im-xml-entwurf-04112026).
Dauerhaft
gespeicherte, freigegebene XML-Ausgabe und Sonderfallvertraege bleiben offen;
[Prueflaufvertrag](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#externer-xml-prueflauf-fuer-entwuerfe).
Fuer die allgemeine Vorpruefung setzt der
[Serververtrag](../backend/services/invoice-service/src/domain/invoiceEInvoicePreflight.ts)
setzt `exportAvailable: false` und `validation: NOT_RUN`.
Ein vorhandener lokaler Generator ist kein Nachweis dieser zentralen Ausgabe.
Ein weiterer ausdruecklicher Vorgang speichert nun nach erneutem KoSIT-Erfolg
eine versionierte XML-Pruefkopie des Entwurfs mit Originaldatei und Berichten.
Nach Download wird kein XML neu berechnet; geaenderte Rechnungsdaten machen
den gespeicherten Stand zur frueheren Kopie. Der DRAFT-Status und saemtliche
Finanzwerte bleiben erhalten. Das schliesst den begrenzten Speicher-/Download-
Baustein, keine endgueltige Ausgabe-/Archivierungs- oder Versandfreigabe.
[Speichervertrag](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#ergaenzung-gespeicherte-xml-pruefkopien-04112026).

Die Reihenfolge ist keine pauschale Fertig- oder Veroeffentlichungszusage.
Fachliche Freigaben und die uebrigen Muss-Kriterien des angebotenen Umfangs
bleiben erforderlich. Alte Aufwandsschaetzungen und externe Quellen im
folgenden Verlauf werden vor ihrer erneuten Verwendung ueberprueft.

## Baustellenmonitor mit Zeitstrahl, Medien und Wetter

**Geplant am 05.11.2026 als Erweiterung zu Arbeitspaket G.** Ein Fernseher im
Büro oder Baucontainer zeigt, was heute ansteht, was demnächst kommt und welche
Baustellenbilder den Stand belegen. Die Projektleitung pflegt Termine in der
Projektplanung und gibt passende Medien für den Bildschirm frei. Bauplan Buddy
liefert eine eigene Vollbildansicht aus derselben zentralen Projektbasis.

### Was wir aus den Vorbildern übernehmen

- **EarthCam mit Procore** verbindet Baustellenbilder und Videos mit dem
  Terminplan und seinen Meilensteinen. Für Bauplan Buddy heißt das, dass ein
  Foto oder Clip direkt einer Aufgabe zugeordnet werden kann. So lässt sich
  zum Termin auch der dokumentierte Stand besprechen. [EarthCam zur Terminplan-Integration](https://www.earthcam.net/press-release/earthcam-adds-project-scheduling-to-its-platform-at-goundbreak/)
- **Procore Photos** gruppiert Aufnahmen nach Datum und unterscheidet
  Berechtigungen für private Bilder. Wir übernehmen die chronologische Sicht
  mit Aufnahmedatum, Aufgabenbezug und einer eigenen Freigabe für den Fernseher.
  [Procore zur Foto-Zeitleiste und den Bildrechten](https://support.procore.com/products/online/user-guide/project-level/photos/tutorials/view-photos)
- **ScreenCloud** koppelt Bildschirme über einen Code und kann ortsbezogenes
  Wetter anzeigen. Wir übernehmen die Einrichtung per Code. Für Baustellenwetter
  wählen wir den bestätigten Standort des Projekts, auch wenn der Fernseher im
  Büro steht. [ScreenCloud zu Kopplung und Standort](https://help.screencloud.com/en/articles/10096578-an-introduction-to-screencloud-how-to-use-screencloud-for-digital-signage)

### Bestehende Basis in Bauplan Buddy

Die zentrale Aufgabenplanung liefert Termine, reservierte Puffer,
Aufgabenstatus und Zuständigkeiten. Ihr Zeitstrahl bietet Gesamtplan,
30 und 90 Kalendertage und den Sprung zur Aufgabenkarte. Browser und separates
Windows-Testpaket sind dafür lokal geprüft. Die Projektakte bietet bereits
eine Dokumentansicht mit Fotokategorie. Deren Ablage nutzt Browser-Speicher
und dient als Vorlage für die Bedienung. Das Wetter in der bisherigen
Baustellenansicht stammt aus festen Beispieldaten.
[Abnahme des Zeitstrahls](BETA_TEST_GATE.md#gezielte-abnahme-der-zeiträume-im-aufgaben-zeitstrahl--05112026),
[Geltender Beta-Umfang](BETA_PRODUCT_SCOPE.md#geltender-umfang).

### Was auf dem Bildschirm steht

- **Kopfzeile** mit Projekt, Standort, Ortszeit und letztem bestätigtem Stand.
  In der Mitte stehen heute fällige und überfällige Aufgaben sowie eine
  Vorschau auf die nächsten sieben Kalendertage. Planzeit und reservierter
  Puffer sind getrennt erkennbar. Projektleitung und Büro sehen in der
  App-Vorschau denselben freigegebenen Bildschirmstand wie am Fernseher.
- **Baustellenmedien** neben der Planung mit Aufgabenname, Aufnahmedatum und
  kurzem Hinweis. Aufnahmen vom Handy lassen sich zuerst in der Projektakte
  prüfen und dann einzeln für den Bildschirm freigeben. Fotos rotieren
  ruhig. Kurze Clips laufen stumm mit Vorschaubild als Rückfall.
  [Chrome zur stummen automatischen Wiedergabe](https://developer.chrome.com/blog/autoplay)
- **Wetter** für den bestätigten Baustellenort mit Temperatur,
  Niederschlagswahrscheinlichkeit, Windböen, Quelle und Prognosezeit.
  Für Deutschland starten wir mit DWD Open Data und einer nachvollziehbar
  zugeordneten MOSMIX-Station. Prognosen und amtliche Warnungen erhalten
  getrennte Anzeigen. Bei einem Abruffehler steht sichtbar „Wetter derzeit
  nicht verfügbar“. Wetter kann im nächsten Ausbau auf einen wetterempfindlichen
  Arbeitsgang hinweisen. Terminänderungen bleiben ein eigener Vorgang in der
  Planung. [DWD MOSMIX](https://opendata.dwd.de/weather/local_forecasts/mos/MOSMIX_L/),
  [DWD Warnprodukte](https://www.dwd.de/DE/leistungen/opendata/help/warnungen/dwd_warnings_products_overview_en_pdf.pdf?__blob=publicationFile&v=3),
  [DWD Quellenvermerk](https://www.wettergefahren.de/copyright.html).

### Umsetzung und Abnahme

| Stufe | Umsetzung | Nachweis für den Übergang |
| --- | --- | --- |
| 1 · lokale Vorschau | Im Projekt eine Schaltfläche „Baustellenmonitor“ mit Vorschau und Vollbild. Zuerst ein Projekt, zentrale Termine und klar markierte Beispielmedien. Entwicklung mit Testdaten auf vorhandenem Windows-Rechner und Fernseher per HDMI. Browser-Vollbild ist die Referenz, etwa der dokumentierte Edge-Kioskmodus. [Microsoft zum Kioskmodus](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-configure-kiosk-mode) | Bedienung in Web und Windows, Schrift aus drei Metern lesbar bei 1080p, lange Namen und leere Terminlisten geprüft. |
| 2 · Projektmedien | Private Dateiablage mit Firmen- und Projektbezug, optionaler Aufgabenbindung, getrenntem Aufnahme- und Uploaddatum, Bildunterschrift und Freigabezustand. Zuerst Fotos mit kleinen Vorschauen, danach begrenzte stumme Clips mit Vorschaubild. Dateityp und Größe serverseitig prüfen, Wiederholungen am selben Upload erkennen, GPS-Metadaten aus TV-Kopien entfernen. Zustände „Entwurf“, „Freigegeben“ und „Zurückgezogen“ mit Änderungsverlauf. | Mobiler Upload, erneuter Versuch nach Abbruch, Freigabe und Rücknahme, Zugriff einer zweiten Firma und Wiederherstellung der Dateiablage geprüft. |
| 3 · Gerät und Freigabe | Ein Bildschirm bekommt per kurzlebigem Einmalcode eine eigene Lesesitzung für genau ein Projekt. Admins und Manager mit passendem Projektzugriff koppeln das Gerät, wählen die Inhalte und können die Kopplung widerrufen. Der Server liefert bestätigte Termine und freigegebene Medien über einen getrennten Lesezugriff. Personenbezogene Aufnahmen, Kundendaten, Kosten und Belege bleiben in der Projektakte. | Ausgelaufene und wiederverwendete Codes, Projektwechsel, Rollenentzug und Gerätewiderruf geprüft. Bei Entzug schaltet der verbundene Fernseher spätestens beim nächsten Abruf auf einen neutralen Bildschirm. |
| 4 · Wetter und Dauerbetrieb | Wetter serverseitig nach Station abrufen und zwischenspeichern. Projektstand und Berechtigungen mindestens einmal pro Minute prüfen. Bei Verbindungsverlust verschwinden die Medien nach spätestens einer Minute. Die letzte freigegebene Terminübersicht erhält einen Zeitstempel und weicht nach höchstens 15 Minuten einem neutralen Bildschirm. Neustart und sichere Wiederverbindung auf dem Referenzgerät erproben. | Fehlende Station, veraltete Prognose, ungültige Warnung, Internetverlust und Neustart am echten HDMI-Bildschirm geprüft. Ein ganzer Arbeitstag ohne Bedienung mit lesbarem Status bei Störungen. |
| 5 · Firmenpilot | Eine Woche mit einem Betrieb, einem Projekt und einem Bildschirm. Projektleitung verantwortet die Freigaben, das Team erfasst Aufnahmen, der Betrieb prüft Wiederanlauf und Kosten für Speicher, Datenabruf und Videoverarbeitung. | Vergleich mit der bisherigen Morgenrunde. Erfasst werden die Zeit bis zur Übersicht, der Aufwand für Freigaben und die Zahl der nötigen Rückfragen. Danach Entscheidung über weitere Bildschirme, Gastansicht oder angebundene Baustellenkameras. |

Die Abruf- und Ausblendfristen sind Abnahmeziele für den Pilot. Der Bildschirm
speichert lokal höchstens den dafür freigegebenen Anzeigestand. Die Kopplung
ist gerätebezogen und die Anmeldung wird nach einem Neustart auf dem
Referenzgerät überprüft. Der erste Aufwand liegt im lokalen Prototyp und in
der Prüfung der Zugriffs- und Medienkette. Für einen späteren entfernten Zugriff
kommen die bestehenden Entscheidungen zu Hosting und geschützter Beta zur Anwendung.
[Vereinbarter Beta-Rahmen](BETA_OHNE_EIGENE_DOMAIN.md).

## 3D-Modell-Viewer und 3D-Mengenmessung

**Geplant als Ausbaustufe nach dem Jahresende-Start (P2).** Priorität bis zum
Jahresende haben E-Rechnungen, Projekte, Kalkulation, Datensicherung und die
Auslieferung (Blöcke 1–5). Danach wird die bestehende 2D-PDF-Planmessung um
echte 3D-Modelle ergänzt — nicht über eingebettete U3D/PRC-Streams in PDFs,
sondern über offene 3D-/BIM-Formate (`IFC`, `GLTF`/`GLB`, `OBJ`).

1. **Viewer & Performance**: WebGL-Viewer (`three` + `web-ifc`) mit WebWorker-Parsing, damit größere Baustellenmodelle in Web und Windows flüssig bleiben.
2. **Echte 3D-Messung**: Punkt-zu-Punkt-Strecken, Höhen, Flächen und Bauteil-Volumina direkt aus Modellkoordinaten (ohne Pixel-Kalibrierung).
3. **Prüf- und Abgleichvertrag**: Gemessene 3D-Werte durchlaufen denselben Freigabe- und Revisionsweg wie die 2D-Planmessung (`proposed` → `confirmed`, Modellrevision, Einheit) bevor sie in LV- oder Angebotspositionen übernommen werden.

## Historischer Plan und Fortschreibungen

Der folgende Text bleibt als datierter Entscheidungs- und Pruefverlauf erhalten.
Fruehere "aktuell"-/"final"-Angaben gelten fuer den jeweils beschriebenen Lauf.

<details>
<summary>Frueheren Masterplan und Umsetzungsnachweise anzeigen</summary>

Abmelde-Nachlauf 28.10.2026: Die App bleibt nach einer nicht bestaetigten
Abmeldung auch nach frischem Laden gesperrt, statt die alte Serversitzung
automatisch zu uebernehmen. Gemeinsame Revision und eigene Tab-Kopie trennen
Fenster; eine gepruefte ausdrueckliche Anmeldung ist erforderlich. Eigene
API-Anfragen enden nach spaetestens zehn Sekunden inklusive JSON-Lesen.
Provider-Fehler und falsche Zugangsdaten werden sichtbar behandelt.
59 gezielte Faelle und acht Browserfaelle bestanden. Inventar 143 Quellen,
107 Testbelege, 190 Pflicht-/80 Legacy-Suiten, Importclosure 405 gruen.
Serverweite/geraeteuebergreifende Abmeldung, konkurrierende entfernte
Sitzungsvorgaenge und reale Providerabnahme bleiben eigene Freigabeschritte.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#abmeldung-bei-verbindungsproblemen-vom-28102026).

Finaler Gesamtlauf: 190 Suiten / 2.845 Tests bestanden (406,940 s), nichts
ausgelassen und unveraenderte Zeitlimits. Sechs zentrale Browserfaelle und
zwei regulaere App-Startfaelle, Typecheck, Lint, Scope und Importclosure 405
gruen. Keine Freigabe des vollstaendigen Release-/Installer-Gates.
Isolierter API-Web-Build gruen (15,43 s), passender Worker enthalten;
vier vorhandene Release-/Dist-Artefakte hashgleich, kein Deployment.

Vorheriger Ansichten-/Fenster-Nachlauf 28.10.2026: Warme Suchergebnisse, Filter und
geoeffnete Details werden mit der Anmeldung getrennt. Ein neuer Workspace
schliesst alte Fenster bei Konto-/bekannten Rechtewechseln und vergibt
einen eigenen Query-Client. Normale Sitzungserneuerung erhaelt Eingaben;
eigene Entwuerfe bleiben kontrolliert ladbar. 55 gezielte Pruefungen und
drei Chromium-Faelle bestanden. Aktuell 142 Quellen, 106 Testbelege,
189 Pflicht- und 80 Legacy-Suiten, Importclosure 404. Echte Provider-/
Geraeteabnahme sowie servergesteuerte sofortige Rechteerneuerung bleiben
eigene Freigabeschritte. Kein neuer Installer oder Deployment.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#ansichten-und-fenster-je-anmeldung-vom-28102026).

Finaler Gesamtlauf nach der Routerkorrektur: 189 Suiten / 2.819 Tests
bestanden (276,988 s), nichts ausgelassen oder an Zeitlimits veraendert.
Typecheck, Lint, Scope,
Importclosure 404, Inventar und Artefakthygiene gruen.
Regulaerer App-Start und Ersteinrichtungsfenster bestehen separat (2/2,
9,8 s). Der HashRouter bleibt bei Kontowechseln stabil. Finaler isolierter
API-Web-Build gruen (14,21 s); vorhandene Release-/Dist-Artefakte hashgleich.

Vorheriger Cache-/Sitzungs-Nachlauf 28.10.2026: Die gemeinsame Offline-Ablage von
Serverantworten ist durch einen Cache ausschliesslich fuer oeffentliche
Programmdateien ersetzt. Nach Konto-/Abmeldewechsel duerfen laufende
API-Antworten und alte Tokenantworten die neue Sitzung nicht uebernehmen.
Die lokale Abmeldung wirkt sofort; eigene Entwuerfe bleiben erhalten.
62 gezielte Pruefungen und sechs echte Chromium-Worker-Faelle gruen,
einschliesslich Reproduktion des alten kontouebergreifenden Cachefehlers
und Update auf v3. Inventar: 141 Quellen, 105 Testbelege, 188 Pflicht- und
80 Legacy-Suiten, Importclosure 403. Die alte unbekannte Offline-Warteschlange
wird nicht automatisch abgesendet. Die passende Uebernahmeoberflaeche,
echte Provider-/Desktopabnahme sowie die tatsaechliche Worker-Aktivierung
bleiben Freigabeschritte; kein neuer Installer und kein Deployment.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#servercache-und-sitzungsgrenzen-vom-28102026).

Finaler Gesamtlauf: 188 Suiten / 2.803 Tests bestanden (559,734 s), nichts
ausgelassen und keine Zeitlimits geaendert. Typecheck, regulaeres/gezieltes
Lint, Scope und Importclosure gruen. Diese Nachweise sind keine pauschale
Marktreife- oder Freigabeerklaerung fuer reale Firmen und Offlinebuchungen.
Isolierter API-Web-Produktionsbuild bestanden (24,95 s), passender Worker
hashgleich enthalten. Vorhandene Release-/Dist-Artefakte bleiben unveraendert.

Vorheriger Stammdaten-Nachlauf 28.10.2026: Firma, Anschrift, Kontakt, Dokumentenfuss und
Logo sind nach der Ersteinrichtung in einem eigenen zentralen Dialog
bearbeitbar. Der neue Details-PATCH vergleicht beruehrte Originalwerte beim
Schreiben; alte unbedingte Profil-PATCHs bleiben kompatibel. Logo-Vergleich
per Hash unter Zeilensperre, keine neue Migration. Profilabrufe umgehen
den Worker-Cache. 50 direkte Pruefungen, 14 Backendfaelle, die echte
PostgreSQL-Probe und 11 Browserfaelle bestanden; vier Dialogbilder geprueft.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#firmenstammdaten-und-logo-nach-der-einrichtung-vom-28102026).

Finaler Gesamtlauf mit begrenzter Parallelitaet: 186 Suiten / 2.768 Tests
bestanden (230,650 s), nichts ausgelassen, keine Zeitlimits aufgeweicht.
Typecheck, gezieltes Lint, Desktop-Scope und Importclosure 403 gruen.
Common-/Invoice-Build und isolierter Web-Produktionsbuild erfolgreich.
Die vorhandenen Release-/Dist-Artefakte bleiben unveraendert.

Vorheriger CI-Nachlauf 28.10.2026: Nach der Einrichtung verwendet die Firmenkarte den
zentralen Profilstand. Das Speichern schreibt ausschliesslich Firmenfarben;
Firmenname, Anschrift und Logo werden nicht aus alten lokalen Formularwerten
mitgeschrieben. Keine lokale Erfolgsmeldung vor Serverbestaetigung. Unbekannte
Ergebnisse, Firmenwechsel und Teamkonten sind gezielt geprueft. 48 direkte
Pruefungen und 12 gemeinsame Browserfaelle gruen. Produktionsbuild separat
unter `tmp/company-branding-build-2026-10-28` erfolgreich. Der vorhandene
Profil-PATCH hat fuer parallele Farbaenderungen weiterhin keinen Versionsschutz.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#firmenauftritt-nach-der-einrichtung-vom-28102026).

Finaler Gesamtlauf: 183 Suiten / 2.743 Tests bestanden (344,694 s), nichts
ausgelassen. Zwölf gemeinsame Browserfaelle (69,544 s), Typecheck, Lint,
Desktop-Scope und Importclosure 401 gruen. Der isolierte Produktionsbuild
hat 19,36 s benoetigt. Der vorhandene Installer bleibt unveraendert.

Vorheriger Nachlauf 28.10.2026: Firmenbriefpapier und Abstaende werden fuer alle vier
zentralen Belegarten atomar uebernommen. Versionskonflikte, verlorene
Bestaetigungen, offene Texte und Firmenwechsel werden behandelt. Die
Speicheraktionen sind bei 900/320 px getrennt und lesbar; fehlerhafte
Kundenauswahl laesst sich ohne Absturz neu laden. Sechs Chromium-Fixtures,
18 Backend-/Vorlagenfaelle und die echte PostgreSQL-Rollback-/Parallelitaets-
probe bestanden. JWT/Gateway, Offline-Cache, installierter Desktop und
echte Firmen-/Druckabnahme bleiben offen.
[Aktueller Pruefumfang](DIALOG_FENSTER_UND_ENTWUERFE.md#atomare-firmenbriefpapier-uebernahme-vom-28102026).

Der finale Gesamtlauf nach den letzten Korrekturen besteht mit 182 Suiten /
2.725 Tests (261,635 s), ohne Auslassungen. Isolierter Produktionsbuild,
Typecheck, Lint, Desktop-Scope und Importclosure 401 erfolgreich. Der
vorhandene Installer wurde nicht ersetzt oder als freigegeben ausgewiesen.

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

Vorheriger UI-Nachlauf Bestellablehnung und Storno 27.10.2026: [Klare Folgen und geschuetzte Begruendungen](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellungen-ablehnen-und-stornieren-nachlauf-vom-27102026).
Die beiden Formulare nutzen den gemeinsamen Fensterrahmen mit kompakter
Startbreite und festen destruktiven Aktionen. Mehrzeilige Begruendung,
klare Folgenhinweise, Schliessschutz und Fehler-/Erfolgsrueckmeldung
erleichtern die bewusste Bearbeitung. Synchrone Sperren verhindern weitere
Eingaben und Abgaben waehrend der Anfrage. Bestehende Standardbreiten
anderer DocumentDialog-Fenster bleiben erhalten. Ein Platzmangel bei
grosser Schrift wurde durch kuerzere Kopfhinweise behoben.
24 neue direkte Faelle; alle 88 gezielten und final alle 240 gemeinsamen
Chromium-Faelle bestanden, alle 24 finalen neuen Aufnahmen kontrolliert.
Final alle 176 Pflichtsuiten / 2.630 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Quellrevision,
Begruendungsgrenze/-normalisierung, Bestaetigungen und Schreibvertraege
erhalten; keine neue Ablage oder API-Schreibart. Echte zentrale API-/
Mandanten-/Beleg-/Geraete-/Screenreaderabnahme offen; kein neuer Installer
oder Release.

Abschlussgrenze dieses Nachlaufs: Der parallele Chat
„Briefpapier-Layout ansehen“ erweitert denselben Arbeitsordner.
Die abschliessende Importpruefung meldet LetterheadPicker.tsx und
letterheadImport.ts ausserhalb der Beta-Zuordnung. Die Fensterpruefungen
sind bestanden; vor einer Gesamtfreigabe sind die Briefpapieraenderungen
abzuschliessen, zuzuordnen und im gemeinsamen Stand zu pruefen.

Vorheriger UI-Nachlauf verknuepfte Nachbestellung 27.10.2026: [Lesbare Artikel und geschuetzter Zusatzbedarf](DIALOG_FENSTER_UND_ENTWUERFE.md#verknuepfte-nachbestellung-nachlauf-vom-27102026).
Das Formular nutzt den gemeinsamen Fensterrahmen mit festen Aktionen.
Vollstaendige Artikelangaben, mehrzeilige Begruendung/Notiz und klare
Nettovorschau erleichtern die Pruefung mehrerer Zusatzpositionen.
Schliessschutz, Fehlerfokus und synchrone Sperren sichern die Anlage.
Mengen und Preise des Ausgangsbelegs bleiben erhalten, seine Revision
wird aktualisiert; der neue Beleg benoetigt eine eigene Freigabe.
Vierzehn neue direkte Faelle; alle 63 gezielten und final alle 224
gemeinsamen Chromium-Faelle bestanden, zwoelf finale neue Aufnahmen
kontrolliert. Zwei vorzeitige Lesevergleiche in bestehenden Historienproben
warten jetzt auf dieselben exakten Aufrufe. Beide vorherigen Fehlerlaeufe
bleiben dokumentiert; alle zehn Historienvarianten und voller Browserlauf
danach gruen. Final alle 176 Pflichtsuiten / 2.606 Tests im normalen
Gesamtlauf bestanden, keine ausgelassen; darin alle 134 Arbeitsbereich-
UI-Faelle. Bestehende Eingabe-/Rechenregeln und Schreibvertrag erhalten;
keine neue Ablage oder API-Schreibart. Echte zentrale API-/Mandanten-/
Beleg-/Geraete-/Screenreaderabnahme offen; kein neuer Installer oder Release.

Vorheriger UI-Nachlauf Bestellnachtrag 27.10.2026: [Pruefbare Mengen und Preise mit geschuetzter Abgabe](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellnachtrag-erfassen-nachlauf-vom-27102026).
Das Formular nutzt den gemeinsamen Fensterrahmen mit festen Aktionen.
Alte Angaben und neue Mengen/Nettopreise sind je Position klar getrennt,
Begruendung mehrzeilig, Nettovorschau mit zwei Nachkommastellen.
Eingabepraezision bleibt erhalten. Fehlende/ungueltige Waehrung wird
verstaendlich angezeigt; eine leere Bestellung bleibt nicht bearbeitbar.
Schliessschutz, Fehlerfokus und synchrone Sperren sichern den Ablauf.
Vierzehn neue direkte Faelle; alle 63 gezielten und final alle 216
gemeinsamen Chromium-Faelle bestanden, zwoelf finale Aufnahmen identisch
zu den kontrollierten gezielten Bildern. Final alle 176 Pflichtsuiten /
2.592 Tests im normalen Gesamtlauf bestanden, keine ausgelassen; darin
alle 134 Arbeitsbereich-UI-Faelle. Vollstaendiger Nachweis vom 27.10.,
unterbrochener Lauf vom Vortag ohne Abschlussergebnis. Dezimalpruefung,
Summenrechnung, Revision und vollstaendige Positionsnutzlast unveraendert;
keine neue Ablage oder Backend-Schreibart. Echte zentrale API-/Mandanten-/
Beleg-/Geraete-/Screenreaderabnahme offen; kein neuer Installer oder Release.

Vorheriger UI-Nachlauf Bestell-E-Mail 26.10.2026: [Pruefbare Versandangaben und klare Auftragsrueckmeldung](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellung-per-e-mail-beauftragen-nachlauf-vom-26102026).
Der E-Mail-Dialog nutzt den gemeinsamen Fensterrahmen mit festen Aktionen.
Voller Empfaenger/Betreff, mehrzeilige Begleitnotiz und klare Trennung von
Auftragserfassung und Zustellung. Vorhandener Schliessschutz wird weiter
genutzt; Fehlerfokus, synchrone Sperren und einmalige Schluesselerzeugung
ergaenzen den Ablauf. Zwoelf neue direkte Faelle; alle 74 gezielten und
final alle 208 gemeinsamen Chromium-Faelle bestanden, zwoelf finale
Bildanhaenge kontrolliert. Ein Ladefehler im ersten Browserlauf wurde
separat geprueft; Export und kompletter frischer Wiederholungslauf gruen,
ohne Quellaenderung. Final alle 176 Pflichtsuiten / 2.578 Tests im normalen
Gesamtlauf bestanden, keine ausgelassen; darin alle 134 Arbeitsbereich-
UI-Faelle. Eingaberegeln, Druckvoreinstellung, Auftragsschluesselformat,
Bestellrevision und Schreibvertrag unveraendert; keine neue Ablage oder
Mailzustellgarantie. Echte zentrale API-/Mandanten-/Beleg-/Mail-/Geraete-/
Screenreaderabnahme offen; kein neuer Installer oder Release.

Vorheriger UI-Nachlauf manuelles Versandprotokoll 26.10.2026: [Lesbarer Empfaenger und geschuetzter Versandnachweis](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellversand-protokollieren-nachlauf-vom-26102026).
Das Formular nutzt den gemeinsamen Fensterrahmen mit festen Aktionen.
Volle Empfaengeranzeige, mehrzeilige Notiz und klarer Hinweis auf bereits
ausserhalb der App erfolgten Versand. Bearbeitete Angaben sind vor
versehentlichem Schliessen geschuetzt; Fehler erhalten Fokus, bestaetigter
Erfolg verursacht keine falsche Verwerfungsfrage. Synchrone Feld-/
Abgabe-/Schliesssperren ergaenzen die vorhandene Einmalprotokollierung.
Zwoelf neue direkte Faelle; alle 74 gezielten und 200 gemeinsamen Chromium-
Faelle bestanden, zwoelf finale Bildanhaenge kontrolliert. Final alle
176 Pflichtsuiten / 2.566 Tests im normalen Gesamtlauf bestanden, keine
ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Versandwege, freie
Empfaengerangaben, Druckvoreinstellung, PDF-Ausrichtungen, Bestellrevision
und Schreibvertrag unveraendert; keine neue Ablage oder Mailzustellung.
Echte zentrale API-/Mandanten-/Beleg-/Geraete-/Screenreaderabnahme offen;
kein neuer Installer oder Release.

Vorheriger UI-Nachlauf Lieferterminaenderung 26.10.2026: [Terminvergleich und geschuetzte Begruendung](DIALOG_FENSTER_UND_ENTWUERFE.md#liefertermin-aendern-nachlauf-vom-26102026).
Der gemeinsame Fensterrahmen haelt Aktionen erreichbar. Bisheriger und
geplanter Termin sind getrennt sichtbar; fehlender Termin und bewusste
Entfernung werden klar benannt. Begruendungen sind mehrzeilig, bearbeitete
Angaben vor versehentlichem Schliessen geschuetzt. Fehlerfokus,
Erfolgshinweis und synchrone Eingabe-/Abgabe-/Schliesssperren ergaenzen die
vorhandene Einmalabgabe. Zwoelf neue direkte Faelle; alle 61 gezielten und
192 gemeinsamen Chromium-Faelle bestanden, zwoelf finale Bildanhaenge
kontrolliert. Final alle 176 Pflichtsuiten / 2.554 Tests im normalen
Gesamtlauf bestanden, keine ausgelassen; darin alle 134 Arbeitsbereich-
UI-Faelle. Datums-/Begruendungsregeln, Rollen, Bestellrevision und
Schreibvertrag unveraendert; keine neue Ablage oder Terminberechnung.
Keine Lieferantennachricht versendet. Echte zentrale API-/Mandanten-/
Beleg-/Geraete-/Screenreaderabnahme offen; kein neuer Installer oder Release.

Vorheriger UI-Nachlauf Lieferantenbestaetigung 26.10.2026: [Klares Formular mit festen Aktionen und Schliessschutz](DIALOG_FENSTER_UND_ENTWUERFE.md#lieferantenbestaetigung-erfassen-nachlauf-vom-26102026).
Die manuelle Erfassung nutzt den gemeinsamen Fensterrahmen. Versandrevision
und Empfaenger bleiben lesbar, Hinweise sind mehrzeilig. Schliessen fragt
bei bearbeiteten Angaben nach; waehrend der Erfassung sind Felder und
Schliessen gesperrt. Fehler erhalten Fokus, bestaetigter Erfolg benoetigt
keine falsche Verwerfungsfrage. Pflichtfeldanzeige ohne vorzeitigen Fehler.
13 neue direkte Faelle; alle 15 Bestaetigungsfaelle und 184 gemeinsamen
Chromium-Faelle bestanden, zwoelf finale Bildanhaenge kontrolliert. Final
alle 176 Pflichtsuiten / 2.542 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Schreibvertrag
und Rollen unveraendert; keine neue Preis-/Mengen-/Steuerregel oder Ablage.
Das manuelle Kopfformular erfasst weiterhin keine Positionsmengen und
bucht keinen Wareneingang. Echte zentrale API-/Mandanten-/Beleg-/Geraete-
/Screenreaderabnahme offen; kein neuer Installer oder Release.

Vorheriger UI-Nachlauf responsive Lieferuebersicht 26.10.2026: [Lesbare Lieferpositionen in schmalen Fenstern](DIALOG_FENSTER_UND_ENTWUERFE.md#responsive-lieferuebersicht-nachlauf-vom-26102026).
Karten passen sich ihrem Inhaltsbereich an; bei ausreichender Breite bleibt
die Tabelle mit Tastatur-Scroll erreichbar. Bestellt, bestaetigt, angekommen
und offen sind einzeln beschriftet. Wunschtermine und bestaetigte Termine
bleiben erkennbar, auch wenn sie ueberschritten sind. Such-/Statusfilter mit
Reset, Trefferzahl und unterschiedlichen Leerzustaenden; neue Lesestaende
erhalten die Auswahl. Neun neue direkte Faelle; alle 126 gezielten und 176
gemeinsamen Chromium-Faelle bestanden, 14 neue finale Bildanhaenge kontrolliert.
Final alle 176 Pflichtsuiten / 2.529 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Mengen-/Datums-
berechnung und AB-Zuordnung unveraendert; keine neue API-Abfrage, Schreibregel
oder Ablage. Echte zentrale API-/Mandanten-/Beleg-/Geraete-/Screenreaderabnahme
offen; kein neuer Installer oder Release.

Vorheriger UI-Nachlauf zentrale Einkaufsanzeige 25.10.2026: [Verstaendliche Status- und Waehrungsanzeige](DIALOG_FENSTER_UND_ENTWUERFE.md#zentrale-einkaufsanzeige-nachlauf-vom-25102026).
Die zentrale Uebersicht benennt Belegstatus und gespeicherten Abgleich auf
Deutsch. Nettoanzeigen verwenden die Belegwaehrung mit zwei Nachkommastellen;
gemischte oder fehlende Waehrungen erzeugen keine gemeinsame EUR-Scheinsumme.
Fehlende/unsichere Betraege bleiben als nicht verfuegbar kenntlich. Belegartikel
und Aktionsleiste passen sich kleinen Ansichten an; Dunkelmodusfarben lesbarer.
15 neue direkte Faelle; alle 107 gezielten und 168 gemeinsamen Chromium-
Faelle bestanden, 14 neue finale Bildanhaenge kontrolliert. Final alle 176
Pflichtsuiten / 2.520 Tests im normalen Gesamtlauf bestanden, keine ausgelassen;
darin alle 134 Arbeitsbereich-UI-Faelle. Rollen, gespeicherte Werte und
serverseitige Preis-/Mengen-/Steuerregeln unveraendert. Keine neue Umrechnung,
Route oder Ablage. Echte zentrale API-/Mandanten-/Beleg-/Geraete-/Screenreader-
abnahme offen; kein neuer Installer oder Release.

Vorheriger UI-Nachlauf Bestellhistorie 25.10.2026: [Lesbarer Bestellverlauf und erreichbare Aktionen](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellhistorie-nachlauf-vom-25102026).
Die bestehende Bestellhistorie nutzt jetzt den gemeinsamen Fensterrahmen.
Schliessen/Nachladen bleiben erreichbar, Fehler stehen mit Fokus vor den
erhaltenen Ereignissen. Beim Wechsel erscheinen keine alten Eintraege unter
neuer Bestellnummer. Begruendungen/Versandfehler behalten Zeilenumbrueche;
Nachbestellungen, Versandnachweise und Lieferantenbestaetigungen brechen um.
Zwoelf neue direkte Faelle; alle 19 gezielten und 160 gemeinsamen Chromium-
Faelle bestanden, 14 neue Bildanhaenge kontrolliert. Final alle 176 Pflicht-
suiten / 2.505 Tests im normalen Gesamtlauf bestanden, keine ausgelassen;
darin alle 134 Arbeitsbereich-UI-Faelle. Historische Status-, Revisions-,
Preis-, Mengen- und Terminwerte bleiben unveraendert. Keine neue API-Abfrageart,
Schreib-/Rundungs-/Steuerregel oder Ablage. Echte zentrale API-/Auditdaten-/
Geraete-/Screenreaderabnahme offen; kein neuer Installer oder Release.

Vorheriger UI-Nachlauf Rechnungshistorie 25.10.2026: [Lesbarer Verlauf mit festen Aktionen](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungshistorie-nachlauf-vom-25102026).
Die vorhandene Historie nutzt den gemeinsamen Fensterrahmen. Schliessen
und Nachladen bleiben erreichbar; vollstaendige Hinweise, Begruendungen
und Dateinamen sind im Inhalt lesbar. Beim Rechnungswechsel erscheinen
keine Eintraege des vorherigen Belegs unter neuer Nummer. Fehler stehen
mit Fokus vor dem erhaltenen Verlauf; Wiederholen laedt denselben Cursor.
Zwoelf neue direkte Faelle; alle 17 gezielten und 152 gemeinsamen Chromium-
Faelle bestanden, 14 neue Bildanhaenge kontrolliert. Final alle 176 Pflicht-
suiten / 2.493 Tests im normalen Gesamtlauf bestanden, keine ausgelassen;
darin alle 134 Arbeitsbereich-UI-Faelle. Rein lesende Ansicht, keine neue
API-Abfrageart, Schreib-/Preis-/Mengen-/Steuerregel oder Ablage.
Echte zentrale API-/Auditdaten-/Geraete-/Screenreaderabnahme bleibt offen.
Kein neuer Installer oder Release.

Vorheriger UI-Nachlauf bewusste Rechnungsauswertung 25.10.2026: [Datei anhaengen, Auslesen bewusst starten](DIALOG_FENSTER_UND_ENTWUERFE.md#lieferantenrechnung-bewusst-auslesen-nachlauf-vom-25102026).
Das Lieferantenrechnungsfenster nutzt den gemeinsamen Rahmen mit festem
Formular-Footer und vollstaendigen Hinweisen im Inhalt. Dateiauswahl und
Auslesen sind getrennt; bereits bearbeitete Felder werden nur nach
Bestaetigung ersetzt. Originaldatei und manuelle Werte bleiben nach
Lesefehlern erhalten. Fehlerfokus, Erfolgshinweis, synchrone Sperren und
Schutz vor spaeten Antworten verbessern die Rueckmeldung.
21 neue direkte Faelle; alle 47 gezielten und 144 gemeinsamen Chromium-
Faelle bestanden, 14 neue Bildanhaenge kontrolliert. Final alle 176 Pflicht-
suiten / 2.481 Tests im normalen Gesamtlauf bestanden, keine ausgelassen;
darin alle 134 Arbeitsbereich-UI-Faelle. Die vorhandenen Positionsvorschlaege
nach Reihenfolge sind keine neue semantische Zuordnung. Keine geaenderten
Mengen-/Preis-/Steuer-/Serverregeln, Schreibdaten oder neue Ablage.
Echte OCR-/Norm-/Beleg-/zentrale API-/Geraete-/Screenreaderabnahme bleibt
offen. Kein neuer Installer oder Release.

Vorheriger UI-Nachlauf manueller Wareneingang 25.10.2026: [Feste Aktionsleiste und sichtbare Rueckmeldung](DIALOG_FENSTER_UND_ENTWUERFE.md#manueller-wareneingang-nachlauf-vom-25102026).
Die manuelle Erfassung verwendet jetzt das gemeinsame Fenster mit kurzem
Kopf, scrollbarem Inhalt und festem, nativ formulargebundenem Buchungsknopf.
Liefernotizen sind mehrzeilig; Mengenuebernahme bleibt eine explizite
Feldaktion ohne Buchung. Validierung rückt ihre Meldung in den Fokus,
Erfolg und unbekanntes Ergebnis bleiben getrennt. Keine neue Mengen-/
Datums-/Preis-/Steuerregel, keine geaenderten Schreibdaten oder neue Ablage.
15 neue direkte Faelle; alle 45 gezielten und 136 gemeinsamen Chromium-
Faelle bestanden, 14 neue Bildanhaenge kontrolliert. Final alle 176 Pflicht-
suiten / 2.460 Tests im normalen Gesamtlauf bestanden, keine ausgelassen;
darin alle 134 Arbeitsbereich-UI-Faelle. Reale Geraete-/Screenreader- und
zentrale API-Abnahme bleiben offen. Kein neuer Installer oder Release.

Vorheriger UI-Nachlauf vollstaendige Zuordnungsauswahl 23.10.2026: [Lesbare Projekt-/Bestellpositionsauswahl](DIALOG_FENSTER_UND_ENTWUERFE.md#vollstaendige-zuordnungsauswahl-nachlauf-vom-23102026).
Abgeschnittene Auswahltexte werden durch vollstaendige lesende Anzeigen
unter den nativen Feldern ergaenzt. Projekt-Lieferadresse und gewaehlte
Bestellposition mit Menge laut Auswahlstand bleiben nach Fehlern gesperrt
lesbar; Leeren, Wechseln, laufende Uebernahme und Erfolg sind abgesichert.
Deutsche Mengenanzeige ohne Geld-Rundung; keine geaenderte Berechnung,
Zuordnungsentscheidung, Schreibdaten oder neue Ablage.
15 neue direkte Faelle; alle 80 gezielten und 128 gemeinsamen Chromium-
Faelle bestanden, 14 neue Bildanhaenge kontrolliert. Alle 176 Pflicht-
suiten / 2.445 Tests im normalen Gesamtlauf bestanden, keine ausgelassen;
darin alle 134 Arbeitsbereich-UI-Faelle. Reale Geraete-/Screenreader- und
zentrale API-Abnahme bleibt offen. Kein neuer Installer oder Release.

Vorheriger UI-Nachlauf kompakte Prueffensterkoepfe 23.10.2026: [Kurzer Kopf, vollstaendige Pruefhinweise](DIALOG_FENSTER_UND_ENTWUERFE.md#kompakte-prueffensterkoepfe-nachlauf-vom-23102026).
Der zuvor benannte Platzmangel wurde fuer vier Pruefbesitzer gezielt
verbessert: Lieferschein, Bestell-/Lieferanten-AB, Rechnungseingang und
Rechnungsabgleich. Kurze Orientierung im Kopf, unverkuerzte vollstaendige
Beschreibung sichtbar im scrollbaren Inhalt und zugaenglich verknuepft.
Mindestens 100 Pixel Inhaltsbereich bei 320 x 480 und grosser Schrift;
Eingaben, Pruefhaken, Schliessschutz und laufende Aktionen bleiben erhalten.
Elf neue direkte Faelle; alle 186 gezielten und 120 gemeinsamen Chromium-
Faelle bestanden. 18 neue Bildanhaenge und sechs bisherige Fehleransichten
kontrolliert. Alle 176 Pflichtsuiten / 2.430 Tests im normalen Gesamtlauf
bestanden, keine ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle.
Keine neue Speicher-/Schreib-/Preis-/Steuerregel. Kein neuer Installer oder
Release; reale Screenreader-/Geraete-/zentrale API-Abnahme bleibt offen.
Keine Behauptung einer vollstaendigen UI-Abnahme der gesamten App.

Vorheriger UI-Nachlauf Wareneingangspruefung 23.10.2026: [Einzel- und Sammellieferung nach Buchungsfehler](DIALOG_FENSTER_UND_ENTWUERFE.md#wareneingang-nach-buchungsfehler-nachlauf-vom-23102026).
Unbestaetigte Wareneingaenge behalten gesperrte Zuordnung und Pruefhaken.
Alle Schliesswege schuetzen die lokale Pruefentscheidung. Buchungsausgang
und alte Restmengen werden nicht als bestaetigter aktueller Bestand
dargestellt; kein blinder Wiederholungsaufruf. Bestaetigter Erfolg bleibt
auch bei Aktualisierungsfehler Erfolg und schliesst ohne Verwerfenwarnung.
15 neue direkte Faelle; alle 52 Wareneingangs- und 111 gemeinsamen Chromium-
Faelle bestanden, 14 neue finale Ansichten kontrolliert. Alle 176 Pflicht-
suiten / 2.419 Tests im normalen Gesamtlauf bestanden, keine ausgelassen;
darin alle 134 Arbeitsbereich-UI- und 52 Wareneingangsfaelle.
Keine neue Ablage, Mengen-/Zuordnungs-/Preis-/Steuer- oder Serverregel.
Kompaktere Fensterkoepfe bei sehr kleiner Ansicht bleiben ein UX-Nachlauf.
Echte Beleg-/zentrale API-/physische Geraeteabnahme offen; kein Release.

Vorheriger UI-Nachlauf Bestellbelegpruefung 23.10.2026: [Bestellung und Lieferanten-AB nach Uebernahmefehler](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellbelege-nach-uebernahmefehler-nachlauf-vom-23102026).
Lokale Projektauswahl und gesetzter Pruefhaken bleiben nach nicht bestaetigter
Uebernahme gesperrt sichtbar und gegen versehentliches Schliessen geschuetzt.
Kein blinder zweiter Aufruf; bestaetigte Uebernahme erzeugt auch nach einem
Fehler beim Nachladen der Uebersicht keine falsche Verwerfenwarnung.
Zwoelf neue direkte Faelle; alle 49 Bestellbeleg- und 103 gemeinsamen
Chromium-Faelle bestanden, 14 neue finale Ansichten kontrolliert.
Alle 176 Pflichtsuiten / 2.404 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI- und 49 Bestellbelegfaelle.
Keine neue Ablage, Zuordnung, Preis-/Termin-/Steuer- oder Serverregel.
Echte OCR-/zentrale API-/physische Geraeteabnahme bleibt offen. Kein Release.

Vorheriger UI-Nachlauf Eingangspruefangaben 23.10.2026: [Schliessschutz nach Uebernahmefehler](DIALOG_FENSTER_UND_ENTWUERFE.md#pruefangaben-nach-uebernahmefehler-nachlauf-vom-23102026).
Lokale Nachweise und Verteilungsauswahl bleiben nach nicht bestaetigter
Uebernahme vor versehentlichem Schliessen geschuetzt. Der Nachweistext bleibt
schreibgeschuetzt markierbar. Kein blinder Wiederholungsaufruf, keine neue
Zwischenablage oder automatische Persistenz von Pruefbestaetigungen.
14 neue direkte Faelle; alle 52 Eingangspruef- und 95 gemeinsamen Chromium-
Faelle bestanden, 14 neue finale Ansichten kontrolliert. Alle 176 Pflicht-
suiten / 2.392 Tests im normalen Gesamtlauf bestanden, keine ausgelassen;
darin alle 134 Arbeitsbereich-UI- und 52 Eingangsprueffaelle.
Keine neue Belegzuordnung, Preis-/Steuerregel oder Serverregel. Echte OCR-/
Norm-/zentrale API- und physische Geraeteabnahme bleiben offen. Kein Release.

Vorheriger UI-Nachlauf Revisionswiederaufnahme 23.10.2026: [Revisionswiederaufnahme](DIALOG_FENSTER_UND_ENTWUERFE.md#revisionswiederaufnahme-nachlauf-vom-23102026).
Begründung und urspruenglicher Anfrageschluessel bleiben bei einer angebotenen
Sicherung geschuetzt. Eine unbestaetigte Erstellung laesst sich nach bewusster
Wiederherstellung direkt zentral pruefen; ausdrueckliches Wiederholen
verwendet dieselbe Anfrage. Bereits gefundene Revisionen lassen sich ohne
zweiten Erstellaufruf oeffnen. Keine Geistersicherung nach bestaetigtem Abschluss.
24 neue direkte Faelle; alle 33 Revisions- und 87 gemeinsamen Chromium-Faelle
bestanden, 14 neue finale Ansichten kontrolliert. Keine neue Preis-/Server-
oder Rollenregel; echte API-/Mandanten-/Deduplizierungsabnahme bleibt offen.
Alle 176 Pflichtsuiten / 2.378 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI- und 33 Revisionsfaelle.
Kein neuer Installer oder Release.

Vorheriger UI-Nachlauf Angebots-Zwischenentwurf 23.10.2026: [Bewusste Wiederherstellung](DIALOG_FENSTER_UND_ENTWUERFE.md#angebots-zwischenentwurf-nachlauf-vom-23102026).
Vorhandene Sicherungen koennen nicht mehr schon vor der Entscheidung durch
neue Eingaben ersetzt werden. Erst wiederherstellen oder verwerfen; danach
bearbeiten und bewusst speichern. Auswahl-Fusszeile ohne verfruehte Summe/
Speicheraktion und lesbare Knoepfe auch bei grosser Schrift im kleinen Fenster.
Zehn neue direkte Faelle; alle 42 Editor- und 79 gemeinsamen Chromium-Faelle
bestanden, 13 neue finale Ansichten kontrolliert. Konto-/Versionsschutz,
Preisberechnung und zentrale Angebotsuebernahme bleiben unveraendert.
Alle 176 Pflichtsuiten / 2.354 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI- und 42 Editorfaelle.
Keine neue Ablage, physische Mobil-/zentrale API-Abnahme oder Veroeffentlichung.

Vorheriger UI-Nachlauf Auftragsbestaetigung 22.10.2026: [Erstellfenster und Schliessschutz](DIALOG_FENSTER_UND_ENTWUERFE.md#auftragsbestaetigung-erstellen-und-schliessschutz-nachlauf-vom-22102026).
Kundenreferenzen, Termine und Konditionen sind beim Schliessen ueber Kopf,
Fusszeile und Escape einheitlich geschuetzt. Eingaben und Aktionen passen
sich dem Fensterplatz an; laufendes Speichern kann nicht versehentlich
geschlossen werden. Nach bestaetigter Speicherung keine Verwerfenwarnung.
20 neue direkte Faelle; alle 66 Auftragsbestaetigungsfaelle und alle 72
gemeinsamen Chromium-Faelle bestanden, elf neue finale Ansichten kontrolliert.
Abschluss am 23.10.2026: alle 176 Pflichtsuiten / 2.344 Tests im normalen
Gesamtlauf bestanden, keine ausgelassen; darin alle 134 Arbeitsbereich-UI-
und alle 66 Auftragsbestaetigungsfaelle.
Kein neues Autosave-/Wiederherstellungsversprechen, keine zentrale API-
Abnahme oder automatische Belegfreigabe/Rechnung/E-Mail, kein Release.

Vorheriger UI-Nachlauf Geldanzeige 22.10.2026: [Geldanzeige und Monatswerte](DIALOG_FENSTER_UND_ENTWUERFE.md#geldanzeige-und-monatswerte-nachlauf-vom-22102026).
Zwei Nachkommastellen in den ueberarbeiteten lokalen Listen, Vorschauen,
Druckansichten und Geschaeftsfuehrungszahlen. Geld und Stunden runden in
der Monatssteuerung getrennt; ein nachgewiesener Centfehler ist behoben.
Kennzahlenkarten und Schnellaktionen bleiben bei grosser Schrift lesbar.
28 neue direkte Faelle; alle 51 gezielten Domain-/Smoke-Faelle und drei
gezielte UI-Faelle bestanden. Keine Rueckschreibung von Anzeigerundungen
auf gespeicherte Preise, keine neue Beleg-/Steuerregel oder Normfreigabe.
Alle 176 Pflichtsuiten / 2.324 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Alle 66
gemeinsamen Chromium-Faelle bestanden; zehn neue finale Ansichten visuell
geprueft. Kein neuer Installer oder Release.

Vorheriger UI-Nachlauf Eintragseditor 22.10.2026: [Eintragseditor und Centbetraege](DIALOG_FENSTER_UND_ENTWUERFE.md#eintragseditor-und-centbetraege-nachlauf-vom-22102026).
Titel, Beschreibung, Betrag und Positionen bleiben sichtbar beschriftet;
Felder und Speicheraktionen passen sich dem verfuegbaren Platz an.
Datenfehler beim Oeffnen beseitigt: Centbetraege werden nicht mehr auf volle
Euro gerundet. 13 neue direkte Faelle und alle 61 gemeinsamen Chromium-
Faelle bestanden; 16 neue finale Ansichten visuell geprueft. Der echte
lokale Projektfall prueft Validierung, Speichern, Neuladen und Abbrechen.
Die globale, weiterhin gerundete Kurzsummenanzeige bleibt als getrennte
Folgeaufgabe dokumentiert; keine neue Kalkulations-/Steuerregel.
Alle 176 Pflichtsuiten / 2.296 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 131 Arbeitsbereich-UI-Faelle.
Kein neuer Installer oder Release.

Vorheriger UI-Nachlauf Kundendaten 21.10.2026: [Kundendaten und Anschrift](DIALOG_FENSTER_UND_ENTWUERFE.md#kundendaten-und-anschrift-nachlauf-vom-21102026).
Kontakt und Anschrift sind klar getrennt; Feldnamen bleiben sichtbar und
das Raster folgt dem Fensterplatz. Stringwerte mit fuehrenden Nullen,
internationale Texte und bestehende Speicher-/Laendernormalisierung bleiben
erhalten. Zehn neue direkte Faelle und alle 54 gemeinsamen Browserfaelle
bestanden; 14 neue finale Ansichten visuell geprueft. Der zusaetzliche lokale
App-Fall prueft Speichern, Neuladen und Abbrechen ohne Datensatzveraenderung.
Alle 176 Pflichtsuiten / 2.283 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 118 Arbeitsbereich-UI-Faelle.
Kein zentraler Stammdaten-/Schemaausbau oder neuer Installer/Release.

Vorheriger UI-Nachlauf Kalkulationseingaben 21.10.2026: [Kalkulationseingaben und Positionskosten](DIALOG_FENSTER_UND_ENTWUERFE.md#kalkulationseingaben-und-positionskosten-nachlauf-vom-21102026).
Firmenwerte, Positionseingaben und Kosten/Verkaufspreis sind klar getrennt.
Lesbare Labels und Raster folgen dem Platz im Fenster; Warntexte im
Dunkelmodus aufgehellt. Feldvertraege, Formeln, Rundung, Preisquellen und
Speicherschutz unveraendert. Alle 44 direkten Assistentenfaelle und 47
gemeinsamen Chromium-Faelle bestanden; 14 neue finale Ansichten visuell
geprueft. Die isolierten Browserproben verwenden synthetische Service-Daten,
keinen echten Serverzugriff und keine erweiterte CSP.
Alle 176 Pflichtsuiten / 2.273 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 44 Assistentenfaelle.
Kein fachlicher Ausbau oder Markt-/Normnachweis, kein neuer Installer/Release.

Vorheriger UI-Nachlauf Rechnungsangaben 20.10.2026: [Rechnungsangaben und Feldgruppen](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsangaben-und-feldgruppen-nachlauf-vom-20102026).
29 bestehende Felder mit dauerhaft sichtbaren Labels und vier klaren
Gruppen; Umbruch folgt dem verfuegbaren Fensterplatz. Bestehende Feldwerte,
Callbacks, Eingabegrenzen und stabile Entwurfserkennung unveraendert.
Alle 176 Pflichtsuiten / 2.257 Tests im normalen Gesamtlauf bestanden,
einschliesslich 108 Arbeitsbereich-UI-Faellen. 41 gemeinsame Chromium-Faelle
gruen, darunter sechs neue Rechnungsproben und der lokale Angebots-/
Rechnungsexport; 14 neue finale Ansichten visuell geprueft. Veraltete
Export-Testvorbereitung korrigiert, keine Fachregel oder Assertion entfernt.
Keine neue Route, Preis-/Steuerberechnung oder E-Rechnungsfreigabe.
Kein neuer Windows-Installer, Deployment oder Release.

Vorheriger UI-Nachlauf native Belegeingaben 20.10.2026: [Native Belegeingaben](DIALOG_FENSTER_UND_ENTWUERFE.md#native-belegeingaben-nachlauf-vom-20102026).
Eingaben respektieren groessere Schrift, bleiben in schmalen Fenstern und
verwenden ein zum App-Thema passendes natives Farbschema. Sichtbare Labels
fuer Angebotskonditionen und platzabhaengiges Raster. Zwoelf neue direkte
Faelle sowie 34 gemeinsame Chromium-Faelle fuer die letzte Produktquelle
gruen; zehn neue finale Screenshots visuell geprueft. Alle 176 Pflichtsuiten /
2.224 Tests im abschliessenden normalen Gesamtlauf bestanden, keine
ausgelassen, einschliesslich aller 75 Arbeitsbereich-UI-Faelle. Kein fachlicher
Ausbau, keine zentrale API-/
Marktreife-Freigabe, kein neuer Windows-Installer oder Release.

Vorheriger UI-Nachlauf kompakte Popups 20.10.2026: [Kompakte Popups](DIALOG_FENSTER_UND_ENTWUERFE.md#kompakte-popups-nachlauf-vom-20102026).
Datumsauswahl und kleine Eingabeansichten bleiben ueber ihrem Fenster und
bei wenig Platz scrollbar. Ein reproduzierter Escape-Fensterschluss ist
behoben, native Fokus-/Tab-/Aussenklick-Bedienung bleibt erhalten. Alle 63
direkten Arbeitsbereich-UI-Faelle und 29 gemeinsame Chromium-Faelle bestanden;
zehn neue finale Screenshots visuell geprueft. Auch alle 176 Pflichtsuiten /
2.212 Tests im normalen Gesamtlauf bestanden, keine ausgelassen. Keine neue
Route oder fachliche/API-Freigabe. Kein neuer
Windows-Installer oder Release; E-Rechnungs-Fachausbau bleibt offen.

Vorheriger UI-Nachlauf Auswahlfelder 19.10.2026: [Auswahlfelder und Fensterebenen](DIALOG_FENSTER_UND_ENTWUERFE.md#auswahlfelder-und-fensterebenen-nachlauf-vom-19102026).
Lange Auswahltexte duerfen wachsen, Listen bleiben begrenzt scrollbar und
folgen der Ebene ihres eigenen Fensters. Ein reproduzierter Escape-Fehler
mit Fensterschluss wurde durch eng begrenzte Popup-Zustaendigkeit behoben.
Alle 176 Pflichtsuiten / 2.206 Tests und 24 gemeinsame Browserfaelle gruen,
zusaetzlich zehn erfolgreiche Wiederholungen und zehn neue finale visuell
gepruefte Screenshots. Keine neue Route oder fachliche/API-Freigabe.
Kein neuer Windows-Installer oder Release; E-Rechnungs-Fachausbau bleibt offen.

Vorheriger UI-Nachlauf Seitenkoepfe 19.10.2026: [Seitenkoepfe und lange Aktionen](DIALOG_FENSTER_UND_ENTWUERFE.md#seitenkoepfe-und-lange-aktionen-nachlauf-vom-19102026).
Gemeinsame Kopfaktionen wachsen bei langen Beschriftungen, auch Steuerlinks
und verschachtelte Buttons. Sichere Textbreiten und benannte Kopf-/Aktions-
gruppen, ohne zentrale Routengrenzen oder fachliche Aktionen zu erweitern.
Alle 176 Pflichtsuiten / 2.198 Tests und 19 gezielte Browserfaelle gruen;
zehn neue finale Screenshots visuell geprueft. Keine neue Installer-/Windows-
Paketfreigabe oder Veroeffentlichung; E-Rechnungs-Fachausbau bleibt offen.

Vorheriger UI-Nachlauf Listenleiste 19.10.2026: [Gemeinsame Listenleiste](DIALOG_FENSTER_UND_ENTWUERFE.md#gemeinsame-listenleiste-nachlauf-vom-19102026).
Die sechs lokalen Listenmodule trennen Anlage und Filter mit sichtbaren
Feldbeschriftungen. Umbruch folgt dem verfuegbaren Platz statt dem Monitor;
Enter respektiert Voraussetzungen und Texteingabe-Komposition. Alle 176
Pflichtsuiten / 2.192 Tests und 15 gezielte Browserfaelle gruen; neun neue
finale Screenshots visuell kontrolliert. Zentraler API-Umfang unveraendert.
Kein neuer normaler Installer/Windows-Paketlauf oder Release; fachlicher
E-Rechnungs-Ausbau bleibt offen.

Vorheriger UI-Nachlauf Navigation 19.10.2026: [Navigation, Link-Stile und mobile Lesbarkeit](DIALOG_FENSTER_UND_ENTWUERFE.md#navigation-link-stile-und-mobile-lesbarkeit-nachlauf-vom-19102026).
Seitenleiste ohne erzwungene Link-Unterstreichungen, aktuelle Abteilung
klar markiert und als Navigationsbereich benannt. Strg/Cmd+B kollidiert
nicht mehr mit Eingaben/alter Standard-Shortcut-Steuerung. Mobile Navigation
deckend mit Startfokus auf dem aktuellen Bereich, nicht auf Abmelden.
Alle 176 Pflichtsuiten / 2.177 Tests und zehn gezielte Browserfaelle gruen;
finale Sichtpruefung bei vier Breiten in Hell/Dunkel. Kein neuer normaler
Installer/Windows-Paketlauf oder Release; E-Rechnungs-Fachausbau bleibt offen.

Vorheriger weiterer UI-Nachlauf 19.10.2026: [Tastaturfokus und Dialoggrenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#tastaturfokus-und-dialoggrenzen-nachlauf-vom-19102026).
Mausklicks werden nicht mehr pauschal als Tastaturfokus markiert; Radix
uebernimmt seine Dialog-/Menue-Fokusbereiche ohne globale zweite Tab-Falle.
Alt+1/Alt+2 respektieren Modalfenster, Bestätigungen, inaktive Ziele und
bereits behandelte Eingaben. Alle 176 Pflichtsuiten / 2.152 Tests und sechs
gezielte Browserfaelle bestanden. Kein neuer Windows-Paketlauf/Release,
normale Artefakte unveraendert. Fachlicher E-Rechnungs-Ausbau bleibt offen.

Vorherige UI-Fortschreibung 19.10.2026: [Hauptinhalt-Link nur bei Tastaturfokus](DIALOG_FENSTER_UND_ENTWUERFE.md#hauptinhalt-link-nur-bei-tastaturfokus-nachlauf-vom-19102026).
Deutsch, im Maus-/Normalbetrieb unsichtbar, auf Tab/Shift+Tab mit Inset und
Aktionsfarben sichtbar. Enter springt zum Inhalt, ohne die Route zu aendern;
offene Modalfenster behalten ihren Fokus. Direkte Service-/Login-Pruefungen
und drei Browserfaelle bei 1280/320 px bestanden. Keine neue Serverfunktion
oder Veroeffentlichung, kein neuer gepackter Windows-Lauf in diesem Nachlauf.
Alle 176 Pflichtsuiten / 2.139 Tests im normalen Gesamtlauf bestanden, keine
ausgelassen. Normale Installer-/Releaseartefakte unveraendert.

Vorherige Fortschreibung 19.10.2026: [Zentrale E-Rechnungs-Vorpruefung](DIALOG_FENSTER_UND_ENTWUERFE.md#zentrale-e-rechnungs-vorpruefung-nachlauf-vom-19102026).
Unter Rechnungen -> Mehr steht eine explizite Datenpruefung des gespeicherten
Belegs zur Verfuegung. Keine Stammdaten-Fallbacks, keine Neuberechnung von
Altbelegen und keine erfundene Validierung. Luecken fuer Leistungsdatum,
Empfaenger-/Kontakt-/Zahlungsdaten werden sichtbar. Noch kein XML-Export.
175 Pflichtsuiten / 2.131 Tests vollstaendig bestanden; 101 Invoice-Service-
Faelle und reale mandanten-/rollengetrennte GET-Pruefung gruen. Keine neue
Migration; Belege und Versand bleiben unveraendert. Naechster Schritt ist
die ausdrueckliche, nachvollziehbare Erfassung der fehlenden Exportangaben,
danach XML-Erzeugung und belegspezifische externe Validierung.
Finale gesamte Web-/frisch gebaute isolierte Windows-Probe einschliesslich
neuem Fenster bei fuenf Breiten und sichtbarem Schliessen-Fuss nach Scrollen
bestanden. Header am Browser und am Desktop-Proxy exakt getrennt geprueft,
keine Cache-Sperre abgeschwaecht. Normale Release-Dateien SHA256-identisch,
eigene Testressourcen bereinigt; Labor mit Backup-Volumes gestoppt.

Vorherige Fortschreibung 19.10.2026: [Versionierte Rechnungsrundung](DIALOG_FENSTER_UND_ENTWUERFE.md#versionierte-rechnungsrundung-nachlauf-vom-19102026).
Neue direkte zentrale EUR-Rechnungen rechnen Positionsnetto auf Cent,
Steuer je Steuersatzgruppe und Brutto aus diesen gerundeten Summen.
Ein gemeinsamer dezimaler Rechenkern fuer Vorschau und Server; eingefrorene
Positions-IDs, Betraege und Rechenversion fuer API, PDF und Versandauftrag.
Historische Rechnungen, angenommene ABs und Arbeitszettel-Abrechnungen
werden nicht umgerechnet. 175 Pflichtsuiten / 2.118 Tests, 95 Invoice-Service-
Faelle, echte Migration/Parallelitaet/Antwortverlust und zwei unabhaengige
SQL-Ruecksicherungen bestanden. Die zentrale E-Rechnungs-Bruecke und eine
abgestimmte neue Politik fuer neue AB-/Arbeitszettel-Ketten bleiben offen,
ebenso die schon dokumentierte veraltete optionale Beschaffungsprobe.
Keine pauschale Norm-/Steuer-/Marktfreigabe oder Produktivmigration.
Finale gesamte Web-Probe und danach frisch gebauter isolierter Windows-
Prueflauf inklusive Sitzungsneustart, Antwortverlust/Wiederfinden und nativer
PDF-Dateiablage bestanden. Normale Releaseartefakte SHA256-identisch,
eigene Testressourcen bereinigt und Labor mit Backup-Volumes gestoppt.

Vorherige Fortschreibung 18.10.2026: [Rechnungsanlage sicher wiederaufnehmen](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsanlage-wiederaufnehmen-nachlauf-vom-18102026).
Nach unklarer Anlage bietet das Fenster einen ausdruecklichen GET-only-
Abgleich mit der erhaltenen Sitzungskennung. Kein zweiter POST, auch nach
404 nicht; eine noch laufende Anlage wird nicht als gescheitert geraten.
Gefundene Belege zeigen gespeicherte Positionen, Anschrift, Betraege und
Status, nicht neue Stammdaten oder lokale Vergleichseingaben. PDF nur fuer
dieselbe gespeicherte ID; kein Versand/erneuter Steuerfreigabeakt.
69 direkte Frontend-Faelle, 89 Invoice-Service-Faelle und echter Server-
GET waehrend offener POST-Transaktion bestanden. Keine neue Migration.
Rundung und die veraltete zusaetzliche Beschaffungsprobe bleiben offen.
Alle 175 Pflichtsuiten / 2.101 Tests bestanden, nichts ausgelassen;
abschliessend alle 69 direkt betroffenen Faelle nach den letzten Hinweisen
nochmals gruen. Inventar 134/92, Closure 398 und 175/80 unveraendert.
Finale gesamte Web-/frisch gebaute isolierte Windows-Probe inklusive
Antwortverlust/Wiederfinden, nativer PDF-Dateiablage und Neustart/Sitzung
gruen. Normale Releaseartefakte SHA256-identisch; eigene Testressourcen
bereinigt, Supabase mit Backup-Volumes gestoppt. Nichts veroeffentlicht.

Vorherige Fortschreibung 18.10.2026: [Serverseitige Rechnungsanlage-Idempotenz](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsanlage-idempotenz-nachlauf-vom-18102026).
Der generische Anlage-Endpunkt verlangt eine konto-/mandantengebundene
Vorgangskennung und gibt bei identischer Wiederholung dieselbe Rechnung
zurueck. Acht parallele POSTs, absichtlich verlorene Commit-Antwort und
echter Service-Neustart im eigenen Labor bestanden. Historische Belege
bleiben unveraendert; Kennungen und Schutzregeln ueberstehen zwei echte
SQL-Wiederherstellungen. Kein Deployment. UI-Wiederaufnahme bleibt noch
konservativ gesperrt; Rundungspolitik, koordinierter Versionsrollout und
echte Firmen-/Druckerabnahme sind weiter Pflichtpunkte.
Alle 175 Pflichtsuiten / 2.069 Tests (304,545 s), 88 Invoice-Service-Faelle
und finale Web-/frisch gebaute isolierte Windows-Gesamtprobe samt Neustart
bestanden. Normale Releaseartefakte SHA256-identisch, eigene Labordienste
mit Backup-Volumes gestoppt. Keine Produktivmigration/Veroeffentlichung.
Die zusaetzliche alte isolierte Beschaffungsprobe hat eine seit September
veraltete fest kodierte Migrations-Erwartung und erreicht ihre Fachtests
nicht. Gezielte Aktualisierung vor pauschaler Backend-Gesamtfreigabe offen;
kein verdecktes Ueberspringen und keine Freigabe trotz dieses Befunds.

Vorherige Fortschreibung 18.10.2026: [Rechnungsanlage](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsanlage-nachlauf-vom-18102026).
Drei verstaendliche Schritte, fester Summen-/Aktionsfuss und containerabhaengige
Eingaben. Zentrales Speichern klar benannt, ausdrueckliche Pruefung vor Anlage;
Kunde, echte Servernummer und bestätigter Betrag bleiben zentral massgeblich.
Offene Formulare ueberstehen neue Parent-Objekte; konto-/projektgebundene
Zwischenentwuerfe, Busy-/Schliessschutz und Rechteverlust abgesichert.
Keine automatischen POST-Wiederholungen; ungeklärte Anlage sperrt in derselben
Sitzung, PDF-Fehler nach Bestaetigung erzeugen keine zweite Rechnung.
Dezimalvorschau folgt der bestehenden Raw-Serverrechnung statt vorzeitig
gerundeten Positionen. 82 direkte Faelle und final alle 175 Suiten /
2.066 Tests gruen; finale Probe im frisch gebauten isolierten Windows-Paket
und ganze Browserprobe mit einem bewussten Laborentwurf pro Lauf und
200 synthetischen Decimal-Paritaetsfaellen bestanden. Windows-Neustart/
Sitzung ebenfalls gruen; normale Releaseartefakte unveraendert.
175 Beta-Suiten / 134 Quellen / 92 Evidenz-Suiten / Closure 398; keine
weitere Kompatibilitaetsausnahme. Keine Veroeffentlichung. Vor Marktfreigabe
Rundungspolitik/Belegabstimmung, serverseitige Anlage-Idempotenz und echte
Firmen-/Druckerabnahme abschliessen; die UI-Sicherungen sind kein Ersatz.

Vorherige Fortschreibung 18.10.2026: [Angebotsentwurf bearbeiten](DIALOG_FENSTER_UND_ENTWUERFE.md#angebotsentwurf-bearbeiten-nachlauf-vom-18102026).
Vier klare Bereiche, ein Positionsmenue, optionale Anpassungen aufklappbar
und Nettovorschau im festen Aktionsfuss. Originale Kalkulation, IDs,
Versionierung und Entwurfswiederherstellung unveraendert. Zentralpruefung
und Speichern gegenseitig gesperrt; anderer/gebundener Zentralstand blockiert
Speichern, ohne Eingaben zu ersetzen. Reale Probe fand und korrigierte
Menues hinter dem Dialog sowie falsche Schliesswarnungen nach Zahlungsdaten-
Laden. 79 direkte Faelle in vier bestehenden Suiten und final alle 172 Suiten /
2.009 Tests im normalen Gesamtlauf gruen. Reale Browserprobe ueber elf Bereiche
gruen, ebenso die finale Probe im frisch gebauten separaten Windows-Paket
einschliesslich Neustart/Sitzung. Inventar/Quarantaene
unveraendert; zwei vorhandene gemeinsame Ebenenquellen explizit im Basis-
Changeset dokumentiert. Eigene Laborressourcen bereinigt, Supabase mit
Backups gestoppt; normale Releaseartefakte SHA256-identisch. Keine
Veroeffentlichung. Danach Rechnungsanlage.

Vorherige Fortschreibung 18.10.2026: [Auftragsbestaetigungs-Detailfenster](DIALOG_FENSTER_UND_ENTWUERFE.md#auftragsbestaetigungs-detailfenster-nachlauf-vom-18102026).
Gemeinsames bewegliches Fenster mit vier klaren Beleg-/Positions-/Druck-/
Pruefbereichen und dauerhaftem Aktionsfuss. Flexible volle Positionen statt
breiter Tabelle; Summen/Dezimalpraezision und gespeicherte Kundenreferenzen
unveraendert. Echte Eingaben sind geschuetzt, reines Lesen/Drucken nicht dirty;
erfolgreiche Freigabe/Invoice-Antwort verursacht keine falsche Schliesswarnung.
Vorlagenfelder reagieren auf Containerbreite; vorhandener Parser sperrt
ungueltige Rechnungsanpassungen schon vor dem Serveraufruf. 50 direkte Faelle
und alle 172 Suiten / 1.985 Tests gruen. Reale vollstaendige Browserprobe
mit Resize/Drag, voller Position, Vorlagenabruf, Druck-PDF und Dirty-Schutz
gruen. Auch die finale separate Windows-Probe ist vollstaendig gruen,
einschliesslich AB-/Vorlagenfenster, nativer PDFs und Neustart/Sitzung.
Normale Releaseartefakte unveraendert; eigenes Labor mit Backups gestoppt.
Inventar/Quarantaene unveraendert; keine neue Steuerregel oder Veroeffentlichung.

Vorherige Fortschreibung 18.10.2026: [Firmenkatalog und Bearbeitungsfenster](DIALOG_FENSTER_UND_ENTWUERFE.md#firmenkatalog-und-bearbeitungsfenster-nachlauf-vom-18102026).
Kompakte Karten, klare Filter/Treffer/Reset, aufklappbare volle Belegtexte,
zwei Kartenaktionen. Preise/Selbstkosten und Rollen getrennt; bestehende
Vier-Nachkommastellen-Einheitenpreise und Versionierung unveraendert.
Gemeinsames Editorfenster mit Containerlayout, Dirty-/Busy-Schutz und
Erhalt eingegebener Werte bei Konflikt/Ladefehler. Keine stillschweigende
Ersetzung durch Hintergrundkarten oder neuere Versionen. 45 direkte Faelle
und volle reale Browserprobe gruen; kompletter sequenzieller Beta-Lauf mit
172 Suiten / 1.968 Tests gruen. Auch das frisch gebaute separate Windows-
Paket besteht die komplette Probe samt Editor, PDFs und Neustart/Sitzung.
Zusaetzlicher normaler Gesamtlauf ohne gleichzeitigen Paketbau ebenfalls
vollstaendig gruen: 172 Suiten / 1.968 Tests. Normale Releaseartefakte
unveraendert; eigenes Testlabor bereinigt und mit Backup-Volumes gestoppt.
Inventar/Quarantaene unveraendert, keine neue Fachrechnung oder
Veroeffentlichung. Danach die Beleg-Detailfenster weiter gliedern.

Vorherige Fortschreibung 18.10.2026: [Arbeitszettel und Auftragsbestaetigungen](DIALOG_FENSTER_UND_ENTWUERFE.md#arbeitszettel-und-auftragsbestaetigungen-nachlauf-vom-18102026).
Einheitliche kompakte Listen mit Suche/Status/Trefferstand/Reset und
beleggerechten Hauptaktionen. Arbeitszettel bleiben preisfrei; interne
Preise erst im berechtigten Pruefablauf. Offene Formulare werden nicht
durch Hintergrundkarten ersetzt; AB-Fussschliessen nutzt den gemeinsamen
Dirty-/Busy-Schutz, reine Druckoptionen sind keine ungesicherten Fachdaten.
172 Suiten / 1.950 Tests und 59 direkte Faelle gruen. Reales Browserlabor
mit 1440/900/540/390/320 px, Tastatur/Fokus, echten PDF-Downloads und
JS-Schliessrueckfragen gruen, keine Fachmutation durch die Inspektion.
Inventar und Quarantaene unveraendert. Auch das frisch gebaute separate
Windows-Paket besteht die vollstaendige Probe einschliesslich nativer
PDF-Downloads, Schliessrueckfragen und Neustart/Sitzung. Normale Installer-
und Releaseartefakte unveraendert; keine neue Rechenregel oder
Veroeffentlichung. Danach Firmenkatalog und
weitere Gliederung der Beleg-Detailfenster getrennt bearbeiten.

Vorherige Fortschreibung 17.10.2026: [Rechnungsliste und gemeinsame Belegaktionen](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsliste-und-gemeinsame-belegaktionen-nachlauf-vom-17102026).
Vorhandene shadcn-/Radix-/Tailwind-Grundlage gezielt vereinheitlicht, kein
Framework-Neustart. Kompakte Rechnungskarten, Suche/Status/Trefferstand/Reset,
zwei direkte Aktionen und gruppierte Beleg-/Druckoptionen. Rollen-/Belegwechsel
koennen keine spaeten PDF-Antworten oder haengende Busy-Zustaende uebernehmen;
ein offener Rechnungsentwurf ueberlebt fehlgeschlagenes Hintergrundladen.
172 Suiten / 1.908 Tests vollstaendig gruen, zusaetzlich 47 direkte Seiten-/
PDF-Faelle und finales echtes Browserlabor mit 1440/900/540/390/320 px,
Menue-/Referenz-Tastatur, Zahlung/E-Mail nur vorbereitet, Querformat- und
Briefpapier-PDF wirklich heruntergeladen. Keine Beleg-/Zahlungs-/Versandmutation
durch die Inspektion, gleiche elf Arbeitsbereiche weiterhin gruen.
Inventar/Quarantaene unveraendert. Auch das frisch gebaute separate Windows-
Paket besteht die komplette Probe inklusive nativ gespeichertem PDF und
Neustart/Sitzung. Kein normaler Installer ersetzt und keine Veroeffentlichung.
Naechster UI-Bereich nach Abnahme: Arbeitszettel und Auftragsbestaetigungen.

Vorherige Fortschreibung 17.10.2026: [Projekt-Detailfenster und Kostenansicht](DIALOG_FENSTER_UND_ENTWUERFE.md#projekt-detailfenster-und-kostenansicht-nachlauf-vom-17102026).
Kompakter Projektueberblick, beschriftete umbrechende Reiter, stabiler
Projektbezug und gemeinsames bewegliches Nachkalkulationsfenster.
Such-/Statusfilter mit Trefferstand/Reset, keine falsche Dirty-Warnung fuer
lesende Kostenfilter; echte Formulardaten bleiben geschuetzt. Keine
stillschweigende Ersetzung eines bereits offenen Projektformulars.
172 Suiten / 1.887 Tests bestanden, reales Browserlabor mit 540/900-px-
Fenstergroessen am festen Monitor und 390/320-px-Ansichten gruen.
Inventar/Quarantaene unveraendert, keine neue Fachrechnung oder Veroeffentlichung.
Auch frisch mit dem finalen Stand gebautes separates Windows-Paket besteht
die komplette reale Projekt-/Kosten-/Arbeitszeiten-/Elf-Routen-Probe und
Neustart/Sitzung. Eigene validierte Editoren werden nicht doppelt generisch
erfasst; echte Dirty-Daten bleiben geschuetzt. Normale Releaseartefakte
unveraendert, eigenes Labor bereinigt/gestoppt. Naechster UI-Schritt:
zentrale Rechnungsliste und Belegaktionen.

Vorherige Fortschreibung 17.10.2026: [Projektuebersicht und klare Aktionen](DIALOG_FENSTER_UND_ENTWUERFE.md#projektuebersicht-und-klare-aktionen-nachlauf-vom-17102026).
Ruhige Projektkarten mit drei direkten Aktionen, gruppiertem Mehr-Menue,
einmaligem Budget, aufklappbaren Texten und beschrifteter Suche/Statusauswahl.
Rollen, bestaetigte Archivierung und Fach-Handler bleiben unveraendert.
172 Suiten / 1.866 Tests bestanden; reale Browserprobe mit langen Inhalten,
Favorit, Suche/Archiv/Reset und Tastatur/Fokus bei 1440/900/540/390/320 px
gruen, anschliessend alle elf Arbeitsbereichsrouten und Entwurferhalt gruen.
133 Produktquellen / 89 Evidenz-Suiten, Closure 397, keine neue
Quarantaene-Kante, Rechenregel oder Veroeffentlichung.
Dieselbe reale Projekt-/Elf-Routen-Probe auch im frisch gebauten separaten
Windows-Paket inklusive Neustart/Sitzung gruen; normale Releaseartefakte
unveraendert. Sichtkontrolle ergaenzt um den messbaren Menue-Endzustand
statt eines Bildes mitten in der Einblendung.

Vorherige Fortschreibung 17.10.2026: [Angebotsuebersicht und Zeilenaktionen](DIALOG_FENSTER_UND_ENTWUERFE.md#angebotsuebersicht-und-zeilenaktionen-nachlauf-vom-17102026).
Geordnete Angebotskarte, bis zu drei direkte Aktionen, gruppiertes Mehr-Menue
und native Kontaktdetails. Schreibgeschuetzte Profile erhalten keine aktiven
Schreib-/Weiterverarbeitungseinstiege; bestehende Serverrechte und Handler
unveraendert. 171 Suiten / 1.834 Tests und echte Browserprobe bei
1440/900/540/390/320 px inklusive Fokus/Tastatur, Suche/Auswahl, Vorbereitung
ohne Angebots-/Versand-/Projektmutation bestanden. Inventar 132 Quellen /
88 Evidenz-Suiten, Closure 396; gleiche echte UI-Probe im frisch gebauten
separaten Windows-Paket inklusive Wiederherstellung/Neustart/Sitzung gruen.
Keine erweiterte Kompatibilitaetsfreigabe,
Rechenregel oder Veroeffentlichung.

Vorherige Fortschreibung 17.10.2026: [Aufgeraeumte Kalkulation und UI-UX-Vorbild](DIALOG_FENSTER_UND_ENTWUERFE.md#aufgeraeumte-kalkulation-und-ui-ux-vorbild-nachlauf-vom-17102026).
Drei klare Arbeitsabschnitte, kompakte Referenzkarten und aufklappbare
Original-/Preisdetails. Kritische Mengen-/Alters-/Technik-/Ausreisserhinweise
bleiben direkt sichtbar. Oeffentliche Carbon-/W3C-Prinzipien gezielt mit
unserem Workflow abgeglichen; REA-Methode gelesen, nicht installiert oder
ausgefuehrt. 170 Suiten / 1.806 Tests und echte Browserprobe bei 1440/390/320 px
inklusive Enter/Leertaste, unveraenderten Angeboten beim Lesen und bewusstem
Entwurf bestanden. Auch frisch gebautes separates Windows-Paket mit
Tastaturprobe, Wiederherstellung und Neustart/Sitzung gruen; normale
Releaseartefakte unveraendert. Keine neue Rechenregel, externen Datenquellen oder
Veroeffentlichung; weitere Listenbereiche getrennt geplant.

Vorherige Fortschreibung 17.10.2026: [REA und Wettbewerbsvergleich](OFFER_LV_CALCULATION_ROADMAP.md#rea-und-wettbewerbsvergleich-nachlauf-vom-17102026).
Oeffentliche Primaerquellen mit dem vorhandenen Code abgeglichen. Im zentralen
Kalkulationsassistenten Original-/Zielposition, Datumsbedeutung, Mengenhinweise,
vorhandenen Median und Ausreisser sichtbar gemacht; bewusst nur Preisreferenz
uebernehmen. 170 Suiten / 1.799 Tests bestanden; echte lokale Browserprobe mit
drei Angebotsquellen, Mandantenschutz, Originalvergleich, Median/Ausreisser,
unveraenderten gespeicherten Angeboten beim Lesen und 1440/390/320 px bestanden.
Auch frisch gebautes separates Windows-Paket inklusive Neustart und
Sitzungswiederherstellung bestanden; Plattform-Scrollleistenabstand im Test
gesondert gemessen, keine Abschaltung des Anwendungsschliessschutzes.
Keine REA-Installation, fremde Codekopie, neuen externen Datenuebertragungen
oder behauptete automatische Marktpreis-/Ist-Kosten-Lernfunktion. Folgepakete
fuer zentrale Lernrezepte, Lieferanten-Preisspiegel und Kostenrueckkopplung
getrennt dokumentiert. Keine Veroeffentlichung.

Vorherige Fortschreibung 17.10.2026: [Bestellbelege und Lieferanten-AB](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellbelege-und-lieferanten-ab-nachlauf-vom-17102026).
Gemeinsames Fenster, lesbare Original-/Vergleichskarten und eindeutige
Positionsnummern statt Arrayindex. Projektwahl/Bestaetigung mit Schliessschutz,
laufende Uebernahme gesperrt, Abweichungen ohne automatische Kommerzaenderung.
170 Suiten / 1.789 Tests gruen; echte PDF-Proben in Browser und frisch gebautem
separatem Windows-Paket mit Originalpreisen, Firma/Projekt, AB-Abweichungen
und unklarem Kalenderwochentermin bestanden. Windows-Neustart/Sitzungsrestore
gruen, normale Artefakte unveraendert. Keine neuen Serverrechte, automatische
Warenempfangsbuchung oder Veroeffentlichung.

Vorherige Fortschreibung 17.10.2026: [Rechnungsabgleich nach Uebernahme](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsabgleich-nach-uebernahme-nachlauf-vom-17102026).
Gemeinsamer Fensterrahmen, lesbare Mengen-/Preiskarten und sichtbare bestehende
Serversummenpruefung. Kein falsches Gesamtentwarnen bei passenden Mengen/Preisen,
aber widerspruechlichen Summen. Reiner Lesezugriff, keine neue Rechenregel,
Freigabe/Zahlung oder Migration. 170 Suiten / 1.763 Tests bestanden;
echte Scan-/XML-Proben in Browser und frisch gebautem separatem Windows-Paket
inklusive Daten-/Mutationsnachweis bestanden. Windows-Neustart/Sitzungsrestore
gruen, regulaere Artefakte unveraendert. Keine Veroeffentlichung/Firmenfreigabe.

Vorherige Fortschreibung 17.10.2026: [Eingangsrechnungsfenster](DIALOG_FENSTER_UND_ENTWUERFE.md#eingangsrechnungsfenster-nachlauf-vom-17102026).
Gemeinsamer Fensterrahmen, klare Pruefabschnitte und kompakte Uebersicht mit
Rechnungsnummer/Lieferant; Schliessschutz und sichere Behandlung unbestaetigter
Uebernahmen. Nebenkosten nur bewusst zuordnen, alle ausgewaehlten Revisionen
beruecksichtigen. Uebernahme ist keine Freigabe/Zahlung. Abschliessend erneut
170 Suiten / 1.742 Tests bestanden; echte Browser- und frisch gebaute separate
Windows-OCR-/XML-Proben gruen, inklusive Fensterpruefung/Neustart. Normale
Releaseartefakte unveraendert, keine Veroeffentlichung oder Firmenfreigabe.

Vorherige Fortschreibung 17.10.2026: [Wareneingangsfenster und Restmengen](DIALOG_FENSTER_UND_ENTWUERFE.md#wareneingangsfenster-und-restmengen-nachlauf-vom-17102026).
Lieferscheinpruefung mit gemeinsamem Fensterrahmen, festem Kopf/Fuss und lokal
scrollbarer Positionstabelle. Restmengen folgen der Lieferpositionsnummer statt
der Arrayreihenfolge; Sammelbelege zeigen Rest erst nach Zuordnung. Schliessschutz
fuer Eingaben und laufende Buchung, keine gespeicherte Empfangsfreigabe.
170 Beta-Suiten / 1.712 Tests bestanden; keine neue automatische Buchung.
Echte Einzel-/Sammelscan- und Buchungsprobe in Browser und frisch gebautem
separatem Windows-Paket bestanden, inklusive Neustart und Rollback. Normale
Releaseartefakte unveraendert; keine allgemeine OCR-/Firmenabnahme.

Vorherige Fortschreibung 17.10.2026: [Lieferscheintyp und passende Belegaktionen](DIALOG_FENSTER_UND_ENTWUERFE.md#lieferscheintyp-und-passende-belegaktionen-nachlauf-vom-17102026).
Offene und uebernommene Lieferscheine erscheinen gemeinsam im richtigen Filter,
nicht versehentlich als Sonstiges. Verarbeitung, Ablehnung und gespeicherte
Verknuepfungen bieten keine erneute Uebernahme an. Offene XML-Rechnungen bleiben
auch schreibgeschuetzt pruefbar. 170 Beta-Suiten / 1.688 Tests bestanden.
Keine Umschreibung bestehender Originale und keine neue Buchungsautomatik.
Reale Browser- und frisch gebaute separate Windows-Probe einschliesslich
Neustart und schmalem Filter bestanden. Regulaerer Installer unveraendert.

Vorherige Fortschreibung 17.10.2026: [Beleg und Projektbezug](DIALOG_FENSTER_UND_ENTWUERFE.md#beleg-und-projektbezug-nachlauf-vom-17102026).
Bereits uebernommene Eingangsbelege zeigen ihre tatsaechlichen Bestellungen
und Bauvorhaben, auch bei Sammelrechnungen/-lieferungen. Firmenbestellungen
ohne Projekt bleiben unterscheidbar. Kostenansicht nur fuer Berechtigte,
keine automatische Buchung oder nachtraegliche Ersatzzuordnung. Die bestehende
Einkaufs-Nachkalkulation ist weiterhin keine vollstaendige Projekt-Gewinnrechnung.
170 Beta-Suiten / 1.672 Tests sowie reale Browser-/frisch gebaute separate
Windows-Probe bestanden; im synthetischen Sammelbeleg korrekt 220 EUR
Projektanteil einschliesslich 20 EUR Ruestkosten. Keine Veroeffentlichung.

Vorherige Fortschreibung 16.10.2026: [Serverweite Belegsuche und Nachladen](DIALOG_FENSTER_UND_ENTWUERFE.md#serverweite-belegsuche-und-nachladen-nachlauf-vom-16102026).
Der zentrale Dokumenteneingang durchsucht jetzt alle eigenen Eingangs-Metadaten,
nicht nur die letzten 200. Je 50 Treffer ausdruecklich nachladen, aktuelle
Trefferzahl und stabile Fortsetzung nach Eingangszeit/ID. Kein Dateiinhalt-
Volltext und kein vollstaendiges Projekt-/Mailarchiv. 168 Beta-Suiten /
1.640 Tests, vier neue Backend-Domaenentests sowie reale Browser-/frisch gebaute
separate Windows-Probe bestanden, einschliesslich 226 Treffern und Neustart.
Bestehende Firmen-/Rollen-/Norm-/Buchungsgrenzen bleiben erhalten.

Vorherige Fortschreibung 16.10.2026: [Belegeingang mit Suche und klaren Aktionen](DIALOG_FENSTER_UND_ENTWUERFE.md#belegeingang-mit-suche-und-klaren-aktionen-nachlauf-vom-16102026).
Gemeinsame Ansicht in Einkauf/Dokumente: Dateiname/Absender/Betreff suchen,
Status und Dokumentart kombinieren, Filter beim Aktualisieren erhalten.
Haeufige Pruefung direkt, weitere Aktionen/Originalmails aufklappbar; keine
neue automatische Uebernahme. Suche gilt fuer maximal 200 geladene Dokumente,
nicht fuer das ganze Archiv. 166 Beta-Suiten / 1.617 Tests sowie echte Browser-
und frisch gebaute separate Windows-Probe bestanden, auch bei 390 Pixeln.
Vollstaendiges Dateiarchiv, Paging und fachliche OCR-/Firmenabnahme weiter offen.

Vorherige Fortschreibung 16.10.2026: [Zentrale Kunden und Dokumente](DIALOG_FENSTER_UND_ENTWUERFE.md#zentrale-kunden-und-dokumente-nachlauf-vom-16102026).
API-Modus zeigt auf /customers echte aktive Firmenkunden mit Suche, getrennten
Adressen und Admin-Verwaltung. /documents nutzt denselben kontrollierten
Belegeingang wie Einkauf, ohne doppelte Bestell-/Lieferkarten. Lokale Altdaten
bleiben unangetastet; keine automatische Migration oder lokale Ersatzdaten.
165 Beta-Suiten / 1.587 Tests und reale Browser-/separate Windows-Probe bestanden. Keine pauschale
Marktfreigabe oder Veroeffentlichung; vollstaendiges Dateiarchiv bleibt offen.

Vorherige Fortschreibung 16.10.2026: [Zentrale Lieferscheinanlage und kompakter Einkauf](DIALOG_FENSTER_UND_ENTWUERFE.md#zentrale-lieferscheinanlage-und-kompakter-einkauf-nachlauf-vom-16102026).
Zentrale Projekte/Kunden statt lokaler Listen in der Lieferscheinanlage;
bedarfsgeladen, ausblendbar mit Eingabeerhalt und expliziten Fehler-/Verwerfguards.
Bestellverwaltung gebuendelt, Projektanlage ohne vorgeschaltete Uebersichts-KPIs.
Innerer Formularueberlauf und Feldgrenzen bei 1440/390 Pixeln im echten Browser
und frisch gebauten separaten Windows-Testpaket geprueft; keine alte PRJ-001-Anfrage.
Alle 164 Beta-Suiten / 1.566 Tests und Gates
bestanden. Lokale Kunden-/Dokumentenseiten sind weiterhin nicht migriert;
keine pauschale Marktfreigabe oder Veroeffentlichung.

Vorherige Fortschreibung 16.10.2026: [Einheitliche Arbeitsbereiche](DIALOG_FENSTER_UND_ENTWUERFE.md#einheitliche-arbeitsbereiche-nachlauf-vom-16102026).
Gemeinsame Navigation/Bereichssuche, ein Erstellen-Einstieg, ruhigere Angebots-
uebersicht ohne unbelegte Vorperioden-Trends, Mehr-Menue und eingeklappte
Rechnungs-Druckoptionen. Kontowechsel veroeffentlicht den API-Token vor dem
ersten Laden der Fachseiten. Elf Hauptansichten im echten Browser und einem
frisch gebauten separaten Windows-Testpaket, auch bei 390 Pixeln, geprueft;
alle 164 Beta-Suiten / 1.560 Tests sowie Typecheck und Gates
bestehen. Lokale Kunden-/Dokumentenansichten sind ausdruecklich gekennzeichnet,
noch nicht zentral migriert. Keine pauschale Markt-/Installerfreigabe.

Vorherige Fortschreibung 16.10.2026: [Inhalt nach Fensterbreite](DIALOG_FENSTER_UND_ENTWUERFE.md#inhalt-nach-fensterbreite-nachlauf-vom-16102026).
Gemeinsame Groessencontainer und umgestellte Fachformulare richten Spalten,
Spannen und Fussaktionen nach dem Dialog statt nach der Bildschirmbreite aus.
Reale Browser-/Windows-Proben halten die App bei 1440 Pixeln und skalieren
Arbeitszettel auf 520/820 x 650, Projekt auf 540/900 Pixel: Umbruch, erreichbare
Aktionen, kein Ueberlauf und erhaltene Eingaben bestanden. Alle 163 Beta-Suiten /
1.550 Tests, Typecheck und Gates bestehen. Keine neue Paketabhaengigkeit oder
normale Installer-/Produktionsfreigabe; vollstaendige Legacy-/Touch-/Zoom-Abnahme
bleibt offen.

Vorherige Fortschreibung 16.10.2026: [konventioneller Fensterkopf](DIALOG_FENSTER_UND_ENTWUERFE.md#konventioneller-fensterkopf-nachlauf-vom-16102026).
Gemeinsamer Titel links, feste Minimieren-/Maximieren-/Schliessen-Steuerung
rechts, 44-Pixel-Klickflaechen, getrennte Fachaktionen und sichere Wiederherstellung
minimierter Formulare. Der eigene Projekt-Vergroessern-Knopf neben dem Namen
ist ersetzt. 38 gezielte Fenster-/Projekt-Tests, alle 163 Beta-Suiten / 1.548 Tests,
echte Browser- und separate Windows-Electron-Pruefung bestanden. Keine neue
Marktfreigabe; normaler Installer und normale Release-Artefakte unveraendert.

Vorherige Fortschreibung 16.10.2026: [Praxispruefung und Projekt-Finanzschutz](PROJECT_DETAILS_CONTRACT.md#praxispruefung-und-projekt-finanzschutz-vom-16102026).
Mitarbeiter-Einstieg mit echter lokaler Supabase-Anmeldung, Produktions-Gateway
und Wegwerfdatenbanken besteht im Browser und separat gebauten Windows-
Electron-Programm. Geprueft sind eigene Aufgaben/Zeiten, USER A/B, Leitung,
fremde Firma, Schliessen/Entwurf/Kontowechsel, 320/390/1440-Pixel-Viewports und
Neustart mit persistierter zentraler Sitzung. Echte Telefone bleiben offen.

Dabei zwei Fehler behoben: Die allgemeine Projektliste/-detail lieferten USER
noch Budgets und finanzielle Belegrelationen. Jetzt ausdrueckliche nicht
finanzielle Feldliste auf dem Server; Budgets, Rechnungserzeugung und finanzielle
Projektkarten sind fuer Mitarbeiter ausgeblendet, keine erfundenen Nullwerte.
Automatische Fenster bleiben nach Handy->Desktop nicht mehr schmal; Reiter
passen sich ihrer eigenen Fensterbreite an. Manuelle Groessen bleiben erhalten,
soweit sie passen. Bestehende Finanzrechte von ADMIN/MANAGER bleiben bestehen.

Antwortverlust nach echtem Commit wurde gezielt erzeugt: genau ein Eintrag,
Nachladen statt Doppelbuchung. Eigener Storno behaelt den Nachweis. Weitere
45 Minuten mit 35,50 EUR/h ergeben ausschliesslich nach Leitungsfreigabe
26,63 EUR interne Ist-Kosten. USER kann diese Freigabe nicht stornieren und
sieht weder Betrag noch Satz. Kein Anschluss an Lohnabrechnung oder BWA daraus.

Nachgewiesen: 163 Beta-Suiten / 1.543 Tests ohne Auslassung, 117 Projektservice-
Tests, 33 gezielte Fenster-/Projekt-UI-Tests, Typecheck/Lint/Scope sowie erneute
native PostgreSQL-Probe. Bestehendes Einkaufs-/Arbeitszeit-Gateway-Labor besteht
weiter. Testkonten/-datenbanken und Profile jeweils entfernt. Separates
unveroeffentlichtes Windows-Testpaket unter release/local-auth-desktop erstellt;
normaler Installer, beta.yml, dist und normale app.asar bleiben unveraendert.
Ein zwischenzeitlicher EPERM beim Testpaket wurde durch erneuten isolierten
Build ueberwunden; keine Windows-Sicherheitsoptionen oder Firmenbestände geaendert.

Als naechstes: physisches Telefon/Touch, reale Firmenkopie mit Upgrade/Restore
und kaufmaennische Gegenrechnung. Fachlich folgt eine eingefrorene Angebots-/
Planbasis mit nachvollziehbarer Restaufwandsprognose. Noch keine Marktfreigabe,
kein normaler Installer erneuert oder veroeffentlicht. Die folgenden datierten
Abschnitte bleiben historische Zwischenstaende.

Fortschreibung 16.10.2026: [eigene Mitarbeiter-Zeiterfassung](PROJECT_DETAILS_CONTRACT.md#eigene-mitarbeiter-zeiterfassung-vom-16102026)
ist im gemeinsamen Web-/Desktop-Code unter Projekte -> Projektdetail ->
Aufgaben -> Meine Projektzeiten angebunden. Aktive USER erfassen eigene Dauer,
Leistungsdatum und Taetigkeit, optional eine aktuell eigene Aufgabe. Keine
Mitarbeiter-/Kostensatzwahl, keine fremden Zeiten oder Finanzwerte. Offene eigene
Zeiten koennen mit Grund storniert werden; freigegebene Nachweise nicht.

Ein eigener kostenfreier SELF-Lesevertrag selektiert keine Kostenfelder.
Neue USER-Buchungen brauchen immer aktive Projektteam-Mitgliedschaft, auch
ohne Aufgabe. Entfernte Mitglieder behalten eigene Nachweise, offene eigene
Stornierung und identische Wiederholung bereits gespeicherter Buchungen.
Archive erlauben keine neue Anlage. Alte Zeiten werden weder umgebucht noch
automatisch einer Aufgabe zugeordnet.

Responsive Karten und Formulare, minutengenaue Dauer ohne Pauschalvorgabe,
typisierte konto-/projektgetrennte Sitzungsentwuerfe und Schliessschutz sind
vorhanden. Unklare Anlage behaelt denselben Schluessel und unveraenderlichen
Inhalt. Bewusstes Wiederholen erzeugt keinen zweiten Datensatz; Nachladen kann
die urspruengliche eigene Buchung mit passendem Inhalt nachweisen. Fehlender
Nachweis allein entsperrt nicht. Stornoentwurf bewahrt Grund/Version; inzwischen
freigegebene Zeiten sperren den veralteten Vorgang. Neue Schreibaktionen bei
Lesefehlern bleiben gesperrt. Keine Offline-Synchronisation oder Lohnabrechnung.

Nachgewiesen: alle 163 Beta-Suiten / 1.540 Tests ohne Auslassung, 59 neue
Faelle gegenueber dem vorherigen Stand. Vier gezielte Suiten / 127 Tests und
116 Projektservice-Tests samt Frontend-/Dienst-/Test-/Pruefcode-Typecheck
bestehen. Ein erfolgreicher eigener nativer PostgreSQL-Lauf prueft kostenfreie
SELF-Sicht, fremde Firma, Mitgliedschaftsentzug, eigene offene Stornierung,
Archivschutz und unveraendertes Replay; bestehende Upgrade-/Quellschutz-/
Kapazitaetspruefungen bleiben dabei enthalten. Testcluster/synthetische Daten
entfernt. Produktinventar: 126 Quellen / 81 Evidenz-Suiten, Import-Closure 392
Quellen; unveraendert 80 separate Legacy-Suiten. Lint-/Scope-/Inventar-/Produkt-/
Import-, beide Diff- und Artefaktpruefungen bestehen; lesender Release-
Dokumentabgleich mit zehn Schutztests. Installer/Metadaten/Renderer/app.asar
SHA256-unveraendert, keine Dateien vorgemerkt oder committet.

Keine neue Datenbankmigration, keine vorhandene Firma migriert, kein normales
Build-/Installer-Paket erneuert und keine externe Beta veroeffentlicht. Die
zuvor ergaenzte Aufgaben-Zeitmigration bleibt koordiniert einzufuehren.
Naechste Abnahme: eigener Einstieg mit echten USER-/Leitungskonten, Gateway
und Telefon/Windows einschliesslich Unterbrechung/Kontowechsel. Naechster
fachlicher Ausbau: eingefrorene Angebots-/Planbasis und nachvollziehbare,
fachlich bestaetigte Restaufwandsprognose fuer die Nachkalkulation. Reale
Firmen-Upgrade-/Restore- und kaufmaennische Abnahmen bleiben erforderlich.
Die folgenden datierten Abschnitte sind historische Zwischenstaende, keine
heutige Markt- oder Produktionsfreigabe.

Fortschreibung 15.10.2026: [ausdrueckliche Aufgaben-Zeitzuordnung](PROJECT_DETAILS_CONTRACT.md#ausdrueckliche-aufgaben-zeitzuordnung-vom-15102026)
ist im gemeinsamen Web-/Desktop-Code angebunden. Fuehrungskraefte waehlen
bei der zentralen Zeiterfassung optional eine Projektaufgabe; bestehende
Zeiten bleiben ohne Aufgabenbezug, nichts wird automatisch umgebucht.
Bezug und Anlageschluessel gehoeren zum unveraenderlichen Nachweis: Freigabe
und Storno erhalten die Quelle, Korrektur ueber Storno und Neuerfassung.

Je Aufgabe sind aktueller Plan, freigegebene/offene/stornierte Zeiten und
bekannte Budgetueberschreitung sichtbar. Fehlende Schaetzungen bleiben
unbekannt; stornierte Aufgaben haben kein aktives Budget, echte Zeitnachweise
bleiben erhalten. Jede Buchung zaehlt nur einmal. USER sehen eigene aktuelle
Aufgaben und ausschliesslich eigene Teilzeiten; fruehere eigene Bezüge nach
Zustaendigkeitswechsel bleiben als undurchsichtige Summe ohne fremde IDs/
Titel erkennbar. Das ist keine vollstaendige Team-Ist-Sicht oder Bauleistung.

Scoped Sitzungsentwuerfe bewahren auch gewaehlte Aufgabe und Anlageschluessel
nach unbestaetigter Anlage und versehentlichem Schliessen. Keine pauschalen
480-Minuten-Eingaben, keine geratene Aufgabe bei Abfragefehler. Nicht mehr
verfuegbare Entwurfsaufgabe sperrt Speichern bis zur bewussten Korrektur.
Synchroner Doppelklick-/Kontowechselschutz, begrenzte Tabellenanzeige und
gemeinsame Erneuerung von Projekt-/Aufgabenstunden sind angebunden.

Nachgewiesen: alle 161 Beta-Suiten / 1.481 Tests ohne Auslassung (48 neue
Faelle), sieben gezielte Suiten / 161 Tests und 111 Projektservice-Tests samt
erweitertem Typecheck. Zwei eigene native PostgreSQL-Laeufe pruefen Altdaten,
Firma/Projekt-Fremdschluessel, unveraenderliche Zeitquelle, Freigabe/Storno,
SELF nach Neuzuordnung, Archivschutz und Repeat-Deploy. Der letzte prueft
auch gleichzeitige Anlagewiederholung: ein Datensatz, einmal 201/einmal 200.
Eigene Cluster und synthetische Daten entfernt. Produktzuordnung jetzt
124 Quellen / 79 unterschiedliche Evidenz-Suiten, Import-Closure 390 Quellen,
161 Beta-Suiten und unveraendert 80 separate Legacy-Suiten.

Additive Aufgaben-Zeitmigration und finanzielle Arbeitszeitliste Version 2
muessen mit Backend/Client koordiniert eingefuehrt werden. Aufgabenstunden-
vertrag Version 1 ist getrennt vom unveraenderten Projektstundenvertrag.
Keine vorhandene Firma migriert, kein normales Build-/Installer-Paket erneuert.
Als naechstes: einfache eigene Mitarbeiter-/Handy-Erfassung ohne Kosteneinsicht,
danach eingefrorene Planbasis und fachlich bestaetigte Restaufwandsprognose.
Reale JWT-/Gateway-/Web-/Windows-/Telefon-, kaufmaennische und Firmen-Upgrade-/
Restore-Abnahme bleiben eigene Freigaben. Folgende Abschnitte sind historische
Zwischenstaende und keine heutige Markt- oder Produktionsfreigabe.

Fortschreibung 15.10.2026: [Projekt-Stundenbudget und freigegebene Ist-Zeit](PROJECT_DETAILS_CONTRACT.md#projekt-stundenbudget-und-freigegebene-ist-zeit-vom-15102026)
sind als gemeinsamer Web-/Desktop-Baustein in Aufgabenplanung und zentralem
Arbeitszeitbereich angebunden. Vollstaendiges aktuelles Aufgabenbudget wird
freigegebenen Projektzeiten gegenuebergestellt; offene Zeiten bleiben separat,
Stornos ausgeschlossen. Fehlende Schaetzungen verhindern erfundene Prozent-
oder Restbudgetwerte. Explizite Nullstunden sind davon getrennt. Monatliche
Nachweise ordnen nach Leistungsdatum und stimmen exakt mit Gesamtsummen ab.

Der Vergleich umfasst den ganzen aktuellen Aufgabenplan, auch zukuenftige/
erledigte Aufgaben. Er misst keinen Sollverbrauch bis heute, keinen Baufortschritt
und keine verbleibende Arbeit. Zeitbuchungen gehoeren bisher zum Projekt,
nicht zu einzelnen Aufgaben: keine automatische Zuordnung nach Titel/Person/
Datum. Es gibt noch keine eingefrorene Angebots-/Freigabebasis oder historische
Monatsabschluesse. Diese Grenzen stehen unmittelbar an den Kennzahlen.

Eine zentrale konsistente Leseabfrage prueft Firma und aktives Konto; USER
sehen nur aktuell eigene Aufgaben/eigene Projektzeiten. Fremde Aufgaben-/
Personen- und Finanzdaten sind nicht enthalten. Cache/Ansicht sind nach Firma,
Benutzer, Rolle und Projekt getrennt. Bestaetigte Aufgaben-/Zeit-Aenderungen
erneuern den Vergleich, spaete alte Kontokontexte keinen neuen Cache.
Lesefehler zeigen einen veralteten Stand statt erfolgreicher Nullwerte.

Gezielt nachgewiesen: sechs Frontend-Suiten / 142 Tests, 101 Projektservice-
Tests und erweiterter Frontend-/Dienst-/Test-/Pruefcode-Typecheck. Ein eigener
nativer PostgreSQL-Lauf prueft vorhandene Aufgaben-/Zeitmodelle, Budgets,
Freigaben/offene Zeiten/Stornos, Monatswerte, SELF, Archiv/Restore und
unveraendertes Upgrade/Repeat-Deploy. Testcluster/synthetische Daten entfernt.
Produktzuordnung: 122 Quellen / 77 unterschiedliche Evidenz-Suiten, 159 Beta-
Suiten, Import-Closure 388 Quellen; 80 Legacy-Suiten bleiben separat. Dies ist
ein nur lesender Stundenvertrag Version 1 ohne neue Migration. Bestehende
Aufgaben-/Kapazitaets-/Statistikvertraege bleiben unveraendert. Kein vorhandener
Firmenbestand, normales Build-/Installer-Paket oder externer Dienst ausgerollt.

Abschliessender Gesamtlauf: alle 159 verbindlichen Beta-Suiten / 1.433 Tests
ohne Auslassung bestanden. Normaler/gezielter Lint, Typecheck, Scope-, Produkt-/
Import-/Inventar-, beide Changeset-Diff- und Artefaktpruefungen bestehen.
Lesender Release-Dokumentabgleich mit zehn Schutztests bestanden; bestehende
Installer-/Metadaten-/Renderer-/app.asar-Bytes SHA256-unveraendert.

Als naechstes: ausdrueckliche aufgabenbezogene Zeiterfassung mit revisionssicherer
Zuordnung, eingefrorene Planbasis und fachlich bestaetigte Restaufwandsprognose;
danach Schicht-/Stundenbloecke, kritischer Pfad und freizugebende Termin-
vorschlaege. Reale JWT-/Gateway-/Web-/Windows-/Telefon-, kaufmaennische und
Firmen-Upgrade-/Restore-Abnahme bleiben vor einem Rollout erforderlich.
Die folgenden Fortschreibungen sind historische Zwischenstaende.

Fortschreibung 14.10.2026: [Planstunden und firmenweite Kapazitaeten](PROJECT_DETAILS_CONTRACT.md#planstunden-und-firmenweite-kapazitaeten-vom-14102026)
sind mit zentralen Aufgaben, Teams und Projektkalendern verbunden. Aufgaben
haben ausdrueckliche minutengenaue Planstunden; unbekannt bleibt unbekannt,
0:00 ist davon getrennt. Fuehrungskraefte pflegen pro Person sieben Tagesbudgets
und Datumsausnahmen. Das Budget gilt firmenweit, wird also nicht je Projekt
erneut als freie Zeit vergeben. Es gibt keine angenommene 40-Stunden-Woche.

Die Projektansicht zeigt fuer ihr Team bekannte Last aus allen offenen Aufgaben
aller nicht archivierten/stornierten/abgeschlossenen Projekte derselben Firma,
den Anteil des aktuellen Projekts und taegliche Ueberlastung. Freie Tage an
anderer Stelle verdecken keinen ueberlasteten Tag. Fehlende Stunden/Budgets,
nicht terminierbarer Bedarf und offene unzugewiesene Projektaufgaben bleiben
sichtbar. USER sehen nur ihre eigene aggregierte Sicht, keine fremden Belege,
Aufgabentitel oder Management-Aenderungsgruende.

Dies ist eine ausdrueckliche gleichmaessige Verteilung ganzer Minuten auf den
gesamten Aufgabenzeitraum, nicht bereits exakte Uhrzeit-/Schichtplanung oder
Ist-Leistung. Arbeitskalender und Datumsausnahmen werden beachtet; Puffer
erzeugt keine zusaetzliche Arbeit. Das aktuelle Firmenbudget hat noch keine
historischen Gueltigkeitsperioden. Aufgabenlisten-Vertrag jetzt Version 4,
Kapazitaetsvertrag Version 1; Migration, Backend und Client koordiniert einfuehren.
Versionen, unveraenderliche Historien, Sitzungsentwuerfe, Schliessen-Rueckfrage,
Kontowechsel-/Doppelklickschutz und firmenweit erneuerte Caches sind angebunden.

Nachgewiesen: alle 157 Beta-Suiten / 1.384 Tests ohne Auslassung, sechs gezielte
Suiten / 167 Tests, 91 Projektservice-Tests und erweiterter Typecheck. Vier eigene
native PostgreSQL-Laeufe bestehen; der abschliessende enthaelt die optimierte
Minutenverteilung und einmal je Projekt gebuendelte Kalenderabfrage. Zwei-
Projekt-Last, Tagesueberlastung, SELF, Archiv/Restore, konkurrierende Profil-
Updates, SQL-/Journal-Schutz und Altdatenerhalt/Repeat-Deploy sind geprueft.
Testcluster und synthetische Daten sind entfernt, Anwendungsdatenbanken
unveraendert. Produktzuordnung: 120 Quellen / 75 unterschiedliche Evidenz-
Suiten, Import-Closure 386 Quellen. Keine vorhandene Firma migriert oder
normales Build-/Installer-Paket erneuert oder veroeffentlicht.

Als naechstes: fachlich abgestimmter Plan-Ist-Abgleich und genaue Schicht-/
Stundenblockplanung, danach freizugebende automatische Terminvorschlaege/
kritischer Pfad und Maschinenressourcen. Feiertagsimport, historische
Personalverfuegbarkeit, gemessener Baufortschritt, reale JWT-/Gateway-/Web-/
Windows-/Telefon-Abnahme und freigegebene Firmen-Upgrade-/Restore-Kopie
bleiben vor einem Rollout eigene Arbeitspakete. Die folgenden Fortschreibungen
dokumentieren historische Zwischenstaende, keine heutige Release-Freigabe.

Fortschreibung 14.10.2026: [Projekt-Arbeitskalender](PROJECT_DETAILS_CONTRACT.md#projekt-arbeitskalender-vom-14102026)
sind zentral gespeichert, versioniert und mit Aufgaben/Vorgaengern verbunden.
Die Fuehrung legt Wochenarbeitstage sowie ausdrueckliche freie/zusaetzliche
Arbeitstage fest. Bestehende Aufgaben bleiben bei Kalendertagen; Arbeitstage
werden je Aufgabe bewusst gewaehlt. Puffer und naechster Planstart beachten
den gespeicherten Kalender, eingetragene Termine werden nicht verschoben.

Nicht-Arbeitstage an Start/Ende werden verstaendlich markiert. Kalenderpflege
hat Versionspruefung, geschuetzte Historie, Sitzungsentwuerfe, Schliessen-
Rueckfrage und Kontowechselschutz. Ein Refreshfehler entfernt weder Hinweise
noch Eingaben: letzter geladener Stand ist als veraltet markiert und gesperrt.
Aufgabenlisten-Version 3 ist mit Backend/Migration koordiniert einzufuehren;
Statistikversion 3 bleibt unveraendert und misst weiterhin keine Bauleistung.

Nachgewiesen: alle 155 Beta-Suiten / 1.339 Tests ohne Auslassung, drei gezielte
Suiten / 102 Tests und 77 Projektservice-Tests. Drei eigene native PostgreSQL-
Laeufe bestehen; der abschliessende enthaelt alle ergaenzten SQL-/Archiv-
Pruefungen. Kalenderanlage/-pflege, Arbeits-/Kalendertagspuffer, konkurrierende
Versionen, Historie/Fremdschluessel, alte Aufgabenbedeutung und unveraendertes
Wiederholungs-Deploy sind isoliert geprueft. Cluster und Testdaten entfernt.
Produktzuordnung: 118 Quellen / 73 unterschiedliche Evidenz-Suiten, Import-
Closure 384 Quellen. Typecheck, Lint-/Scope-, Inventar- und Artefaktpruefungen
bestehen. Keine bestehende Firma migriert oder Installer erneuert.

Als naechstes: geplante Stunden und Ressourcen-/Mitarbeiterkapazitaeten mit
Ueberlastungswarnung; danach fachlich abgestimmte automatische Terminplanung/
kritischer Pfad. Gesetzliche Feiertage werden derzeit nicht automatisch
importiert. Schichten, persoenliche Abwesenheiten und gemessener Baufortschritt
bleiben eigene Vertraege. Reale JWT-/Gateway-/Web-/Windows-/Telefon- und
Firmen-Upgrade-/Restore-Abnahme sind weiterhin vor einem Rollout erforderlich.
Die folgenden Fortschreibungen sind historische Zwischenstaende.

Fortschreibung 14.10.2026: [Aufgaben-Vorgaenger und Terminkonflikte](PROJECT_DETAILS_CONTRACT.md#aufgaben-vorgaenger-und-terminkonflikte-vom-14102026)
sind in der zentralen Planung angebunden. Die Fuehrung verknuepft Aufgaben
ausdruecklich innerhalb eines Projekts. Ende-zu-Anfang rechnet mit dem
Folgetag nach geplantem Ende einschliesslich Puffer. Konflikte werden klar
angezeigt; Termine und Nachfolgerhistorie werden nicht ungefragt geaendert.
In Arbeit/Erledigt verlangt erledigte Vorgaenger, Storno gilt nicht als
Erfuellung. SELF zeigt nur eigene Aufgaben und aggregierte Voraussetzungen.

Kreis-/Selbstverweise und firmen-/projektfremde Verknuepfungen sind in API
und Datenbank gesperrt. Vorgaengeraenderungen sind versionierte Planpflege
mit Grund und Journal. Die Auswahl wird im Sitzungsentwurf mitgesichert und
beim Wiederherstellen gegen den aktuellen Graph geprueft. Aufgabenlisten-
Vertrag Version 2 ist mit Backend und Migration koordiniert einzufuehren;
Statistikversion 3 bleibt davon getrennt und misst weiterhin keine Bauleistung.

Nachgewiesen: alle 155 Beta-Suiten / 1.315 Tests ohne Auslassung; drei gezielte
Suiten / 78 Tests und 68 Projektservice-Tests. Zwei abschliessende eigene
native PostgreSQL-Laeufe pruefen Migration/Altdatenerhalt, echte Verknuepfungen,
Status-/Pufferregeln, SQL-Schutz, konkurrierende Kreisbildung und unveraendertes
Wiederholungs-Deploy. Cluster und synthetische Daten sind entfernt. Typecheck,
Lint-/Scope-, Produkt-/Import-/Inventar- und Artefaktpruefungen bestehen.

Naechste Bausteine bleiben Arbeits-/Schichtkalender, fachlich abgestimmte
automatische Terminplanung/kritischer Pfad und Ressourcenkapazitaet. Dazu
gemessener Baufortschritt, reale JWT-/Gateway-/Web-/Windows-/Telefon-Abnahme
und freigegebene Firmen-Upgrade-/Restore-Kopie. Keine bestehende Firma
migriert, kein normales Build-/Installer-Paket erneuert oder veroeffentlicht.
Die folgenden Fortschreibungen sind historische Zwischenstaende.

Fortschreibung 14.10.2026: [Zentrale Aufgaben und Puffer](PROJECT_DETAILS_CONTRACT.md#zentrale-aufgaben-und-puffer-vom-14102026)
sind jetzt mit dem gespeicherten Projektteam verbunden. ADMIN/MANAGER legen
Aufgaben mit Zustaendigkeit, Start-/Enddatum und Kalendertagspuffer an und
planen sie mit Versionspruefung und Aenderungsgrund um. USER sehen nur eigene
Aufgaben und duerfen deren offenen Status aendern, nicht den Plan bearbeiten.
Ein unveraenderliches Journal und wiederholungssichere Anlageschluessel
schuetzen die gespeicherten Staende. Sitzungsentwuerfe, Schliessen-Rueckfrage,
Doppelklick- und Kontowechselschutz sind angebunden.

Der zentrale Aufgaben-/Gantt-Einstieg zeigt einen einfachen Zeitstrahl mit
getrenntem Plan und reserviertem Puffer. Wochenenden/Feiertage zaehlen derzeit
mit; Abhaengigkeiten, automatische Terminverschiebung, kritischer Pfad,
Arbeits-/Schichtkalender und Ressourcenkapazitaet sind noch nicht umgesetzt.
Statistikversion 3 zaehlt echte Aufgabenstaende und kennzeichnet den
gleichgewichteten Erledigungsanteil ausdruecklich als Aufgabenkennzahl, nicht
als gemessenen Baufortschritt. Puffer versteckt keine Endterminueberschreitung.

Nachgewiesen: alle 155 Beta-Suiten / 1.295 Tests ohne Auslassungen, davon acht
gezielte Projektsuiten mit 198 Tests; 61 Projektservice-Tests und zwei komplette
eigene native PostgreSQL-Laeufe mit additiver Migration, Altdatenerhalt,
Prisma-/HTTP-Aufgabenrundlauf, PROJECT-/SELF-Zahlen, geschuetzter Historie und
unveraendertem Wiederholungs-Deploy. Testcluster und synthetische Daten sind
entfernt. Produktzuordnung: 117 Quellen / 73 unterschiedliche Evidenz-Suiten.
Die Pruefungen ersetzen keine echte Benutzer-/Betriebsabnahme.

Als naechstes: fachlich abgestimmte Abhaengigkeiten/Arbeitskalender/Kapazitaeten
und belastbare Fortschrittsmessung; echte JWT-/Gateway- und Web-/Windows-/
Telefon-Abnahme mit Kontowechsel; Projektanlage-Idempotenz/Nummernkreis und
freigegebene Firmen-Upgrade-/Backup-Kopie. Aufgabenanlage ist jetzt
wiederholungssicher, allgemeine Projektanlage dadurch noch nicht. Kein
vorhandener Firmenbestand, normales Build-/Installer-Paket oder externer
Dienst wurde ausgerollt. Kein Marktreife- oder Fehlerfreiheitsversprechen.
Die folgenden Fortschreibungen halten jeweils den historischen Stand fest.

Fortschreibung 14.10.2026: Zentrale Projektteams sind im
[Projektvertrag](PROJECT_DETAILS_CONTRACT.md#zentrale-projektteams-vom-14102026)
angebunden. Zuordnen, Entfernen und Wiederaufnehmen werden mit Versionspruefung
und geschuetzter Aenderungshistorie gespeichert, statt nur im offenen Fenster.
ADMIN/MANAGER verwalten das Projektteam; USER sehen nur die eigene Zuordnung.
Inaktive Konten zaehlen nicht als aktiv einsetzbares Team. Eine Mitgliedschaft
erhoeht keine Profil- oder Finanzberechtigungen.

Die neue Statistikversion 2 zaehlt aktive Teamzuordnungen. Sie erfindet daraus
weder Kapazitaeten noch Baufortschritt. Aufgaben, Termine/Abhaengigkeiten,
Pufferzeiten und Fortschrittsmessung brauchen als naechstes einen eigenen
zentralen Aufgabenvertrag auf diesen Zuständigkeiten. Die zwei isolierten
Datenbanklaeufe und 51 Backend-/156 gezielten Frontend-Tests sind keine
Freigabe fuer vorhandene Firmendaten oder oeffentliche interne Dienste.

Offen bleiben die zentrale Aufgaben-/Gantt-/Kapazitaetsplanung, echte JWT-/
Gateway-Pruefung, Web-/Windows-/Telefon-Abnahme mit Kontowechsel, Anlage-
Idempotenz/Nummernkreis und freigegebene Firmen-Upgrade-/Backup-Kopie.
Kein vorhandener Firmenbestand oder Installer wurde veraendert.

Abschliessender Nachlauf am 14.10.2026: alle 153 Beta-Suiten / 1.253 Tests
ohne Auslassungen bestanden. Lint-/Typecheck-/Scope-, Import-/Inventar- und
Artefakt-Pruefungen bestehen. Neue Migration und Statistikversion 2 sind
noch kein Firmen-Rollout; Backend und Frontend koordiniert einfuehren.

Fortschreibung 12.10.2026: Reversibles zentrales Projektarchiv und
ehrliche Projektnachweise sind im [Projektvertrag](PROJECT_DETAILS_CONTRACT.md#nachfolgender-archiv--und-nachweisvertrag-vom-12102026)
umgesetzt. Archivieren/Wiederherstellen veraendert nicht den kaufmaennischen
Status und entfernt keine Belege oder Arbeitszeiten. Berechtigte koennen den
Archivfilter nutzen; Doppelklick-/Kontowechselschutz gilt auch hier.

Die neue Statistik zaehlt gespeicherte Termine und Arbeitszeiteintraege nach
Status. Geschaeftsfuehrung sieht Projektgesamtzahlen, USER nur eigene bzw.
zugewiesene Eintraege. Fehlende zentrale Aufgaben-/Team-/Baufortschrittsdaten
werden nicht mehr als 0% oder Null-Team angezeigt. Die rein fluechtige alte
Team-Bearbeitung ist im zentralen Modus gesperrt.

Nachgewiesen sind alle 152 Beta-Suiten / 1.223 Tests ohne Auslassungen,
darunter 126 gezielte Client-/Seiten-/Service-Tests, 41 Projektservice-
Tests und zwei vollstaendige eigene native PostgreSQL-Laeufe einschliesslich
additiver Migrationen, Altdatenerhalt, Archiv-/Restore-Rundlauf, PROJECT-/SELF-
Statistik und unveraendertem Wiederholungs-Deploy. Kein vorhandener Firmenbestand
wurde migriert; keine Veroeffentlichung oder Installer-Erneuerung. Vollstaendige
Beta-Nachlaeufe und Grenzen stehen im [Test-Gate](BETA_TEST_GATE.md).

Naechste offene Bausteine: zentrale Aufgaben-/Teamplanung mit belastbarer
Fortschrittsquelle; echte JWT-/Gateway-Pruefung der neuen Projektvertraege;
Web-/Windows-/Telefon-Abnahme mit Kontowechsel; Nummernkreis-/Anlage-Idempotenz
und freigegebene Firmen-Upgrade-/Backup-Kopie. Keine Marktreife-Freigabe aus
synthetischen Tests ableiten. Die nachfolgenden Eintraege sind Zwischenstaende.

Fortschreibung 12.10.2026: [Projekt-Backend-Vertrag](PROJECT_DETAILS_CONTRACT.md)
vervollstaendigt. Enddatum, eigener Baustellenstandort und Beschreibung werden
bei Anlage/Aenderung uebernommen und getrennt von den Kundenadressen ausgegeben.
Statusuebersetzung, Null-/Nullbudget-Verarbeitung, Teilupdate-Datumsvergleich,
aktive Firmen-/Rollenbindung und passende Kunden-/Angebotsverknuepfung sind
geprueft. Unbekannte Felder/Statusfilter werden nicht still ignoriert.
Zentrale Archivierung und Projektaufgaben-Statistik bleiben offen.

Alle 152 Beta-Suiten / 1.187 Tests, 35 Backend-Projektservice-Tests sowie
Frontend-/Dienst-/Test-/Pruefcode-Typecheck und Lint bestehen. Ein nativer,
selbst angelegter PostgreSQL-Testcluster bestaetigte tatsaechliche Migration,
Erhalt eines historischen Testprojekts, Prisma-/HTTP-Speichern und Neuladen,
Leeren und fremde Firmenzugriffe sowie unveraendertes Wiederholungs-Deploy.
Nur synthetische Testdaten; Testcluster und Dateien danach entfernt. Keine
Migration einer vorhandenen Firma, keine JWT-/Browser-/Windows-Gesamtabnahme,
kein neues Installer-Paket oder externer CI-/Release-Lauf.

Naechste notwendige Schritte: echte Projektaufgaben-/Statistikquelle und
Archivierungsvertrag statt Scheindaten; danach Gateway-/JWT- und Web-/Desktop-
End-to-End-Pruefung mit Kontowechsel. Nummernkreis-/Idempotenz und freigegebene
Upgrade-/Backup-Kopie bleiben vor Mehrfirmenfreigabe ebenfalls erforderlich.
Die nachfolgenden aelteren Fortschreibungen sind historische Zwischenstaende.

Fortschreibung 12.10.2026: [Projektanlage und Kontowechsel](BETA_PRODUCT_SCOPE.md#projektanlage-und-kontowechsel-nachfolgende-haertung)
im zentralen Client gehaertet. Projektzugriffe fallen bei Offline-/API-Fehlern
nicht mehr auf gemeinsame lokale Daten oder eine lokale Sync-Queue zurueck.
Projekt-Caches sind nach Firma, Benutzer und Rolle getrennt. Anlage prueft
Eingaben, verhindert doppelte Submits und verwirft spaete UI-Rueckmeldungen
nach Kontowechsel. Ein Refreshfehler nach bestaetigter Anlage wird nicht mehr
als fehlgeschlagene Speicherung ausgegeben; Schreibaufrufe werden nicht
automatisch wiederholt. Zentrale Archivierung wird mangels Backend-Vertrag
ehrlich abgewiesen, nicht lokal als Erfolg dargestellt.

Der vollstaendige Beta-Lauf hat alle 152 Suiten / 1.178 Tests ohne Auslassungen
bestanden. Drei neue Suiten und eine bisherige Legacy-Suite sind verbindlich
aufgenommen; 80 Legacy-Suiten bleiben separat. Die Produktzuordnung umfasst
jetzt 114 Quellen und 70 unterschiedliche zugehoerige Suiten. Typecheck,
normaler/gezielter Lint und Scope-Gate bestehen. Das ist synthetische
Client-/Service-Evidenz, keine reale Mehrfirmen-/Datenbank-Abnahme.

Naechste notwendige Korrektur: Projekt-Backend speichert bei Anlage Enddatum,
Standort und Beschreibung noch nicht vollstaendig. Status-/Nullbudget-Vertrag,
Statistik-Endpunkt und Archivstatus sind ebenfalls offen. Zuerst API-/
Datenmodellvertraege und Tests vervollstaendigen, danach echte JWT-/Mandanten-,
Windows-/Telefon- und Transaktionsabnahme. Keine Installation, Firmenmigration,
externe Veroeffentlichung oder neue Hostingkosten. Aeltere Fortschreibungen
unten beschreiben jeweils den damaligen Stand.

Fortschreibung 12.10.2026: [Produkt-/Changeset-Zuordnung](BETA_PRODUCT_SCOPE.md)
nachgezogen. Die 113 zuvor nicht zugeordneten erreichbaren Quelldateien sind
elf ausdruecklichen Bereichen mit 66 vorhandenen Beta-Suiten zugeordnet;
57 dieser Suiten fehlten ebenfalls im alten Changeset-Plan. Quellen, Tests,
verbleibende Grenzen und separater Backend-Block bleiben nachvollziehbar.
Der Import-Closure-Check besteht jetzt (380 Quelldateien im Graphen),
einschliesslich 14 neuer Schutztests mit einem echten isolierten CLI-
Negativtest. Neue unbekannte Importe, doppelte Zuordnung, Pfad-Ausbrueche
und Windows-Aliasse werden weiter abgewiesen. Keine pauschalen Wildcards.
Alle 148 verbindlichen Beta-Suiten muessen nun Teil der Kandidaten-Dateiliste
sein; Anmelde- und Angebots-API-Tests waren zuletzt ebenfalls noch zuzuordnen.

Diese Zuordnung ist keine Produktabnahme: Einige Alt-/Offline-Helfer sind in
Komponententests ersetzt, nicht direkt abgedeckt. Prioritaet haben nun
Firmen-/Kontowechsel, Projektanlage, Team-/Ersteinrichtung und echte
Backend-Transaktionen. Vor Mehrfirmenfreigabe muessen alte lokale Cachepfade
nachweislich isoliert oder im zentralen Betrieb gesperrt/ersetzt werden.
Der letzte vollstaendige Beta-Lauf bleibt 148 Suiten / 1.103 Tests;
die neue Zuordnung behauptet keine neue Fachabdeckung. Kein neues Paket,
keine Installation, Migration, externe Veroeffentlichung oder Firmenbuchung.

Fortschreibung 12.10.2026: [Betriebsmodus- und Modulgrenze](DESKTOP_BETA_IMPORT_GRAPH.md)
bereinigt. Die elf vorherigen Scope-Meldungen sind behoben. Gemeinsame
Kontoseiten sind aus den alten Seitenpfaden herausgeloest; lokale und
zentrale Registrierung bleiben erhalten. Zentrale Angebote und Projekte
werden ueber eine explizite, sitzungsgeschuetzte API-Bruecke geladen, nicht
im lokalen Betriebsmodus. Zwei eng begrenzte Kompatibilitaets-Importe
ersetzen keine vollstaendige Modernisierung der Fachseiten. Zusaetzliche
Fremdimporte bleiben gesperrt. Formular-Submit kann eine fehlende zentrale
Registrierungsfreigabe nicht mehr umgehen. 17 neue Frontend-Faelle und fuenf
AST-Schutztests bestehen; Typecheck, bisheriger und gezielter Lint sowie
Release-Dokumentabgleich sind gruen. Zwei neue Suiten sind in beiden
verbindlichen Testinventaren aufgenommen (148 statt 146).
Der vollstaendige Beta-Lauf mit `--runInBand` hat alle 148 Suiten und
1.103 Tests ohne Auslassungen bestanden. Die zwoelf Inventar- und zehn
Artefakt-Schutztests bestehen ebenfalls. Normale Installer-/Renderer-Dateien
sind anhand unveraenderter SHA256-Werte kontrolliert, nicht neu gebaut.
Zu diesem Zwischenschritt blieb der Import-Closure-Releasecheck rot: 113 vorhandene,
erreichbare Aenderungen sind noch nicht dem historischen Beta-Changeset
zugeordnet (in der obigen Fortschreibung anschliessend aufgeteilt).
Echte DB-/JWT-/Windows-/Versand-Abnahme und ein neues isoliertes Paket bleiben
offen. Keine Installation, Firmenmigration oder Veroeffentlichung.

Fortschreibung 12.10.2026: [Release-Artefaktabgleich](DESKTOP_RELEASE_PIPELINE.md)
abgesichert. Vier Release-/QA-Dokumente unterscheiden jetzt das vorhandene
Installer-Artefakt von historischen Abnahmen. Der bisherige breite
Text-Ersetzer konnte auch historische QA-Daten umschreiben; Aktualisierungen
sind nun auf genau einen markierten Beobachtungsblock je Dokument begrenzt.
Version, Dateiname, Groesse, SHA256 und beide SHA512-Metadaten werden an der
tatsaechlichen Datei geprueft. Zehn neue Schutztests inklusive echter
CLI-Negativlaeufe mit synthetischen Dateien und die zwoelf bisherigen
Testinventar-Schutztests bestehen. Ein neuer vollstaendiger Beta-Lauf mit
`--runInBand` hat alle 146 Suiten / 1.086 Tests ohne Auslassungen bestanden.
Der reale Dokumentabgleich ist gruen;
eine wiederholte Aktualisierung wuerde in allen vier Dokumenten nichts aendern.
Historische Pruefsummen und Zeitstempel bleiben erhalten. Das ist keine neue
Paket-, Signatur- oder Produktfreigabe. Echte DB-/JWT-/Windows-/Versand-Abnahme
und ein frisches isoliertes Paket fuer neue Funktionen bleiben offen.
Die zusaetzliche Scope-Pruefung bleibt rot: elf Meldungen zu alten Seitenpfaden
in `src/WebApp.tsx` und einem Quarantaene-Verweis im Gruppierungsdokument.
Diese Pfade wurden in diesem Pruefblock nicht umgebaut oder freigeschaltet.
Die Modulabgrenzung muss vor dem vollstaendigen Qualitaets-/Release-Gate
separat mit dem heutigen Funktionsumfang abgeglichen werden. Artefakt-Hygiene
und der dokumentierte Changeset-Diff sind gruen.
Installer, normaler Renderer und normale App-Paketdatei wurden nicht veraendert;
keine Installation, Firmenmigration, Veroeffentlichung oder neue Hostingkosten.

Fortschreibung 09.10.2026: [Vollständiger Beta-Testbefehl](BETA_TEST_GATE.md)
abgesichert. Die Windows-Dateisuche übersprang die Rechnungserzeugungs-Suite
wegen eines als Verknüpfung gemeldeten Verzeichniseintrags. Der verbindliche
Beta-Befehl führt alle unverändert deklarierten Dateien explizit aus und prüft
nachher die genaue Ergebnismenge, Fehler, Auslassungen und Unterbrechungen.
Zwei vollständige Läufe mit jeweils 146 Suiten / 1.086 Tests bestanden;
12 zusätzliche Schutztests bestanden. Haupt-CI-Coverage nutzt denselben Befehl,
ohne ausgelösten CI-/Release-Job. Direkter Jest-Such-/Watch-Lauf bleibt Diagnose.
Release-Dokumentcheck wegen 12 alten Installer-/Datum-Abweichungen weiter rot;
keine automatische Übernahme alter Artefaktwerte als neue Freigabe. Echte
DB-/JWT-/Windows-/Versand-Abnahme bleibt offen. Keine Veröffentlichung oder
Änderung der normalen Installation/Firmendaten.

Fortschreibung 09.10.2026: [Revisionshinweise auf Kunden-PDFs und im Versand](ANGEBOTSREVISION_PDF.md)
im Quellcode ergänzt: unmittelbare Originalnummer, Datum, Entwurfs-/Ersetzt-
Kennzeichnung und rein dokumentarische Ausgabe alter Originale. Neue Versand-
Snapshots enthalten nur kundengeeignete Referenzdaten; alte Snapshots bleiben
unverändert. Downloads lesen den Beleg frisch und prüfen vor dem Dateispeichern
erneut den Kontokontext. Ein alleinstehender lokaler Tabellenkopf wurde korrigiert.
14 native Test-PDFs / 40 Seiten in beiden Formaten gerendert und visuell geprüft.
1.070 Frontend-Tests im normalen Lauf plus 16 separat sowie 94 Angebots-/82
Rechnungs-/12 Lieferschein-Tests bestehen. Testentdeckung, echte DB-/JWT-/Windows-
und Versand-Abnahme sowie koordinierte Auslieferung bleiben offen; Docker-Linux-
Engine weiterhin nicht erreichbar. Keine Firmenmigration oder Veröffentlichung,
normale Installation unverändert. Ältere Fortschreibungen und Testzahlen unten
beschreiben jeweils den damaligen Stand, nicht die heutige Freigabe.

Fortschreibung 09.10.2026: [Original-/Revisionsvergleich](ANGEBOTSVERGLEICH.md)
im Quellcode ergänzt. Eindeutige Positionszuordnung statt Textschätzung, neue/
entfallene/geänderte Positionen, relative Reihenfolge und genaue Nettodifferenz
inklusive Konditionen. Vergleich bleibt rein lesend; Desktop/Smartphone geprüft.
Neue nullable Zuordnungs-Migration vorbereitet, alte Revisionen nicht umgeschrieben.
1.063 Frontend- sowie 90 Angebots-/82 Rechnungs-/12 Lieferschein-Tests bestehen.
Echte DB-Generalprobe
scheitert vor DB-Erstellung am lokalen Docker-Status. DB-/JWT-/Windows-Abnahme,
PDF-Revisionshinweise, Nachträge und koordinierte Auslieferung bleiben offen.
Keine Veröffentlichung, Firmenmigration oder Änderung der normalen Installation.

Fortschreibung 09.10.2026: [Geschützte Angebotsrevisionen](ANGEBOTSREVISIONEN.md)
im Quellcode ergänzt: neue Nummer/Positionen statt Originalüberschreibung,
Änderungsgrund, lineare Firmen-/Kundenverknüpfung und sichere Wiederholungen.
Ersetzte Originale bleiben sichtbar, sind aber nicht mehr verarbeitbar; zentrale
Pipeline und Angebotsvolumen zählen sie nicht doppelt. 1.041 Frontend-/180 Backend-
Tests bestehen, Desktop-/Smartphone-Dialog geprüft. Neue additive DB-Migration nur
vorbereitet: echte DB-Generalprobe scheitert bereits vor DB-Erstellung am lokalen
Docker-Status. Original-/Revisionsvergleich, PDF-Revisionshinweise, Nachträge,
echte DB-/JWT-/Windows-Abnahme und koordinierte Auslieferung bleiben offen.
Keine Veröffentlichung, Firmenmigration oder Änderung der normalen Installation.

Fortschreibung 09.10.2026: [Gesamtbeleg-Nachlässe und Zuschläge](GESAMTBELEG_KONDITIONEN.md)
im Quellcode ergänzt: Prozent/Festbetrag, eigene Bezeichnung, exakte Centrechnung,
geschützter Entwurfseditor und Übernahme in Versand-Snapshot, Kunden-AB und
vollständige Rechnung. PDFs und AB-Prüfung zeigen die Kondition separat.
Angebote mit Belegkondition werden bis zur korrekten Istpreis-Auswertung nicht als
unkorrigierte historische Einzelpreise gelernt. Echte DB-/Windows-Abnahme,
E-Rechnungs-Ausgabe der Belegkorrekturen und neue Angebotsrevisionen bleiben offen.
Keine Veröffentlichung, Firmenmigration oder Änderung der normalen Installation.

Fortschreibung 08.10.2026: [Geschützte Angebotsbearbeitung und Positions-Nachlässe/-Zuschläge](QUOTE_DRAFT_EDITING.md)
im Quellcode ergänzt. Echte Entwurfsbearbeitung ersetzt den funktionslosen Knopf;
Versionsprüfung, unveränderte Positions-IDs, genaue Rundung und kontogetrennte
Sitzungsentwürfe schützen die Eingaben. Ein verlorener Positionsrabatt im zentralen
Erstellungsweg und die zu kleine Dialog-Anfangshöhe wurden korrigiert. Versendete
oder verwendete Belege bleiben gesperrt. Neue Angebotsrevisionen, Gesamtbeleg-
Nachlässe sowie echte Datenbank-/Windows-Abnahme bleiben offen; Docker läuft nicht.
Keine Veröffentlichung oder Änderung der normalen Installation.

Fortschreibung 08.10.2026: [Professioneller Arbeitszettel und gemeinsamer Belegabschluss](PROFESSIONELLER_ARBEITSZETTEL.md)
lokal umgesetzt und mit 991 Frontend-/134 Backend-Tests sowie nativer PDF-Matrix
geprüft. Preisfreier Leistungsnachweis, Vorbehalte, Unterschrift, CI-Snapshot und
beide Papierarten ergänzt. Docker ist derzeit nicht verfügbar; echte API-/Windows-
Wiederholungsabnahme und individuelle Arbeitszettelvorlagen bleiben offen. Keine
Veröffentlichung, Kostenfreigabe oder Firmenmigration.

Stand: 10.09.2026. Planungsstand, keine Produktionsfreigabe.

Kalkulations-Erweiterung 05.10.2026: [Firmenwissen, Assistent und weiterer Ausbau](KALKULATION_ASSISTENT_PLAN.md).
Zentrale historische Verkaufspreise, prüfbare Kostenrechnung und geschützte
lokale Sammelvorschläge sind ergänzt. Zentrale freigegebene Kostenrezepte und
Lernen aus zugeordneten tatsächlichen Positionskosten bleiben die nächste
Priorität. Keine Behauptung einer bereits belegten Marktführerschaft.

Fenster-/Entwurfs-Erweiterung 06.10.2026: [Gemeinsamer Fensterstandard und Abnahmestand](DIALOG_FENSTER_UND_ENTWUERFE.md).
Anpassbare Dokumentfenster, Schließschutz und kontogetrennte Sitzungsentwürfe
sind ergänzt; Arbeitszettel und Kalkulationsassistent können einschließlich ihrer
Positionen nach Renderer-Neuladen ausdrücklich wiederhergestellt werden. Fünf
weitere Einkaufs-/E-Mail-Formulare liefern eigenen Dirty-Zustand und geschützte
Footer-Abbrüche; OCR blockiert vorzeitiges Speichern/Schließen. Weitere Fachformulare und ihre
direkten Abbruch-/Navigationspfade sind noch einzeln zu migrieren und abzunehmen.
Keine dauerhafte Backup- oder vollständige Dialog-Abnahmezusage.

Aktuelle Nutzerentscheidung 05.10.2026: Erst lokal mit isolierten Testdaten
abnehmen, keine zusätzlichen Hostingkosten. Online-Beta und kostenpflichtige
Backend-Einrichtung erst nach bestandener Abnahme; das vorhandene
Zero-Trust-Free-Konto wird nicht geändert. Die früheren Hosting-Schritte
unten sind damit zurückgestellt, nicht freigegeben.

Lokaler Prüfblock 05.10.2026: [Aktueller Abnahmenachweis](LOCAL_BETA_ABNAHME_2026-10-05.md)
mit 131/131 Frontend-Suiten und 903/903 Tests, Typecheck, lokalem JWT-/Browser-
Kernlauf, Scan, Belegketten, Projekt-Istkosten/Arbeitszeiten, Agenda,
Geschäftsführungs-/Bankbelegprüfung und zweifacher 70-Tabellen-Rücksicherung
bestanden. Neuer Wiederholungsbefehl: `pnpm --dir backend run test:local-beta-core`.
Synthetischer Laborumfang; reale Firmen-, Windows-Installer-/Update-/Layout- und
vollständige Recovery-Abnahme bleiben offen. Keine Online-Freigabe.

Windows-Fortsetzung 05.10.2026: [Frisches isoliertes Windows-Paket](WINDOWS_LOCAL_BETA_ABNAHME_2026-10-05.md)
gebaut und unabhängig geprüft; vier echte Electron-Läufe für Fachkern,
Rechnungsscan, Einzel-/Sammellieferung und vollständigen Sitzungs-Neustart
bestanden. 112 Renderer-Dateien und 7 Electron-Module bytegenau im Paket
nachgewiesen. Keine normale Installation oder Änderung an Firmenbeständen;
keine Erweiterung der Online-/Kostenfreigabe.

Nutzerentscheidung 05.10.2026: [Beta ohne eigene Domain](BETA_OHNE_EIGENE_DOMAIN.md) zuerst über eine geschützte Cloudflare-`workers.dev`-Adresse planen. Eine Domain ist für diese Beta nicht erforderlich; kein Kauf/DNS-Wechsel. Nach dem vom Nutzer bestätigten Zero-Trust-Free-Onboarding sind Organisation und Konto-Subdomain per API vorhanden. App-Schutz fehlt noch (0 Access-Anwendungen/Richtlinien); eigene Online-API/DB/Broker/Auth und konkrete Tester-/Backend-Kostenfreigabe bleiben offen. Geschlossene lokale Hosting-Profile bleiben unverändert; Anbieter-HTTPS-Adressen sind im bestehenden Preflight ausdrücklich mit Regressionstest abgedeckt (zuletzt 109 Schutztests, bei dieser Kontoprüfung nicht erneut ausgeführt).

Bestandsprüfung 05.10.2026: [Tatsächlicher Cloudflare-/Staging-Bestand](CLOUDFLARE_STAGING_BESTAND.md) nur lesend erfasst. Ein zugängliches Konto, HTTP-200-Abfragen und 0 sichtbare Zonen/Worker-Skripte/Worker-Domains. Keine Staging-Konfigurationsdateien vorhanden; lokale Labore und vorhandene Supabase-Konfiguration sind keine freigegebene Online-Umgebung. Domainbesitz, Zielinfrastruktur, Region/Kosten und separate Einrichtung müssen vor Remote-Schritten geklärt werden. Keine DNS-, Dienst- oder Datenänderung.

Fortschreibung 05.10.2026: [Cloudflare-Webtest](../infra/cloudflare/README.md) als eigenes lokales Hosting-Paket vorbereitet. Getrennte Vite-Ausgabe, kein Root-Env-Import, Schutz-Header, kein Geschäftsdaten-Service-Worker-Cache, öffentliche Worker-/Preview-Adressen deaktiviert und keine Cloud-Bindings. Lokaler Build, Wrangler-Dry-Run und Loginseiten-Start auf Desktop/Handy bestanden. Nun 108 Schutz-/Konfigurationstests: gemeinsamer Frontend-/Backend-Abgleich für API/Auth/CORS, verpflichtendes Produktionsziel-Inventar, getrennte DB-/Broker-/Dienstziele, deklarierter Test-Mail-Sink/IMAP und deaktivierte Stripe-Konfiguration; Artefaktprüfung bindet die Wrangler-/Zielkonfiguration ein. Keine Provider-, DNS-, Mail-Sink-, API-Anmeldungs- oder fachliche Staging-Abnahme; eigene API/DB/Auth, Zugangsschutz, freigegebenes Zielkonto/Domain und bewiesene Web-/Desktop-Parität bleiben offen. AWS-Frankfurt-Produktionsplan und bestehende Firmenbestände unverändert.

Fortschreibung 04.10.2026: [Kopierprobe des vorhandenen lokalen Piloten](LOCAL_PILOT_COPY_REHEARSAL.md) bestanden, Quelle nur lesend und nur eigene Kopien aktualisiert. Der zentrale Pilot enthält aktuell keine Anwendungszeilen; dies ist keine reale Firmenbeleg-Abnahme. Lokale Desktop-/Browserdaten und andere Supabase-Bestände sind nicht geprüft. Reale anonymisierte Projektbelege, dauerhaftes Firmenbackup, Anwendungs-/Auth-Recovery und Windows-Abnahme bleiben erforderlich.

Absicherung 04.10.2026: [Gemeinsames Upgrade und verschlüsselte SQL-Rücksicherung](CENTRAL_BACKUP_RECOVERY.md) bestanden. Isolierter Zwei-Firmen-Bestand von 36 auf 49 Migrationen aktualisiert, alle alten Tabellen/Spalten/Zeilen erhalten, Wiederholungs-Deploy unverändert. Alle 70 aktuellen Tabellen zweimal unabhängig wiederhergestellt, jetzt mit befüllter Agenda und Arbeitszeit-Kosten samt SQL-Schutzregeln. Die vorhandene lokale Firmendatenbank hat weiterhin 13 ausstehende Migrationen; diese Probe ist keine Firmen-, Auth-Recovery-, Installer- oder Produktionsfreigabe.

Neu 04.10.2026: [Persönliche Firmenagenda](PERSONAL_COMPANY_AGENDA.md) mit echter zentraler Terminquelle, Mitarbeiter-/Projektzuordnung und Firmen-/Benutzer-/Rollenprüfung ersetzt die Login-Beispieltermine. Vor Anmeldung neutral, danach persönliche Tagesagenda; Firmenansicht nur ausdrücklich für ADMIN/MANAGER. Kein lokaler Ersatz bei Ausfällen. Gateway-Labor und Desktop-/Handy-Browserprüfung bestanden. Firmenmigration und neue Installer-Abnahme, Wiederholungen, externe Kalender-Synchronisierung und Offline-Agenda bleiben offen.

Neu 04.10.2026: [Zentrale Projekt-Arbeitszeiten](PROJECT_LABOR_POSTCALCULATION.md) ergänzt die Nachkalkulation um offene/freigegebene Zeiten und unveränderliche interne EUR-Kostensätze. Rollen/Firma, Dubletten, Tagesgrenzen und Stornos sind im isolierten Labor geprüft. Noch kein gemeinsamer Projektgesamtbericht oder BWA-Anschluss; Personal-Satzstamm, Mitarbeitereinstieg, weitere Kostenquellen, gesicherte Firmenmigration und Installer-Abnahme bleiben offen.

Weitere Ergänzung vom 04.10.2026: Die [zentrale Einkaufs-Nachkalkulation](PROJECT_PURCHASE_POSTCALCULATION.md) liest freigegebene Rechnungspositionen und gespeicherte Projektanteile einschließlich verteilten Fracht-/Rüst-/Beschichtungskosten ohne Kostenkopie oder Doppelzählung. Prüfbelege und geschätzte Bestellreste bleiben getrennt; Quellen und Rollen/Firma sind geprüft. Isoliertes Gateway-Labor und Browserprüfung bestanden. Vollständige zentrale Lohn-/Direktkosten-/Verbrauchsnachkalkulation, Firmenmigration und installierte Windows-Endabnahme bleiben offen.

Ergänzung vom 04.10.2026: [Bestelldateien, Lieferanten-AB und Lieferübersicht](SUPPLIER_DOCUMENT_INTAKE.md) ergänzt einen konservativen PDF-/OCR-Import für explizite Tabellenlayouts. Bestellungen werden zur Freigabe angelegt; Lieferantenbestätigungen positionsbezogen mit der versendeten Bestellfassung verglichen. Lieferübersicht, Restmengen, Originalnachweise, Mandanten-/Rollenprüfung und atomare Übernahme sind im isolierten Labor geprüft. Kalenderwochen, unbekannte Layouts, Teil-/Sammelbestätigungen und der echte Belegkorpus bleiben offen; Firmenmigration und neuer Windows-Installer sind nicht freigegeben. Eine neue automatische Projektkosten-/Nachkalkulationsübernahme ist nicht Teil dieses Pakets.

Ergänzung vom 01.10.2026: [Firmenkatalog](POSITION_CATALOG_AND_DOCUMENT_CHAIN.md) dokumentiert die geprüfte Material-/Lohn-/Transportdatenbank mit getrennten Selbstkosten und Verkaufspreisen. Der Kernweg [Angebot → zentrale Kunden-Auftragsbestätigung → vollständiger Rechnungsentwurf](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md) ist inzwischen implementiert und isoliert geprüft. Der API-Dialog verwendet echte Belege statt Simulation; Firmenmigration, Web-/Installer-Abnahme, AB-Versand, Revisionen und Teilabrechnung bleiben vor Freigabe offen.

## 1. Produktentscheidung

Ergänzung vom 01.10.2026: [Belegtexte und Briefpapier](DOCUMENT_TEMPLATES_AND_LETTERHEAD.md) ergänzt zentrale Firmen-/Kundenvorlagen und individuelle Beleganpassungen für Angebot, Kunden-AB, Rechnung und Lieferschein. Texte und Millimeterwerte werden im Beleg gespeichert; Hoch-/Querformat und vorgedrucktes Papier sind getrennt vom vollständigen digitalen Mailanhang. Migration der bestehenden Firma und authentifizierte Web-/Installer-Abnahme bleiben offen.

Bauplan Buddy wird zuerst für Bau- und Ausbaubetriebe mit projektbezogenem Einkauf, Werkstatt und Montage entwickelt. Stahlbau, Metallbau und Betriebe mit Beschichtungsleistungen bilden die erste fachliche Referenz. Diese Eingrenzung ist eine Empfehlung aus den bisherigen Anforderungen; andere Gewerke folgen nach erfolgreichem Pilot.

Der Nutzen: Von der Anfrage bis zur Schlussrechnung bleiben Mengen, Dokumente, Termine und Kosten nachvollziehbar verbunden. Das Produkt soll Büroarbeit verkürzen, Einkaufsabweichungen sichtbar machen und vor Verlustaufträgen warnen. Marktführerschaft ist ein langfristiges Ziel, kein bereits belegtes Produktmerkmal.

Erste kommerzielle Ausgabe: Windows-Programm und Web-App mit gemeinsamer zentraler Datenbasis. Mobile Browseransicht für Baustelle, Fotos, Zeiten und Lieferannahme. Native Mobil-Apps, vollständige Lohnabrechnung, eigene Finanzbuchhaltung und automatisches Auslösen von Bankzahlungen gehören zunächst nicht zum Verkaufsumfang.

## 2. Tatsächliche Ausgangslage

Bewertung aus vorhandenem Code, bisherigen Tests und bestehenden Roadmaps. Frühere Dokumente enthalten ältere lokale Betriebsstände. Kein Prozentwert zur Fertigstellung wird aus der Anzahl vorhandener Masken abgeleitet.

| Bereich | Vorhandene Grundlage | Lücke bis zur Marktreife |
| --- | --- | --- |
| Web und Desktop | Gemeinsame Oberfläche, zentrale Routen für Angebote, Projekte und Rechnungen | Alle aktiven Abläufe zentral prüfen; verbleibende lokale Quellen, Cache und Migration vereinheitlichen |
| Firmenstammdaten | Kunden/Lieferantenrollen, Adressen, Ansprechpartner, Status, Mandantentrennung | Datenbereinigung, Import, Suchqualität, Nachweise, historische Belegsnapshots |
| Einkauf | Bestellungen, Genehmigungen, Nachbestellungen, Versandprotokolle, E-Mail-Warteschlange; konservativer Bestelldatei-/Lieferanten-AB-Import mit positionsgenauem Vergleich und Lieferübersicht | Lieferantenangebote, weitere Layoutprofile, Kalenderwochen, Teil-/Sammelbestätigungen, echter Belegkorpus und produktive Importabnahme |
| Eingangsrechnung | Strukturierte UBL-/CII-Auswertung, eingebettetes ZUGFeRD-/Factur-X-CII vor PDF-Text/OCR, lokale PDF-/Bild-/Scan-OCR, konservative Dokumentklassifikation, Originalbelege, IMAP-Eingang, Schadsoftwareprüfung, Deduplizierung, Abgleich mit Bestellung und Wareneingang sowie bestätigte Fracht-/Rüst-/Beschichtungs-/Materialzuschlagsverteilung | Offizielle EN-16931-/Profilvalidierung, OCR-Qualitätsnachweis am echten Belegkorpus, weitere Kostentreiber und vollständige Steuerbehandlung |
| Eigene Lieferscheine | Teilmengen, Status, Annahme, Vorbehalte, Historie | Gesamtabnahme und Verbindung mit abrechenbaren Leistungen |
| Ausgangsrechnung | Zentraler Entwurf, gesperrte Nummernvergabe, §-13b-Prüfvermerk, unveränderliche Versand-Snapshots, serverseitiges PDF und bestätigter SMTP-Versand | Festschreibung, zentrale XML-Ausgabe, Abschläge, Schlussrechnung, Korrekturen und Mahnwesen |
| Kalkulation | LV/PDF/GAEB-/Tabellenbausteine, Kostenansätze, Zuschläge, Erfahrungswerte | Einheitlicher zentraler Rechenkern, Preisvereinbarungen, Chargenkosten und geprüfter Ist-Rückfluss |
| Planung | Gantt-, Kapazitäts-, Risiko- und Pufferbausteine | Verlässlicher gemeinsamer Datenstand, belastbarer Termin-/Materialbezug, Rollenabnahme |
| Chef-Auswertungen | Projekt-, Monats-/Jahres- und Steuerungsansichten | Einheitliche Kennzahlendefinitionen und Nachweis jeder Summe bis zum Beleg |
| Sicherheit/Betrieb | Rollen-/Mandantenprüfungen, Migrationen, isolierte Datenbanktests, Release-Werkzeuge | Vollständige Fachrechte, Wiederherstellung, Lasttests, Produktionsbetrieb und Support |

Konkrete offene Befunde aus dem aktuellen Code:

- Der Rechnungs-PDF-Dienst enthält Musterfirmendaten. Vor echten Rechnungen muss der vollständige Aussteller aus freigegebenen Firmendaten stammen.
- Der Ausgangsrechnungs-E-Mail-Dienst setzt den Status erst nach nachgewiesener SMTP-Annahme und bewahrt Snapshot, Prüfsumme, Versuche und Mailserver-ID auf. Für den Produktivnachweis fehlen noch reale SMTP-Zugangsdaten und ein Zustelltest mit der freigegebenen Absenderdomain.
- Die ältere Browser-OCR ordnete Positionen teilweise nur nach Reihenfolge zu. Der zentrale OCR-Weg verwirft inzwischen rechnerisch widersprüchliche Zeilen und verlangt anschließend den positionsbezogenen Bestellabgleich; die semantische Treffergenauigkeit muss trotzdem am echten Belegkorpus nachgewiesen werden.
- Sammelrechnungen können positionsgenau mehreren Bestellungen zugeordnet werden. Gemeinsame Fracht-, Rüst-, Beschichtungs- und Materialzuschläge bleiben bis zur bewussten Wahl eines Verteilungsschlüssels prüfpflichtig und werden danach centgenau sowie unveränderbar mit Bestellung, Projekt, Prüfer und Zeitpunkt gespeichert.
- Der vollständige Typecheck, der Produktions-Build und die definierte Beta-Testsuite sind am 15.09.2026 erfolgreich durchgelaufen.
- Der §-13b-Modus wurde für Ausgangsrechnungen ergänzt. Daraus folgt keine vollständige Umsetzung für Eingangsrechnungen, Angebote, E-Rechnungen oder Steuerbuchungen.
- Hash und Datenbankablage allein belegen keine vollständige revisionssichere Archivierung.

## 3. Architektur und Datenverantwortung

Die bestehende React-/Electron-/API-/PostgreSQL-Basis wird weiterentwickelt. Ein vollständiger Neubau oder eine weitere Zerlegung in Dienste ist zunächst nicht vorgesehen. Der vorhandene Cloud-Plan mit Frankfurt als Zielregion bleibt Planungsgrundlage; Kosten und Betriebsaufwand werden vor Beauftragung geprüft.

- Eine zentrale Quelle für freigegebene Geschäftsdaten, gleiche Regeln für Web und Desktop.
- Lokaler Modus für klar gekennzeichnete Entwürfe und Cache; verbindliche Nummern/Freigaben zentral. Konflikte werden sichtbar aufgelöst.
- Transaktionen, Wiederholschutz und Versionsprüfung für alle kaufmännischen Schreibvorgänge.
- Einheitlicher Dezimal-Rechenkern und dokumentierte Rundung für Oberfläche, API, PDF, XML und Auswertung.
- Historische Belege speichern Aussteller, Empfänger, Konditionen, Steuerfall und Positionen als unveränderlichen Freigabestand.
- Dateien mit Original, Herkunft, Version, Integritätsnachweis, Berechtigung und Aufbewahrungsstatus speichern. Änderungen an Stammdaten ändern keine alten Rechnungen.
- Ereignisse verbinden Belegänderungen mit Kosten, Planung und Auswertungen. Wiederholte Ereignisse dürfen keine Doppelbuchung verursachen.
- Interne Dienste nur über geschützte Infrastruktur erreichbar; extern gelieferte Rollen-/Mandantenheader werden nicht als Identität akzeptiert.

## 4. Arbeitspaket A – Stabilisierung und vollständiger Produktdurchgang

Priorität P0. Voraussetzung für alle folgenden Freigaben.

1. Arbeitsstand sichern und die umfangreichen vorhandenen Änderungen in nachvollziehbare Themen gliedern.
2. Alle sichtbaren Seiten erfassen: reale Datenquelle, Schreibweg, Verantwortlicher, bekannte Fehler und Testnachweis.
3. Typecheck-, Laufzeit- und Navigationsfehler beheben; unvollständige Verkaufsfunktionen aus dem freigegebenen Umfang nehmen.
4. Scheinbare Versand-/Speichererfolge und produktive Musterwerte beseitigen.
5. Referenzfirma und reproduzierbare Testdaten für Web und Desktop einrichten.
6. Automatisierte Kernprüfungen in der Auslieferung verpflichtend machen.

Abnahme: Typecheck, Build, relevante Fachtests und Kernabläufe bestehen. Kein sichtbarer Kernbutton führt zu einer Simulation oder einem unbemerkten Datenverlust.

## 5. Arbeitspaket B – Firmen, Nutzer und Zugriffsrechte

Priorität P0.

- Firma kann Kunde und Lieferant zugleich sein; mehrere Ansprechpartner, Rechnungs-/Lieferadressen und Zahlungsbedingungen.
- Import mit Vorschau, Dublettenvorschlägen und rückverfolgbarer Zusammenführung.
- Rollen: Geschäftsführung, Administration, Büro/Buchhaltung, Einkauf, Kalkulation, Projektleitung, Werkstatt/Montage, externer Prüfer.
- Rechte nach Aktion und Projektumfang: ansehen, erstellen, ändern, genehmigen, exportieren, Zahlung erfassen.
- Sensible Werte separat schützen: Einkaufspreise, interne Stundensätze, Marge, Gesamtunternehmenszahlen, Bankdaten.
- Technische Administration erhält nicht automatisch jede kaufmännische Freigabe.
- MFA für privilegierte Konten; Ein-/Austritt, Sitzungswiderruf, Vertretung und Rechteänderungen nachvollziehbar.

Abnahme: Rollenmatrix funktioniert in Oberfläche und API. Tests prüfen ausdrücklich Fremdmandant, fremdes Projekt, unzulässigen Export und entzogene Rechte.

## 6. Arbeitspaket C – Zentrale Dokumenten-Eingangsbox

Priorität P0; wichtigster neuer Nutzerablauf.

Zugang über einen sichtbaren Menüpunkt „Posteingang & Belegprüfung“. Upload, Drag-and-drop und später ein verbundenes Firmenpostfach verwenden dieselbe Verarbeitung.

1. E-Mail und Anlagen unverändert übernehmen; Absender, Empfangszeit und Nachrichten-ID erhalten.
2. Schad-/Dateiprüfung und Dublettenerkennung durchführen; Archive und Dateigrößen begrenzen.
3. Dokumenttyp erkennen: Lieferantenangebot, Auftragsbestätigung, Lieferschein, Rechnung, Gutschrift oder sonstiger Beleg.
4. Strukturierte Rechnungsdaten bevorzugen; Text-PDF lesen; erst danach OCR verwenden. Mehrere Dokumente in einer Datei getrennt zuordnen, Original erhalten.
5. Technische Projektdateien als eigene Dokumentklasse führen. STEP/STP nach ISO 10303-21 mit Original, Prüfsumme, Version, Ersteller, Projekt, Baugruppe/Position und Freigabestand speichern. Später folgen Browser-Vorschau, Revisionsvergleich und Übergabe an Zeichner, Arbeitsvorbereitung und Fertigung; die Originaldatei wird niemals durch eine Vorschau ersetzt.
6. Lieferant, Referenzen, Mengen, Einheiten, Preise, Steuerfall, Währung, Summen und Fälligkeiten extrahieren.
7. Pro Feld die Fundstelle und Unsicherheit zeigen. Links Original, rechts erkannte Werte und vorgeschlagene Zuordnung.
8. Unbekannte und widersprüchliche Angaben in eine Klärungsliste stellen. E-Mail-Inhalte sind Daten und dürfen keine Systemaktionen anweisen.
9. Eingang auch nach Verbindungsabbruch fortsetzen, ohne Beleg oder Anlage doppelt anzulegen.

Bereits umgesetzt ist der sichere Abgleich strukturierter UBL-/CII-E-Rechnungen sowie unstrukturierter PDF- und Bildbelege: Digitale PDF-Texte werden bevorzugt, gescannte PDFs und Bilder mit einem lokal gebündelten deutschen OCR-Modell gelesen. Die Klassifikation und Feldextraktion akzeptiert nur explizite Rechnungsmerkmale; Positionen werden nur vorgeschlagen, wenn Menge mal Einzelpreis rechnerisch zum Zeilenbetrag passt. Sämtliche OCR-Ergebnisse bleiben in manueller Prüfung. Admin und Projektleitung können geeignete, unverknüpfte PDF-/Bildbelege bei Fehlklassifikation mit Begründung, Bestätigung und Revisionsschutz erneut einreihen; Original, SHA-256 und Auditspur bleiben bestehen, während alte Vorschlagsdaten vor der Neuauswertung kontrolliert geleert werden. Danach erfolgen Kandidatensuche über Bestellung beziehungsweise Auftragsbestätigung, Lieferant, Währung und Betrag; Anzeige mehrerer Lieferscheine; positionsbezogener Mengen-/Preisvergleich einschließlich bereits berechneter Mengen; rechnerische Summenkontrolle und §-13b-Hinweis bei 0 Prozent. Eindeutige Einzel- und Sammelrechnungen können nach ausdrücklicher Bestätigung atomar übernommen werden. Explizit erkannte Fracht-, Rüst-, Beschichtungs- und Materialzuschläge können direkt, gleichmäßig je Bestellung oder proportional nach zugeordnetem Nettowert verteilt werden. Die Auswahl wird nicht aus Browserbeträgen übernommen, sondern serverseitig centgenau neu berechnet; Kostenart, Schlüssel, Bestell-/Projektbezug, Prüfer und Zeitpunkt werden unveränderbar gespeichert. Vor Freigabe müssen Positionssumme, Nebenkostensumme, Rechnungsnetto und Bestellanteile übereinstimmen. Original, alle Bestellrevisionen, Verknüpfung und Audit bleiben konsistent. Bei § 13b werden Nachweis, Bestätigung, Zeitpunkt und Bearbeiter gespeichert. Noch nicht umgesetzt sind weitere Verteilungsgrundlagen wie Gewicht, Fläche oder Menge sowie der bestandene statistische OCR-Qualitätsnachweis mit echten Belegen.

Erster Postfachadapter nach tatsächlich verwendetem Firmenanbieter: Microsoft 365 oder Google Workspace mit begrenzten Berechtigungen. Generischen weiteren Zugang anschließend ergänzen. Zugangsdaten werden nicht im Browser gespeichert.

Abnahme: Das ausführbare OCR-Qualitätsgate verlangt mindestens 200 anonymisierte repräsentative Belege, davon mindestens 180 Rechnungen, 20 Gegenbeispiele, 80 tatsächlich per OCR gelesene Fälle und 30 Mehrseitenbelege. Es misst Rechnungserkennung, falsch-positive Klassifikation, Kopfwerte, Geldbeträge, Positions-Trefferquote und -Präzision, technische Fehler sowie P95-Laufzeit getrennt. Die Berichte enthalten ausschließlich pseudonyme Fall-IDs und Kennzahlen, niemals Dateinamen oder extrahierte Geschäftswerte. Für die Freigabe sind unter anderem mindestens 98 Prozent Klassifikationsgenauigkeit und Rechnungserkennung, 99 Prozent Betragsgenauigkeit, jeweils 95 Prozent Positions-Rekall und -Präzision sowie höchstens 1 Prozent technische Fehler erforderlich. Keine automatische Zuordnung allein aufgrund gleicher Zeilenanzahl. Wiederholter E-Mail-Abruf erzeugt keine Dubletten. Das Werkzeug ist vorhanden; die Marktfreigabe bleibt bis zum bestandenen Lauf mit dem echten Korpus offen.

## 7. Arbeitspaket D – Mehrfachzuordnung und kaufmännischer Abgleich

Priorität P0, baut auf C und B auf.

Das Datenmodell unterstützt viele-zu-viele-Verbindungen auf Positionsebene:

- Eine Rechnung umfasst mehrere Bestellungen und Projekte.
- Eine Bestellung erhält mehrere Lieferungen und Teilrechnungen.
- Ein Lieferschein umfasst mehrere Bestellungen.
- Eine Rechnungsposition wird nachvollziehbar auf mehrere Bestellpositionen aufgeteilt.
- Lieferantenangebot und bestätigte Bestellrevision bilden die vereinbarte Preisbasis.

Prüfkette: Lieferantenangebot/Preisvereinbarung → Bestellung → Auftragsbestätigung → tatsächlicher Wareneingang/Leistungsnachweis → Rechnung → Freigabe.

Prüfungen: Artikel/Leistung, Einheit und Umrechnung, Menge, tatsächlich angenommene Menge, Rücklieferungen, bereits fakturierte Mengen, Einzelpreis, Rabatt, Zuschläge, Fracht, Währung, Steuer, Gesamtbetrag, Projekt und Belegrevision. Ein Lieferanten-Lieferschein allein bestätigt nicht den tatsächlichen Empfang.

Unbestellte Leistungen werden als ungeklärte Position erfasst; keine erfundene Bestellung. Toleranzen werden pro Abweichungsart mit verantwortlicher Freigabe definiert. Der Prüfbericht zeigt Soll, Ist, Differenz in Euro, Quelle und erforderliche Aktion.

### Rüstkosten und Beschichtung

Kostenarten: je Stück, kg, m², Stunde, Bestellung, Lieferung, Charge, Farbwechsel oder gemeinsamem Fertigungslos. Mindestberechnung, Kleinmengenzuschlag, Verpackung und Transport separat führen.

Zusammen gelieferte Ware bedeutet nicht automatisch gemeinsame Fertigung. Maßgeblich sind Vereinbarung, Charge, Farbe, Oberfläche und bestätigte Änderung. Die App schlägt eine mögliche Doppelberechnung vor, behauptet ohne Nachweis aber keine unzulässige Rechnung.

Referenzfall: Drei Bestellungen werden laut Vereinbarung in einer gemeinsamen Lackiercharge bearbeitet. Vereinbart sind einmal 150 Euro Rüstkosten. Berechnet der Lieferant dreimal 150 Euro, zeigt der Abgleich 300 Euro Differenz. Bei drei belegten separaten Rüstvorgängen kann die Rechnung dagegen passen.

Gemeinsame Kosten werden nach vereinbartem Schlüssel auf Projekte verteilt, etwa Menge, Fläche, Gewicht oder Wert. Rundungsreste werden kontrolliert verteilt; die Summe der Projektanteile entspricht exakt dem Belegbetrag.

Abnahme: Referenzfälle für Sammelrechnung, Teillieferung, Rückgabe, Gutschrift, unterschiedliche Chargen, wiederholte Rüstkosten und parallele Erfassung bestehen. Keine Doppelzählung von Kosten oder Mengen.

## 8. Arbeitspaket E – Verbindliche Rechnungen und Dokumentausgabe

Priorität P0; parallel zu C/D fachlich spezifizieren.

- Gemeinsamer Rechnungsprozess: Entwurf, fachlich geprüft, festgeschrieben, Versandauftrag, Versandstatus; Zahlungs- und Fälligkeitsstatus separat.
- Nummernkreis je Firma, Mehrbenutzerzugriff, Wiederholschutz, kein Wiederverwenden bereits vergebener Nummern.
- Abschlags-, Teil- und Schlussrechnung mit Abzug vorheriger Leistungen/Zahlungen ohne doppelte Steuer oder Erlöse; Storno und Berichtigung mit Originalbezug.
- Reguläre Steuerfälle, § 13b, weitere tatsächlich benötigte Befreiungen und gemischte Steuersätze fachlich trennen.
- §-13b-Nachweis zum maßgeblichen Leistungszeitpunkt berücksichtigen; Ausgangs-/Eingangsrechnung und XML-Kategorie konsistent abbilden. Nicht pauschal jede Bauleistung als Reverse Charge behandeln.
- Zentrale PDF- und E-Rechnungserzeugung aus identischem festgeschriebenem Datenstand, ohne Musterfirma; mehrseitige Layouts visuell prüfen.
- XRechnung/UBL und ZUGFeRD nach freigegebenem Profil; offiziellen Validator vor Ausgabe integrieren und Version dokumentieren.
- Versand mit Zustandsnachweis; „an Versanddienst übergeben“ ist von Zustellung und Zahlung zu unterscheiden.
- Ursprüngliche strukturierte Daten und Anlagen erhalten; Aufbewahrung, Zugriff und Löschsperren dokumentieren.
- Firmenweite Positionsbibliothek für wiederkehrende Arbeitszeit, Reparatur, Material, Fahrt und Pauschalen. Vorlagenänderungen dürfen bereits erfasste Belege nicht verändern.
- Zentraler Arbeitszettel mit Projekt/Kunde, Leistungsdatum, Monteur, Einsatzort, Leistungsbeschreibung, Mengen, Stunden, Preisen und gezeichneter Kundenbestätigung. Bestätigte Positionen, Unterschrift und Stammdaten-Snapshots werden unveränderlich; die versionierte PDF-Ausgabe entsteht serverseitig und der Zettel darf nur einmal abgerechnet werden.
- Übernahme bestätigter Arbeitszettel in Rechnungen ohne erneute Eingabe; Herkunft bis zur einzelnen Rechnungsposition erhalten. Mehrere Arbeitszettel in einer Sammelrechnung und PDF-/Unterschriftsausgabe folgen als eigener Ausbau.

Abnahme: Centgenaue Referenzrechnungen, gültige/ungültige Formatfälle, echte Versand-Fehlerfälle, Mehrbenutzerprüfung, visuelle PDF-Prüfung und fachliche Musterabnahme durch Steuerberatung. Ein heutiger Mock-PDF-Test allein erfüllt dieses Gate nicht.

## 9. Arbeitspaket F – Angebote und Kalkulation als Kernprodukt

Priorität P0.

- LV-Import mit Titelstruktur, Langtext, Mengen, Einheiten, Bedarfs-/Alternativpositionen, Anlagen und Nachträgen.
- Quellstand und manuelle Korrekturen erhalten; unlesbare Werte offen lassen.
- Interne Kalkulation mit Material, Verschnitt, Lohn, produktiven Stunden, Gerät, Transport, Fremdleistung, Rüst-/Stillstandskosten und Gemeinkosten.
- Einkaufskonditionen: Mengenstaffeln, Mindestkosten, Preisdatum, Gültigkeit, Rabatt und Charge.
- Deckungsbeitrag, Gewinnaufschlag und Marge eindeutig unterscheiden; fehlende Kostenbasis sichtbar melden.
- Szenarien für Preisänderung, längere Ausführung, kleinere Lose und gemeinsamen Einkauf rechnen.
- Freigabe bei Unterschreitung der Preisuntergrenze; interne Ansätze nicht in Kundendokumenten offenlegen.
- Angebotsversion → Auftrag → Projektbudget → Nachträge → Istkosten nachvollziehbar verbinden.
- Nur bestätigte Rechnungen/Zeiten als Erfahrungswerte verwenden; Quelle, Datum und Stichprobengröße anzeigen. Keine ungeprüften Vorschläge automatisch übernehmen.

Abnahme: Mindestens 50 repräsentative LVs sowie unabhängig nachgerechnete Referenzkalkulationen. Mengen, Zuschläge, Steuer und Summen stimmen zwischen Server, Oberfläche und Dokument. Mindestens zehn echte Kalkulationen im Pilot mit Zeit- und Ergebnisvergleich.

## 10. Arbeitspaket G – Projekte, Gantt und mobile Erfassung

Priorität P0 für den verkauften Umfang.

- Arbeitspakete, Meilensteine, Abhängigkeiten, Arbeitskalender, Urlaub und Feiertage.
- Basisplan und aktueller Plan, kritischer Pfad, freier/Gesamtpuffer und bewusste Reserve getrennt zeigen.
- Personal, Maschinen, Werkstatt, Montage und Nachunternehmer auf Überlastung prüfen.
- Liefertermine und fehlendes Material mit betroffenen Arbeitspaketen verbinden.
- Verschiebungen erst als Auswirkungsvorschau mit Genehmigung darstellen.
- Baustelle: Zeit, Foto, tatsächlicher Empfang, Mangel und Leistungsfortschritt einfach erfassen; Offline-Entwürfe bei Wiederverbindung konfliktbewusst übertragen.
- Nachträge, Abnahme, Restarbeiten und Dokumentstände in der Projektakte führen.
- Als gesonderten P1-Pilot die freigegebene Projektplanung mit Fotos, Clips
  und Standortwetter auf einem Fernseher erproben. [Baustellenmonitor](#baustellenmonitor-mit-zeitstrahl-medien-und-wetter).

Abnahme: Verspätete Lieferung zeigt betroffenen Termin und verbrauchten Puffer; Kapazität wird nicht doppelt vergeben. Web und Desktop zeigen denselben freigegebenen Plan.

## 11. Arbeitspaket H – Chef-Zahlen und Buchhaltungsübergabe

Priorität P0.

- Monats-/Jahresvergleich für Auftragseingang, fakturierten Umsatz, Zahlungseingänge, offene Forderungen, Verbindlichkeiten und Projektprognose.
- Bestellobligo, Wareneingang und Rechnung so ablösen, dass Kosten nicht mehrfach gezählt werden.
- Budget, Istkosten, Restkosten und erwartetes Projektergebnis; Pipeline separat als Prognose kennzeichnen.
- Netto/Brutto, Betrachtungszeitraum, Buchungs-/Leistungsdatum und Datenvollständigkeit sichtbar angeben.
- Jede Kennzahl bis zum zugrunde liegenden Beleg aufklappen; historische Monatsstände erhalten.
- Bankimport und geprüfte Zuordnung; Zahlung als erfasst kennzeichnen, solange kein Banknachweis vorliegt.
- Export für Steuerberatung einschließlich Belegverknüpfung, Kostenstellen und erforderlichen Steuerinformationen gemeinsam abnehmen.
- Eine eigene Managementauswertung nicht als amtliche oder steuerberaterseitig abgestimmte BWA ausgeben.

Fortschreibung 02.10.2026: Die zentrale Geschäftsführungsansicht mit Monats-/Jahresfilter,
Vorjahresvergleich, offenen Posten, Monatsdiagramm und ausdrücklich vorläufiger
BWA-Belegübersicht ist implementiert und über echten lokalen JWT/DB-Weg geprüft.
Kontenbestand, vollständige Kostenarten, Bankabgleich, Abschlussstände und
Windows-Installer-Abnahme bleiben offen. Details: [Zentrale Geschäftsführungsübersicht](MANAGEMENT_REPORTING.md).

Fortschreibung 03.10.2026: Kennzahlen führen jetzt über den seitenweisen Belegnachweis
zu gespeicherten Rechnungsdetails mit Positionstiteln, Langtext und Kundenreferenzen.
Kundenrechnungen können als PDF in Hoch-/Querformat geladen werden;
Lieferantenoriginale werden vor dem Download anhand von Größe und SHA-256 geprüft.
Rollen- und Firmenschutz sowie Fehlerfälle wurden über den echten JWT-Gateway geprüft.
Dies ergänzt die BWA-Vorstufe; vollständige Buchführung und Abschlussstände bleiben offen.

Weitere Fortschreibung 03.10.2026: Eine Fälligkeitsstruktur gruppiert den heutigen
offenen Kunden- und Lieferantenbestand nach Überfälligkeit und kommenden Terminen.
Jede Gruppe führt zu ihren Belegen; Netto und Brutto werden nicht verrechnet.
Desktop-Vergleichstabelle und mobile Karten wurden mit Laborbelegen geprüft.
Der Bestandsaudit bestätigt weiterhin die Lücke bei zentralen Bankbewegungen und
Teilzahlungen; die neue Ansicht behauptet deshalb keine Liquiditätsprognose.

Fortschreibung 03.10.2026, Zahlungskern: Manuelle Kunden-Teil-/Vollzahlungen sind
jetzt zentral implementiert, mit unveränderbarer Historie, begründeter Gegenbuchung,
Rollen-/Firmenschutz, Decimal-Centberechnung, Dubletten-/Überzahlungssperren und
idempotenten gleichzeitigen Anfragen. Offene Beträge und Fälligkeiten berücksichtigen
die Erfassung, fakturierter Umsatz bleibt unverändert. Echter JWT-/DB-Labortest und
mobile/desktop Browserprüfung bestanden. Bankabgleich, Lieferantenzahlungen,
Skonto/Vorauszahlungen und historische Zahlungsübernahme bleiben offen. Die neue
Migration ist nur im Wegwerflabor angewendet; Firmenpilot-Rollout und neuer
Windows-Installer benötigen weiter Backup-/Restore- und Fachabnahme.

Fortschreibung 03.10.2026, Bankimport-Prüfstufe: Zentraler UTF-8-CSV-Import mit
ausdrücklicher Prüfvorschau, Original-/SHA-256-Nachweis, Importhistorie und
unveränderbaren Buchungen ist implementiert. Stabile Buchungs-ID je Konto,
centgenaue EUR-Beträge, atomare Ablehnung widersprüchlicher/fehlerhafter Dateien,
überlappende Exporte und gleichzeitige Wiederholungen wurden über echten JWT-/DB-Weg
geprüft. Die Grenzen 500 Zeilen je Datei und 5.000 Buchungen je Firma verhindern
stilles Abschneiden; die echte Kapazitätsgrenze wurde im Wegwerflabor bestanden.
Die Prüfstufe ändert keine Rechnungen, Zahlungseingänge oder BWA-Zahlen. Keine
Bankverbindung, keine automatische Zuordnung, kein zentraler CAMT-/PDF-Import.
Fortschreibung 03.10.2026, Zuordnung vorhandener Eingänge: Positive EUR-Buchungen
können ausdrücklich mit vorhandenen, nicht korrigierten Kunden-Überweisungen
verbunden werden; Betrag und Datum müssen exakt passen. Keine zusätzliche
Zahlung und keine Änderung an Managementzahlen. LINK/UNLINK bleiben mit Grund,
Bearbeiter und Zeitpunkt erhalten. Konkurrenzschutz und Aufheben vor
Zahlungskorrektur werden in API und SQL erzwungen. Echter JWT-/DB-Weg und die
vollständige Grenze 100 Verbindungen + 100 Aufhebungen geprüft. Desktop sowie
390/320 px geprüft; Frontend 117 Suites / 764 Tests grün, Invoice-Service 65 Tests.
Nächster Schritt nach dieser Stufe: neue Bankzahlungen atomar erfassen/verknüpfen
(in der folgenden Fortschreibung umgesetzt), abweichende Datumswerte und später
Teil-/Sammelzuordnung fachlich absichern. Kein Live-Bankabruf,
keine Marktfreigabe oder neue Windows-Abnahme. Auch diese Migration ist noch nicht
auf echten Firmendaten ausgerollt. Details: [Bankimport und Zuordnung](BANK_STATEMENT_REVIEW_IMPORT.md).

Fortschreibung 04.10.2026, geprüfte neue Bankeingänge: Nach genauer Rechnungsnummer,
Restbetragsprüfung, Vermerk und ausdrücklicher Bestätigung können aktive
ADMIN/MANAGER einen noch nicht erfassten positiven EUR-Eingang an genau eine
versendete Kundenrechnung buchen. Zahlung, Quellen-Nachweis und Status sind atomar;
die Rechnung kann teilweise oder vollständig ausgeglichen werden. Umsatz bleibt
unverändert, offene Bruttobeträge aktualisieren sich. Vorhandene Eingänge werden
nicht doppelt gezählt; Ursprung bleibt nach Aufheben nachvollziehbar. Wiederholung,
konkurrierende Bank-/manuelle Erfassung, verspätete Restbetragsänderung und
absichtlicher API-Ausfall nach Zahlungsschreiben im echten JWT-/DB-Labor geprüft.
Invoice-Service 68 Tests, Desktop- und 390/320-px-Browserprüfung bestanden.
Abschließender Frontend-Lauf: 118 Suites / 777 Tests grün; Typecheck, gezieltes
ESLint und Web-/Service-Build grün. Normales Wegwerflabor vollständig bereinigt.
Sichtkontrolle führte zum kürzeren Dialogkopf und korrekten Währungsanzeigen;
Rechnungsliste wird nach dem Dialog neu geladen. Keine produktive Migration,
kein neuer Installer und keine Marktfreigabe. Bankexportprofile, Datumsabweichungen,
Sammel-/Teilzuordnung, Lieferantenzahlungen und Live-Nachweise bleiben nächste Pakete.
Abnahmeschritte: [Bankimport und Neuerfassung](BANK_STATEMENT_REVIEW_IMPORT.md).

Fortschreibung 04.10.2026, wiederverwendbare Bank-Spaltenprofile: Die zentrale
Prüfliste kann jetzt abweichende Spaltennamen mit einem gespeicherten Firmenprofil
lesen. Sechs Pflichtfelder, bis zu 26 ausdrücklich ausgelassene Zusatzspalten,
keine erfundenen Bank-IDs oder Währungsdefaults. Unveränderbare Profile und
Profilhash am Originalimport verhindern spätere stille Neuinterpretation.
Rollen/Firmen, Kapazität 50, Profilbeschädigung, gleichzeitige Wiederholung und
deferred API-Rollback im echten JWT-/Wegwerf-DB-Labor geprüft; Zahlungen und
Managementzahlen unverändert. Frontend 120 Suites / 786 Tests, Service 73 Tests
grün; abschließend sechs UI-/API-Suites / 34 Tests. Sichtprüfung 320/390 px und
Desktop führte zum kürzeren Dialogkopf und sichtbarem Speicherergebnis.
Keine Firmenmigration, Anbieter-Kompatibilitätsfreigabe oder neue Installer-Abnahme.
Echter anonymisierter Bankexport-Korpus, Datumsabweichungen, Teil-/Sammelzuordnung
und Lieferantenzahlungen bleiben offen. Details: [Firmen-Spaltenprofile](BANK_STATEMENT_REVIEW_IMPORT.md).

Abnahme: Referenzmonat wird unabhängig abgestimmt; eine Sammelrechnung erscheint genau einmal in Firmensummen und korrekt verteilt in Projekten. Rechte gelten auch für Diagramme und Exporte.

### Umsetzungsfortschritt E-Rechnungsprüfung, 22.09.2026

**Zusätzlicher Prüflauf für Ausgangsrechnungen:** Der
[Service-BW-Validator](https://erechnungsvalidator.service-bw.de/) ist bei der
aktuellen XML-Prüfkopie und bei der freigegebenen XML verlinkt. In der lokalen
Windows-Beta lässt sich die bereits geprüfte XML neben dem Link herunterladen.
Die App gleicht den Download mit dem gespeicherten Datei-Hash ab. Den Upload
stößt der Anwender selbst im Serviceportal an. Der Validator nimmt XML bis
15 MB an und prüft das Schema sowie EN 16931 und XRechnung. Die Prüfung im
Serviceportal ist ein zusätzlicher formaler Abgleich. Die verknüpften
KoSIT-Nachweise und der Freigabeprozess in Bauplan Buddy sind weiterhin
maßgeblich für die interne Freigabe.
Service-BW hat die mit dem zentralen und dem lokalen Bauplan-Buddy-Generator
erzeugten UBL-Musterrechnungen mit fiktiven Daten ohne Hinweise angenommen.
Am 17.11.2026 wurden mit fiktiven Daten auch eine zentrale §-13b-Rechnung
sowie ein Vollstorno zu § 13b und ein Teilstorno geprüft. Alle drei XML-Dateien
bestanden ohne Fehler oder Warnungen. Eine absichtlich veränderte §-13b-Datei
ohne Kunden-USt-ID wurde mit einem Fehler abgewiesen. Der Link ist auch bei
downloadbaren Voll- und Teilstorno-XMLs sowie beim technisch akzeptierten
Teilstornoentwurf verfügbar.

**§ 13b in der lokalen Windows-Version, 17.11.2026:** Im Rechnungsentwurf
bestätigt der Bearbeiter § 13b, erfasst einen Nachweis und hinterlegt die
deutschen USt-IdNrn. von Aussteller und Empfänger. Die Auswahl setzt den
Steuersatz auf null und trägt den Hinweis zur Steuerschuldnerschaft ein.
Die XRechnung enthält die Steuerkategorie AE, beide USt-IdNrn. und den
Beleghinweis. Die interne Nachweisreferenz bleibt im Rechnungsstand.
Ein alter Freitexthinweis ersetzt die Bestätigung nicht. Die Windows-Probe
mit fiktiven Daten bestand mit derselben XML sowohl in KoSIT als auch bei
Service-BW. Beide Prüfläufe bestätigten die Rechnung.

**Umsatzsteuerrundung in der zentralen Belegkette, 17.11.2026:** Die Positionen
werden weiterhin netto einzeln auf Cent gerundet. Der zentrale Angebotsversand,
neue Auftragsbestätigungen und ihre Rechnungen verwenden dieselbe Umsatzsteuer
auf der Summe der Nettozeilen pro Steuersatz. Die Berechnungsregel wird am
Auftrag gespeichert. Bereits gespeicherte Belegstände behalten ihre Originalwerte.
Weichen die Beträge eines bereits versendeten Angebots ab, zeigt die App vor
der Anlage einer Auftragsbestätigung einen Hinweis. Im Referenzfall ergeben
300 Positionen zu 0,03 € genau 9,00 € netto, 1,71 € Umsatzsteuer und 10,71 € brutto.
KoSIT und Service-BW haben dieselbe synthetische XRechnung ohne Fehler und
Warnungen akzeptiert. KoSIT hat den archivierten Rundungsfall mit 3,00 € Steuer
wie erwartet abgewiesen. Die Abnahme in der Firmeninstallation steht aus.

**Rundung bei Abschlägen, 17.11.2026:** Vorschau und Server prüfen den
Steuerbetrag eines neuen Abschlags zusammen mit der Steuer aller aktiven
Abschläge. Ein zu hoher Betrag wird vor der Anlage erklärt. Erfolgreich
angelegte Abschlags- und Schlussrechnungen zeigen ihre Rechnungsnummer in der App.

**Zahlungsabgleich für Schlussrechnungen, 17.11.2026:** Die Auftragsbestätigung
zeigt offene, teilweise bezahlte und vollständig bezahlte Abschläge. Der
Schlussrechnungsentwurf zieht vollständig ausgeglichene Abschläge mit gebuchten
Zahlungen vor dem erfassten Datum der Leistungsausführung ab. Der Abgleich
speichert den Rechnungsbezug und die Buchungsnachweise. XML und PDF zeigen
Netto, Umsatzsteuer und Brutto des Abzugs. Bei der Ausgabe, Freigabe und vor
dem Versand wird der Zahlungsstand erneut geprüft. Offene Restbeträge und
Korrekturen brauchen einen gesonderten Abgleich.
Geprüft in isoliertem PostgreSQL mit Teilzahlungen und Rücknahme einer Zahlung.
KoSIT und Service-BW akzeptierten zwei fiktive Schlussrechnungen mit
Regelbesteuerung bzw. § 13b ohne Fehler oder Warnungen. Die Firmenabnahme steht aus.
[§ 14 Abs. 5 UStG](https://www.gesetze-im-internet.de/ustg_1980/__14.html)

**Zahlungsnachweis bei Schlussrechnungsentwürfen erneut abgleichen:** In
„E-Rechnung prüfen“ zeigt die App den gebuchten Zahlungsstand je Abschlag.
Nach einer korrigierten Buchung oder bei einem Altentwurf kann der Nachweis
gespeichert werden, wenn Leistungsdatum, Abschlagsabzug und Belegsummen
zusammenpassen. Die Änderung wird mit dem vorherigen Nachweis protokolliert.
Eine frühere XML-Prüfkopie bleibt als älterer Stand im Verlauf.
In PostgreSQL wurden zwei Umbuchungen, die Wiederherstellung eines Altentwurfs,
Wiederholungen und zwei echte KoSIT-Prüfkopien getestet. Die Firmenabnahme steht aus.

**Korrigierte Beträge im Schlussrechnungsentwurf übernehmen:** Bei wirksam
stornierten Abschlägen ohne offenen Erstattungsbetrag berechnet der Server den
Abzug und Zahlbetrag neu. Die Vorschau zeigt alt und neu vor dem Speichern.
Der Schritt ist auf unversendete Entwürfe vor Freigabe und Zahlung begrenzt.
Alte und neue Summen sowie der bisherige Zahlungsnachweis werden protokolliert.
Neue XML-Prüfkopien verwenden die korrigierten Summen. Ungeklärte Erstattungen
bleiben im Zahlungsabgleich. Teilweise bezahlte und vollständig unbezahlte,
versendete Abschläge werden im nachfolgenden Stand vom 21.11.2026 behandelt.
Die Datenbankmigration und zwei Musterfälle mit verbleibendem bzw. ohne
verbleibenden Abschlag wurden in PostgreSQL und mit KoSIT geprüft.
Das Einspielen und die Abnahme in der Firmeninstallation stehen aus.

**Zahlung am Leistungstag mit Uhrzeitnachweis:** Beim Anlegen der
Schlussrechnung und beim erneuten Zahlungsabgleich erfasst der Bearbeiter
die Uhrzeit des letzten Zahlungseingangs an diesem Tag, den Zeitpunkt der
Leistungsausführung und die Referenz zu beiden Belegen. Der Abzug verlangt
vollständig gebuchte Abschläge und eine eindeutige zeitliche Reihenfolge in
deutscher Ortszeit. Die Referenz wird mit den betroffenen Buchungen im Belegstand
gespeichert. Eine Neubuchung am selben Tag erfordert einen erneuten Nachweis.
Gleiche oder mehrdeutige Uhrzeiten bleiben zur Prüfung. [§ 14 Abs. 5 UStG](https://www.gesetze-im-internet.de/ustg_1980/__14.html)
In PostgreSQL wurden Zahlung, Neubuchung und erneuter Nachweis geprüft.
Beide synthetischen XML-Prüfkopien wurden von KoSIT akzeptiert. Die interne
Nachweisreferenz wird im Rechnungsstand gespeichert.

**Abschläge und Übernahme der Restforderung, Stand 21.11.2026:**
Die zentrale Auftragsabrechnung kann aus teilweise bezahlten und vollständig
unbezahlten, versendeten Abschlägen einen Schlussrechnungsentwurf erzeugen. Abgezogen werden die tatsächlich vor
Leistungsausführung vereinnahmten Netto-, Steuer- und Bruttobeträge.
Für Eingänge am Leistungstag sind Uhrzeiten und Belegnachweis erforderlich.
Die geprüfte Ansicht ist an den aktuellen Zahlungsstand gebunden.

Die Migration `20261119010000_order_advance_transfers` und ihre Erweiterung
`20261121010000_unpaid_order_advance_transfers` verknüpfen die offene
Restforderung jedes betroffenen Abschlags eindeutig mit der Schlussrechnung.
Im Entwurfszustand bleibt sie beim ursprünglichen Abschlag offen. Ab Freigabe
sind weitere Zahlungserfassungen auf diesem Abschlag gesperrt; nach Versand
weist die Auswertung die Forderung nur noch bei der Schlussrechnung aus.
Bisherige Zahlungseingänge und Originalbeträge bleiben erhalten. Die
Geschäftsführungszahlen und ihr Belegnachweis enthalten eine datierte
Umbuchung, damit fakturierte Beträge nicht doppelt gezählt werden.
PDF und XML nennen die ursprüngliche Abschlagsrechnung und erklären,
dass ihre Restforderung im Zahlbetrag enthalten ist.

Ändert sich eine Teilzahlung vor Freigabe, wird die Ausgabe gesperrt.
Der bestätigte Zahlungsabgleich berechnet Entwurf und vorgemerkte
Restforderung gemeinsam neu und protokolliert alte und neue Werte.
Geprüfte Muster: Auftrag 1.190,00 EUR, Abschlag 357,00 EUR, Eingang
120,00 EUR: Abzug 100,84 EUR netto / 19,16 EUR Steuer; übernommene
Restforderung 237,00 EUR; Schlussrechnung 1.070,00 EUR.
Bei § 13b: Auftrag 1.000,00 EUR, Abschlag 300,00 EUR, Eingang 120,00 EUR,
Restübernahme 180,00 EUR und Schlussrechnung 880,00 EUR.
Beide XML-Prüfkopien wurden von KoSIT akzeptiert. Migration, tatsächliche
HTTP-Routen, zusätzliche Zahlung, Zahlungsrücknahme, Entwurfsabgleich,
Freigabe, offene Posten und Endzahlung wurden in separatem PostgreSQL geprüft.
Der Versandstatus wurde nur in Testdatensätzen nachgestellt; keine E-Mail
wurde verschickt. Die Muster-PDFs wurden gerendert und visuell geprüft.

**Erweiterung für vollständig unbezahlte Abschläge, 21.11.2026:** Ohne
Zahlungseingang bleibt der Abzug null; die vollständige offene Forderung wird
separat gespeichert und auf die Schlussrechnung übertragen. Sie wird weder
als Zahlung noch als vereinnahmte Umsatzsteuer ausgegeben. Abschlagsentwürfe
und erst nach dem Leistungsdatum ausgestellte Abschläge bleiben gesperrt.
Bei der nachträglichen Erfassung eines ersten Eingangs vor Leistungsausführung
und dessen Rücknahme aktualisiert der bestätigte Abgleich vor Freigabe
Zahlbetrag und Restübernahme zusammen. Auch Kombinationen
aus unbezahlten und teilweise bezahlten Abschlägen wurden geprüft.
Vier isolierte PostgreSQL-Fälle (jeweils 19 % und § 13b, einzeln und kombiniert)
prüften echte HTTP-Routen, Rollen, veraltete Prüfstände, erste Zahlung,
Korrektur, Entwurfsabgleich, Freigabe, offene Posten und Endzahlung.
Alle vier XML-Prüfkopien wurden von KoSIT angenommen; die Muster-PDFs wurden
gerendert und visuell geprüft. Der Versand wurde ausschließlich als
Testdatensatz nachgestellt, ohne E-Mail-Versand.

**Zahlungen nach Leistungsausführung in der Schlussrechnung.** Ein Zahlungseingang
auf einem versendeten Abschlag kann zwischen Leistungstag und dem Datum der
Schlussrechnung berücksichtigt werden. PDF und XML unterscheiden Zahlungen
vor und nach Leistungsausführung. Die Angaben zum vorab vereinnahmten
Netto- und Steuerbetrag enthalten ausschließlich die Vorauszahlung.
Der technische Zahlbetrag berücksichtigt beide Eingänge.
Der ursprüngliche Zahlungseintrag bleibt auf seiner Rechnung erhalten.
Offene Restbeträge gehen mit dem Versand auf die Schlussrechnung über.

Wird der Eingang erst nach Erstellung des Entwurfs erfasst, führt ein
bestätigter Abgleich die Summen und die Restübernahme gemeinsam nach.
Bei Eingängen nach dem Rechnungsdatum verlangt die App eine Prüfung des
Rechnungsdatums und des Zahlungsbelegs. Nach Freigabe schützt die Migration
`20261121020000_post_service_advance_receipts` die verwendeten Zahlungen auch
bei vollständig ausgeglichenen Abschlägen ohne Restforderung.
Vier isolierte PostgreSQL-Fälle mit 19 % und § 13b prüften Teilzahlung,
kombinierte Eingänge, Entwurfsabgleich, die Sperre nach Freigabe und den
vollständigen Ausgleich eines Abschlags oder des gesamten Auftrags. Alle
vier E-Rechnungen wurden von KoSIT angenommen. Der
Versandstatus wurde im Test nachgestellt.

Offen bleiben Rückabwicklung bereits freigegebener Schlussrechnungen mit
verrechneten Eingängen oder Restforderungen und die fachliche Firmenabnahme.
Backend, Migration und Client wurden im Entwicklungsprojekt geprüft;
Firmeninstallation und installierte Desktop-App sind noch gesondert zu aktualisieren.
[§ 14 Abs. 5 UStG](https://www.gesetze-im-internet.de/ustg_1980/__14.html)

Direkte UBL-/CII-Rechnungen aus Upload oder E-Mail laufen vor einer Übernahme durch KoSIT Validator 1.6.3 mit XRechnung-Konfiguration 2026-08-31 und CEN-Regeln 1.3.16. Für Hybridrechnungen prüft Mustang 2.26.0 die vollständige ZUGFeRD-/Factur-X-PDF einschließlich Container statt nur des eingebetteten XML. Ergebnis, Regelstand, Hash des jeweils geprüften Originals und beide Prüfberichte werden append-only gespeichert. Eine fehlende, abgewiesene oder hash-fremde Prüfung sperrt die Übernahme serverseitig; XML- und HTML-Bericht sind in der Prüfansicht abrufbar. Der reproduzierbare, SHA-256-gepinnte Referenzkorpus aus der Apache-2.0-lizenzierten offiziellen KoSIT-Testsuite und dem öffentlichen ZUGFeRD-Korpus wurde mit je zehn UBL-, CII- und ZUGFeRD-Fällen bestanden. Elf erwartete Ablehnungen wurden korrekt erkannt; Entscheidungs- und Nachweisgenauigkeit lagen bei 100 Prozent, die technische Fehlerrate bei null und die P95-Laufzeit bei 8.098 ms. Noch offen sind die zusätzliche Pilotabnahme mit anonymisierten realen Firmenbelegen und der produktive Rollout. Entgegenstehende ältere Bestandsformulierungen sind entsprechend als überholt zu lesen.

## 12. Arbeitspaket I – Betrieb, Datenschutz und Auslieferung

Priorität P0; ab Beginn mitführen.

- Getrennte Entwicklungs-, Test- und Produktionsumgebungen; versionierte Infrastruktur, Geheimnisverwaltung und Kostenalarme.
- Automatische Backups für Datenbank und Dateien, getrennte Sicherung und geprobte Wiederherstellung.
- Vorgeschlagene Betriebsziele: RPO höchstens 15 Minuten, RTO höchstens vier Stunden, Verfügbarkeit nach Pilot 99,9 Prozent monatlich. Erst nach Messung als vertragliches Versprechen übernehmen.
- Überwachung für Fehler, langsame Anfragen, Postfachabruf, OCR-Warteschlange, Belegverarbeitung, Versand und Speicher.
- Sichere Updates und signierter Windows-Installer; ältere Desktop-Versionen gegen neue API und Migrationen prüfen.
- Rückrollverfahren einschließlich Datenbankschema planen; Datensicherung ist nicht automatisch ein schneller Rollback.
- Datenschutzunterlagen, Auftragsverarbeitung, Unterauftragnehmer, Lösch-/Aufbewahrungsmatrix, Datenexport und Incident-Verfahren fachlich prüfen.
- Verfahrensdokumentation für Belegerfassung, Prüfung, Änderung, Archivierung und Betrieb.
- Supportzugriffe zeitlich und sachlich begrenzen und protokollieren.
- Sicherheitsprüfung vor Veröffentlichung mit Schwerpunkt Mandantentrennung, Uploads, Authentifizierung, Exporte und Desktop-Brücke.

Abnahme: Praktische Restore- und Rollback-Übung, Alarmtest, Lasttest, Update-Abnahme und keine offenen kritischen/hohen Sicherheitsbefunde im freizugebenden Umfang.

## 13. Arbeitspaket J – Verkauf und erfolgreicher Kundeneinsatz

Priorität P0 für Markteinführung, ohne Feature-Ausweitung.

- Drei bis fünf passende Pilotbetriebe gewinnen; Referenzprozesse und Erfolgsmessung vorher vereinbaren.
- Ersteinrichtung mit Firmenimport, Rollen, Briefkopf, Kostenansätzen, Postfach und Nummernkreisen führen.
- Preis- und Paketmodell anhand tatsächlichem Nutzen und Betriebs-/OCR-/Supportkosten kalkulieren; keine Preise ohne Erprobung versprechen.
- Testvertrag, Leistungsbeschreibung, Kündigung, Datenmitnahme, Supportwege und Reaktionszeiten vorbereiten.
- Kurze Anleitungen direkt am Prozess, Beispielbetrieb mit deutlich erkennbaren Testdaten, Support-Wissensbasis.
- Kennzahlen messen: Bearbeitungszeit je Rechnung, Zuordnungskorrekturen, erkannte bestätigte Abweichungen, Angebotszeit und regelmäßige aktive Nutzung.
- Wettbewerb und Zahlungsbereitschaft mit Kundeninterviews und überprüften Produktvergleichen untersuchen. Keine Behauptung „einzigartig“ ohne Nachweis.

Abnahme: Pilotnutzer schaffen die Kernaufgaben ohne Entwicklerhilfe; Datenexport und Kündigungsablauf sind getestet; Kosten je aktivem Kunden und Supportaufwand sind bekannt.

## 14. Reihenfolge, Aufwand und Verantwortliche

Grobe Planungsschätzung, kein Liefertermin und kein Anbieterangebot. Voraussetzungen: zwei erfahrene Vollzeitentwickler, zusätzliche QA-/Betriebsunterstützung und wöchentlich verfügbarer Fachanwender. KI-Unterstützung ersetzt keine unabhängige Fachabnahme.

| Abschnitt | Inhalt | Grober Zeitkorridor | Hauptverantwortung |
| --- | --- | --- | --- |
| 1 | Bestandsabnahme, Fehlerbehebung, Referenztests, Umfang festlegen | 2–3 Wochen | Technik + Produktverantwortlicher |
| 2 | Zentrale Daten, Rechte, Dokumentbasis und verbindlicher Rechenkern | 3–5 Wochen | Backend + Frontend + QA |
| 3 | Posteingang, Mehrfachzuordnung, Konditionen und Rüstkostenprüfung | 5–8 Wochen | Technik + Einkauf/Büro |
| 4 | Rechnungsabschluss, E-Rechnung, Angebots-/Kalkulationsintegration | 5–8 Wochen | Technik + Kalkulation + Steuerberatung |
| 5 | Planung, Auswertungen, Migration und Web-/Desktop-Abnahme | 3–5 Wochen | Technik + Projektleitung + QA |
| 6 | Kontrollierter Firmenpilot, Betriebserprobung und Fehlerbehebung | 4–6 Wochen | Pilotkunden + Support + Betrieb |

Einige Arbeiten können nach klaren Schnittstellen überlappen. Gesamtkorridor zur Planung: ungefähr fünf bis acht Monate mit dieser Besetzung; nach Abschnitt 1 neu schätzen. Bei einer einzelnen umsetzenden Person entsprechend länger. Ein eingeschränkter interner Pilot kann früher starten, wenn dessen eigenen Abnahmekriterien erfüllt sind.

Kostenplanung: Personalaufwand je Arbeitspaket + Infrastruktur + Postfach/OCR/Versand + Signierung + externe Fach-/Sicherheitsprüfung + Pilotbetreuung; zusätzlich 20–30 Prozent Planungsreserve. Konkretes Budget erst aus Tagessätzen, Angebotsdaten, Lastannahmen und gewünschtem Funktionsumfang ableiten.

Für jedes Ticket werden Verantwortlicher, Abhängigkeit, Beispielbeleg, Fehlerfälle, Abnahmetest und Nachweislink erfasst. Umsetzung abgeschlossen, technisch getestet, fachlich abgenommen und veröffentlicht sind vier unterschiedliche Zustände.

## 15. Verbindliche Freigabe zur Veröffentlichung

Alle folgenden Punkte müssen für den angebotenen Funktionsumfang erfüllt sein:

1. Keine offenen Fehler mit Datenverlust, falschen Finanzsummen, Rechteumgehung oder falscher Erfolgsmeldung.
2. Durchgängiger Referenzfall: Kunde → LV → Kalkulation → Angebot → Projekt → Bestellung → Sammellieferung → Sammelrechnung → Prüfung → Projektkosten → Ausgangsrechnung → Zahlungsauswertung.
3. Finanz-/Steuerreferenzen und E-Rechnungsvalidierung erfolgreich; fachliche Freigabe dokumentiert.
4. Web und Desktop bestehen dieselben Geschäfts- und Konflikttests.
5. Repräsentative Dokumentkorpora sowie Last-, Wiederholungs- und Abbruchfälle bestehen.
6. Migration mit Datenkopie, Vollständigkeitsabgleich und Rückfallplan abgenommen.
7. Backup-Wiederherstellung und Update/Rollback praktisch erfolgreich.
8. Mehrwöchiger Pilot einschließlich Monatsabschluss ohne offene kritische/hohe Fehler; sonst Pilot verlängern.
9. Support, Datenschutzunterlagen, Verträge, Betriebsverantwortlicher und Kundendatenexport verfügbar.

Null Fehler lassen sich nicht seriös garantieren. Freigabekriterien, Überwachung und schnelle Fehlerbehebung machen das verbleibende Risiko kontrollierbar. Ein grüner Build allein ist keine Marktfreigabe.

## 16. Konkreter Start: die ersten zehn Arbeitstage

1. Arbeitsstand sichern, Umfang und Referenzfirma festhalten.
2. Aktive Wege und Datenquellen inventarisieren, bekannte Typecheck- und Laufzeitfehler reproduzieren.
3. Falsche Versandmeldungen, Muster-Aussteller und widersprüchliche Speicherwege beheben.
4. Rollenmatrix und unveränderlichen Belegstand spezifizieren.
5. Dezimal-/Rundungsregeln und unabhängige Referenzwerte festlegen.
6. Datenmodell für Eingangsdokument, Zuordnung, Charge, Kostenregel und Kostenverteilung entwerfen.
7. Testfälle für drei Bestellungen, gemeinsame Lieferung und Rüstkosten erstellen.
8. Posteingangsoberfläche mit Originalansicht und positionsweiser Zuordnung konkretisieren.
9. Ersten vollständigen Upload-/Abgleichdurchgang technisch nachweisen.
10. Ergebnisse mit Büro/Kalkulation prüfen, Aufwand aktualisieren und nächste Umsetzungspakete freigeben.

Diese zehn Tage sind ein Arbeitsplan, keine Zusage, dass der gesamte neue Posteingang danach produktionsreif ist.

## 17. Quellen und bestehende Detailpläne

Projektbasis: PRODUCTION_ROLLOUT_BAUPLANBUDDY.md, PRE_RELEASE_FINANCE_CALCULATION_GATE.md, OFFER_LV_CALCULATION_ROADMAP.md, QUOTE_PIPELINE_CAPACITY_ROADMAP.md und COMPLIANCE_AND_BANKING_ROADMAP.md. Dieser Masterplan ordnet sie; vorhandene technische/fachliche Gates bleiben gültig. Widersprüchliche ältere Fertigmeldungen werden durch aktuellen Nachweis aufgelöst.

Aktuelle externe Referenzen, geprüft am 10.09.2026:

- [BMF: E-Rechnung](https://www.bundesfinanzministerium.de/Content/DE/FAQ/e-rechnung.html): Die allgemeine Übergangsfrist zur Ausstellung sonstiger Rechnungen endet grundsätzlich Ende 2026; bei Vorjahresumsatz bis 800.000 Euro besteht eine Verlängerung bis Ende 2027. Anwendungsbereich und weitere Ausnahmen vor produktiver Freigabe prüfen. Das begründet die hohe Priorität strukturierter Rechnungen.
- [§ 14 UStG](https://www.gesetze-im-internet.de/ustg_1980/__14.html): Rechnungspflichten.
- [§ 13b UStG](https://www.gesetze-im-internet.de/ustg_1980/__13b.html) und [§ 14a UStG](https://www.gesetze-im-internet.de/ustg_1980/__14a.html): Reverse Charge und besondere Rechnungsangaben.
- [§ 14b UStG](https://www.gesetze-im-internet.de/ustg_1980/__14b.html): Aufbewahrung; weitere einschlägige Regeln in der Aufbewahrungsmatrix berücksichtigen.
- [DSGVO, insbesondere Artikel 32](https://eur-lex.europa.eu/eli/reg/2016/679/oj): Sicherheit, Wiederherstellbarkeit und regelmäßige Wirksamkeitsprüfung.

Konkrete Formatversionen, Hostingpreise und Anbieterbedingungen werden bei ihrer Umsetzung erneut geprüft; ältere Versionsangaben aus Projektdateien werden nicht ungeprüft übernommen.

</details>


UI-Nachlauf vom 08.11.2026: Die Seitensuche heißt einheitlich „Suchen“.
Suchsymbol, Eingabetext und Leeren-Schaltfläche stehen ohne Überlappung
nebeneinander. Vorschläge öffnen passende App-Seiten; es werden keine
Demo-Kunden oder Demo-Rechnungen als Firmendaten angezeigt. Auswahl mit
Maus beziehungsweise Pfeiltasten und Enter, Escape, Leeren und die mobile
Menüschließung sind geprüft. Das Dropdown bleibt innerhalb des mobilen Menüs.
Die allgemeine Eingabepolsterung ist gegenüber dem Symbolabstand eines
Suchfelds nachrangig; die Seitensuche zeigt einen gemeinsamen Fokusrahmen.
