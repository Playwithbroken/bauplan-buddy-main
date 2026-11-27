# Release 0.0.2-beta.17

> **Paketnotizen mit historischen Abnahmen.** Die markierte Artefaktbeobachtung
> ist von der Freigabe des heutigen Quellcodes getrennt.
> Aktueller Einstieg: [Dokumentation](README.md).

<!-- bauplan:artifact-observation:v1:start -->
## Vorhandenes Installer-Artefakt: Beobachtung, keine Abnahme

- Paketversion: `0.0.2-beta.17`
- Installer: `release/Bauplan Buddy Setup 0.0.2-beta.17.exe`
- Groesse: `246865569` Bytes
- SHA256: `C8E363671BD0D450B8C8712B280B2716BA9BFC3235B5F080819254AA990267A0`
- SHA512 (Datei und beta.yml): `pza/OA6fj6ryp5BYW5vZBwwW7iaS5rViVHBq7dA7SXVvfaxcJh89nTOhlWy9A5z8/iD2nbO/tZ9p4Uw0QAHxSA==`
- Metadaten-Zeitstempel: `2026-09-30T14:30:40.083Z`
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
- Einkauf und Lieferungen
- Teilwareneingänge und Lieferantenrechnungen mit Drei-Wege-Abgleich
- Rollen und Berechtigungen
- Einstellungen

Der lokale Procure-to-Pay-Fluss trennt Bestellung, Wareneingang,
Lieferantenrechnung und Auszahlung. Mengen oberhalb des gebuchten
Wareneingangs sperren die Rechnungsfreigabe; Preisabweichungen außerhalb der
Toleranz erfordern eine Freigabe der Geschäftsführung.

Nicht Teil dieser Beta sind produktive Cloud-Team-Nutzung, produktive
Backend-Integration, Admin-Spezialbereiche, unfertige Integrationen und
Realtime-/AI-Demo-Flaechen.

## Historischer Abnahme-Status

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
  Angebots-/Rechnungs-Export, lokale PDF-Ausgabe und Druckansicht mit Kunde/Projekt-Kontext,
  lokale Angebots-/Rechnungspositionen inklusive berechneter Netto-Summe und
  strukturierter Positionsdaten in Einzel- und Rechnungs-/Audit-Exporten,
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
  aktualisiert: Vite `7.3.5`, Electron `40.10.3`, Electron-Builder `26.15.7`
  und Electron-Updater `6.8.9`. Major-Upgrades bleiben fuer eine separate
  Produktphase ausgeklammert.
- Nachkontrolle vom 09.07.2026: `npm run quality:beta` lief nach den
  Cleanup-, Security- und CI-Gate-Commits erneut vollstaendig gruen, inklusive
  Jest (3 Suites, 21 Tests), Playwright-Beta-Smoke (20/20), Vite-Build und
  Bundle-Budget (`index-Bi04NI1T.js`, 439624 Bytes).
- Nachkontrolle vom 11.07.2026: `npm run quality:beta` lief nach lokalen
  Angebots-/Rechnungspositionen, PDF-Ausgabe und Druckansicht-Positionstabelle
  vollstaendig gruen. Abgedeckt waren 11 Jest-Suites mit 41 Tests,
  Playwright-Beta-Smoke 20/20, Vite-Build und Bundle-Budget
  (`index-iSh54qsc.js`, 453600 Bytes). Danach liefen
  `npm run build:desktop:win:unpacked`,
  `npm run verify:desktop-release:win:unpacked` und
  `npm run smoke:desktop:win:unpacked` gruen; die Verifikation bestaetigte
  `Bauplan Buddy.exe 0.0.2-beta.17`, der Smoke startete
  `release\win-unpacked\Bauplan Buddy.exe` erfolgreich.
- Der lokale unsigned Windows-Build nutzt `CSC_IDENTITY_AUTO_DISCOVERY=false`:
  Der Beta-Installer bleibt unsigned, aber EXE-Icon und
  VersionInfo-Ressourcen werden weiter geschrieben. Das Release-Verify prueft
  ProductName, FileDescription und CompanyName gegen `Bauplan Buddy`.
