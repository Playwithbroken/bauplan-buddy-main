# Desktop Beta Import Graph

> **Importgraph-Momentaufnahme mit Verlauf.** Heutiger Umfang und Importpruefung
> stehen im [Produktumfang](BETA_PRODUCT_SCOPE.md) und dessen Quellzuordnung.
> Einstieg: [Dokumentation](README.md).

## Betriebsmodus-Grenze vom 12.10.2026

Nachfolgende Projekt-Haertung: Der Projektservice laedt die alte lokale
Speicher-/Queue-Implementierung nur noch bei explizit lokalen Aufrufen.
Zentraler Zugriff hat keinen Dexie-Fallback und schreibt dort keinen Cache.
Der konservative Graph folgt weiter beiden Pfaden einschliesslich Typimporten;
ein kleinerer Bundleumfang wurde nicht behauptet oder gebaut. Der bestehende
Projekt-Query-Hook ist nun explizit zugeordnet (114 statt 113 Produktquellen).
Vier direkte Projekt-Suiten ergaenzen die Beta auf 152 Suiten; ein bestehender
Hook-Test wurde dafuer aus den nun 80 Legacy-Suiten uebernommen. Siehe
[Projekt-/Kontowechsel-Grenzen und offene Backend-Vertraege](BETA_PRODUCT_SCOPE.md).

Die gemeinsame Web-/Desktop-Oberflaeche verwendet jetzt aktive Kontoseiten
unter `src/components/auth/`: `CompanyRegistrationPage`, `PasswordRecoveryPage`
und `PasswordResetPage`. Die bisherigen drei Seitendateien sind nur noch
Kompatibilitaets-Exporte, nicht der normale Einstieg. Ihre drei State-Hooks
sind bewusst aktive Kontoverwaltung, keine pauschal entsperrte Quarantaene.
Lokale Registrierung und zentrale Firmenregistrierung bleiben erhalten.
Formular-Submit prueft dieselbe zentrale Freigabe wie der sichtbare Knopf;
Enter oder ein synthetisch aktivierter Knopf umgehen sie nicht.

Zentrale Angebote und Projekte laufen ueber
`src/components/modules/CentralWorkspacePage.tsx`. Nur bei
`VITE_USE_API=true` und nach der Sitzungspruefung werden die jeweils
benoetigten Arbeitsbereiche dynamisch geladen. Die Grenze gilt fuer Web und
Desktop gleich; die bisherigen lokalen Projekt-/Angebotsbereiche bleiben
unveraendert. Es werden keine Fachfunktionen kopiert oder entfernt.

Die bestehenden zentralen Projekt-/Angebotsseiten sind noch
Kompatibilitaets-Implementierungen, keine vollstaendig migrierten neuen Module.
Das Scope-Gate erlaubt deshalb genau zwei Importkanten aus genau dieser
Bruecke. Ein AST-Abgleich sperrt zusaetzliche, direkte, variable oder
duplizierte Seitenimporte sowie neue nicht gepruefte Bruecken-Abhaengigkeiten.
Direkte alte Seitenimporte aus `WebApp.tsx` bleiben gesperrt. Der einzige
neue Dokument-Ausnahmepfad ist der explizite Changeset-Gruppierungsplan:
Datei-Inventar ist kein Laufzeitimport. Andere Quarantaene-Sperren bleiben
erhalten. Diese Build-Grenze ersetzt keine serverseitigen Berechtigungen.

Pruefwege: `npm.cmd run scope:desktop-beta` fuehrt den gezielten Lint-Lauf,
fuenf AST-Schutztests und die Scope-Pruefung aus. Die zwei neuen Beta-Suiten
pruefen zusaetzlich neun Laufzeitfaelle der Bruecke und acht Kontoseitenfaelle,
einschliesslich lokaler Registrierung, E-Mail-Bestaetigung, gesperrter
Registrierung und Passwort-/Einladungs-Setup. Es wurden nur synthetische
Provider-/Sitzungsdaten verwendet, keine echten Konten oder E-Mails.

Nachfolgende Zuordnung am 12.10.2026: Der getrennte
Import-Closure-Releasecheck besteht jetzt fuer 380 Quelldateien im Graphen.
Die zuvor 113 nicht zugeordneten erreichbaren Aenderungen sind einzeln in
elf [Produktbereiche](BETA_PRODUCT_SCOPE.md) mit 66 bestehenden Testsuiten
und ausdruecklichen Pruefluecken aufgeteilt. 57 dieser Suiten waren ebenfalls
noch nicht im historischen Changeset-Plan enthalten und sind nun zugeordnet.
14 neue Schutztests pruefen unter anderem unbekannte Importe im echten CLI,
Basis-/Backend-Changeset-Ueberschneidungen und Windows-Pfad-Aliasse.
Keine automatische Ableitung der Allowlist aus dem Importgraphen.
Alle 148 verbindlichen Beta-Suiten muessen nun zugleich Teil der exakten
Kandidatenliste sein; ein vergessener Testpfad laesst den Abgleich scheitern.

Das Inventar nennt auch bereits eingebundene Kompatibilitaets-Abhaengigkeiten.
Ein Eintrag aktiviert keine neue Route und hebt keine Quarantaene auf.
Der explizite Tooling-Inventarpfad ist als reine Metadatenreferenz im Scope-
Check zugelassen, genauso wie der dokumentierte Changeset-Plan. Die aktiven
Zentralmodul-Grenzen bleiben unveraendert. Reale DB-/JWT-, Windows- und
Versand-Abnahme sowie direkte Tests der benannten Altpfade bleiben offen.

Stand: `0.0.2-beta.17`, 10.07.2026

## Normaler Einstieg

Der sichtbare Produktpfad startet ueber:

- `src/main.tsx`
- `src/App.tsx`
- `src/WebApp.tsx`

`App.tsx` trennt nur zwischen normalem Produktpfad und Desktop-Recovery. Im
Normalfall wird `WebApp.tsx` gerendert. `DesktopBootstrapApp` bleibt der
Wiederherstellungs-/Ausweichpfad und ist nicht die normale
Benutzeroberflaeche.

Notfall-/Bootstrap-Fallbacks unter `src/bootstrap/*` sind kein normaler
Produktpfad. Das Scope-Gate blockiert Bootstrap-Imports aus `main.tsx`,
`App.tsx`, `WebApp.tsx`, `routePreloader.ts` und
`performanceOptimizationService.ts`, damit ein Recovery-Helfer nicht
versehentlich zur sichtbaren Desktop-Beta-Oberflaeche wird.

## Runtime- und Capability-Schicht

Desktop- und Web-Faehigkeiten laufen ueber:

- `src/utils/runtime.ts`
- `src/utils/appCapabilities.ts`

`appCapabilities.ts` ist die zentrale Abfrage fuer lokale Desktop-Faehigkeiten:

- lokale Datei-API vorhanden
- lokale Dateien lesen
- lokale Dateien schreiben
- Dokumente importieren
- Dokumente verlinken
- Dokumente oeffnen
- Dokumentdateien aus Backups wiederherstellen
- Desktop-Update-Check ausfuehren

Der sichtbare `WebApp.tsx`-Pfad fragt diese Faehigkeiten ab, statt lokale
Datei- oder Update-Aktionen nur anhand verstreuter `window.desktop`-Checks zu
rendern. Dadurch bleibt die Web/Desktop-Verbindung explizit: Desktop nutzt den
local-first Adapter, Web faellt ohne Desktop-Preload nicht versehentlich in
lokale Dateiaktionen.

## Sichtbare Beta-Routen

`WebApp.tsx` enthaelt fuer die lokale Desktop-Beta nur diese Routen:

- `/login`
- `/dashboard`
- `/projects`
- `/customers`
- `/quotes`
- `/invoices`
- `/calendar`
- `/documents`
- `/settings`

Alle unbekannten Routen gehen zurueck auf `/dashboard`.

## Preload-Scope

`src/utils/routePreloader.ts` ist auf denselben sichtbaren Beta-Scope
reduziert:

- Dashboard
- Projekte
- Kunden
- Angebote
- Rechnungen
- Kalender
- Dokumente
- Einstellungen

Die Desktop-Beta rendert diese Routen ueber die lokale `WebApp.tsx`-Shell.
Deshalb importiert der Preloader keine alten `src/pages/*`-Chunks mehr,
sondern akzeptiert nur die gueltigen Beta-Routen. Auch
`performanceOptimizationService.ts` darf keine alten `src/pages/*`-Chunks mehr
vorausladen. Legacy-/Demo-Routen duerfen dort nicht mehr auftauchen.

## Navigations-Scope

Auch indirekte Einstiegspunkte bleiben auf denselben Beta-Scope begrenzt:

- `src/components/GlobalCommandMenu.tsx`
- `src/components/search-form.tsx`
- `src/components/layout/QuickActionsMenu.tsx`
- `src/components/AppSidebar.tsx`
- `src/components/GlobalShortcutListener.tsx`
- `src/components/LayoutWithSidebar.tsx`
- `src/components/SearchBar.tsx`
- `src/components/search/GlobalSearch.tsx`
- `src/components/search/GlobalSearchModal.tsx`
- `src/components/mobile/MobileMenu.tsx`
- `src/components/mobile/MobileSearchDialog.tsx`
- `src/components/ui/CommandBar.tsx`
- `src/components/ui/keyboard-shortcuts-panel.tsx`
- `src/components/dashboard/useDashboardPageState.ts`
- `src/services/keyboardShortcutService.ts`
- `src/services/searchService.ts`

Diese Komponenten duerfen keine direkten Links mehr auf Legacy-Routen wie
Analytics, BWA, Chat, Lieferscheine, Auftragsbestaetigungen, Lieferanten,
Teams, Beschaffung, Ressourcen, Inventar, Dokumentation oder Field-Worker
enthalten. Alte Alias-Routen wie `/contacts` und `/docs` sind ebenfalls
blockiert; Kunden laufen ueber `/customers`, Dokumente ueber `/documents`.

Am 17.06.2026 wurde `src/services/searchService.ts` bereinigt: Die alten
englischen Demo-Treffer und falschen Routen `/contacts` sowie `/docs` wurden
durch deutsche lokale Beta-Suchziele auf gueltigen Routen ersetzt.

## Quarantaene

Diese Bereiche existieren noch im Repository, sind aber nicht Teil des normalen
Desktop-Beta-Produktpfads:

- Admin-Spezialseiten
- AI-Demo
- Realtime-Demo
- Chat
- Teams
- Lieferanten
- Einkauf/Beschaffung
- Lieferscheine
- Field-Worker-Spezialansichten
- `*WithSidebar`-Dubletten
- alter `PageWithSidebar`-/`LayoutWithSidebar`-Wrapper
- alte Cloud-/Backend-/Integrationsseiten

Sie werden erst nach separater Import-Graph-Pruefung geloescht oder migriert.
Bis dahin bleiben sie ohne normale Navigation, ohne Desktop-Router-Eintrag und
ohne Preload-Mapping.

Nachkontrolle vom 16.07.2026: Die Quarantaene bleibt technisch vom normalen
Desktop-Pfad getrennt. Ihre vorbereiteten deutschen Texte wurden dennoch
encoding-seitig bereinigt, damit eine spaetere kontrollierte Moduluebernahme
keine Mojibake-Schaeden mitbringt. Ein automatischer Smoke-Test kontrolliert
alle Textdateien unter `src`, `docs` und `e2e` auf typische kaputte
UTF-8-Zeichenfolgen und ungueltige Ersatzzeichen.

Nachkontrolle vom 10.07.2026: `npm run changeset:beta:foreign` meldet
weiterhin 143 fremde Dirty-Dateien ausserhalb des dokumentierten
Desktop-Beta-Changesets, aufgeteilt in 89 geaenderte und 54 ungetrackte
Dateien. Die vier alten Temp-/Backup-Dateien und die getrackten
Coverage-Artefakte wurden inzwischen als getrennte Cleanup-Changesets entfernt.
Die verbleibenden Gruppen bleiben `bootstrap-fallback`,
`backend-security`, `bootstrap-fallback`, `cloud-service-quarantine`,
`component-alt`, `feature-component`, `legacy-component`, `legacy-page`,
`legacy-sidebar`, `module-state`, `old-core-page`,
`shared-type` und `ui-shared`. Diese Dateien bleiben
Quarantaene-/Cleanup-Arbeit und werden nicht mit dem aktuellen
Desktop-Beta-Release-Changeset vermischt.

### Inventur vom 24.07.2026

Die verbleibenden Quarantaene-Dateien wurden anhand von Diff, Import-Graph und
sichtbarem Desktop-Router neu eingeordnet. Der normale Produktpfad importiert
weiter keine dieser Gruppen. Die folgende Entscheidung verhindert, dass die
alte Web-App versehentlich als zweite Desktop-Oberflaeche zurueckkehrt.

| Gruppe                                  | Dateien | Einordnung                                                                                                     | Naechste Entscheidung                                                               |
| --------------------------------------- | ------: | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `bootstrap-fallback`                    |       1 | Recovery-Helfer                                                                                                | Kein Produktimport; erst nach Recovery-Test separat pruefen.                        |
| `legacy-sidebar`                        |       1 | Alter Shell-Wrapper                                                                                            | Erst loeschen, wenn die alten Seiten entfernt oder migriert sind.                   |
| `legacy-page` und `old-core-page`       |      44 | Alte Web-Seiten, teils mit ausgelagerten State-Hooks                                                           | Nur als UX-/Formularvorlage verwenden; keine direkte Reaktivierung als Route.       |
| `legacy-component`                      |      21 | Admin, AI, Team, Chat, Cloud und Sonderfunktionen                                                              | In Quarantaene halten; nicht Teil des lokalen Beta-Produkts.                        |
| `feature-component` und `component-alt` |      34 | Alte Zusatzmodule wie OCR, Beschaffung, Lieferscheine, Ressourcen, E-Mail-Systemeinstellungen und alte Dialoge | Pro Funktionsbereich spaeter neu bewerten; keine Parallel-UI uebernehmen.           |
| `module-state`                          |      25 | Neue Hooks und Hilfsdaten aus dem alten Seitenumbau                                                            | Erst nach gemeinsamen Domain- und Repository-Interfaces pruefen.                    |
| `cloud-service-quarantine`              |      11 | Alte API-, Supabase-, WebSocket-, Reporting- und Cloud-Services                                                | Nicht mit local-first Speicherung oder dem gehaerteten Backend vermischen.          |
| `backend-security`                      |      18 | Gepruefter pnpm-/Prisma-/Quote-Service-Sicherheitsblock inklusive eigenem CI-Workflow                          | Als eigenen Backend-Commit behandeln; nicht mit alter Cloud-Frontend-Logik mischen. |
| `shared-type` und `ui-shared`           |       2 | Gemeinsamer Typ bzw. neues UI-Muster                                                                           | Einzeln auf Wiederverwendung, Lokalisierung und Tests pruefen.                      |

Die Gruppen ergeben exakt 157 fremde Dirty-Dateien. Die zunaechst separat
gemeldeten LV-Kalkulationsdateien, der sichtbare Excel-Workflow und
`DesktopSettingsContent` gehoeren nach TypeScript-Import-Closure zum
dokumentierten Beta-Changeset. `src/lib/supabase.ts` und
`src/services/apiClient.ts` bleiben die zwei notwendigen Abhaengigkeiten der
bewusst erlaubten `AuthContext`-Bruecke. Lokale Audit-JSONs und
gerenderte PDF-Pruefausgaben unter `tmp/` sind seit dieser Inventur ignoriert
und erscheinen nicht mehr als Staging-Kandidaten.

Folgerung: Die offenen Seitenumbauten sind kein sicherer Kandidat fuer einen
Sammelcommit. Mehrere davon enthalten simulierte Daten, Cloud-/Team-Annahmen,
englische Kopie oder neue Abhaengigkeiten auf nicht sichtbare Funktionen. Die
gemeinsame Web-/Desktop-Produktbasis wird deshalb von den stabilen
Domaenenmodellen aus aufgebaut und uebernimmt anschliessend nur gezielt
brauchbare Formulare und UI-Muster aus dieser Quarantaene.

#### Reihenfolge ab dieser Inventur

1. Zentrale Domain-Modelle und Repository-Interfaces fuer Projekte, Kunden,
   Angebote, Rechnungen, Termine und Dokumente definieren, ohne Seiten zu
   migrieren.
2. Das bestehende lokale `WebApp.tsx`-Store-Modell hinter diesen Interfaces
   kapseln und mit Migrations- sowie Persistenztests absichern.
3. Je Kernmodul eine produktive Seite auf die gemeinsame Schnittstelle
   migrieren. Reihenfolge: Projekte, Kunden, Angebote, Rechnungen, Kalender,
   Dokumente, Dashboard, Einstellungen.
4. Erst nach der jeweiligen Modulabnahme entscheiden, ob die gleichnamige alte
   Seite und ihr State-Hook geloescht werden koennen.
5. Cloud, Backend, AI, Team, Admin, Realtime und Integrationen bleiben bis zu
   einer eigenen Web-/Cloud-Phase ausserhalb des sichtbaren Produkts.

Abnahmekriterium fuer jede spaetere Uebernahme: kein zweiter Router, keine
direkten `localStorage`-Zugriffe in Seiten, keine simulierten KPIs oder
Teamdaten, vollstaendige deutsche Kopie, Unit-Test fuer den Adapter und
Desktop-Smoke fuer Anlegen, Bearbeiten, Loeschen, Suche und Reload.

### Erster gemeinsamer Repository-Adapter