- Veroeffentlichte Windows-Artefakte duerfen nicht still unsigned sein. Der
  Publish-Preflight verlangt Zertifikat, Kennwort und den erwarteten SHA-256-
  Zertifikatfingerabdruck; der Release-Verifier akzeptiert nur eine gueltige
  Authenticode-Signatur mit exakt diesem Zertifikat. Lokale Beta-Dry-Runs
  bleiben davon getrennt und werden weiterhin explizit als `NotSigned`
  geprueft. Der Windows-Publish-Build setzt ausserdem
  `forceCodeSigning=true` und bereitet auf frischen CI-Runnern die gepinnte,
  hash-gepruefte Java-/KoSIT-Runtime explizit vor.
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
  `npm run audit:security` blockiert alle nicht aufgeloesten Moderate-, High-
  und Critical-Findings. Am 23.07.2026 wurden `dompurify`, `hono`, `shell-quote`,
  `tar`, `axios`, `js-yaml`, `brace-expansion` und `fast-uri` auf gepatchte
  Versionen aktualisiert. Der ungenutzte `shadcn`-Generator und seine
  MCP-/Hono-Abhaengigkeitskette wurden entfernt. Der GitHub-Haupt-CI-Workflow fuehrt
  `scope:desktop-beta`, `artifact:hygiene`, `changeset:beta`,
  `changeset:beta:diff`, `audit:security` und `test:inventory` vor Tests,
  Build, Bundle-Check und Playwright-Smoke aus; der Desktop-Release-Workflow
  fuehrt vor Preflight und Electron-Builder das komplette `quality:beta`-Gate
  aus.
- Der lokale CSV-/CAMT.053-Bankabgleich ordnet nur positive Zahlungseingaenge
  automatisch zu. Exakte Rechnungsreferenzen werden als ganze Referenz
  geprueft; der Kundenfallback verlangt einen eindeutigen offenen Kandidaten,
  Cent-genauen Betrag und plausibles Buchungsdatum. Ausgaenge, Gutschriften,
  bereits bezahlte Rechnungen, Teilreferenzen und mehrdeutige Treffer bleiben
  unzugeordnet. Die Matchingregel wird lokal gespeichert und exportiert.
  Automatische und manuelle Zuordnungen sowie das Entfernen einer Zuordnung
  erzeugen verkettete Audit-Eintraege ohne Gegenpartei oder Verwendungszweck.
  Bankumsatz und Audit-Journal werden ueber einen kontrollierten lokalen
  Commit-Pfad geschrieben; Fehler auf einem der beiden Speicher-Keys lassen
  Zuordnung und Journal unveraendert.
- Die Rechnungsstatuslogik blockiert die Finalisierung bei fehlenden
  Pflichtangaben oder ungueltigen Konditionen. Eine Zahlung kann erst nach der
  Finalisierung bestaetigt werden. Ein fehlgeschlagener lokaler Workspace-
  Schreibvorgang veraendert weder den sichtbaren Rechnungsstatus noch das
  Audit-Journal. Auch ein Fehler beim Schreiben des Audit-Journals weist die
  Rechnungsaktion vor der Workspace-Aenderung ab. Beide Fehlerrichtungen sind
  im Playwright-Smoke abgedeckt.
- Struktur und Hash-Kette des lokalen Audit-Journals werden vor
  steuerrelevanten Rechnungs- und Bankaktionen geprueft. Ein manipuliertes
  Journal blockiert weitere Aktionen und lokale Backup-Exporte. Ein Backup
  mit manipuliertem Journal wird vor Bestaetigung und vor dem ersten Restore-
  Schreibvorgang abgewiesen, statt ungueltige Eintraege still zu entfernen.
- Der lokale Bankumsatzspeicher verwendet ebenfalls eine strenge
  Integritaetspruefung. Beschaedigtes JSON, ungueltige oder doppelte Umsaetze,
  Fremdwaehrung und Ueberschreitung des 500-Umsatz-Limits blockieren Import,
  Zahlungsbestaetigung und Backup. Restore prueft alle Umsaetze vor
  Bestaetigung; Fingerabdruecke werden aus den Umsatzfeldern neu berechnet.
- Die lokale Web/Desktop-Faehigkeitsschicht ist getestet: Dokumentimport,
  Dokumentverlinkung, Dokumentoeffnung, Backup-Restore und Desktop-Update-Check
  haengen an `src/utils/appCapabilities.ts` und werden durch
  `src/app-capabilities.test.ts` abgesichert.