Am 19.08.2026 wurde `EntityRepository` erstmals produktiv hinterlegt. Der neue
`workspaceEntityRepository` arbeitet auf dem bereits gemeinsamen
`WorkspaceRepository`, erzwingt eindeutige IDs, weist Updates und Loeschungen
unbekannter Datensaetze explizit ab und verwendet beim Loeschen dieselben
beziehungsbewussten Regeln wie der bisherige lokale Produktpfad.

Die sichtbaren Basisoperationen der Module Projekte, Kunden und Angebote laufen
nun ueber diesen Vertrag: Anlegen, Bearbeiten, Statuswechsel, Zuordnung und
Loeschen. Auch der einfache Excel-Angebotsentwurf verwendet den Adapter und
meldet nur nach erfolgreicher Persistenz einen Erfolg. Teilupdates schreiben
nur geaenderte Felder und erhalten dadurch neuere Pipeline-Daten.

Spezielle Projektplanung, Angebots-Pipeline und LV-Lernwerte behalten ihre
bestehenden Workspace-Transaktionen, damit keine fachliche Atomaritaet durch
einen zu grossen Sammelumbau verloren geht. Rechnungen verwenden eine eigene
`auditedWorkspaceTransaction`: Audit-Journal zuerst, Workspace danach und
Journal-Rollback bei fehlgeschlagener Workspace-Persistenz. Draft-Zuordnungen
und -Loeschungen laufen ebenfalls ueber diesen Pfad; finalisierte Rechnungen
sind auf Handler-Ebene unveraenderlich. Der LV-Import meldet nach einem
Speicherfehler ebenfalls keinen Phantom-Erfolg mehr.
Unit-Tests pruefen CRUD, Konflikte, Teilupdates und Referenzbereinigung; die
vorhandenen E2E-Flows pruefen Reload, vollen lokalen Speicher sowie Kunden-,
Projekt- und Angebotsbeziehungen. Der Adapter wird im
Produktionsbuild gemeinsam mit Repository- und Beziehungslogik als
`workspace-domain`-Chunk ausgegeben, damit die Hauptdatei unter dem
Beta-Bundlelimit bleibt. Synchron benoetigte, stabile Geschaeftslogik fuer
Kalkulation, LV, Konditionen und Projekt-Istwerte wird getrennt als
`workspace-business`-Chunk ausgegeben. Nach dem atomaren Gesamt-Restore liegt
der Hauptchunk bei 476015 Bytes und besitzt weiter Reserve fuer die naechsten kontrollierten
Modulmigrationen.

Nachkontrolle vom 07.07.2026 nach dem aktuellen Release-Gate:
`npm run quality:beta` ist gruen, `npm run release:beta:docs` ist gruen,
`npm run artifact:hygiene` ist gruen und `git diff --cached --name-status`
ist leer. Der normale Desktop-Pfad bleibt damit unveraendert auf
`App.tsx -> WebApp.tsx`; es wurde keine fremde Quarantaene-Datei staged oder
in den Beta-Release-Stand eingemischt.

## Cleanup-Reihenfolge nach dem Beta-Changeset

Die Quarantaene wird nicht in einem grossen Loeschvorgang aufgeloest. Jeder
Block wird separat geprueft, damit keine funktionierende Desktop-Beta-Funktion
und keine spaeter benoetigte Web-Migration verloren geht:

1. `temp-backup`: alte Backup-/Clean-Dateien entfernen, wenn sie nicht mehr
   importiert und nicht mehr als Migrationsquelle gebraucht werden.
2. `legacy-sidebar`: `*WithSidebar`-Re-Exports und alte Layout-Wrapper
   konsolidieren, sobald der sichtbare Desktop-Pfad stabil committed ist.
3. `legacy-page` und `old-core-page`: alte Seiten nur loeschen oder migrieren,
   wenn der Import-Graph zeigt, dass keine produktive Route und kein Test sie
   benoetigt.
4. `feature-component`, `component-alt` und `module-state`: modulweise
   entscheiden, ob die Funktion in die gemeinsame Web/Desktop-Domain-Schicht
   gehoert oder vollstaendig entfernt bleibt.
5. `cloud-service-quarantine`: Cloud-/API-/Realtime-Abhaengigkeiten erst wieder
   sichtbar machen, wenn es gemeinsame Repository-Interfaces und eine klare
   Desktop/Web-Capability-Abfrage gibt.
6. `shared-type` und `ui-shared`: nur in die Produktbasis aufnehmen, wenn sie
   von sichtbaren Kernmodulen gebraucht werden und nicht erneut doppelte UI-
   oder Datenmodelle erzeugen.

Akzeptanz pro Cleanup-Block: `npm run scope:desktop-beta`,
`npm run changeset:beta:foreign`, `npm run quality:beta` und bei Desktop-
Relevanz anschliessend `npm run quality:desktop-beta`.

### Cleanup-Block 1: `temp-backup`

Nachkontrolle vom 07.07.2026:

- `src/App.tsx.backup`
- `src/components/dialogs/IntegrationSettingsDialog-DESKTOP-GCVHI5O.tsx`
- `src/components/dialogs/TemplateUploadDialog-DESKTOP-GCVHI5O.tsx`
- `src/pages/Projects.clean.tsx`

Diese vier Dateien sind getrackte Alt-/Backup-Dateien und im aktuellen
Worktree bereits geloescht. `rg` findet fuer ihre Dateinamen nur
Doku-Erwaehnungen, keine Code-Imports und keine Router-/Preload-Referenzen.
Damit koennen sie als erster separater Cleanup-Changeset entfernt werden,
sobald der aktuelle Desktop-Beta-Release-Changeset abgeschlossen ist.

Wichtig: Diese Loeschungen bleiben bis dahin ausserhalb des Beta-Release-
Changesets, damit der stabile Release-Kandidat nicht mit Legacy-Aufraeumung
vermischt wird.

### `*WithSidebar`-Dubletten

Diese alten Seitenvarianten waren Quarantaene-Dateien und wurden am
09.07.2026 als separater Cleanup-Block geloescht:

- `AnalyticsWithSidebar.tsx`
- `CalendarWithSidebar.tsx`
- `ChatWithSidebar.tsx`
- `CustomersWithSidebar.tsx`
- `DashboardWithSidebar.tsx`
- `DeliveryNotesWithSidebar.tsx`
- `DocumentationWithSidebar.tsx`
- `DocumentsWithSidebar.tsx`
- `FieldWorkerWithSidebar.tsx`
- `InvoicesWithSidebar.tsx`
- `OrderConfirmationsWithSidebar.tsx`
- `ProcurementWithSidebar.tsx`
- `ProjectsWithSidebar.tsx`
- `QuotesWithSidebar.tsx`
- `SuppliersWithSidebar.tsx`
- `TeamsWithSidebar.tsx`

Sie sind nicht Teil des normalen Produktpfads. Ihre Namen bleiben in
`scripts/check-desktop-beta-scope.cjs` und `src/beta-smoke.test.ts` als
Import-Ban erhalten, damit keine Route, Produktseite oder neue Navigation diese
alten Varianten wieder einfuehrt.

`src/components/PageWithSidebar.tsx` war ebenfalls nur noch ein alter Wrapper
um `LayoutWithSidebar` und wurde am 09.07.2026 zusammen mit seinem eigenen
Legacy-Test entfernt. Das Scope-Gate behaelt diesen Pfad als Import-Ban, damit
der Wrapper nicht wieder in Produktseiten oder den normalen Desktop-Beta-
Einstieg gelangt. `LayoutWithSidebar` selbst haengt noch an vielen alten
Legacy-Seiten und wird deshalb erst in einem spaeteren Legacy-Cleanup geloescht
oder ersetzt.
`src/components/layout/Breadcrumbs.tsx` war ebenfalls ein alter Layout-Helfer
mit Legacy-Routenlabels und wurde am 09.07.2026 entfernt. Das Scope-Gate
behaelt den Pfad als Import-Ban, damit kein neuer Produktpfad diesen alten
Breadcrumb-Helfer wieder einfuehrt.

Am 18.06.2026 wurde der `legacy-sidebar`-Block erneut geprueft. Die
`*WithSidebar`-Dateien sind nicht im normalen Desktop-Beta-Einstieg
referenziert; sie bestehen groesstenteils nur noch als Re-Exports auf die alten
`src/pages/*`-Seiten. `LayoutWithSidebar` wird weiterhin von alten
Quarantaene-Seiten genutzt, nicht vom sichtbaren `WebApp.tsx`-Produktpfad.
`npm run scope:desktop-beta` lief danach gruen. Der spaetere Cleanup kann
diese Re-Export-Dubletten und den alten Layout-Wrapper als eigenen Block
behandeln.
Am 19.06.2026 wurde die Layout-Quarantaene auf `Breadcrumbs.tsx` erweitert.
Am 09.07.2026 wurde die Datei geloescht und die Pruefung auf eine Import-Ban-
Liste umgestellt. Die Pruefung bleibt auf echte Importpfade begrenzt, damit
alte Variablennamen wie `breadcrumbItems` nicht als produktive Referenz
fehlklassifiziert werden.

Nachkontrolle vom 09.07.2026: `rg` auf `LayoutWithSidebar`,
`PageWithSidebar` und alle `*WithSidebar`-Dateinamen zeigt weiterhin keine
Referenz aus `src/main.tsx`, `src/App.tsx`, `src/WebApp.tsx` oder den
Desktop-Preloadern. Die 16 `src/pages/*WithSidebar.tsx`-Re-Exports und
`src/components/PageWithSidebar.tsx` samt Legacy-Test sowie
`src/components/layout/Breadcrumbs.tsx` wurden entfernt; verbleibende
`*WithSidebar`-, `PageWithSidebar`- und Breadcrumb-Treffer sind Import-Bans in
`scripts/check-desktop-beta-scope.cjs`, `src/beta-smoke.test.ts` und Doku.
`LayoutWithSidebar` haengt weiter an alten `src/pages/*`-Quarantaeneseiten und
bleibt deshalb ausserhalb dieses Cleanup-Blocks.

Sichere weitere Reihenfolge fuer diesen Cleanup-Block:

1. `LayoutWithSidebar` erst loeschen, wenn die alten `src/pages/*`-Seiten
   geloescht oder auf die gemeinsame Produkt-Shell migriert wurden.
2. Danach `npm run scope:desktop-beta`, `npm run test:inventory` und
   `npm run quality:beta` ausfuehren.

### Legacy-/Demo-Seiten ohne `WithSidebar`

Diese Seiten sind ebenfalls Quarantaene-Dateien und duerfen nicht in den
normalen Desktop-Beta-Pfad importiert werden:

- `Admin.tsx`
- `AIFeaturesDemo.tsx`
- `Analytics.tsx`
- `BillingSettings.tsx`
- `BWA.tsx`
- `Chat.tsx`
- `CloudAuthCallbackPage.tsx`
- `DatabaseConfigPage.tsx`
- `Diagnostics.tsx`
- `Documentation.tsx`
- `FieldWorker.tsx`
- `OrderConfirmations.tsx`
- `OrganizationSettings.tsx`
- `OrganizationSetup.tsx`
- `Procurement.tsx`
- `RealtimeDemoPage.tsx`
- `Resources.tsx`
- `SettingsDeploymentPage.tsx`
- `SettingsStorage.tsx`
- `SettingsStoragePage.tsx`
- `Suppliers.tsx`
- `TeamManagementPage.tsx`
- `Teams.tsx`
- `admin/AuditLogViewer.tsx`
- `auth/LoginPage.tsx`
- `auth/RegisterPage.tsx`
- `delivery/DeliveryNotesPage.tsx`

Am 16.06.2026 wurde der Legacy-Page-Block erneut geprueft. Es gibt keine
normalen Imports, Dynamic-Imports oder Router-Eintraege aus dem Desktop-Beta-
Einstieg auf diese Demo-, Admin-, Team- und Realtime-Seiten. `FieldWorker.tsx`
enthaelt noch interne Links auf `/field` und `/teams`; weil die Seite selbst
nicht erreichbar ist, bleibt das Quarantaene-Inhalt und ist aktuell kein
Desktop-Beta-Risiko. Vor einem spaeteren Loeschen muessen diese Seiten als
eigener Cleanup-Block behandelt werden, weil sie viele alte
`LayoutWithSidebar`-Abhaengigkeiten und Feature-Komponenten mitziehen.

Am 18.06.2026 wurde der `legacy-page`-Block erneut geprueft. Direkte
Referenzen auf Admin-, AI-, Analytics-, Billing-, Chat-, Database-,
Documentation-, FieldWorker-, Realtime-, Resources-, Suppliers- und Team-Seiten
kommen nur aus Scope-Skripten, dem Beta-Smoke oder `*WithSidebar`-
Quarantaene-Re-Exports. Der normale Desktop-Beta-Einstieg, der Router und die
Preloader importieren diese Seiten weiterhin nicht.

Am 12.06.2026 wurde ein alter Dynamic-Import auf `../pages/Analytics` aus
`performanceOptimizationService.ts` entfernt, damit Analytics nicht mehr als
Legacy-Route vorgeladen werden kann.

Nachkontrolle vom 07.07.2026: Eine Suche nach `@/pages/`, `../pages/`,
`./pages/` und `pages/` in `src/main.tsx`, `src/App.tsx`, `src/WebApp.tsx`,
`src/utils`, `src/components` und `src/services` findet im sichtbaren
Produktpfad nur den bewussten Import `ProductLoginPage` aus
`src/pages/LoginPage.tsx`. `routePreloader.ts` und
`performanceOptimizationService.ts` enthalten nur noch Kommentare zur
Quarantaene alter `src/pages/*`-Chunks, aber keine Dynamic-Imports auf diese
Seiten.

Die Suche nach blockierten Routen findet noch alte Ziele in nicht sichtbaren
Legacy-/Cloud-Helfern:

- `src/components/HelpCenterPortal.tsx` navigiert zu `/documentation` und
  `/system/diagnostics`.
- `src/components/organization/OrganizationSwitcher.tsx` navigiert zu
  `/organization/settings`.
- `src/services/cloudStorageService.ts` nutzt einen alten
  `/settings/storage/auth/callback`-Redirect.
- `src/services/stripeService.ts` nutzt alte `/settings/billing`-URLs.
- `src/components/team/useTeamManagementPageState.ts` nutzt `/teams` als
  Return-URL.

Diese Dateien sind nicht Teil der sichtbaren `WebApp.tsx`-Shell. Sie bleiben
Quarantaene und duerfen erst in den Produktpfad, wenn die jeweilige Funktion
ueber Runtime-/Capability-Abfragen und gemeinsame Domain-Adapter neu
angebunden ist.

### Alte Kernseiten

Am 17.06.2026 wurde die Quarantaene auf alte `src/pages/*`-Kernseiten
ausgedehnt. Diese Seiten bleiben als Alt-/Migrationsmaterial vorhanden, duerfen
aber nicht aus produktiven Desktop-Beta-Dateien importiert werden. Der normale
Desktop-Pfad nutzt weiter die reduzierte lokale `WebApp.tsx`-Shell; nur
`src/pages/LoginPage.tsx` bleibt als sichtbarer Login-Einstieg erlaubt.

- `src/pages/admin/AuditLogViewer.tsx`
- `src/pages/auth/LoginPage.tsx`
- `src/pages/auth/RegisterPage.tsx`
- `src/pages/BWA.tsx`
- `src/pages/Calendar.tsx`
- `src/pages/CalendarSimple.tsx`
- `src/pages/CalendarTest.tsx`
- `src/pages/CloudAuthCallbackPage.tsx`
- `src/pages/Customers.tsx`
- `src/pages/Dashboard.tsx`
- `src/pages/delivery/DeliveryNotesPage.tsx`
- `src/pages/Diagnostics.tsx`
- `src/pages/Documents.tsx`
- `src/pages/ForgotPasswordPage.tsx`
- `src/pages/Index.tsx`
- `src/pages/Invoices.tsx`
- `src/pages/LandingPage.tsx`
- `src/pages/Login.tsx`
- `src/pages/NotFound.tsx`
- `src/pages/OrderConfirmations.tsx`
- `src/pages/OrganizationSettings.tsx`
- `src/pages/OrganizationSetup.tsx`
- `src/pages/Procurement.tsx`
- `src/pages/Projects.tsx`
- `src/pages/Quotes.tsx`
- `src/pages/RegisterPage.tsx`
- `src/pages/ResetPasswordPage.tsx`
- `src/pages/Settings.tsx`
- `src/pages/SettingsDeploymentPage.tsx`
- `src/pages/SettingsStorage.tsx`
- `src/pages/SettingsStoragePage.tsx`
- `src/pages/Unauthorized.tsx`

`npm run scope:desktop-beta` prueft diese Liste mit exakter Importpfad-
Erkennung, damit z. B. `Login.tsx` nicht faelschlich in `LoginPage.tsx`
gefunden wird. Erlaubt bleiben Referenzen aus anderen Quarantaene-Dateien,
Tests, Scripts und Doku.

Am 18.06.2026 wurde der `old-core-page`-Block erneut geprueft. Direkte
Referenzen auf alte Kernseiten wie `Dashboard`, `Projects`, `Customers`,
`Quotes`, `Invoices`, `Calendar`, `Documents`, `Settings` und alte
Auth-/Statusseiten kommen nur aus Quarantaene-Re-Exports (`*WithSidebar`,
`CalendarTest`, `SettingsStorage`), alten Page-Tests, Scope-Skripten oder Doku.
Der normale Produktpfad importiert weiterhin nur `src/pages/LoginPage.tsx`;
Dashboard, Projekte, Kunden, Angebote, Rechnungen, Kalender, Dokumente und
Einstellungen laufen im sichtbaren Desktop-Pfad ueber `WebApp.tsx`.