- Das Jest-Beta-Gate ist bewusst inventarisiert und wird durch
  `npm run test:inventory` abgesichert: `npm run test` umfasst 28 explizit
  gelistete Beta-Testdateien; 82 weitere Legacy-/Full-Suite-Tests bleiben als
  separater Haertungsblock ausserhalb der lokalen Desktop-Beta-Abnahme.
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

Die Projektplanung kann interne Personalvollkostensaetze und historische
Satz-Snapshots fuer neue Plan-Zuweisungen und Ist-Buchungen verwenden.
Kostenabweichungen werden nur bei vollstaendiger Stundenbewertung gezeigt.
Das ist keine vollstaendige Projektergebnisrechnung: Material, Maschinen,
Fremdleistungen, Erloese und Gewinn fehlen weiterhin. Die lokalen Saetze und
Sicherungen sind in dieser Beta nicht verschluesselt und muessen ueber den
Windows-Benutzerzugang sowie sichere Ablage geschuetzt werden.

## Historische Artefaktreferenz vom 27.08.2026

Diese Werte gehoeren zum damaligen Paket. Der Beobachtungsblock am Anfang
nennt das heute vorhandene Artefakt, ohne die folgenden frueheren
Pruefungen als Abnahme dieses anderen Pakets zu uebernehmen.

- Installer: `release/Bauplan Buddy Setup 0.0.2-beta.17.exe`
- Blockmap: `release/Bauplan Buddy Setup 0.0.2-beta.17.exe.blockmap`
- Updater-Metadaten: `release/beta.yml`
- Groesse: `203876625` Bytes
- SHA256: `D61A2D73FE51B7C5C7E2F6027B2AFC31508946D3A0454D42E955BF8FCCC44755`
- `beta.yml` Release-Date: `2026-08-27T15:00:56.608Z`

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
  lesbare Dateien werden als Warnung protokolliert. Backup-Schema 13 nimmt
  einen E-Rechnungsnachweis nur mit XML und beiden KoSIT-Berichten vollstaendig
  auf. Restore verifiziert die drei Dateien erneut per SHA-256 und deaktiviert
  unvollstaendige oder manipulierte Nachweise.
- Reset und Backup-Import ueberschreiben lokale Daten nur nach sichtbarer
  Bestaetigung. Der Installer-Smoke akzeptiert diese Bestaetigungen im
  automatisierten Backup/Restore-Pfad.
- Der Supportbericht enthaelt sichere Summen zu Dokumenten und Drucklayout,
  aber keine Projekt-, Kunden-, Dokumenttitel, Dateipfade, Logo-Dateinamen oder
  Logo-Daten.
- `npm run audit:security` ist gruen. Die vorherige moderate
  `exceljs`/`uuid`-Finding-Kette wurde durch Entfernen der ungenutzten direkten
  `exceljs`-Dependency geschlossen; Excel-Export im bestehenden Code nutzt
  `@e965/xlsx`.
- Sicherheits-Nachkontrolle vom 29.07.2026: Gesamt- und Produktionsaudit
  erlauben nur nachgewiesene `brace-expansion`-Sicherheits-Backports sowie die
  bis 31.10.2026 befristete React-Router-Advisory
  `GHSA-qwww-vcr4-c8h2`. Diese betrifft instabile RSC-APIs; die Desktop-Beta
  verwendet deklaratives `HashRouter`-Routing und weder RSC noch Server
  Actions. `npm run audit:prod` nutzt denselben Guard mit `--omit=dev`.
  Unbekannte, nicht gepatchte oder abgelaufene Moderate-, High- und
  Critical-Findings blockieren beide Gates.
- Logo, Logogroesse, Logo-Position, Briefkopf, Brieffuss, Papierformat,
  Ausrichtung und Raender sind lokale Drucklayout-Einstellungen. Das Logo kann
  als PNG, JPG oder WebP bis 1 MB hinterlegt, in Klein, Normal oder Gross
  angezeigt und neben oder ueber dem Briefkopf platziert werden. Angebote und
  Rechnungen koennen eine Druckansicht oeffnen und als lokale PDF-Datei
  herunterladen. Erfasste Positionszeilen werden in PDF und Druckansicht
  separat ausgewiesen und fliessen in Netto-, Rabatt-, Steuer- und
  Bruttoberechnung ein.
  Unter `Einstellungen >
  Drucklayout` gibt es eine Drucklayout-Vorschau fuer Logo, Briefkopf,
  Brieffuss, Papierformat, Raender und native Druckdialog-Pruefung sowie einen
  bestaetigten Reset auf Standardwerte. Rechtliche Freigabehinweise bleiben
  bewusst in Einstellungen, Audit-Export und manueller QA dokumentiert; die
  normale Rechnungsmaske vermeidet unfertige GoBD-/E-Rechnungsversprechen.