Am 09.07.2026 wurde `src/pages/legal/PrivacyPolicyPage.tsx` entfernt. Die
Datei war nicht aus dem normalen Desktop-Beta-Pfad erreichbar, enthielt einen
alten englischen Cloud-/Web-Rechtstext und ist kein gueltiger Desktop-Beta-
Rechtstext. Der Importpfad bleibt im Scope-Gate als Blockliste erhalten, damit
keine Navigation diese Altseite wieder als Produktseite einhaengt.

Nachkontrolle vom 07.07.2026: Der normale Desktop-Router bleibt in
`WebApp.tsx` lokal definiert und laedt keine alten Kernseiten-Chunks. Damit
sind die alten Kernseiten aktuell Migrationsmaterial, nicht Produkt-UI.
Der spaetere Cleanup darf sie nicht pauschal loeschen, solange Inhalte wie
Detailansichten, Tabellenmuster oder Formulare noch als Vorlage fuer die
gemeinsame Web/Desktop-Produktbasis gebraucht werden koennen.

Sichere Reihenfolge fuer `legacy-page` und `old-core-page`:

1. Pro Seite Import-Graph und sichtbaren Nutzen festhalten:
   `migrieren`, `als Legacy behalten` oder `loeschen`.
2. Wiederverwendbare UX-Muster nur in gemeinsame Komponenten oder Domain-
   Adapter uebernehmen, nicht als zweite Route parallel zur `WebApp.tsx`-Shell.
3. Alte Routen-/Redirect-Strings aus Legacy-Komponenten erst entfernen, wenn
   die Komponente selbst geloescht oder kontrolliert migriert wird.
4. Danach `npm run scope:desktop-beta`, `npm run test:inventory`,
   `npm run quality:beta` und bei sichtbarer UX-Aenderung die betroffenen
   Playwright-Smokes ausfuehren.

### Legacy-Komponenten

Am 16.06.2026 wurde auch der Legacy-Component-Block geprueft. Diese alten
Admin-, AI-, Analytics-, Billing-, Chat-, Cloud-, Database-, Documentation-,
Field-, Finance-, Supplier- und Team-State-Dateien haengen aktuell nur an
quarantaenisierten Seiten oder aneinander:

- `src/components/admin/PermissionManagement.tsx`
- `src/components/admin/useAdminPageState.ts`
- `src/components/admin/useAuditLogViewerState.ts`
- `src/components/admin/useTenantManagementState.ts`
- `src/components/admin/useUserManagementState.ts`
- `src/components/ai/useAIFeaturesDemoState.ts`
- `src/components/analytics/useAnalyticsPageState.ts`
- `src/components/billing/useBillingSettingsState.ts`
- `src/components/chat/ChatInterface.tsx`
- `src/components/chat/useChatPageState.ts`
- `src/components/cloud/useCloudAuthCallbackState.ts`
- `src/components/database/useDatabaseConfigPageState.ts`
- `src/components/diagnostics/useDiagnosticsPageState.ts`
- `src/components/documentation/useDocumentationPageState.tsx`
- `src/components/field/fieldWorkerForms.ts`
- `src/components/field/useFieldWorkerPageState.ts`
- `src/components/finance/useBwaPageState.ts`
- `src/components/supplier/useSuppliersPageState.ts`
- `src/components/team/teamPageHelpers.tsx`
- `src/components/team/useTeamManagementPageState.ts`
- `src/components/team/useTeamsPageState.ts`

`npm run scope:desktop-beta` bricht ab, wenn eine dieser Komponenten aus dem
normalen Desktop-Beta-Pfad, einer produktiven Seite oder einer nicht
quarantaenisierten Komponente importiert wird. Erlaubt bleiben Referenzen aus
Legacy-Seiten, anderen Legacy-Komponenten, Tests, Scripts und Doku.

Am 18.06.2026 wurde dieser `legacy-component`-Block erneut geprueft. Die
Referenzen auf Admin-, AI-, Analytics-, Billing-, Chat-, Cloud-, Database-,
Diagnostics-, Documentation-, Field-, Finance-, Supplier- und Team-Hooks
kommen nur aus alten `src/pages/*`-Quarantaeneseiten oder aus den
Legacy-Komponenten selbst. `PermissionManagement` haengt nur an `Admin.tsx`,
`ChatInterface` nur an `Chat.tsx`. Der sichtbare `WebApp.tsx`-Desktoppfad
zieht diesen Block weiterhin nicht.

### Modul-State-Altpfade

Am 17.06.2026 wurde der Dirty-Worktree-Block `module-state` ebenfalls
technisch abgesichert. Diese Dateien sind aktuell Quarantaene-Dateien: Sie
bleiben als Alt-/Migrationsmaterial im Repository, duerfen aber nicht direkt in
den normalen Desktop-Beta-Pfad importiert werden.

- `src/components/auth/useForgotPasswordState.ts`
- `src/components/auth/useRegisterPageState.ts`
- `src/components/auth/useResetPasswordState.ts`
- `src/components/auth/useUnauthorizedPageState.ts`
- `src/components/calendar/CalendarIntegration.tsx`
- `src/components/calendar/useCalendarPageState.ts`
- `src/components/calendar/useCalendarSimplePageState.ts`
- `src/components/customer/customerPageData.ts`
- `src/components/customer/useCustomersPageState.ts`
- `src/components/dashboard/useDashboardPageState.ts`
- `src/components/documents/useDocumentsPageState.ts`
- `src/components/order-confirmation/useOrderConfirmationsPageState.ts`
- `src/components/organization/useOrganizationSettingsState.ts`
- `src/components/organization/useOrganizationSetupState.ts`
- `src/components/project/NachkalkulationView.tsx`
- `src/components/project/ProjectCreationForm.tsx`
- `src/components/project/projectOverview.ts`
- `src/components/project/useProjectsPageState.ts`
- `src/components/quote/excelCalculationTemplates.ts`
- `src/components/quote/ExcelCalculationWorkbench.tsx`
- `src/components/quote/excelCalculationWorkflow.ts`
- `src/components/quote/useQuotesPageState.ts`
- `src/components/settings/settingsBranding.ts`
- `src/components/settings/settingsCards.tsx`
- `src/components/settings/useSettingsDeploymentState.ts`
- `src/components/settings/useSettingsPageState.ts`
- `src/components/settings/useSettingsStoragePageState.ts`
- `src/components/status/useNotFoundPageState.ts`

`npm run scope:desktop-beta` erlaubt Referenzen auf diese Dateien nur noch aus
quarantaenisierten Altseiten, anderen Quarantaene-Dateien, Tests, Scripts oder
Doku. Damit koennen alte Seiten-Hooks, alte Einstellungsdaten und alte
Projekt-/Angebots-Hilfskomponenten nicht versehentlich wieder in die sichtbare
Desktop-Beta rutschen. Eine spaetere Wiederverwendung fuer Web/Desktop muss als
eigene Modulmigration ueber gemeinsame Domain-Adapter erfolgen.

Am 18.06.2026 wurde der `module-state`-Block erneut geprueft. Die alten Auth-,
Kalender-, Kunden-, Dashboard-, Dokument-, Auftragsbestaetigungs-,
Organisations-, Projekt-, Angebots-, Einstellungs- und Status-Hooks werden nur
von alten `src/pages/*`-Quarantaeneseiten, anderen Quarantaene-Komponenten oder
Tests referenziert. `CalendarIntegration` haengt nicht am sichtbaren
Desktop-Beta-Kalender, und die alten Projekt-/Nachkalkulations- sowie
Excel-Angebotskomponenten bleiben am alten `src/pages/*`-Pfad. Der normale
`WebApp.tsx`-Produktpfad nutzt weiterhin die lokale Desktop-Beta-Shell.

Nachkontrolle vom 07.07.2026: Die alten Modul-Hooks und Modul-State-Dateien
werden weiterhin nur aus alten `src/pages/*`-Quarantaeneseiten wie
`Customers.tsx`, `Projects.tsx`, `Quotes.tsx`, `Invoices.tsx`,
`Documents.tsx` und `Settings.tsx` referenziert. Es gibt keine Referenz aus
`src/main.tsx`, `src/App.tsx`, `src/WebApp.tsx` oder den Desktop-Preloadern.
Diese Dateien bleiben damit Migrationsmaterial fuer spaetere Web/Desktop-
Module, nicht aktuelle Produkt-UI.

Modulweise Bewertung fuer spaetere Wiederverwendung:

- `useProjectsPageState`, `ProjectCreationForm`, `projectOverview` und
  `NachkalkulationView`: nur ueber den Projekt-Modulplan reaktivieren.
- `useQuotesPageState`, `ExcelCalculationWorkbench` und
  `excelCalculationWorkflow`: fachlich wertvoll fuer Angebots-/Kalkulations-
  ausbau, aber erst nach stabilen lokalen Angebotspositionen und Export/PDF-
  Struktur.
- `useInvoicesPageState`: erst nach finaler Ausgangsrechnungs-Domain und
  Pflichtangaben-/GoBD-Roadmap anbinden.
- `useCustomersPageState`, `useDocumentsPageState`, `useSettingsPageState`:
  nur ueber die jeweilige Kernmodul-Migration, nicht parallel zur lokalen
  `WebApp.tsx`-Ansicht.
- Auth-, Organisation-, Auftragsbestaetigungs- und Deployment-State bleiben
  ausserhalb der Desktop-Beta, bis Cloud-/Team-Funktionen wieder geplant sind.

### Feature- und Shared-UI-Altpfade

Am 17.06.2026 wurde der Feature-/Shared-UI-Fremdblock ebenfalls technisch
abgesichert. Dazu gehoeren alte Dialog-, Finanz-, Import-/Export-,
Integrations-, Rechnungs-, Mobile-, Beschaffungs-, Ressourcen-, Vorlagen- und
Zeiterfassungs-Komponenten sowie die alten Angebotsservices
`src/services/quoteRevisionService.ts` und
`src/services/quoteTemplatesService.ts`.

`src/components/ui/page-patterns.tsx` ist ein Sonderfall: Die Datei stellt alte
Page-Pattern-Helfer fuer die Web-Seitenfamilie bereit, wird aber nicht im
normalen Desktop-Beta-Pfad genutzt. Das Scope-Gate bricht ab, wenn diese
Shared-UI-Datei oder eine der alten Feature-Komponenten aus einer produktiven
Desktop-Beta-Datei importiert wird. Erlaubt bleiben Referenzen aus
Quarantaene-Dateien, Tests, Scripts und Doku.

Am 18.06.2026 wurde der `ui-shared`-Block erneut sortiert. `command.tsx`,
`dialog.tsx`, `DraggableDialog.tsx`, `switch.tsx` und
`theme-import-dialog.tsx` werden von sichtbaren Beta-Komponenten oder
gemeinsamem Dialog-/Command-Verhalten genutzt und sind deshalb Teil des
dokumentierten Desktop-Beta-Changesets. `page-patterns.tsx` bleibt dagegen
Quarantaene, weil die Referenzen aus alten `src/pages/*`- und Feature-Pfaden
kommen und nicht aus der sichtbaren `WebApp.tsx`-Shell.

Am 18.06.2026 wurde auch der `shared-context`-Rest nachgezogen:
`src/contexts/LanguageContext.tsx` ist Teil des dokumentierten
Desktop-Beta-Changesets, weil `WebApp.tsx`, `AppSidebar` und die sichtbare
Shell ueber diesen Sprachprovider laufen. `src/types/project.ts` bleibt
dagegen ausserhalb des Beta-Changesets, weil die einzige aktuelle Referenz aus
`src/services/api/projectApiService.ts` kommt und damit zur API-/Backend-
Fremdgruppe gehoert. Das Scope-Gate blockiert neue Referenzen auf diesen
Shared-Type aus sichtbaren Desktop-Beta-Dateien; erlaubt bleibt nur die
dokumentierte API-Service-Referenz.

Nachkontrolle vom 08.07.2026: `src/components/ui/page-patterns.tsx` wird
weiterhin nur von alten `src/pages/*`-Quarantaeneseiten und
`ProcurementDashboard` referenziert. `src/types/project.ts` exportiert nur den
alten `Project`-Typ aus `projectTemplateService` weiter und wird weiterhin nur
von `src/services/api/projectApiService.ts` importiert. Weder `WebApp.tsx`
noch der normale Desktop-Einstieg nutzen diese Dateien.

Produktentscheidung:

- `page-patterns.tsx` bleibt Quarantaene, weil seine Header-/KPI-Muster eine
  zweite alte Seiten-UI-Linie darstellen. Wiederverwendung ist nur erlaubt,
  wenn die Muster in ein gemeinsames, bewusstes Desktop/Web-Designsystem
  uebernommen werden.
- `src/types/project.ts` bleibt Quarantaene, bis die gemeinsame Domain-Schicht
  fuer `Project`, `Customer`, `Quote`, `Invoice`, `Appointment` und
  `Document` definiert ist. Neue sichtbare Desktop-Beta-Funktionen duerfen
  diesen alten API-/Template-Typ nicht direkt importieren.
- Akzeptanz fuer eine spaetere Reaktivierung: kein zweites Datenmodell pro
  Modul, kein paralleles Seitenlayout neben `WebApp.tsx`, und
  `npm run scope:desktop-beta` bleibt gruen.

Bei spaeterer Wiederverwendung duerfen diese Dateien nicht blind reaktiviert
werden. Sie muessen modulweise ueber die gemeinsame Web/Desktop-Domain-Schicht
und die lokale Desktop-Faehigkeitspruefung migriert werden.

Am 18.06.2026 wurde der `feature-component`-Block erneut geprueft. Die
Referenzen liegen auf alten `src/pages/*`-Quarantaeneseiten, alten
Feature-Komponenten, Barrel-Dateien oder Tests:

- `AdvancedDocumentManager` haengt an alten Projekte-/Dokumente-Seiten und
  Projekttests.
- `QuoteTemplatesManager`/`QuoteRevisionManager` haengen an alten Angebots-
  und Enhanced-Quote-Pfaden.
- `invoicePageData`, `useInvoicesPageState` und die alten
  Rechnungsmanager-Komponenten haengen am alten Rechnungsseitenpfad.
- Beschaffungsdialoge haengen am alten `ProcurementDashboard`, das nur von der
  alten `Procurement`-Seite genutzt wird.
- Ressourcen-, CRM-, Zeit-, Import-/Export-, Finanz- und Mobile-Komponenten
  bleiben ausserhalb des normalen `WebApp.tsx`-Produktpfads.

Nachkontrolle vom 07.07.2026: Die Feature-Komponenten werden weiterhin nur
aus alten `src/pages/*`-Quarantaeneseiten, alten Feature-Komponenten,
Barrel-Dateien oder Legacy-/Full-Suite-Tests referenziert. Der sichtbare
Desktop-Pfad importiert sie nicht.

Produktentscheidung fuer diesen Block:

- Behalten und spaeter migrieren: `AdvancedDocumentManager`,
  `QuoteTemplatesManager`, `QuoteRevisionManager`,
  `ExcelCalculationWorkbench`, Rechnungsstatus-/Export-/Vorlagenkomponenten,
  `BankReconciliation` und `PaymentReminderManager`. Diese Bereiche sind fuer
  ein spaeteres 1A-Produkt fachlich relevant, duerfen aber erst ueber lokale
  Domain-Modelle, Sicherheitsgrenzen und GoBD-/Banking-Roadmap sichtbar
  werden.
- Vorerst ausblenden: CRM-, Cloud-, Mail-/Batch-, OCR-, Beschaffungs-,
  Ressourcen-, Zeit- und Mobile-Spezialfunktionen, solange sie nicht lokal
  belastbar und nicht Bestandteil des Desktop-Beta-Scope sind.
- Loeschkandidaten nach Import-Graph: reine Demo-/Showcase-/Barrel-Pfade, die
  keine wiederverwendbare Domain-Logik enthalten. Diese werden erst nach dem
  aktuellen Beta-Release-Changeset in separaten Cleanup-Changesets entfernt.

Akzeptanz fuer jede spaetere Reaktivierung: keine zweite sichtbare Route,
keine doppelte Datenhaltung, lokale Persistenz nach Reload, dokumentierte
Capability-Abfrage und mindestens ein Kernflow-Smoke.

Am 19.06.2026 wurde die Mobile-Quarantaene geschaerft. Der alte
`src/components/mobile/index.ts`-Barrel und die nicht sichtbaren Mobile-Widgets
`MobileBottomNav`, `MobileFAB`, `MobileHeader`, `MobileLayout`, `MobileNav`,
`PhotoAnnotator`, `SwipeableCard`, `BarcodeScanner`, `WeatherWidget` und der
mobile `SyncStatusIndicator` duerfen nicht direkt in produktive
Desktop-Beta-Dateien importiert werden. Die Pruefung nutzt echte Importpfade,
damit die bewusst sichtbare Root-Komponente
`src/components/SyncStatusIndicator.tsx` nicht mit dem alten mobilen Widget
verwechselt wird.

`npm run scope:desktop-beta` lief danach gruen. Eine spaetere Reaktivierung
dieser Komponenten muss als Modulmigration erfolgen, nicht als direkter Import
in die Desktop-Beta-Shell.

### Komponenten-Altpfade

Am 17.06.2026 wurde die allgemeine Komponenten-Restgruppe weiter sortiert.
Liefer-, Landing-, Realtime- und Onboarding-Altpfade sind Quarantaene-Dateien
und duerfen nicht aus produktiven Desktop-Beta-Dateien importiert werden:

- `src/components/delivery/DeliveryNoteDialog.tsx`
- `src/components/delivery/index.ts`
- `src/components/delivery/useDeliveryNotesPageState.ts`
- `src/components/FilterPresetManager.tsx`
- `src/components/landing/useIndexPageState.ts`
- `src/components/landing/useLandingPageState.ts`
- `src/components/onboarding/OnboardingWizard.tsx`
- `src/components/realtime/useRealtimeDemoPageState.ts`
- `src/components/RecurrenceEditDialog.tsx`

Die uebrige `component`-Restgruppe ist leer. `ProtectedRoute` ist wegen des
sichtbaren Desktop-Beta-Einstiegs Teil des dokumentierten Beta-Changesets und leitet bei
unzureichender Rolle auf `/dashboard`, nicht auf eine ausgeblendete Alt- oder
Fehlerroute.

`AppointmentDialog` ist ebenfalls Teil des dokumentierten Beta-Changesets, weil
die alte Kopplung `AppointmentFormData` aus UI-Dialog in
`src/types/appointment.ts` verschoben wurde. Termin-Hook, Termin-API,
Termin-Service und `errorHandling` importieren den Typ nun aus der Domain-
Typdatei statt aus dem Dialog; der Dialog re-exportiert den Typ nur noch fuer
alte Page-Imports.

Am 18.06.2026 wurde dieser `component-alt`-Block erneut geprueft. Die
verbliebenen Referenzen haengen an Quarantaene-Dateien:

- `FilterPresetManager` nur ueber alte Filterleisten
  `CalendarFilterBar`/`ProjectFilterBar`
- `RecurrenceEditDialog` nur ueber `CalendarSimple` und den alten
  `useCalendarSimplePageState`
- `DeliveryNoteDialog`/`useDeliveryNotesPageState` nur ueber den
  Lieferschein-Altpfad
- Landing- und Realtime-State-Hooks nur ueber die alten Landing-/Realtime-
  Seiten

`npm run scope:desktop-beta` lief danach gruen; der sichtbare Desktop-Beta-
Pfad zieht diese Dateien weiterhin nicht.

### API-/Backend-/Cloud-Services

Am 16.06.2026 wurde der Service-/Backend-Block geprueft. Die lokale
Desktop-Beta rendert ihre Kernmodule weiter aus dem local-first `WebApp.tsx`-
Pfad und importiert im direkten Einstieg keine Backend-, Supabase-, WebSocket-,
Reporting-, Dokument- oder Export-Services.

Diese Dateien bleiben im Repository fuer Web-/Cloud-/Legacy-Pfade erhalten,
werden aber nicht direkt in den normalen Desktop-Beta-Einstieg gezogen:

- `backend/services/quote-service/src/routes/quotes.ts`
- `src/lib/api-client.ts`
- `src/lib/api.ts`
- `src/lib/query-client.ts`
- `src/lib/supabase.ts`
- `src/services/advancedDocumentService.ts`
- `src/services/api.ts`
- `src/services/api/projects.api.ts`
- `src/services/api/quotes.api.ts`
- `src/services/api/procurement.api.ts`
- `src/services/apiClient.ts`
- `src/services/enhancedReportingService.ts`
- `src/services/invoiceExportService.ts`
- `src/services/websocketService.ts`

`src/services/keyboardShortcutService.ts` ist wegen der sichtbaren
Navigations-Shortcuts Teil des dokumentierten Beta-Changesets. Es ist im
Scope-Gate als Navigationsdatei erfasst und darf nur sichtbare Beta-Routen
nutzen. `AuthContext` darf `apiClient` und Supabase-Faehigkeiten weiterhin
laden, faellt im Desktop ohne echte Konfiguration aber in den Offline-Modus.
Das Scope-Gate blockiert direkte Imports der Cloud-/API-Service-Dateien aus
`main.tsx`, `App.tsx`, `WebApp.tsx`, `routePreloader.ts` und
`performanceOptimizationService.ts`.

Am 18.06.2026 wurde der `service-backend`-Block erneut geprueft. API-,
Supabase-, WebSocket-, Reporting-, Dokument- und Exportservices werden weiter
von Legacy-/Cloud-/Hook-/Testpfaden referenziert, aber nicht direkt vom
normalen Desktop-Beta-Einstieg. `AuthContext` bleibt die einzige bewusste
Auth-/API-Bruecke und nutzt fuer die lokale Desktop-Beta den Offline-Fallback.
`keyboardShortcutService` wurde am 19.06.2026 aus diesem Fremdblock in den
Beta-Changeset verschoben, weil es die sichtbaren Navigations-Shortcuts von
alten Chat-/Analytics-Zielen auf Angebote/Rechnungen umstellt. `npm run
scope:desktop-beta` lief danach gruen.

Am 30.08.2026 wurde `src/services/api/procurement.api.ts` als gemeinsamer
Web-/Desktop-Vertrag fuer Bestellungen, Teilwareneingaenge und
Lieferantenrechnungen ergaenzt. `OperationsBoard` bindet zwar die sichtbare
Pilotkomponente ein, diese liefert ohne
`VITE_PROCUREMENT_MIGRATION_PILOT=true` sofort `null`. Der API-Client wird
nicht statisch in den normalen Desktop-Pfad gezogen, sondern erst nach einer
bewusst gestarteten Admin-Vorschau dynamisch geladen. Der Pilot fuehrt nur
Vorschau und einmaligen Erstimport aus; er schaltet keine laufende
Serverdatenquelle frei. Bis zu einem tenantisolierten PostgreSQL-Piloten mit
Rueckfallabnahme bleibt der lokale Workspace die einzige freigegebene Quelle
der sichtbaren Beta.

Nachkontrolle vom 08.07.2026: Eine erneute Suche nach direkten API-,
Supabase-, WebSocket-, Reporting-, Dokument- und Exportservice-Imports zeigt
weiterhin keine Anbindung aus `src/main.tsx`, `src/App.tsx`, `src/WebApp.tsx`
oder den Desktop-Preloadern. Die Treffer liegen in Legacy-/Cloud-/Hook-,
Feature-, Test- oder Service-Dateien, z. B. `BillingSettings`/Supabase,
alte `api/*.api.ts`-Services, `DATEVIntegration`, `LiveActivityFeed`,
`AdvancedDocumentManager`, `InvoiceExportManager` und alte Service-Tests.

`src/utils/documentUpload.ts` ist ein besonderer Legacy-Helfer: Er importiert
`AdvancedDocumentService`, wird aber aktuell nur aus alten Auftrags-,
Lieferschein-, Rechnungs- und Angebots-State-Pfaden referenziert. Der sichtbare
Desktop-Dokumentfluss in `WebApp.tsx` nutzt stattdessen die lokale Desktop-
Datei-API und Backup-/Restore-Logik.

Sicherheitsentscheidung fuer den frueheren `service-backend`-Block:

- Cloud/API/Supabase/WebSocket/Realtime bleiben ausserhalb der Desktop-Beta-
  Shell.
- `AuthContext` bleibt die einzige bewusst erlaubte Bruecke und muss im
  Desktop-File-Runtime immer in den Offline-Modus fallen.
- Neue Desktop-Features duerfen keine direkten API-/Supabase-/WebSocket-
  Imports erhalten; sie muessen ueber Runtime-/Capability-Abfrage und lokale
  Repository-Adapter gehen.
- `documentUpload.ts` darf erst wieder sichtbar werden, wenn der lokale
  Dokumentadapter und der spaetere Cloud-Dokumentadapter dieselbe sichere
  Schnittstelle nutzen.
- Akzeptanz: `npm run scope:desktop-beta`, `src/electron-security.test.ts`,
  `src/app-capabilities.test.ts`, `npm run audit:security` und bei Desktop-
  Aenderungen `npm run quality:desktop-beta`.

## Automatische Absicherung

`src/beta-smoke.test.ts` prueft:

- die acht sichtbaren Kernrouten,
- dass `routePreloader.ts` keine Legacy-Routen oder Demo-Seiten importiert,
- dass Route-/Performance-Preloading keine alten `src/pages/*`-Chunks in den
  Desktop-Beta-Pfad zieht,
- dass der normale Einstieg `main.tsx -> App.tsx -> WebApp.tsx` keine
  `*WithSidebar`-, Admin-, AI- oder Realtime-Seiten importiert,
- dass direkte Legacy-Routen nicht im sichtbaren `WebApp.tsx`-Router stehen,
- dass globale Navigations- und Suchhelfer keine alten englischen Demo-,
  Command- oder Sidebar-Begriffe und keine Mojibake-Zeichen mehr enthalten,
- dass sichtbare Shortcut-Hinweise im Command-Menue mit
  `GlobalShortcutListener` und `keyboardShortcutService` uebereinstimmen,
- dass `QuickActionsMenu` kein eigenes `Ctrl+K` mehr registriert, damit die
  Befehlssuche eindeutig ueber das globale Command-Menue laeuft,