- Rechnungsansicht und Pruefexporte verwenden eine gemeinsame
  EN16931-Readiness-Pruefung. Sie dokumentiert offene Daten-, Profil- und
  Validator-Anforderungen, erzeugt aber noch keine produktive E-Rechnung.
- Das lokale Rechnungsprofil speichert die codierte Zahlungsart BT-81 als
  `58` (SEPA-Ueberweisung) oder `30` (Ueberweisung). SEPA-Readiness prueft
  die IBAN inklusive Modulo-97-Pruefsumme.
- Rechnungsstammdaten, Kunden und Rechnungs-Snapshots verwenden eine
  gemeinsame strukturierte Anschrift aus Strasse, PLZ, Ort und ISO-Land.
  Druckanschriften werden daraus abgeleitet; alter Freitext bleibt lesbar,
  wird aber nicht automatisch als E-Rechnungsstruktur interpretiert.
- Der lokale Bankabgleich verarbeitet CSV und CAMT.053: Umsaetze werden
  importiert, dedupliziert, automatisch ueber Rechnungsnummer und Bruttobetrag
  zugeordnet und koennen bei passendem Bruttobetrag manuell einer Rechnung
  zugeordnet werden. Die Quelle der Zuordnung wird als `auto` oder `manual`
  gespeichert und im Rechnungs-/Audit-Export ausgegeben. Es gibt keinen
  automatischen Bankabruf und keine Speicherung von Bankzugangsdaten.
- Die Produktroadmap enthaelt jetzt einen eigenen Angebots-/LV-
  Kalkulationsstrang. Bauplan Buddy soll spaeter grosse Leistungsverzeichnisse
  importieren, Positionen pruefen, Kalkulationsrezepte und lokale
  Erfahrungswerte nutzen und kontrollierte Vorschlaege fuer Einheitspreise
  machen. Fuer diese Beta ist das als Roadmap dokumentiert, nicht als
  vollautomatische KI-Preisfreigabe.
- Ein lokaler Archivklassifizierer bereitet die spaetere, ausdruecklich
  freizugebende Nutzung eigener Projektarchive vor. Er trennt LV,
  Kalkulation, Plan, Auftrag, Einkauf und Statik und schliesst
  Sicherungskopien, Kopien, leere Dateien sowie Ordnervorlagen aus.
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
- Die Unternehmenssteuerung erzwingt vor der lokalen Projektanlage drei
  aktuelle Wochenfreigaben fuer Vertrieb, Kalkulation und Projektleitung.
  Freigaben sind an einen Fingerprint der Planungsdaten gebunden. Das ist ein
  belastbarer lokaler Desktop-Workflow, aber noch kein zentrales Multi-User-
  RBAC und keine rechtssichere digitale Signatur.
- Persönliche Planstunden werden direkt an den gemeinsamen Projektphasen
  gespeichert und gegen lokale Mitarbeiterkapazität, Abwesenheiten und
  Qualifikationen geprüft.
- Lokale Ist-Stunden werden im selben Workspace projekt-, phasen- und
  mitarbeiterbezogen gespeichert und als Stunden-Plan-Ist-Vergleich
  ausgewertet. Sie sind nicht für Lohnabrechnung oder gesetzliche
  Arbeitszeitnachweise freigegeben. Eine Kosten-Nachkalkulation folgt erst mit
  kontrollierten Stundensätzen.

## Relevante Dokumente

- `docs/DESKTOP_BETA_STATUS.md`
- `docs/RELEASE_v0.0.1_CHECKLIST.md` (historisch benannte lokale Beta-Checkliste)
- `docs/DESKTOP_BETA_MANUAL_QA.md`
- `docs/DESKTOP_RELEASE_PIPELINE.md`