- dass `GlobalShortcutListener` den alten `GlobalSearchModal` nicht mehr als
  zweite sichtbare Such-UI einhaengt,
- dass sichtbares Command-Menue und Shortcut-Listener keine tote
  `shortcut:show-help`-Aktion anbieten, solange kein Help-Center Teil der
  Desktop-Beta ist,
- dass der per Shortcut erreichbare `SettingsDialog` keine E-Mail-,
  Integrations-, API- oder Deployment-Texte in die Desktop-Beta bringt,
- dass sichtbare deutsche Copy in normaler App und Desktop-Ausweichpfad nicht
  auf alte englische Produkt-/Recovery-Begriffe zurueckfaellt.

`src/app-capabilities.test.ts` prueft:

- Web-Produktmodus ohne Desktop-API bietet keine lokalen Dateiaktionen an,
- Desktop-Beta aktiviert Dokumentimport, Verlinkung, Oeffnen, Restore und
  Update-Check nur bei vollstaendiger Preload-API,
- partielle Desktop-APIs werden nicht als importbereit behandelt.

`src/electron-security.test.ts` prueft:

- strikte Pfadgrenzen,
- blockierte Systempfade,
- erlaubte vom Nutzer ausgewaehlte Dateiordner ohne Prefix-Ausbruch,
- sichere Schreibdateinamen und Payload-Groessen,
- `openExternal` nur fuer HTTPS-Allowlist-Hosts.

`npm run test:inventory` (`scripts/check-test-inventory.cjs`) prueft:

- dass das Jest-Beta-Gate bewusst nur die drei stabilen Beta-Suites
  `src/app-capabilities.test.ts`, `src/beta-smoke.test.ts` und
  `src/electron-security.test.ts` ausfuehrt,
- dass diese drei Dateien im Repository vorhanden sind,
- wie viele weitere Legacy-/Full-Suite-Tests existieren und deshalb als
  eigener Haertungsblock behandelt werden.

Zusaetzlich gibt es das direkte Scope-Gate:

```bash
npm run scope:desktop-beta
```

Dieses Gate liest `src/main.tsx`, `src/App.tsx`, `src/WebApp.tsx` und
`src/utils/routePreloader.ts` und prueft zusaetzlich die globalen
Navigations-/Suchkomponenten. Es bricht ab, wenn Legacy-Routen, direkte
Legacy-Routereintraege oder Legacy-Imports wieder in den normalen
Desktop-Beta-Pfad gelangen.

Das verhindert, dass alte Bereiche versehentlich wieder in den Beta-Pfad
gezogen werden.

Am 17.06.2026 wurde der Scope erneut gegen den aktuellen Dirty-Worktree
geprueft: `npm run scope:desktop-beta` ist gruen. Die normale Desktop-Beta
bleibt auf `WebApp.tsx`, lokale Faehigkeitsabfragen, den reduzierten Router
und die acht sichtbaren Kernmodule begrenzt.

Am 18.06.2026 wurde das Scope-Gate um Bootstrap-/Emergency-Fallback-Imports
im normalen Desktop-Einstieg erweitert. Damit bleiben solche Notfallpfade
ausserhalb der Produkt-UI, auch wenn sie im Dirty-Worktree als separates
Cleanup-Thema auftauchen.

Am 19.06.2026 wurde der letzte sichtbare Realtime-Rest aus der normalen
Sidebar entfernt: `src/components/AppSidebar.tsx` importiert
`@/components/realtime` nicht mehr. Das Scope-Gate blockiert direkte
Realtime-Imports im Desktop-Einstieg jetzt ebenfalls, damit Team-Presence,
Live-Chat und Realtime-Demo nicht wieder in die lokale Desktop-Beta rutschen.

Am 21.08.2026 wurden Kalender und Dokumentmetadaten an denselben lokalen
`WorkspaceRepository -> EntityRepository`-Pfad wie Projekte, Kunden und
Angebote angeschlossen. Dokumentdateien bleiben eine klar getrennte
Desktop-Capability: Renderer -> typisierte Preload-API -> validierte IPC ->
app-eigener Dokumentordner. Die Loesch-IPC ist nicht allgemein nutzbar und
kann deshalb keine verlinkten Originaldateien oder beliebige Benutzerpfade
entfernen.

Am 21.08.2026 wurde der Settings-Restore als eigene Infrastrukturgrenze
konsolidiert. `src/domain/localStorageTransaction.ts` koordiniert die atomare
Umschaltung aller zum Backup gehoerenden LocalStorage-Schluessel; die
modulspezifischen Normalisierer bleiben unveraendert ihre einzige fachliche
Quelle. Dokument- und E-Rechnungsdateien werden vor der Umschaltung geschrieben
und danach anhand der tatsaechlich referenzierten Pfade bereinigt.

Die neue E-Rechnungs-Loeschfaehigkeit verlaeuft ausschliesslich ueber
`WebApp.tsx -> preload.deleteEInvoiceArtifact -> main IPC -> security policy`.
Die Security Policy akzeptiert nur regulaere Dateien als strikte Nachfahren des
app-eigenen Dokumentordners oder des KoSIT-Pruefordners. Sie ist von der
Dokument-Loesch-IPC getrennt, damit keine allgemein verwendbare Renderer-
Dateiloeschfunktion entsteht. `localStorageTransaction`, E-Rechnungs-Backup,
Capability-, Security-, Static-Smoke- und Playwright-Tests sichern diese Grenze.

Alle Preload-Aufrufe laufen zusaetzlich durch
`main.registerTrustedIpcHandler -> security.isTrustedIpcSender`. Damit ist die
Pfad- oder Payload-Pruefung nicht die erste Vertrauensgrenze: Bereits vor dem
jeweiligen Handler muessen App-Origin, Hauptframe und bekanntes
Bauplan-Buddy-Fenster zusammenpassen. Direkte `ipcMain.handle`-Registrierungen
sind nur innerhalb dieses zentralen Wrappers erlaubt und werden vom
`beta-smoke`-Gate gezaehlt.

Der Produktions-Renderer bindet weiterhin ausschliesslich an `127.0.0.1`,
verwendet nun aber standardmaessig einen vom Betriebssystem vergebenen freien
Port. Vor `resolveRendererFile` prueft der Server Methode und exakten
Loopback-Host. Dadurch bilden Renderer-Origin, Navigationsguard und
IPC-Senderguard pro App-Start dieselbe konkrete lokale Vertrauensgrenze, ohne
einen dauerhaft belegbaren festen Port vorauszusetzen.

Die Fenstergrenze wird durch explizite Sandbox-, Context-Isolation-,
WebSecurity- und WebView-Einstellungen ergaenzt. Renderer-Permissions laufen
ueber eine einzige Session-Policy; ausser sicherem Clipboard-Schreiben aus
bekannten App-Fenstern ist keine Browser-Berechtigung freigegeben. Datei-,
Benachrichtigungs- und Validatorfunktionen bleiben stattdessen auf den
typisierten, sendergeprueften Preload-/IPC-Pfaden.

Der Renderer-Server transformiert ausschliesslich ausgelieferte HTML-Dateien,
indem er pro Antwort einen zufaelligen Nonce in vorhandene Script-Tags setzt.
`security.createRendererContentSecurityPolicy` erzeugt dazu die einzige
Produktions-CSP. Damit gibt es keine zweite statische Policy und keine globale
Freigabe fuer Inline-Script-Elemente. Start-, Recovery- und Druckaktionen sind
ueber Event-Listener gebunden; Inline-Eventattribute werden von Tests blockiert
und `script-src-attr` steht auf `none`.

Auch die Typografie bleibt innerhalb dieser lokalen Grenze. `styles/fonts.css`
verwendet den Windows-/Systemschrift-Stack ohne Remote-Import; `index.html`
enthaelt keinen Font-Preconnect und die Produktions-CSP erlaubt fuer Styles und
Fonts nur App-Ressourcen, Inline-Styles beziehungsweise lokale `data:`-Fonts.

Die lokale Datei-Capability besitzt keine pauschale Benutzerordnerfreigabe.
App-Dokumente und E-Rechnungspruefungen liegen in zwei verwalteten Wurzeln;
externe Verknuepfungen werden ausschliesslich als exakte, vom nativen
Dateidialog bestaetigte Pfade versioniert im Hauptprozess hinterlegt. Der
Renderer kann weder Elternordner noch Nachbardateien selbst freischalten. Beim
Neu-Zuordnen oder Loeschen widerruft eine eigene, sendergepruefte IPC nur die
angegebene exakte Freigabe; sie erteilt keine neuen Zugriffsrechte.

Pfad- und Dateityppruefung bleiben getrennte Bedingungen. Die gemeinsame
Extension-Policy wird sowohl bei Dialogfiltern und Dialogergebnissen als auch
bei Read-, Write-, Exists-, Validator- und Open-IPC angewendet. Dadurch kann
keine erlaubte Pfadfreigabe in eine Freigabe ausfuehrbarer Inhalte umgedeutet
werden.
