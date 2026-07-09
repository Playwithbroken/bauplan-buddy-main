# Desktop Beta Status

Stand: `0.0.2-beta.17`

## Beta-Ziel

Bauplan Buddy ist fuer diese Beta eine lokale Windows/Electron-Desktop-App. Die
App laeuft local-first mit `localStorage`-Persistenz und ohne Pflicht auf
Supabase, Backend-API oder Cloud-Synchronisierung.

## Stabiler Beta-Scope

- Dashboard
- Projekte
- Angebote
- Rechnungen
- Kalender
- Kunden
- Dokumente
- Einstellungen

Experimentelle Demo-, Admin- und Integrationsbereiche sind nicht Teil der
sichtbaren Beta-Oberflaeche.

GoBD-Konformitaet, finale Rechnungspflichtangaben, E-Rechnung und
automatischer Bankabgleich sind noch nicht produktiv freigegeben. Der
verbindliche Umsetzungsrahmen steht in
`docs/COMPLIANCE_AND_BANKING_ROADMAP.md`. Die sichtbare Desktop-Beta darf
deshalb nur als lokale Beta fuer Datenerfassung, Drucklayout, Exportpruefung
und manuelle QA beschrieben werden, nicht als rechts- oder steuerlich
abgenommene Buchhaltungsloesung.

Am 24.06.2026 wurde der erste Rechnungs-Compliance-Block umgesetzt:
Rechnungen speichern jetzt lokale Pflichtangaben fuer leistendes Unternehmen,
Steuernummer/USt-IdNr., Rechnungsempfaenger, Rechnungsnummer, Leistungsdatum,
Leistungsbeschreibung und Steuersatz. Die Bearbeiten-Maske validiert diese
Angaben vor dem Speichern, Exportdateien enthalten einen strukturierten
`invoiceDetails`-Block mit Netto-, Steuer- und Bruttowerten, und die
Druckansicht zeigt dieselben Rechnungsdaten mit Warnung bei fehlenden
Pflichtangaben. Das ist noch keine GoBD-/E-Rechnungsfreigabe; Nummernkreis,
Finalisierungssperre, Storno/Gutschrift, Audit-Journal und E-Rechnung bleiben
separate Folgearbeiten.

Am 24.06.2026 wurde der zweite Rechnungs-Compliance-Block umgesetzt:
Rechnungen starten als `Entwurf` und koennen nach vollstaendig erfassten
Pflichtangaben auf `Finalisiert` gesetzt werden. Finalisierte Rechnungen
speichern `finalizedAt`, bleiben exportier- und druckbar, sind aber in der
sichtbaren Desktop-Beta fuer Bearbeiten, Loeschen und Beziehungswechsel
gesperrt. Ruecknahme, Storno/Gutschrift und revisionssicheres Audit-Journal
bleiben bewusst separate Folgearbeiten.

Am 27.06.2026 wurde der dritte Rechnungs-Compliance-Block umgesetzt:
Finalisierte Rechnungen koennen eine lokale Gutschrift erzeugen. Die
Originalrechnung bleibt unveraendert, die Gutschrift erhaelt eine eigene
Rechnungsnummer, einen negativen Betrag, `status: Gutschrift`,
`correctionOfInvoiceId`, `correctionCreatedAt` und `finalizedAt`. Export und
Druckansicht zeigen die Referenz auf die Originalrechnung. Pro Originalrechnung
wird in der sichtbaren Beta nur eine Gutschrift angeboten; ein vollstaendiges
Storno-/Mehrfachkorrektur- und Audit-Journal bleibt ein Folgeblock.

Am 27.06.2026 wurde der vierte Rechnungs-Compliance-Block umgesetzt:
Steuerrelevante Rechnungsaktionen schreiben jetzt ein lokales
`bauplan_beta_audit_journal`. Protokolliert werden `invoice.created`,
`invoice.updated`, `invoice.finalized` und `invoice.correction_created` mit
Zeitpunkt, Benutzerrolle, Rechnungs-ID, Rechnungsnummer und schlanken
Ereignisdetails. Die Datensicherung enthaelt das Audit-Journal und stellt es
beim Import wieder her; der Supportbericht enthaelt nur Audit-Zaehler und
keine rohen Audit-Eintraege. Das ist weiterhin ein lokales Beta-Journal und
noch kein revisionssicheres GoBD-Archiv.

Am 27.06.2026 wurde der Nummernkreis-Block umgesetzt: Rechnungen und
Gutschriften nutzen jetzt einen eigenen lokalen Zaehler unter
`bauplan_beta_numbering`. Neue Rechnungen reservieren `RE-xxx`,
Gutschriften reservieren `GS-xxx`; alte lokale Daten heben den Zaehler beim
Lesen automatisch auf den hoechsten vorhandenen Stand an. Datensicherung,
Wiederherstellung und Supportbericht enthalten die Nummernkreis-Metadaten,
ohne rohe Rechnungsdaten im Supportbericht auszugeben. Manuelle
Rechnungsnummern bleiben fuer die Beta noch bearbeitbar; eine spaetere
Produktphase muss eindeutige Nummernkreis-Sperren und organisatorische
Nummernkreisregeln haerten.

Am 27.06.2026 wurde die lokale Eindeutigkeitspruefung fuer Rechnungsnummern
ergaenzt. Die Bearbeiten-Maske blockiert doppelte Rechnungsnummern sofort mit
konkreter Meldung, und die Store-Schicht prueft defensiv erneut, bevor
Rechnungsdaten gespeichert werden. Damit bleiben manuelle Korrekturen in der
Beta moeglich, ohne lokal doppelte Rechnungs- oder Gutschriftnummern zu
erlauben.

Am 27.06.2026 wurde Bankabgleich Phase 1 umgesetzt: Die Desktop-Beta bietet in
den Einstellungen einen lokalen CSV-Import fuer Bankumsaetze mit den Spalten
Datum, Name, Verwendungszweck und Betrag. Es werden keine Bankzugangsdaten
gespeichert und kein automatischer Bankabruf ausgefuehrt. Importierte
Umsaetze werden lokal unter `bauplan_beta_bank_transactions` gespeichert,
gegen Rechnungsnummer und Bruttobetrag gematcht, in Backups gesichert und beim
Restore wiederhergestellt. Der Supportbericht enthaelt nur sichere
Import-Zaehler, keine rohen Umsatzdaten. Der CSV-Parser akzeptiert deutsche
Bankexporte mit Semikolon, Komma, Tab, gequoteten Feldern, Dezimalkomma und
Soll-/Minusbetraegen.

Am 30.06.2026 wurde der lokale Bank-CSV-Import gegen doppelte Umsaetze
gehaertet. Importierte Umsaetze erhalten einen lokalen Fingerabdruck aus Datum,
Name, Verwendungszweck und Betrag; bereits vorhandene Umsaetze werden bei
erneutem Import uebersprungen und in der Importmeldung ausgewiesen. Alte
gespeicherte Umsaetze bleiben kompatibel, weil der Fingerabdruck beim Lesen
nachberechnet wird.

Am 28.06.2026 wurde ein lokaler Rechnungs- und Audit-Export ergaenzt. Der
Export enthaelt Rechnungen mit Pflichtfeldstatus, Nummernkreis, Audit-Journal,
Kunden-/Projekt-Kontext und importierte Bankumsaetze inklusive lokaler
Zuordnung. Er ist bewusst als Beta-Pruefexport gekennzeichnet und stellt keine
GoBD-, E-Rechnungs- oder steuerliche Produktivfreigabe dar. Der Supportbericht
bleibt davon getrennt und enthaelt weiterhin keine rohen Fachdatensaetze.
Seit dem 02.07.2026 enthaelt die Summary des Rechnungs- und Audit-Exports
zusaetzlich `invoicesWithConditionWarnings`, damit defekte
Rechnungskonditionen in Auswertungen sofort sichtbar sind.
Am 01.07.2026 wurden auch die einzelnen lokalen Angebots- und Rechnungsexporte
um maschinenlesbare `complianceStatus`-Metadaten ergaenzt. Sie kennzeichnen den
Export als `desktop-local-storage`, setzen `goBDApproved`, `eInvoiceReady` und
`automaticBankSync` bewusst auf `false` und melden bei Rechnungen, ob die
lokalen Pflichtfelder vollstaendig sind. Seit dem 02.07.2026 melden Angebots-
und Rechnungsexporte zusaetzlich `conditionsComplete`, damit defekte Zahlungs-,
Rabatt-, Skonto- oder Steuerkonditionen maschinenlesbar von formal
vollstaendigen Pflichtfeldern getrennt sind.
Der Supportbericht meldet seit dem 02.07.2026 dazu nur sichere
`conditionCounts` wie `quotesWithWarnings`, `invoicesWithWarnings` und
`incompleteInvoices`, ohne Angebots- oder Rechnungsrohdaten auszugeben.
Seit dem 03.07.2026 enthaelt auch die lokale Datensicherung diese
`conditionCounts`, damit Backup-Dateien vor dem Einspielen schnell auf
Konditionswarnungen pruefbar sind. Die eigentlichen Datensaetze bleiben
weiterhin Bestandteil der Sicherung und werden beim Restore normal
wiederhergestellt. Die Datensicherung enthaelt seitdem ausserdem
`schemaVersion: 2`, damit kuenftige Backup-Migrationen von der App-Version
getrennt steuerbar bleiben; aeltere Backups ohne Schema-Version bleiben beim
Einspielen weiterhin kompatibel, solange sie einen gueltigen `store` enthalten.
Backups mit einer hoeheren Schema-Version als die aktuelle App-Version werden
seitdem bewusst abgelehnt, damit Daten aus zukuenftigen Versionen nicht still
in eine aeltere lokale Struktur geschrieben werden.

Am 28.06.2026 wurde das lokale Audit-Journal um eine einfache Pruefkette
erweitert. Neue Journal-Eintraege erhalten `previousHash` und `entryHash`; der
Rechnungs- und Audit-Export enthaelt einen `auditChain`-Status, und der
Supportbericht meldet nur sichere Summen zur Kettenpruefung. Das macht lokale
Manipulationen in Beta-Exporten besser sichtbar, ersetzt aber kein
revisionssicheres GoBD-Archiv.

Am 28.06.2026 wurde die Zahlungsbestaetigung fuer Rechnungen geschaerft:
`Bezahlt` kann in der Desktop-Beta nur nach einer bewussten lokalen
Bestaetigung gesetzt werden. Wenn ein passender Bankumsatz zugeordnet ist,
wird `paymentSource: bank_match` gespeichert, sonst `paymentSource: manual`.
Der Zeitpunkt landet in `paidAt`, das Audit-Journal schreibt
`invoice.payment_confirmed`, und Export/Druckansicht zeigen die
Zahlungsbestaetigung.

Am 28.06.2026 wurde auch die Ruecknahme einer Zahlungsbestaetigung abgesichert:
Wird eine bezahlte Rechnung wieder auf einen anderen Status gesetzt, fragt die
App nach einer Storno-Bestaetigung, entfernt `paidAt` und `paymentSource` aus
dem aktuellen Rechnungszustand, setzt `paymentReversedAt` und protokolliert
`invoice.payment_reversed` mit den vorherigen Zahlungsdaten. Dadurch
verschwindet eine Zahlung nicht still aus dem lokalen Verlauf.

Am 28.06.2026 wurde das Rechnungsfaelligkeitsmodell ergaenzt. Neue Rechnungen
erhalten standardmaessig ein 14-Tage-Faelligkeitsdatum, das in der
Bearbeiten-Maske geaendert werden kann. Rechnungslisten, Dashboard,
Druckansicht und Export zeigen Faelligkeit bzw. Ueberfaelligkeit; bezahlte
Rechnungen und Gutschriften werden dabei nicht als ueberfaellig bewertet.

Am 28.06.2026 wurden strukturierte Zahlungskonditionen fuer Rechnungen
ergaenzt. Das Zahlungsziel ist als Tagewert bearbeitbar und berechnet das
Faelligkeitsdatum ab Ausstellungsdatum vor, das weiterhin manuell
ueberschrieben werden kann.
Rabatt/Skonto-Prozent und Skontofrist werden separat gespeichert; Export und
Druckansicht enthalten `paymentTermsDays`, `discountPercent`, `discountDays`
und `discountDueDate`. Der Bruttobetrag bleibt unveraendert; zusaetzlich
berechnet die App `discountAmount` und `payableWithDiscount` als Zahlbetrag
bei rechtzeitiger Skonto-Zahlung.
Seit dem 01.07.2026 wird auch `discountDueDate` ab Ausstellungsdatum
berechnet, damit Zahlungsziel und Skontofrist dieselbe fachliche Basis nutzen.

Am 29.06.2026 wurden Angebotskonditionen ergaenzt. Angebote speichern jetzt
`quoteValidUntil`, `paymentTermsDays` und `discountPercent`; Export und
Druckansicht enthalten `quoteDetails` mit Basisbetrag, Rabattbetrag und
`amountAfterDiscount`. Damit sind Angebotsgueltigkeit, Zahlungsziel nach
Rechnung und Angebotsrabatt lokal nachvollziehbar, ohne die
Rechnungspflichtangaben mit dem Angebotsflow zu vermischen.
Seit dem 01.07.2026 blockiert die Bearbeiten-Maske eine Angebotsgueltigkeit,
die vor dem Angebotsdatum liegt.
Seit dem 02.07.2026 werden Angebotsberechnungen defensiv gegen kaputte lokale
Altdaten abgesichert: Ungueltige Rabattprozente werden fuer Summenberechnung
nicht angewendet, und die Rechnungserzeugung aus Angeboten faellt bei
ungueltigem Zahlungsziel auf das Standard-Zahlungsziel der Rechnungsdaten
zurueck. Anzeige, Druckansicht und Export markieren solche importierten
Angebotskonditionen zusaetzlich mit `Konditionen pruefen`, statt ungueltige
Rabatt- oder Zahlungszielwerte als normale Konditionen auszugeben. Der
Angebotsexport setzt dafuer `quoteDetails.quote.requiredConditionsComplete`
und `complianceStatus.conditionsComplete` auf `false`.

Am 29.06.2026 wurde der lokale Uebergang von Angebot zu Rechnung ergaenzt.
Angenommene Angebote koennen einmalig eine Entwurfsrechnung erzeugen. Die App
uebernimmt Kunde, Projekt, Zahlungsziel, Betrag nach Angebotsrabatt und eine
`quoteId`-Referenz; die Rechnung bleibt danach ein normaler lokaler
Rechnungsentwurf mit eigenen Pflichtangaben, Finalisierung und Audit-Journal.
Bekannte lokale Absenderdaten, Empfaengername und -anschrift werden
vorbefuellt; unbekannte Pflichtdaten bleiben aber unvollstaendig, damit keine
Platzhalter als rechnungsfertig gelten.

Am 29.06.2026 wurden lokale Kundendaten um `customerEmail`, `customerPhone`
und `customerAddress` erweitert. Kunden koennen damit eine Anschrift und
Kontaktinformationen speichern; Rechnungen aus angenommenen Angeboten
uebernehmen die Kundenanschrift als Empfaengeranschrift, sofern sie lokal
hinterlegt ist.

Am 29.06.2026 wurden lokale Rechnungsdaten in den Einstellungen ergaenzt.
`bauplan_beta_billing_profile` speichert leistendes Unternehmen, Anschrift,
Steuernummer/USt-IdNr., Bankname, IBAN, BIC, Zahlungshinweis,
Standard-Steuersatz und Standard-Zahlungsziel. Neue Rechnungen und Rechnungen
aus angenommenen Angeboten werden daraus vorbefuellt; Rechnungsexport und
Druckansicht enthalten die Zahlungsdaten, sofern sie gepflegt sind.
Datensicherung und Restore enthalten das Profil, der Supportbericht meldet nur
sichere Metadaten ohne rohe Absender-, Steuer- oder Bankdaten.
IBAN und BIC werden beim Speichern ohne Leerzeichen und in Grossschreibung
normalisiert, damit Export, Backup und Druckansicht konsistente Zahlungsdaten
verwenden.

Am 30.06.2026 wurden Zahlungsziel-, Rabatt- und Skonto-Eingaben weiter
abgesichert. Zahlungsziel und Skontofrist sind lokal auf maximal 365 Tage
begrenzt, Rabatt/Skonto bleibt auf 0 bis 100 Prozent begrenzt. Die automatische
Faelligkeitsberechnung nutzt dieselbe Grenze, damit keine unrealistischen
Zahlungsdaten in Rechnung, Angebot, Export oder Druckansicht gelangen.

Am 30.06.2026 wurde die lokale Steuerhinweis-Pruefung ergaenzt. Rechnungen mit
`0 %` Steuersatz gelten nur dann als vollstaendig, wenn ein
Steuerbefreiungs- oder Reverse-Charge-Hinweis gepflegt ist. Die Bearbeiten-
Maske begrenzt den Steuersatz auf 0 bis 100 und meldet fehlende Hinweise als
konkrete Pflichtangabe. Das bleibt eine lokale Beta-Pruefung und ersetzt keine
steuerliche Einzelfallfreigabe.

Am 30.06.2026 wurde die Betragsvalidierung fuer Rechnungen geschaerft.
Negative Betraege werden in normalen Rechnungsentwuerfen mit einer konkreten
Meldung blockiert und auf den vorhandenen Gutschrift-Flow verwiesen. Die
zentrale Pflichtfeldpruefung bewertet ausserdem normale Rechnungen nur mit
positivem Nettoentgelt und Gutschriften nur mit negativem Betrag als
vollstaendig. Dadurch bleiben normale Rechnungen positiv, waehrend Korrekturen
weiterhin ueber separate Gutschriften mit eigenem Nummernkreis laufen.

Am 30.06.2026 wurde die Datumsvalidierung fuer Rechnungspflichtangaben
geschaerft. Ausstellungsdatum, Leistungsdatum und Faelligkeitsdatum gelten nur
noch als vollstaendig, wenn sie als echtes `YYYY-MM-DD`-Datum validierbar sind.
Damit fallen auch defekte oder importierte lokale Datumswerte im
Pflichtfeldstatus auf.

Am 01.07.2026 wurde das Ausstellungsdatum auch in der Rechnungsbearbeitung
sichtbar gemacht. Das Feld schreibt weiterhin in das bestehende lokale
Rechnungsdatum, laeuft durch dieselbe Pflichtfeldpruefung und erscheint als
`issueDate` in Export und Druckansicht.
Am 01.07.2026 wurde die logische Datums- und Skontopruefung ergaenzt:
Rechnungen koennen nicht gespeichert werden, wenn das Faelligkeitsdatum vor dem
Ausstellungsdatum liegt oder die Skontofrist laenger als das Zahlungsziel ist.
Die zentrale Pflichtfeldpruefung bewertet dieselben Wertebereiche auch fuer
wiederhergestellte oder importierte lokale Rechnungen, damit Steuersatz,
Zahlungsziel, Rabatt/Skonto und Skontofrist mit kaputten Werten nicht als
vollstaendig gelten.
Seit dem 02.07.2026 werden solche defekten Rechnungswerte in Liste,
Druckansicht und Export zusaetzlich mit `Rechnungswerte pruefen` markiert.
Ungueltige Zahlungsziel-, Rabatt- oder Skontowerte werden nicht als normale
Zahlungskonditionen ausgegeben. Der Rechnungsexport setzt dafuer
`invoiceDetails.invoice.requiredConditionsComplete` und
`complianceStatus.conditionsComplete` auf `false`.

Am 30.06.2026 wurde die Rechnungsnummer-Pruefung erweitert. Neben der lokalen
Eindeutigkeitspruefung werden offensichtliche Platzhalter und kaputte
Rechnungsnummern im Pflichtfeldstatus blockiert. Erlaubt bleiben kompakte
manuelle Nummern mit Buchstaben, Zahlen sowie `-`, `_`, `/` und `.`, damit
lokale Nummernkreise wie `RE/2026-001` moeglich bleiben.

Am 28.06.2026 wurde eine lokale Mahnwesen-Basis ergaenzt. Ueberfaellige,
unbezahlte Rechnungen koennen bewusst mit `Mahnung erfassen` protokolliert
werden. Die App versendet keine E-Mail und startet kein Inkasso; sie erhoeht
lokal `reminderLevel`, setzt `reminderDate`, schreibt
`invoice.reminder_recorded` ins Audit-Journal und nimmt die Mahndaten in
Export, Druckansicht und Rechnungs-/Audit-Export auf.

Der aktuelle Import-/Routenstand ist in
`docs/DESKTOP_BETA_IMPORT_GRAPH.md` dokumentiert. Der normale Einstieg
`main.tsx -> App.tsx -> WebApp.tsx` rendert nur den reduzierten Beta-Scope;
alte Demo-, Admin-, AI-, Realtime- und `*WithSidebar`-Dubletten bleiben
quarantaenisiert und ohne Preload-Mapping.

## Lokale Konten

- `admin@bauplan.de` / `admin123`
- `manager@bauplan.de` / `manager123`
- `user@bauplan.de` / `user123`

Diese Konten sind nur fuer die lokale Desktop-Version gedacht.

## Quality-Gates

Lokaler Gate-Stand:

- Das Security-Gate `npm run audit:security` blockiert High- und Critical-
  Findings immer. Moderate-Findings blockieren ebenfalls, ausser der eng
  dokumentierten dev-only Jest/Istanbul-`js-yaml`-Kette
  `GHSA-h67p-54hq-rp68`, die nur bis `2026-07-31` erlaubt ist, weil upstream
  `@istanbuljs/load-nyc-config@1.1.0` noch auf `js-yaml@^3.13.1` haengt und
  `npm audit fix --force` einen brechenden `ts-jest`-Downgrade vorschlaegt.
- `npm run audit:prod` kapselt zusaetzlich
  `npm audit --omit=dev --audit-level=moderate` und blockiert produktive
  Vulnerabilities ab Moderate. Das Script laeuft lokal, im CI-Beta-Gate und im
  woechentlichen Security-Workflow.
- Der lokale und CI-Laufzeitrahmen ist in `package.json` dokumentiert:
  Node `>=22 <23`, npm `>=11 <12`. Die Beta-relevanten GitHub Actions nutzen
  Node 22.
- `npm run preflight:runtime` prueft diesen Rahmen technisch und laeuft als
  erster Schritt von `npm run quality:beta`.
- Der Haupt-CI-Workflow und der Security-Workflow fuehren den Runtime-Preflight
  nach `npm ci` ebenfalls explizit aus; der Desktop-Release-Workflow ist ueber
  `npm run quality:beta` abgedeckt.
- Der GitHub-Haupt-CI-Workflow fuehrt den Desktop-Beta-Scope-Check,
  `npm run artifact:hygiene`, `npm run changeset:beta`,
  `npm run changeset:beta:diff`, `npm run audit:security` und
  `npm run test:inventory` jetzt ebenfalls aus, bevor Unit-Tests, Build und
  Playwright-Smoke laufen. Nach dem Vite-Build fuehrt er zusaetzlich
  `npm run bundle:beta` aus, damit zu grosse JavaScript-Chunks auch in PRs
  blockieren. Damit pruefen lokale Beta-Gates und Haupt-CI dieselben
  Scope-, Artefakt-, Changeset-, Security- und Test-Inventar-Regeln.
- Der GitHub-Desktop-Release-Workflow fuehrt vor Preflight und
  Electron-Builder nun `npm run quality:beta` aus. Tag- und manuelle
  Desktop-Releases koennen damit Scope-, Security-, Unit-, E2E- oder
  Build-Fehler nicht mehr ueberspringen.
- Das lokale Guard-Skript `npm run changeset:beta` prueft vor einem spaeteren
  Commit nur die gestagten Dateien gegen den dokumentierten
  Desktop-Beta-Changeset. Dadurch blockiert der grosse Dirty-Worktree nicht,
  aber generierte Artefakte und fremde Dateien fallen vor dem Commit auf.
- Der zusaetzliche Audit-Befehl `npm run changeset:beta:worktree` prueft den
  gesamten Dirty-Worktree als Sortierhilfe. Am 18.06.2026 zeigt er 75
  Beta-Dateien innerhalb des dokumentierten Changesets und 164 bewusst
  ungepruefte/fremde Dirty-Dateien ausserhalb; der echte Commit-Guard bleibt
  der Staged-Check `npm run changeset:beta`.
- `npm run changeset:beta:list` gibt dieselben commitfaehigen dirty
  Beta-Dateien aus, ohne etwas zu stagen.
- `npm run test:inventory` prueft, dass das Jest-Beta-Gate bewusst nur
  `src/app-capabilities.test.ts`, `src/beta-smoke.test.ts` und
  `src/electron-security.test.ts` umfasst, und zaehlt die vorhandenen
  Legacy-/Full-Suite-Tests als separaten Haertungsblock. Dadurch wird die
  enge Beta-Testauswahl explizit und kann nicht unbemerkt mit Legacy-Tests
  vermischt oder ausgeduennt werden.
- `npm run artifact:hygiene` prueft, dass generierte Artefaktordner wie
  `dist/`, `release/`, Playwright-/Test-Output und lokale Tool-Ausgaben in
  `.gitignore` stehen und nicht getrackt sind. Historisch getrackte
  `coverage/`-Dateien werden als separater Cleanup-Block gemeldet, aber nicht
  Teil des Beta-Changesets.
- `npm run changeset:beta:foreign` gibt die fremden Dirty-Dateien gruppiert
  aus, ohne Dateien zu veraendern oder das lokale Gate rot zu faerben. Damit
  ist der grosse Cleanup-Block reproduzierbar sortierbar, ohne den
  Desktop-Beta-Commit mit alten Legacy-Aenderungen zu vermischen. Der Report
  zeigt zusaetzlich Git-Statuskennzeichen; aktuell sind es 105 geaenderte,
  54 ungetrackte und 4 bereits geloeschte Fremddateien. Seit 17.06.2026
  trennt er Navigation/Suche, Modul-State-Hooks, alte Kernseiten
  (`old-core-page`), eindeutig ausgeblendete Komponenten (`component-alt`) und
  gemeinsame UI-Komponenten separat aus. Seit 17.06.2026 werden ausserdem
  Bootstrap-Fallback, gemeinsame Context-Dateien und gemeinsame Type-Reexports
  separat ausgewiesen, damit der verbleibende Page-/Component-Cleanup in klare
  Produkt- und Legacy-Bloecke zerlegt werden kann. Die vier geloeschten
  Alt-/Backup-Dateien laufen gemeinsam unter
  `temp-backup`; ein generischer `page`-Rest bleibt nicht mehr uebrig. Die
  produktnaehe `component`-Restgruppe ist leer. `FilterPresetManager` und
  `RecurrenceEditDialog` laufen nun unter `component-alt`, weil sie nur an
  alten Kalender-/Projekt-Altpfaden haengen. `ProtectedRoute` ist wegen des
  sichtbaren Desktop-Beta-Einstiegs Teil des dokumentierten Beta-Changesets;
  `AppointmentDialog`, Termin-Hook, Termin-Services, `src/types/appointment.ts`
  und `errorHandling` sind wegen der entkoppelten `AppointmentFormData`-Typen
  ebenfalls dokumentierte Beta-Dateien. `src/contexts/LanguageContext.tsx`
  ist jetzt ebenfalls Teil des dokumentierten Beta-Changesets, weil
  `WebApp.tsx`, Sidebar und sichtbare Shell unter diesem Sprachprovider
  laufen. `src/types/project.ts` bleibt bewusst im spaeteren Cleanup-Block,
  weil die Datei aktuell nur von der API-/Backend-Fremdgruppe importiert wird.
- `npm run changeset:beta:diff` fuehrt den Whitespace-/Patch-Check nur fuer
  gestagte und ungestagte Aenderungen im dokumentierten Beta-Changeset aus und
  ist Teil von `npm run quality:beta`. Der pauschale `git diff --check` bleibt
  wegen aelterer fremder Dirty-Dateien ausserhalb dieses Changesets nicht das
  Beta-Commit-Gate; am 06.07.2026 lief er fuer den aktuellen Worktree dennoch
  ohne Whitespace-Fehler durch.
- Das lokale Release-Doku-Gate `npm run release:beta:docs` prueft ein
  vorhandenes `release/Bauplan Buddy Setup 0.0.2-beta.17.exe` gegen
  `release/beta.yml` und die vier Release-Dokus. Damit fallen veraltete
  Groessen-, SHA256- oder Release-Date-Werte direkt nach einem Installer-Build
  auf. Am 06.07.2026 lief dieses Gate gruen gegen das aktuelle lokale
  Installer-Artefakt.
- Das vollstaendige Installer-Gate nutzt `npm run release:beta:docs:update`,
  damit ein frisch gebauter Installer die Release-Doku-Werte aktualisiert und
  anschliessend gegen dieselben Werte validiert.
- Die Electron-IPC-Schicht wurde am 08.06.2026 gehaertet: lokale Datei-IPC
  nutzt zentrale Pfadregeln fuer Benutzer-/App-Dokumentpfade, Schreibvorgaenge
  pruefen Dateinamen und Payload-Groesse, externe Links sind auf HTTPS und
  erlaubte Hosts begrenzt, und der lokalen Renderer-Server liefert zusaetzliche
  Security-Header inklusive CSP. Abgedeckt durch
  `src/electron-security.test.ts`, `npm run test`,
  `npx tsc -p tsconfig.app.json --noEmit`,
  `npm run build:desktop:win:unpacked`,
  `npm run verify:desktop-release:win:unpacked` und
  `npm run smoke:desktop:win:unpacked`. Die Tests pruefen zusaetzlich, dass
  ausgewaehlte Dateiordner nicht per Prefix-Trick auf gleichnamige
  Nachbarordner erweitert werden und dass `file://`-/`javascript:`-Links nicht
  an `openExternal` durchgereicht werden.
- Am 15.06.2026 wurde die Desktop-IPC-Haertung erweitert: vom Renderer
  kommende Tear-off-Fenstermaße werden auf sichere Mindest-/Hoechstwerte
  begrenzt, Fenstertitel und Benachrichtigungstexte werden von Steuerzeichen
  bereinigt und in der Laenge begrenzt. Das Tray-Menue verwendet nun deutsche
  Labels. Abgedeckt ist das durch `src/electron-security.test.ts` und den
  anschliessenden unpacked Desktop-Build mit Verify und Start-Smoke.
- Am 15.06.2026 wurde die Electron-Navigation weiter gehaertet: Hauptfenster
  und Pop-out-Fenster blockieren neue Renderer-Fenster, halten normale
  Navigation auf dem App-Origin und leiten nur erlaubte externe HTTPS-Links an
  den Systembrowser weiter. `javascript:`-URLs, fremde Hosts und lokale
  File-Pfadausbrueche werden blockiert. Abgedeckt ist das durch
  `src/electron-security.test.ts`, TypeScript, unpacked Desktop-Build,
  Release-Verifikation und unpacked Desktop-Smoke.
- Die Desktop-Dateiauswahl bereinigt Renderer-Optionen zentral: erlaubt sind
  nur `openFile` und optional `multiSelections`; Directory-Auswahl,
  versteckte Dateien und Erstell-Dialoge werden verworfen. Dialogtitel und
  Dateifilter werden vor der Uebergabe an Electron bereinigt.
- Die Preload-API exponiert fuer den normalen Desktop-Beta-Pfad nur noch
  `window.desktop`. Der alte `window.electron.openTearOffDialog`-Alias und der
  zugehoerige one-way IPC-Kanal `open-tear-off` wurden entfernt; Pop-out-
  Fenster laufen ueber den typisierten `desktop:open-tear-off`-Invoke-Kanal.
- Der Route-/Import-Smoke wurde am 15.06.2026 erweitert: `routePreloader.ts`
  ist auf den sichtbaren Beta-Scope reduziert, importiert keine alten
  `src/pages/*`-Chunks mehr, und `src/beta-smoke.test.ts` blockt
  Legacy-/Demo-/Admin-/AI-/Realtime-Imports im normalen App-Einstieg.
- Das zusaetzliche Gate `npm run scope:desktop-beta` prueft denselben Scope
  direkt gegen `main.tsx`, `App.tsx`, `WebApp.tsx`, `routePreloader.ts` und
  die globalen Such-/Navigationskomponenten. Es blockiert inzwischen auch
  alte `src/pages/*`-Preload-Imports in `routePreloader.ts` und
  `performanceOptimizationService.ts`. Damit ist die Legacy-Quarantaene auch
  ohne kompletten Jest-Lauf schnell kontrollierbar.
- Am 18.06.2026 wurde dieses Scope-Gate zusaetzlich gegen Bootstrap-/
  Emergency-Fallback-Imports im normalen Desktop-Einstieg gehaertet. Dateien
  unter `src/bootstrap/*` bleiben damit Recovery-/Cleanup-Thema und koennen
  nicht versehentlich als Produkt-UI in `main.tsx`, `App.tsx`, `WebApp.tsx`,
  `routePreloader.ts` oder `performanceOptimizationService.ts` auftauchen.
- Am 19.06.2026 wurde die Layout-Quarantaene erweitert; am 09.07.2026 wurde
  `src/components/layout/Breadcrumbs.tsx` geloescht. Echte Importpfade auf
  diesen alten Breadcrumb-Helfer werden vom Scope-Gate weiter blockiert. Die
  Pruefung wertet bewusst nur Importpfade aus, damit alte Variablennamen wie
  `breadcrumbItems` nicht faelschlich als produktive Referenz gelten.
- Die vier geloeschten `temp-backup`-Dateien
  `src/App.tsx.backup`,
  `src/components/dialogs/IntegrationSettingsDialog-DESKTOP-GCVHI5O.tsx`,
  `src/components/dialogs/TemplateUploadDialog-DESKTOP-GCVHI5O.tsx` und
  `src/pages/Projects.clean.tsx` wurden am 09.07.2026 in einem eigenen
  Cleanup-Commit entfernt. Am 18.06.2026 wurden keine Referenzen auf diese
  Dateinamen im Repository gefunden; ihre Entfernung blieb getrennt vom
  Beta-Stabilisierungspatch, damit Release- und Altartefakt-Bereinigung nicht
  vermischt werden.
- Der `component-alt`-Fremdblock wurde am 18.06.2026 erneut geprueft.
  `FilterPresetManager`, `RecurrenceEditDialog`, Lieferschein-, Landing-,
  Realtime- und Onboarding-Altpfade haengen nur an Quarantaene-Dateien; der
  sichtbare `WebApp.tsx`-Desktoppfad zieht sie nicht. `npm run
  scope:desktop-beta` lief danach gruen.
- Der `legacy-sidebar`-Fremdblock wurde am 18.06.2026 erneut geprueft und am
  09.07.2026 teilweise bereinigt. Die 16 `src/pages/*WithSidebar.tsx`-
  Re-Exports, `src/components/PageWithSidebar.tsx` mit eigenem Legacy-Test und
  `src/components/layout/Breadcrumbs.tsx` wurden geloescht; ihre Namen bleiben
  nur noch als Import-Bans in Scope-Skript, Beta-Smoke und Doku erhalten.
  `LayoutWithSidebar` bleibt an
  alten Page-Pfaden haengen, nicht am sichtbaren `WebApp.tsx`-Produktpfad.
  `npm run scope:desktop-beta` lief danach gruen.
- Der `legacy-component`-Fremdblock wurde am 18.06.2026 erneut geprueft.
  Admin-, AI-, Analytics-, Billing-, Chat-, Cloud-, Database-, Diagnostics-,
  Documentation-, Field-, Finance-, Supplier- und Team-State-Dateien werden
  nur von alten Quarantaeneseiten oder anderen Legacy-Komponenten referenziert.
  Der sichtbare `WebApp.tsx`-Desktoppfad zieht diesen Block nicht.
- Der `module-state`-Fremdblock wurde am 18.06.2026 erneut geprueft. Alte
  Auth-, Kalender-, Kunden-, Dashboard-, Dokument-, Auftragsbestaetigungs-,
  Organisations-, Projekt-, Angebots-, Einstellungs- und Status-Hooks haengen
  nur an alten `src/pages/*`-Quarantaeneseiten, anderen Quarantaene-
  Komponenten oder Tests. Der sichtbare Desktop-Beta-Pfad bleibt die lokale
  `WebApp.tsx`-Shell.
- Der `feature-component`-Fremdblock wurde am 18.06.2026 erneut geprueft.
  Alte Dokument-, Angebots-, Rechnungs-, Beschaffungs-, Ressourcen-, CRM-,
  Zeit-, Import-/Export-, Finanz- und Mobile-Komponenten haengen an
  Quarantaene-Seiten, alten Feature-Komponenten, Barrel-Dateien oder Tests.
  Der sichtbare `WebApp.tsx`-Desktoppfad importiert diesen Block nicht; `npm
  run scope:desktop-beta` lief danach gruen.
- Am 19.06.2026 wurde der Mobile-Teil dieses Blocks erweitert: der alte
  `src/components/mobile/index.ts`-Barrel und nicht sichtbare Mobile-Widgets
  wie `MobileBottomNav`, `MobileFAB`, `MobileHeader`, `MobileLayout`,
  `MobileNav`, `PhotoAnnotator`, `SwipeableCard`, `BarcodeScanner`,
  `WeatherWidget` und der mobile `SyncStatusIndicator` sind jetzt explizit
  im Scope-Gate manifestiert. Die Pruefung wurde auf echte Importpfade
  geschaerft, damit die sichtbare Root-Komponente
  `src/components/SyncStatusIndicator.tsx` nicht faelschlich blockiert wird.
- Der `old-core-page`-Fremdblock wurde am 18.06.2026 erneut geprueft. Alte
  Kernseiten wie Dashboard, Projekte, Kunden, Angebote, Rechnungen, Kalender,
  Dokumente, Einstellungen sowie alte Auth-/Statusseiten werden nur aus
  alten Quarantaene-Seiten, alten Tests, Scope-Skripten oder Doku referenziert.
  Der normale Desktop-Beta-Produktpfad importiert weiter nur
  `src/pages/LoginPage.tsx`; die Kernmodule laufen in `WebApp.tsx`.
- `src/pages/legal/PrivacyPolicyPage.tsx` wurde am 09.07.2026 entfernt. Die
  Datei war nicht erreichbar, englisch formuliert und als alter Cloud-/Web-
  Rechtstext kein gueltiger Desktop-Beta-Rechtstext. Der Importpfad bleibt im
  Scope-Gate blockiert; echte Datenschutz-/Impressums-Texte muessen spaeter
  als eigene produktnahe Rechtsdokumente erstellt und geprueft werden.
- Der `service-backend`-Fremdblock wurde am 18.06.2026 erneut geprueft. API-,
  Supabase-, WebSocket-, Reporting-, Dokument- und Exportservices haengen
  weiterhin an Legacy-/Cloud-/Hook-/Testpfaden, aber nicht direkt am normalen
  Desktop-Beta-Einstieg. `AuthContext` bleibt die bewusste offline-faehige
  Bruecke. `keyboardShortcutService` ist wegen der sichtbaren
  Navigations-Shortcuts jetzt Teil des dokumentierten Beta-Changesets und ist
  im Scope-Gate auf sichtbare Beta-Routen begrenzt.
- Der `legacy-page`-Fremdblock wurde am 18.06.2026 erneut geprueft. Admin-,
  AI-, Analytics-, Billing-, Chat-, Database-, Documentation-, FieldWorker-,
  Realtime-, Resources-, Suppliers- und Team-Seiten werden nur aus
  Scope-Skripten, dem Beta-Smoke, Doku oder alten Quarantaene-Seiten
  referenziert. Der normale Desktop-Beta-Einstieg importiert sie nicht.
- Der `ui-shared`-Block wurde am 18.06.2026 neu sortiert. `command.tsx`,
  `dialog.tsx`, `DraggableDialog.tsx`, `switch.tsx` und
  `theme-import-dialog.tsx` gehoeren jetzt zum dokumentierten
  Desktop-Beta-Changeset, weil sichtbare Beta-Komponenten diese gemeinsamen
  Dialog-/Command-/Toggle-Helfer nutzen. `page-patterns.tsx` bleibt die einzige
  fremde `ui-shared`-Datei und weiterhin Quarantaene.
- Der `shared-context`-Block wurde am 18.06.2026 nachgezogen:
  `src/contexts/LanguageContext.tsx` gehoert zum dokumentierten
  Desktop-Beta-Changeset, weil die sichtbare `WebApp.tsx`-Shell,
  `AppSidebar` und alte, aber noch gemeinsam referenzierte Sprachkomponenten
  daran haengen. `src/types/project.ts` bleibt dagegen fremd, weil nur
  `src/services/api/projectApiService.ts` darauf zeigt. Das Scope-Gate blockiert
  neue sichtbare Desktop-Beta-Referenzen auf diesen Shared-Type und erlaubt nur
  die dokumentierte API-Service-Referenz.
- Die `*WithSidebar`-Dubletten wurden am 09.07.2026 als separater
  Cleanup-Changeset entfernt. Das Scope-Gate und der Beta-Smoke behalten die
  alten Importpfade als Blockliste, damit diese doppelte Seitenstruktur nicht
  wieder in den sichtbaren Desktop-Beta-Pfad gelangt.
- Legacy-/Demo-Seiten ohne `WithSidebar` sind seit 12.06.2026 ebenfalls im
  Scope-Gate manifestiert. Ein alter Dynamic-Import auf `../pages/Analytics`
  wurde aus `performanceOptimizationService.ts` entfernt; dadurch koennen
  Analytics/Demo-Seiten nicht mehr als versteckte Preload-Route in den
  Desktop-Beta-Pfad gelangen. Am 15.06.2026 wurden auch die verbliebenen
  Kernseiten-Preloads in `routePreloader.ts` und
  `performanceOptimizationService.ts` zu Single-Shell-No-ops umgestellt, damit
  die aktuelle Desktop-Beta keine doppelte Seitenstruktur vorauslaedt.
- Globale Suche, Command-Menue und Schnellaktionen wurden am 12.06.2026 auf
  Dashboard, Projekte, Kunden, Angebote, Rechnungen, Kalender, Dokumente und
  Einstellungen begrenzt. Versteckte Links zu Analytics, Chat, Lieferscheinen,
  Auftragsbestaetigungen, Lieferanten, Teams, Beschaffung, Ressourcen und
  Field-Worker sind im Scope-Gate blockiert.
- Alte Sidebar-, globale Shortcut-, globale Suchmodal- und mobile
  Menuepfade sind ebenfalls im Scope-Gate. Blockiert sind damit auch
  BWA-, Inventar- und Dokumentationslinks ausserhalb des freigegebenen
  Desktop-Beta-Scopes.
- Am 17.06.2026 wurde der Copy-Smoke fuer globale Navigations- und
  Suchhelfer erweitert. `AppSidebar`, Command-Menue, Schnellaktionen,
  mobile Suche, Header-Suche, `CommandBar` und Tastaturkuerzel-Panel werden
  jetzt zusaetzlich auf Mojibake und alte englische Demo-/Command-Begriffe
  wie `Quick Actions`, `Welcome back`, `Customize`, `Quick Login`,
  `Toggle Sidebar`, `Local-first` und `Add Widget` geprueft.
- Am 17.06.2026 wurde die Env-/Auth-Erkennung nachgezogen: `env.ts` liest
  `import.meta.env` wieder direkt statt per dynamischem `Function`-Fallback
  und wertet `PROD=true` als Production. Gleichzeitig bleibt die lokale
  Desktop-/localhost-Beta offline-first, damit Supabase/API-Endpunkte im
  Beta-Smoke und Desktop-Demo nicht unbeabsichtigt angesprochen werden.
- Der zentrale Tastaturkuerzel-Service nutzt fuer `Ctrl+1` bis `Ctrl+6`
  nur noch Dashboard, Projekte, Angebote, Rechnungen, Kalender und Dokumente.
  Der Dashboard-Quickstart springt nicht mehr in das ausgeblendete Team-Modul.
- Das normale Layout zeigt kein Ressourcen-/Wartungsbadge mehr, weil Ressourcen
  nicht zum Beta-Scope gehoeren. Die Header-Suche filtert dynamische Treffer
  wie die anderen Suchzugriffe auf sichtbare Beta-Routen.
- Die normale Settings-Seite zeigt fuer die Desktop-Beta keine Cloud-,
  Supabase-, Billing-, SMTP-, Benutzerverwaltungs- oder Integrationskarten
  mehr. Sichtbar bleiben lokale Vorlagen, Nummernkreise, Druck-/Dokumentlayout,
  Backup/Sicherheit, Barrierefreiheit, Darstellung und Desktop-Update.
- Der tatsaechlich sichtbare `WebApp.tsx`-Desktop-Pfad wurde am 13.06.2026
  browserseitig nachkontrolliert: In `Einstellungen` erscheinen keine sichtbaren
  Cloud-, Supabase-, Billing-, SMTP-, Benutzerverwaltungs- oder Integrations-
  Begriffe mehr. Primaere Texte sprechen von lokaler Offline-Nutzung, lokaler
  Datenspeicherung und Update-Pruefung ohne externe Dienste.
- `scope:desktop-beta` und `src/beta-smoke.test.ts` blockieren jetzt auch
  direkte Legacy-Routen im sichtbaren `WebApp.tsx`-Router. Dadurch koennen
  Admin-, Analytics-, Team-, Cloud-, Realtime- oder Integrationspfade nicht
  versehentlich wieder als normale Desktop-Beta-Routen eingetragen werden.
- Am 16.06.2026 wurde der Scope-Guard fuer Legacy-Komponenten erweitert:
  alte Admin-, AI-, Analytics-, Billing-, Chat-, Cloud-, Database-,
  Documentation-, Field-, Finance-, Supplier- und Team-State-Dateien duerfen
  nur noch aus quarantaenisierten Legacy-Seiten, anderen Legacy-Komponenten,
  Tests, Scripts oder Doku referenziert werden. Produktive Desktop-Beta-Seiten
  duerfen sie nicht importieren.
- Am 16.06.2026 wurde zusaetzlich der Service-/Backend-Block geprueft:
  Backend-, Supabase-, WebSocket-, Reporting-, Dokument- und Export-Services
  bleiben fuer Web-/Cloud-/Legacy-Pfade vorhanden, duerfen aber nicht direkt
  in `main.tsx`, `App.tsx`, `WebApp.tsx`, `routePreloader.ts` oder
  `performanceOptimizationService.ts` importiert werden. `AuthContext` bleibt
  die einzige erlaubte Auth-Bruecke und faellt in der Desktop-Beta ohne echte
  Supabase-/API-Konfiguration in den Offline-Modus.
- Am 17.06.2026 wurde der Page-/Component-Fremdblock weiter sortiert: alte
  Kernseiten unter `src/pages/*` duerfen nicht direkt in den Desktop-Beta-
  Einstieg importiert werden. Die sichtbare Beta nutzt weiter die lokale
  `WebApp.tsx`-Shell; nur `src/pages/LoginPage.tsx` bleibt als sichtbarer
  Login-Einstieg erlaubt.
- Am 17.06.2026 wurde diese Page-Sperre verschaerft: alte Kernseiten wie
  Dashboard, Projekte, Kunden, Angebote, Rechnungen, Kalender, Dokumente,
  Einstellungen sowie alte Auth-/Landing-/Fehlerseiten sind im Scope-Gate als
  Quarantaene-Seiten manifestiert. Produktive Desktop-Beta-Komponenten duerfen
  diese alten `src/pages/*`-Varianten nicht importieren; eine spaetere
  Wiederverwendung muss ueber gezielte Modulmigration erfolgen.
- Am 17.06.2026 wurde der Modul-State-Fremdblock ebenfalls in den Scope-Guard
  aufgenommen: alte Auth-, Kalender-, Kunden-, Dashboard-, Dokument-,
  Auftragsbestaetigungs-, Organisations-, Projekt-, Angebots-, Einstellungs-
  und Status-State-Dateien duerfen nur noch aus quarantaenisierten Altseiten,
  anderen Quarantaene-Dateien, Tests, Scripts oder Doku referenziert werden.
  Produktive Desktop-Beta-Dateien duerfen diese alten Seiten-Hooks und
  Alt-Komponenten nicht direkt importieren.
- Am 17.06.2026 wurde auch der Feature-/Shared-UI-Fremdblock abgesichert:
  alte Angebots-, Rechnungs-, Beschaffungs-, Ressourcen-, Mobile-, Finanz-,
  Import-/Export-, Integrations- und Vorlagen-Komponenten sowie
  `src/components/ui/page-patterns.tsx` duerfen nur noch aus Quarantaene-
  Dateien, Tests, Scripts oder Doku referenziert werden. Dadurch koennen
  alte Web-App-Pattern-Helfer und nicht freigegebene Feature-Dialoge nicht
  versehentlich in die normale Desktop-Beta gelangen.
- Am 17.06.2026 wurde die allgemeine Komponenten-Restgruppe weiter getrennt:
  Liefer-, Landing-, Realtime-, Onboarding-, alte Filter- und
  Serienbearbeitungs-Altpfade sind als `component-alt` im Scope-Gate
  abgesichert. `ProtectedRoute` bleibt wegen des sichtbaren Beta-Einstiegs im
  dokumentierten Changeset.
- Der bestehende Capability-Layer `src/utils/appCapabilities.ts` steuert nun
  auch konkrete Desktop-Faehigkeiten fuer lokale Dateien, Dokumentimport,
  Dokumentverlinkung, Dokumentoeffnung, Backup-Restore und Update-Checks.
  `WebApp.tsx` fragt diese Flags ab, statt Desktop-Funktionen nur direkt ueber
  `window.desktop` zu erraten. Abgedeckt ist das durch
  `src/app-capabilities.test.ts`, das jetzt Teil des Jest-Gates ist.
- Der interne Desktop-Ausweichpfad verwendet nun ebenfalls deutsche sichtbare
  Begriffe wie `Desktop-Wiederherstellung`, `Abmelden` und `Versionen`.
  Englische Fallback-Texte wie `Desktop Recovery`, `Quick Login`,
  `offline-first`, `Logout` und `Releases` werden im Copy-Smoke blockiert.
- Eine neue moderate `joi`-Advisory wurde am 12.06.2026 mit normalem
  `npm audit fix` ohne Force-Downgrade bereinigt.
- Eine neue kritische `shell-quote`-Advisory ueber `concurrently` wurde am
  10.06.2026 ohne Force-Fix geschlossen: `concurrently` wurde auf `10.0.3`
  aktualisiert und zieht `shell-quote@1.8.4`.
- Neue High-Findings fuer `esbuild` wurden am 13.06.2026 ohne Vite-8-
  Breaking-Upgrade geschlossen: `tsx` wurde auf `4.22.4` aktualisiert und
  `esbuild` per npm-Override auf `0.28.1` gepinnt.
- Die letzte moderate `exceljs`/`uuid`-Finding-Kette wurde am 14.06.2026
  geschlossen, indem die ungenutzte direkte `exceljs`-Dependency entfernt
  wurde. Excel-Export im bestehenden Code nutzt `@e965/xlsx`.
- Am 15.06.2026 wurde ein konservativer Desktop-/Build-Updateblock
  eingespielt: `vite` auf `7.3.5`, `electron` auf `40.10.3`,
  `electron-builder` auf `26.15.3` und `electron-updater` auf `6.8.9`.
  Major-Upgrades wie React 19, React Router 7, Tailwind 4, Vite 8 und
  Electron 42 bleiben bewusst ausserhalb dieser Desktop-Beta-Haertung.
- Am 16.06.2026 wurden neue Advisories konservativ bearbeitet:
  `npm audit fix` schloss die neuen `@babel/core`-, `dompurify`- und
  `form-data`-Findings ohne Force. Eine neue High-Finding-Kette fuer
  `hono` ueber `shadcn`/`@modelcontextprotocol/sdk` wurde ohne Major-Upgrade
  per npm-Override auf `hono@4.12.25` geschlossen. Die verbleibende moderate
  Jest/Istanbul-`js-yaml`-Kette ist dev-only, upstream noch nicht sauber
  aufgeloest und wird durch `scripts/check-security-audit.cjs` nur bis
  `2026-07-31` erlaubt; High/Critical und alle nicht dokumentierten
  Moderate-Findings bleiben blockierend.
- Am 18.06.2026 wurden neue Advisory-Meldungen ohne Force-Fix geschlossen:
  `dompurify` ist per Override auf `3.4.11`, `@electron/get` nutzt
  `undici@7.28.0`. Die separate `node-gyp`-Kette bleibt bei `undici@6.27.0`
  und ist nicht von der 7.x-Advisory betroffen. Danach meldet
  `npm audit --omit=dev --audit-level=moderate` wieder 0 produktive
  Vulnerabilities.
- Das Desktop-Installer-Gate `npm run quality:desktop-beta:installer` wurde am
  08.06.2026 nach dem separaten Logo-entfernen-Flow erneut vollstaendig gruen
  ausgefuehrt.
- Nach dem Drucklayout-/Text-Polish, der Reduktion sichtbarer Beta-Begriffe,
  neutraler Error-Boundary-Copy, neutralen Druck-/Export-/Update-Hinweisen,
  optionalem Drucklogo, deutschen Lade-/Manifest-/Fallback-Texten und dem
  erweiterten Copy-Smoke ist `npm run quality:beta` am 14.06.2026 nach der
  zusaetzlichen WebApp-Router-Scope-Absicherung, den erweiterten
  Electron-Security-Tests, dem Capability-Test und dem gestagten
  Changeset-Guard erneut gruen gelaufen: Runtime-Preflight, TypeScript, Lint,
  `scope:desktop-beta`, `changeset:beta`, `changeset:beta:diff`,
  `audit:security`, Jest (3 Suites, 16 Tests), Playwright-Beta-Smoke (18/18)
  und Vite-Build.
- Am 15.06.2026 lief `npm run quality:beta` nach der Preload-Haertung erneut
  gruen: Runtime-Preflight, TypeScript, Lint, `scope:desktop-beta`,
  `changeset:beta`, `changeset:beta:diff`, `audit:security`, Jest (3 Suites,
  16 Tests), Playwright-Beta-Smoke (18/18), Vite-Build und `bundle:beta`.
  Die sichtbaren Beta-Routen werden weiterhin erkannt, aber alte
  `src/pages/*`-Chunks werden nicht mehr ueber Route- oder
  Performance-Preloading in den Desktop-Beta-Pfad gezogen.
- Am 15.06.2026 lief `npm run quality:beta` nach Entfernung des
  `window.electron`-Legacy-Alias erneut gruen: Runtime-Preflight, TypeScript,
  Lint, Scope-Guard, Changeset-Guards, Security-Audit, Jest (3 Suites,
  20 Tests), Playwright-Beta-Smoke (18/18), Vite-Build und Bundle-Budget.
- Am 14.06.2026 wurde nach der Aufnahme des Release-Doku-Abgleichs in das
  finale Installer-Gate erneut geprueft: `npm run quality:beta` und
  `npm run release:beta:docs` laufen gruen; spaeter wurde das komplette
  Installer-Gate mit Doku-Aktualisierung erfolgreich ausgefuehrt.
- Am 14.06.2026 wurde die Vite-Build-Ausgabe per konservativem
  `manualChunks`-Split fuer React und grosse optionale Bibliotheken reduziert.
  Der Haupt-JavaScript-Chunk liegt damit unter der 500-kB-Warngrenze; der
  Build laeuft ohne Chunk-Groessenwarnung und ohne Circular-Chunk-Warnung.
  `npm run bundle:beta` prueft dieses JavaScript-Chunk-Budget nach dem Build
  automatisch als Teil von `npm run quality:beta`, bricht bei fehlenden
  JavaScript-Chunks ab und meldet die groesste Chunk-Datei. Aktueller Stand:
  3 JavaScript-Chunks, groesster Chunk `index-B7mkQCyo.js` mit 382084 Bytes.
- Der unpacked Windows-Desktop-Build wurde am 07.06.2026 mit
  `npm run build:desktop:win:unpacked`,
  `npm run verify:desktop-release:win:unpacked` und
  `npm run smoke:desktop:win:unpacked` nach dem aktuellen UX-Polish und den
  deutschen Desktop-Panel-Labels geprueft.
- Am 14.06.2026 lief auch der kombinierte lokale
  `npm run quality:desktop-beta`-Aufruf mit erhoehtem Tool-Timeout gruen:
  `quality:beta`, Windows-Preflight, unpacked Desktop-Build,
  Release-Verifikation und unpacked Desktop-Smoke.
- Am 15.06.2026 liefen nach der IPC- und Preload-Haertung erneut
  `npm run quality:beta`, `npm run build:desktop:win:unpacked`,
  `npm run verify:desktop-release:win:unpacked` und
  `npm run smoke:desktop:win:unpacked` gruen.
- Am 17.06.2026 lief `npm run quality:desktop-beta` nach der Env-/Auth-
  Korrektur und Changeset-Sortierung erneut gruen: `quality:beta`,
  Windows-Preflight, unpacked Windows-Build, Release-Verifikation und
  unpacked Desktop-Start-Smoke.
- Am 17.06.2026 lief danach auch `npm run quality:desktop-beta:installer`
  gruen. Der Installer-Smoke authentifiziert seinen externen Browser-Kontext
  nun gezielt mit lokalem Offline-User-Seed, waehrend die echte Electron-
  Login-/Updater-Pruefung im installierten App-Fenster erhalten bleibt.
  Der Gate-Lauf baute den unsigned NSIS-Installer neu, verifizierte
  Authenticode-`NotSigned`, VersionInfo und SHA256, installierte in den
  Default- und temporaeren Pfad, pruefte Start, Neustart, lokale
  Projektpersistenz, Backup-Export/-Import und das Desktop-Update-Panel.
- Am 17.06.2026 lief `npm run quality:beta` nach der Security-/Scope-
  Nachkontrolle erneut gruen. `npm audit --audit-level=high` meldet keine
  High- oder Critical-Findings; uebrig sind nur die dokumentierten moderaten
  Jest/Istanbul-Dev-Findings bis `2026-07-31`. `npm outdated --long` zeigt
  weitere optionale Minor-/Major-Updates, die fuer die Desktop-Beta bewusst
  nicht in diesen Stabilisierungspatch gemischt werden.
- Am 18.06.2026 wurde die Sicherheitslage erneut getrennt geprueft:
  `npm audit --omit=dev --audit-level=moderate` findet 0 produktive
  Vulnerabilities. `npm run audit:security` bleibt gruen und blockiert weiter
  High-/Critical-Findings sowie nicht dokumentierte Moderate-Findings.
- Am 06.07.2026 wurde die Sicherheitslage nach dem aktuellen Installer-Gate
  erneut getrennt geprueft: `npm audit --omit=dev --audit-level=moderate`
  findet weiterhin 0 produktive Vulnerabilities. `npm run audit:security`
  bleibt gruen und erlaubt nur die dokumentierte dev-only Jest/Istanbul-
  `js-yaml`-Ausnahme bis `2026-07-31`.
- Am 07.07.2026 wurde dieselbe Sicherheitspruefung erneut ausgefuehrt:
  `npm audit --omit=dev --audit-level=moderate` findet weiterhin 0 produktive
  Vulnerabilities, und `npm run audit:security` bleibt mit derselben
  dokumentierten dev-only Ausnahme gruen.
- Am 09.07.2026 wurde der Dependency-Stand erneut direkt geprueft:
  `npm audit --audit-level=high` meldet keine High- oder Critical-Findings und
  nur die bekannte dev-only Jest/Istanbul-`js-yaml`-Kette. `npm run
  audit:security` bleibt gruen und erlaubt diese moderate Ausnahme nur bis
  `2026-07-31`; `npm run audit:prod` meldet 0 produktive Vulnerabilities und
  ist jetzt als eigenes CI-Gate verdrahtet.
- Am 18.06.2026 wurde die unpacked Desktop-Abnahme erneut einzeln geprueft,
  nachdem der kombinierte `quality:desktop-beta`-Lauf am Tool-Timeout hing.
  Ein halb geschriebener `release/win-unpacked`-Ordner wurde gezielt geloescht
  und neu gebaut. Danach liefen `npm run preflight:desktop-release:win`,
  `npm run build:desktop:win:unpacked`,
  `npm run verify:desktop-release:win:unpacked` und
  `npm run smoke:desktop:win:unpacked` gruen.
- Am 06.07.2026 lief danach auch `npm run quality:desktop-beta:installer`
  vollstaendig gruen. Der Gate-Lauf baute den unsigned NSIS-Installer neu,
  verifizierte Authenticode-`NotSigned`, VersionInfo und SHA256, installierte
  in den Default- und temporaeren Pfad, pruefte Start, Neustart, lokale
  Projektpersistenz, Backup-Export/-Import und das Desktop-Update-Panel.
  Die aktuelle Artefakt-Nachkontrolle nach dem Installer-Gate schreibt
  Groesse `120014645` Bytes,
  SHA256 `94FD70F54B5F393A9431BAB3E765F81D8372A449DEC8ED498B00C59C2EA1E360`
  und `beta.yml` Release-Date `2026-07-09T14:44:26.599Z` in die
  Release-Dokumente.
- Am 18.06.2026 lief `npm run quality:beta` nach der Erweiterung des
  dokumentierten Beta-Changesets auf 67 Dateien erneut gruen. Abgedeckt waren
  Runtime-Preflight, TypeScript, Lint, Desktop-Beta-Scope, Changeset-Guards,
  Security-Audit, Jest, Playwright-Beta-Smoke, Vite-Build und Bundle-Budget.
- Am 18.06.2026 wurde der dokumentierte Beta-Changeset nach der UI-Shared-
  und Shared-Context-Sortierung auf 73 Dateien erweitert. Die schnellen Nachkontrollen
  `npm run scope:desktop-beta`, `npm run changeset:beta:diff` und
  `npm run release:beta:docs` liefen danach gruen; nach der Aufnahme des
  sichtbaren Shortcut-Service und des reduzierten Shortcut-Settings-Dialogs
  meldet `changeset:beta:list` 77 Beta-Dateien und
  `changeset:beta:foreign` noch 163 fremde Dateien.
- Am 18.06.2026 lief `npm run quality:beta` nach der UI-Shared-,
  Shared-Context- und Shared-Type-Guard-Sortierung
  erneut vollstaendig gruen. Abgedeckt waren Runtime-Preflight, TypeScript,
  Lint, Desktop-Beta-Scope, Changeset-Guards, Security-Audit, Jest
  (3 Suites, 20 Tests), Playwright-Beta-Smoke (18/18), Vite-Build und
  Bundle-Budget. Der groesste JavaScript-Chunk ist aktuell
  `index-BQCgO-E_.js` mit 382880 Bytes.
- Am 18.06.2026 wurde `npm run test:inventory` in das Standard-Gate
  aufgenommen. Danach lief `npm run quality:beta` erneut vollstaendig gruen:
  Runtime-Preflight, TypeScript, Lint, Desktop-Beta-Scope, Changeset-Guards,
  Security-Audit, Test-Inventar (3 Beta-Suites, 83 Legacy-/Full-Suite-Tests
  ausserhalb von `npm run test`), Jest (3 Suites, 20 Tests),
  Playwright-Beta-Smoke (18/18), Vite-Build und Bundle-Budget.
- Am 18.06.2026 wurde `scripts/check-beta-release-docs.cjs` erweitert, damit
  `quality:beta` den Test-Inventar-Guard nicht unbemerkt verlieren kann und
  README, Status, Importgraph, Release-Notes und Release-Pipeline
  `test:inventory` dokumentieren. Danach liefen `npm run release:beta:docs`
  und `npm run quality:beta` erneut gruen.
- Am 18.06.2026 wurde `npm run artifact:hygiene` in das Standard-Gate
  aufgenommen und im Release-Doku-Checker verankert. Das Gate blockiert neue
  getrackte Build-/Release-/Playwright-/Test-Artefakte und meldet die 724
  historisch getrackten `coverage/`-Dateien als separaten Cleanup-Block.
  Danach lief `npm run quality:beta` erneut vollstaendig gruen, inklusive
  Artefakt-Hygiene, Test-Inventar, Jest (3 Suites, 20 Tests),
  Playwright-Beta-Smoke (18/18), Vite-Build und Bundle-Budget.
- Am 19.06.2026 wurde der GitHub-Haupt-CI-Workflow an das lokale Beta-Gate
  angeglichen: `scope:desktop-beta`, `artifact:hygiene`, `changeset:beta`,
  `changeset:beta:diff`, `audit:security` und `test:inventory` laufen jetzt
  vor Unit-Tests, Build, Bundle-Check und Playwright-Smoke. Der
  Release-Doku-Checker prueft diese CI-Gates ebenfalls. Danach lief
  `npm run quality:beta` vollstaendig gruen; wegen Sandbox-Pfadgrenzen wurden
  Vite/Playwright fuer die Endkontrolle ausserhalb der Sandbox ausgefuehrt.
- Am 07.07.2026 lief `npm run quality:beta` erneut vollstaendig gruen:
  Runtime-Preflight, TypeScript, Lint, Desktop-Beta-Scope, Artefakt-Hygiene,
  Changeset-Guards, Security-Audit, Test-Inventar, Jest (3 Suites, 21 Tests),
  Playwright-Beta-Smoke (20/20), Vite-Build und Bundle-Budget. Der groesste
  JavaScript-Chunk ist aktuell `index-2olZBzll.js` mit 439624 Bytes und bleibt
  unter dem lokalen Limit von 512000 Bytes.
- Am 09.07.2026 lief `npm run quality:beta` nach den Cleanup-, Security- und
  CI-Gate-Commits erneut vollstaendig gruen: Runtime-Preflight, TypeScript,
  Lint, Desktop-Beta-Scope, Artefakt-Hygiene, Changeset-Guards,
  Security-Audit, Test-Inventar, Jest (3 Suites, 21 Tests),
  Playwright-Beta-Smoke (20/20), Vite-Build und Bundle-Budget. Der groesste
  JavaScript-Chunk ist aktuell `index-Bi04NI1T.js` mit 439624 Bytes und bleibt
  unter dem lokalen Limit von 512000 Bytes.
- Am 07.07.2026 lief anschliessend auch `npm run quality:desktop-beta` gruen:
  Das Gate wiederholte `quality:beta`, pruefte den Windows-Preflight, baute die
  unpacked Desktop-App, verifizierte `Bauplan Buddy.exe 0.0.2-beta.17` und
  startete `release\win-unpacked\Bauplan Buddy.exe` erfolgreich im
  Desktop-Smoke.
- Am 19.06.2026 wurde der letzte sichtbare Realtime-Rest aus der normalen
  Sidebar entfernt: `AppSidebar` rendert keine `TeamPresence` mehr und
  importiert `@/components/realtime` nicht mehr. Das Scope-Gate blockiert
  direkte Realtime-Imports im Desktop-Einstieg jetzt ebenfalls.
- Am 19.06.2026 wurde der Beta-Smoke um die Konsistenz sichtbarer
  Shortcut-Hinweise erweitert: Command-Menue, `GlobalShortcutListener` und
  `keyboardShortcutService` muessen fuer `Ctrl+1` bis `Ctrl+6` dieselben
  Beta-Ziele verwenden. `npm run test` laeuft damit mit 3 Suites und
  21 Tests gruen.
- Am 19.06.2026 wurde `QuickActionsMenu` als nicht sichtbarer
  Schnellaktions-Helfer vom globalen `Ctrl+K` entkoppelt. `Ctrl+K` bleibt
  eindeutig beim globalen Command-Menue; der Beta-Smoke blockiert eine erneute
  Doppelbelegung.
- Am 19.06.2026 wurde auch der alte `GlobalSearchModal` aus dem sichtbaren
  `GlobalShortcutListener` entfernt. Die normale Desktop-Beta laedt damit nur
  noch das zentrale `GlobalCommandMenu` fuer `Ctrl+K`; der Beta-Smoke blockiert
  eine erneute Einbindung von `GlobalSearchModal` oder `setSearchOpen` im
  Shortcut-Listener.
- Am 19.06.2026 wurde die tote Command-Menue-Aktion `Hilfe anzeigen`
  entfernt. Solange kein echter Help-Center-Dialog im Desktop-Beta-Pfad
  geladen wird, fuehren F1 und `?` eindeutig zum Tastaturkuerzel-Panel; der
  Beta-Smoke blockiert `shortcut:show-help` in sichtbarem Command-Menue und
  Shortcut-Listener.
- Am 19.06.2026 wurde der sichtbare Shortcut-Service an dieselbe Linie
  angepasst: `system-help` wurde aus den Standardkuerzeln entfernt,
  Einstellungen verwenden das reale `Ctrl+,` statt `ctrl+comma`, und das
  Tastaturkuerzel-Panel nutzt deutsche Begriffe wie `Expertenmodus` und
  `Sondertasten`.
- Am 19.06.2026 wurden der per Shortcut erreichbare Einstellungsdialog und
  das Tastaturkuerzel-Panel sprachlich nachgezogen: sichtbare Texte nutzen
  korrekte Umlaute, die entfernten Benachrichtigungsfunktionen werden nicht
  mehr in der Dialogbeschreibung genannt, und alte englische Shortcut-Phrasen
  wie `Shortcuts aktivieren` oder `Modifier-Tasten` sind im Beta-Smoke
  blockiert.
- Am 19.06.2026 wurde auch das dokumentierte `DesktopUpdaterPanel` sprachlich
  bereinigt: sichtbare Texte nutzen korrekte Umlaute, technische
  `Electron-App`-Formulierungen wurden durch installierte Desktop-App ersetzt,
  `Test-Benachrichtigung` heisst nun `Benachrichtigung pruefen`, und
  Release-Test-Sprache ist aus der normalen Beschreibung entfernt.
- Am 19.06.2026 wurden die sichtbaren Angebots-/Exporttexte produktnaeher
  formuliert: statt `JSON-Pruefdatei` spricht die Oberflaeche nun von lokaler
  Exportdatei. Die technische JSON-Ausgabe bleibt fuer diese Beta erhalten,
  der Hinweis im Export nennt sie aber klar nicht als finales Rechnungs- oder
  Angebotsdokument.
- Am 20.06.2026 wurde der sichtbare Update-Hinweis produktnaeher formuliert:
  Die Oberflaeche spricht von der lokalen Desktop-Version statt vom lokalen
  Desktop-Build. Der Copy-Smoke blockiert diese Build-Sprache in sichtbaren
  WebApp-Texten.
- Am 22.06.2026 wurde die Drucklayout-Testflaeche produktnaeher benannt:
  `Testdruck mit Drucker-Einstellungen` wurde zu `Drucklayout-Vorschau
  oeffnen`, und der Vorschauinhalt spricht von `Drucklayout-Vorschau` statt
  `Testdruck`. Der Copy-Smoke blockiert die alten Testdruck-Begriffe.
- Am 22.06.2026 wurden die Primaeraktionen in den Kernmodulen konkreter
  benannt: die Listen zeigen jetzt `Projekt anlegen`, `Angebot anlegen`,
  `Rechnung anlegen`, `Termin anlegen`, `Kunde anlegen` oder
  `Dokument anlegen` statt des generischen `Neu anlegen`. Der Copy-Smoke
  blockiert den alten Sammelbegriff in der sichtbaren WebApp-Oberflaeche.
  Die Browser- und Installer-Smokes klicken diese Aktionen ebenfalls mit den
  konkreten Modulnamen statt mit einem generischen `anlegen`-Regex.
- Am 22.06.2026 wurde auch der Wiederherstellungs-Fallback sprachlich
  nachgezogen: sichtbare Hinweise sprechen dort von der lokalen
  Desktop-Version statt vom Desktop-Build. Der Recovery-Copy-Smoke blockiert
  die alte Build-Sprache.
- Am 22.06.2026 wurden die restlichen sichtbaren Desktop-/Recovery-Hinweise
  weiter bereinigt: das Update-Panel meldet `Desktop-App erkannt` statt
  `Electron Desktop erkannt`, und der Wiederherstellungs-Fallback nutzt keine
  Test-/Build-Sprache mehr in Statusmeldungen oder Aktionsbeschreibungen.
  Der Copy-Smoke blockiert diese Begriffe.
- Am 22.06.2026 wurden im Desktop-Panel und Wiederherstellungs-Fallback
  weitere sichtbare ASCII-Umlautersatztexte korrigiert, unter anderem
  `PDF lokal wählen`, `PDF auswählen`, `Update-Prüfung` und `verfügbar`.
  Der Copy-Smoke blockiert die alten Schreibweisen in diesen Oberflächen.
- Am 22.06.2026 wurde die sichtbare Recovery-Copy nochmals nachgeprüft:
  `läuft` ersetzt den letzten verbliebenen ASCII-Umlautersatz im
  Wiederherstellungsmodus, und der Copy-Smoke blockiert auch diesen Rückfall.
- Am 22.06.2026 wurden die harten Browser-Alerts aus dem sichtbaren
  WebApp-Beta-Pfad entfernt. Dokument- und Druckfehler laufen nun über die
  bestehende Statusmeldung in der App, und der Beta-Smoke blockiert
  `window.alert(` in `WebApp.tsx`.
- Am 22.06.2026 wurde diese Statusmeldung bedienbarer gemacht: sie kann per
  `Schließen` ausgeblendet werden und wird beim Seitenwechsel automatisch
  zurückgesetzt. Der Dokument-E2E-Smoke prüft beide Verhaltensweisen.
- Am 23.06.2026 wurde die Statusmeldung semantisch nachgezogen: der
  Live-Region-Status liegt nur noch auf dem Meldungstext, während der
  `Schließen`-Button separat bedienbar bleibt. Der Copy-Smoke blockiert die
  alte verschachtelte Struktur.
- Am 23.06.2026 setzen Dokumentaktionen alte Statusmeldungen beim Start zurück
  und melden erfolgreiche Reparaturen klar, z. B. `Dokument wurde neu
  zugeordnet.` nach dem Neu-Zuordnen einer fehlenden Datei. Der
  Dokument-E2E-Smoke deckt diesen Erfolgspfad ab.
- Am 23.06.2026 wurde die manuelle QA um die neuen Dokument-Erfolgsmeldungen
  ergänzt. Der Copy-Smoke prüft die vier sichtbaren Meldungen für Import,
  Verlinkung, Öffnen und Neu-Zuordnen. Der Dokument-E2E-Smoke prüft den
  Verlinken- und Öffnen-Erfolg, beim Öffnen auch nach einem Reload mit erneut
  bereitgestellter Desktop-API.
- Am 23.06.2026 zeigen manuelle Dokumenteinträge ohne hinterlegte Datei keine
  Datei-Aktionen mehr. `Öffnen` und `Neu zuordnen` bleiben importierten und
  verlinkten Dokumenten vorbehalten; der Dokument-E2E-Smoke prüft diesen
  Unterschied. Manual-QA und Copy-Smoke prüfen zusätzlich das sichtbare
  `Ohne Datei`-Label und die Dateiaktions-Bedingung.
- Am 19.06.2026 wurde der per Shortcut erreichbare `SettingsDialog` auf
  lokale Desktop-Beta-Funktionen reduziert. Die alten Tabs fuer
  Benachrichtigungen und erweiterte Integrationen wurden aus diesem Dialog
  entfernt; der Beta-Smoke blockiert dort E-Mail-, Integrations-, API- und
  Deployment-Texte.
- Am 18.06.2026 wurde der Windows-unpacked Desktop-Pfad erneut einzeln
  geprueft: `npm run preflight:desktop-release:win`,
  `npm run build:desktop:win:unpacked`,
  `npm run verify:desktop-release:win:unpacked` und
  `npm run smoke:desktop:win:unpacked` liefen gruen. Die Verifikation bestaetigt
  VersionInfo `Bauplan Buddy.exe 0.0.2-beta.17`; der Smoke startete
  `release\win-unpacked\Bauplan Buddy.exe` erfolgreich.
- Am 15.06.2026 liefen dieselben Gates nach dem konservativen
  Desktop-/Build-Dependency-Update erneut gruen. Der Build nutzt jetzt
  Vite `7.3.5`, Electron `40.10.3` und Electron-Builder `26.15.3`.
- Am 05.07.2026 wurde der unpacked Windows-Desktop-Pfad nach den aktuellen
  Backup-/Restore-Haertungen erneut gebaut und geprueft:
  `npm run build:desktop:win:unpacked`,
  `npm run verify:desktop-release:win:unpacked` und
  `npm run smoke:desktop:win:unpacked` liefen gruen. Die Verifikation
  bestaetigte `ProductName`, `FileDescription` und `CompanyName` als
  `Bauplan Buddy`; der Smoke startete
  `release\win-unpacked\Bauplan Buddy.exe` erfolgreich.
- Am 06.07.2026 wurde derselbe unpacked Windows-Desktop-Pfad nach der
  Status-/Release-Doku-Nachkontrolle erneut ausgefuehrt:
  `npm run build:desktop:win:unpacked`,
  `npm run verify:desktop-release:win:unpacked` und
  `npm run smoke:desktop:win:unpacked` liefen gruen. Die Verifikation
  bestaetigte `Bauplan Buddy.exe 0.0.2-beta.17`, der Smoke startete die
  unpacked App erfolgreich.
- Am 15.06.2026 wurden die lokalen unsigned Windows-Build-Skripte auf
  `CSC_IDENTITY_AUTO_DISCOVERY=false` umgestellt. Damit bleibt der
  Beta-Installer unsigned, waehrend Icon- und VersionInfo-Ressourcen in der EXE
  weiter gesetzt werden.
  `verify:desktop-release:win:unpacked` und
  `verify:desktop-release:win:unsigned` pruefen nun, dass ProductName,
  FileDescription und CompanyName `Bauplan Buddy` enthalten.
- Der GitHub-Actions-Desktop-Release-Workflow nutzt fuer manuelle Windows-Laeufe
  ohne Publish denselben unsigned Beta-Installer-Pfad
  `npm run build:desktop:win:unsigned` und prueft danach explizit
  `npm run verify:desktop-release:win:unsigned`.
- Abgedeckt sind Runtime-Preflight, `typecheck:beta`, Lint, Jest, Playwright-Beta-Smoke,
  Vite-Build, Desktop-Preflight, unpacked App-Smoke, unsigned Installer-Build,
  Release-Artefaktpruefung, Authenticode-`NotSigned`-Status und
  Installer-Smoke.
- Legacy-Backend-, Cloud-, Sonar- und Docker-Pfade bleiben ausserhalb dieses
  lokalen Desktop-Beta-Gates.

Release-Notiz: `docs/RELEASE_0.0.2-beta.17.md`.

Basis-Gate fuer App-Code:

```bash
npm run quality:beta
```

Desktop-Gate mit unpacked Windows-App und Start-Smoke:

```bash
npm run quality:desktop-beta
```

Komplettes lokales Installer-Gate fuer eine unsigned Windows-Beta:

```bash
npm run quality:desktop-beta:installer
```

Das Installer-Gate baut zusaetzlich den unsigned NSIS-Installer, prueft die
Release-Artefakte in `release/` und bestaetigt unter Windows den erwarteten
`NotSigned`-Status des Beta-Installers. Danach prueft der Installer-Smoke
zuerst den paketbasierten Default-Pfad der per-user Installation und
installiert die App anschliessend silent in ein lokales Testverzeichnis. Dort
startet er die installierte EXE, prueft Renderer-Start, Login,
Projektpersistenz nach echtem App-Neustart, Backup-Export, Backup-Import und
den nativen Update-Panel-Check, entfernt die Testinstallationen wieder,
aktualisiert danach die Release-Dokumente mit dem lokalen Installer-Artefakt
und gleicht sie direkt ab.

Repo-Hygiene: `dist/`, `release/`, `playwright-report/`,
`playwright-beta-report/`, `.playwright-mcp/`, `test-results/` und
`test-results-beta/` sind fuer neue Ausgaben ignoriert und aktuell nicht
getrackt. Alte `coverage/`-Dateien sind dagegen noch historisch im Git-Index
vorhanden; `git ls-files coverage` zaehlt am 18.06.2026 insgesamt 724 Dateien.
Sie sollten in einem eigenen Bereinigungsschritt aus dem Index entfernt
werden, sobald Staging/Commit freigegeben ist.
Die getrackten `coverage/`-Dateien gehoeren weiterhin nicht zum aktuellen
75-Dateien-Beta-Changeset.

Worktree-Hinweis vom 05.06.2026: Der offene Beta-Patch ist weiterhin auf die
Beta-relevanten Dateien begrenzt. Der Repository-Status enthaelt zusaetzlich
viele aeltere/fremde geaenderte, geloeschte und ungetrackte Dateien ausserhalb
dieses Patchumfangs. Diese wurden nicht zurueckgesetzt, nicht gestaged und
nicht veraendert.

Geplanter Beta-Changeset-Umfang vor `committen`:

- `.gitignore`
- `.gitattributes`
- `.github/workflows/ci-cd.yml`
- `.github/workflows/desktop-release.yml`
- `.github/workflows/security.yml`
- `README.md`
- `electron/main.cjs`
- `electron/preload.cjs`
- `electron/security.cjs`
- `jest.config.cjs`
- `package.json`
- `package-lock.json`
- `docs/COMMIT_GROUPING_v0.0.1.md`
- `docs/DESKTOP_BETA_IMPORT_GRAPH.md`
- `docs/DESKTOP_BETA_MANUAL_QA.md`
- `docs/DESKTOP_BETA_STATUS.md`
- `docs/DESKTOP_RELEASE_PIPELINE.md`
- `docs/RELEASE_0.0.2-beta.17.md`
- `docs/RELEASE_v0.0.1_CHECKLIST.md`
- `e2e/beta-smoke.spec.ts`
- `index.html`
- `public/manifest.json`
- `scripts/check-artifact-hygiene.cjs`
- `scripts/check-beta-bundle-size.cjs`
- `scripts/check-beta-changeset.cjs`
- `scripts/check-beta-release-docs.cjs`
- `scripts/check-desktop-beta-scope.cjs`
- `scripts/check-runtime.cjs`
- `scripts/check-security-audit.cjs`
- `scripts/check-test-inventory.cjs`
- `scripts/smoke-desktop-installer.cjs`
- `scripts/verify-desktop-release.cjs`
- `src/app-capabilities.test.ts`
- `src/WebApp.tsx`
- `src/beta-smoke.test.ts`
- `src/components/AppointmentDialog.tsx`
- `src/components/AppSidebar.tsx`
- `src/components/GlobalCommandMenu.tsx`
- `src/components/GlobalShortcutListener.tsx`
- `src/components/ProtectedRoute.tsx`
- `src/components/layout/QuickActionsMenu.tsx`
- `src/components/mobile/MobileMenu.tsx`
- `src/components/mobile/MobileSearchDialog.tsx`
- `src/components/SearchBar.tsx`
- `src/components/search-form.tsx`
- `src/components/search/GlobalSearch.tsx`
- `src/components/search/GlobalSearchModal.tsx`
- `src/contexts/AuthContext.tsx`
- `src/desktop/DesktopBootstrapApp.tsx`
- `src/electron-security.test.ts`
- `src/hooks/useAppointments.ts`
- `src/components/settings/DesktopUpdaterPanel.tsx`
- `src/components/ui/CommandBar.tsx`
- `src/components/ui/command.tsx`
- `src/components/ui/dialog.tsx`
- `src/components/ui/dialog-frame.tsx`
- `src/components/ui/DraggableDialog.tsx`
- `src/components/ui/keyboard-shortcuts-panel.tsx`
- `src/components/ui/sidebar.tsx`
- `src/components/ui/switch.tsx`
- `src/components/ui/theme-import-dialog.tsx`
- `src/pages/LoginPage.tsx`
- `src/services/appointmentAPI.ts`
- `src/services/appointmentService.ts`
- `src/services/enhancedInvoiceService.ts`
- `src/services/performanceOptimizationService.ts`
- `src/services/searchService.ts`
- `src/types/appointment.ts`
- `src/utils/appCapabilities.ts`
- `src/utils/env.ts`
- `src/utils/errorHandling.ts`
- `src/utils/routePreloader.ts`
- `src/vite-env.d.ts`
- `vite.config.ts`

Nicht Teil dieses Changesets sind generierte lokale Ausgaben in `dist/`,
`release/`, `playwright-report/`, `playwright-beta-report/`, `.playwright-mcp/`,
`test-results/` und `test-results-beta/` sowie die vielen unabhaengigen
Dirty-Worktree-Dateien ausserhalb der Liste oben.

## Automatischer Smoke

Der Playwright-Smoke deckt die Kernpfade ab:

- Login und Dashboard
- reduzierte Beta-Navigation
- Projektpersistenz nach Reload
- Erstellen, Bearbeiten von Titel/Beschreibung/Betrag, Statuswechsel, Filtern
  und Reload fuer Kernmodule
- Deutsche Betragseingaben werden validiert und ohne stilles Verwerfen
  gespeichert.
- Betragsfehler sind am Eingabefeld per Accessibility-Attributen verknuepft.
- Filter mit Trefferanzahl, Zuruecksetzen und Suche ueber Kunde/Projekt-Kontext
  in Kernlisten inklusive modulbezogener Kein-Treffer-Texte
- Statusfilter pro Kernliste mit gemeinsamem Zuruecksetzen
- Sortierung pro Kernliste nach neuestem Eintrag, Name oder Status
- Farbige Status-Badges fuer scanbare Listen in Dashboard und Kernmodulen
- Deutsche Labels fuer Sidebar-Schalter und lokalen Betriebsmodus
- Deutsche App-Metadaten, Lade-Fallbacks, Installationshinweise und
  Emergency-Fallbacks ohne alte englische Produkttexte
- Produktnaehere Modulzusammenfassungen fuer Projekte, Kunden, Angebote,
  Rechnungen und Kalender ohne primaere Cloud-/Demo-Hinweise
- Neutrale Hinweise fuer lokale Druck-/Exportfunktionen und deaktivierte
  Update-Checks statt unfertiger "folgt spaeter"-Texte
- Lokale Beziehungen zwischen Kunde, Projekt und Angebot inklusive Reload und
  kontrolliertem Entfernen verwaister Zuordnungen beim Loeschen
- Dokument loeschen mit Bestaetigung
- Dokument als lokale Desktop-Datei importieren und Metadaten nach Reload
  inklusive Kunde/Projekt-Zuordnung nach Reload behalten
- Importierte Dokumentdatei neu zuordnen, erneut in den App-Speicher kopieren
  und Metadaten nach Reload behalten
- Verlinkte Dokumentdatei als fehlend markieren und nach Reload sichtbar
  behalten
- Fehlende verlinkte Dokumentdatei neu zuordnen und Missing-Status nach Reload
  aufloesen
- Angebot und Rechnung inklusive Kunde/Projekt-Kontext als lokale
  Exportdatei exportieren
- Logo, Logogroesse, Logo-Position, Briefkopf/Brieffuss, Papierformat,
  Ausrichtung und Raender lokal bearbeiten, nach Reload behalten und in einer
  Druckansicht fuer Angebote/Rechnungen verwenden
- Logo separat entfernen, ohne Briefkopf, Brieffuss oder Papierformat
  zurueckzusetzen
- Drucklayout separat mit Bestaetigung auf Standardwerte zuruecksetzen, ohne
  andere lokale Daten zu veraendern
- Backup exportieren, Reset-/Restore-Bestaetigung und Wiederherstellung
- Supportbericht ohne rohe Datensaetze, Logo-Dateinamen oder Logo-Daten, aber
  mit sicheren Dokument- und Drucklayout-Summendaten
- Recovery bei kaputtem lokalen Beta-Speicher
- Viewport-Smoke fuer 1366x768, 1920x1080, 768x1024 und mobile 390x844
- Installer-Smoke mit Default-Installationspfad, Silent-Install, Start und
  Neustart der installierten App, lokal authentifiziertem Browser-Kontext fuer
  Projektpersistenz, Backup-Export, Backup-Import inklusive
  Reset-/Restore-Bestaetigung, echtem Electron-Login, nativem
  Update-Panel-Check und Bereinigung

## Visuelle Runtime-Pruefung

Am 07.06.2026 wurde eine frische lokale Dev-Instanz auf `127.0.0.1:5174`
gestartet und die Settings-Seite im eingebauten Browser geprueft. Sichtbar
waren der deutsche Fenstertitel `Bauplan Buddy - Baustellenmanagement`, die
deutschen Settings-/Drucklayout-Texte, `Logo optional`,
`Drucklayout-Vorschau oeffnen` und `Drucklayout zuruecksetzen`. Alte
sichtbare englische Produkt-, Demo-, Login-, Dashboard- und Desktop-Panel-
Begriffe waren dort nicht sichtbar. Die temporaere Dev-Instanz und ihre
Logdateien wurden danach wieder entfernt.

Nachpruefung vom 08.06.2026: Nach dem separaten Logo-entfernen-Flow wurde die
Settings-Seite erneut im eingebauten Browser auf `127.0.0.1:5174` geoeffnet.
Bei 390px Breite zeigte die Seite keinen horizontalen Overflow; `Logo
optional`, `Drucklayout-Vorschau oeffnen` und `Drucklayout
zuruecksetzen` waren erreichbar, und alte englische Produkt- oder
Demo-Begriffe waren nicht sichtbar. Die eigentliche Druckansicht wird weiterhin
im Playwright-Smoke geoeffnet und dort mit Briefkopf, Brieffuss, Logo,
Papierformat, Drucker-Aktion und Kunde/Projekt-Kontext geprueft. Die temporaere
Dev-Instanz und ihre Logdateien wurden danach wieder entfernt.

Dokumente unterstuetzen zwei lokale Dateiarten: `imported` kopiert die Datei in
den app-kontrollierten Bauplan-Buddy-Ordner, `linked` merkt sich den
Originalpfad. Die Dokumentseite zeigt Importiert, Verlinkt und Datei-fehlt
sichtbar an. JSON-Backups sichern Metadaten, Dateipfade und verfuegbare lokale
Dateiinhalte als lokale Archivdaten. Dateien, die beim Export nicht lesbar sind,
werden als Warnung im Backup protokolliert und in den Einstellungen sichtbar
angezeigt. Beim Restore werden Dokumentdateien nur fuer vorhandene
Dokumenteintraege, mit gueltigem Base64-Inhalt, bereinigtem Dateinamen und
maximal 25 MB pro Datei geschrieben; unplausible Backup-Dateieintraege werden
uebersprungen und nach dem Einspielen als Dateihinweis in den Einstellungen
angezeigt. Kann eine gueltige Dokumentdatei beim Restore nicht geschrieben
werden, bleibt der Datensatz erhalten und der konkrete Dokumenteintrag wird
ebenfalls als Dateihinweis gemeldet.

## Aktueller Modulstand

- Dashboard: lokale KPI-Uebersicht, offene Aufgaben und Schnellstart.
- Projekte: Statusuebersicht, lokales Projektvolumen, Kundenzuordnung und
  Bereinigung lokaler Projektverweise beim Loeschen.
- Kunden: Kundenstatus, lokale Beziehungen zu Projekten/Angeboten und
  Bereinigung lokaler Kundenverweise beim Loeschen.
- Angebote: Pipeline, lokales Angebotsvolumen, Kunde/Projekt-Kontext,
  JSON-Export und Druckansicht inklusive Kontextdaten.
- Rechnungen: Rechnungsstatus, offene Summe, Kunde/Projekt-Kontext,
  JSON-Export und Druckansicht inklusive Kontextdaten.
- Kalender: Terminstatus, naechster Termin und Kunde/Projekt-Kontext.
- Dokumente: Statusuebersicht, Import, Verlinkung, Oeffnen, Kunde/Projekt-
  Zuordnung und Missing-File-Hinweis fuer lokale Dateien.
- Einstellungen: lokale Datenverwaltung, Backup/Restore, Supportbericht,
  Drucklayout mit optionalem Logo, Logogroesse, Logo-Position,
  Briefkopf/Brieffuss, Papierformat, Ausrichtung, Raendern und Update-Panel.

## Drucklayout

Logo, Logogroesse, Logo-Position, Briefkopf, Brieffuss, Papierformat,
Ausrichtung und Randmodus werden unter `Einstellungen > Drucklayout` lokal
gespeichert. Das Logo kann als PNG, JPG oder WebP bis 1 MB hinterlegt, in
Klein, Normal oder Gross angezeigt, neben oder ueber dem Briefkopf platziert
und wieder entfernt werden. Angebote und Rechnungen koennen eine Druckansicht
oeffnen, die diese Werte uebernimmt und den nativen Druckdialog des
Betriebssystems nutzt. Drucker, Papierfach, Skalierung und Zielgeraet werden
dort gewaehlt. Das lokale Backup enthaelt die Drucklayout-Einstellungen
inklusive Logo, Logogroesse und Logo-Position. Zusaetzlich gibt es unter
`Einstellungen > Drucklayout` eine Drucklayout-Vorschau, damit Logo, Briefkopf,
Brieffuss, Papierformat, Raender und nativer Druckdialog ohne vorher angelegtes
Angebot oder eine Rechnung geprueft werden koennen.
Das Drucklayout kann separat nach Bestaetigung auf Standardwerte zurueckgesetzt
werden; Projekte, Kunden, Angebote, Rechnungen, Termine und Dokumente bleiben
dabei unveraendert.

Der Supportbericht enthaelt nur sichere Summen, Rollen- und
Drucklayout-Metadaten wie Logo-Status, Logogroesse und Logo-Position, aber
keine E-Mail-Adressen, Logo-Dateinamen oder Logo-Daten.

## Bekannte lokale Build-Einschraenkung

`npm run build:desktop:win` bleibt der normale Windows-Releasepfad und kann je
nach Signing-/Windows-Umgebung zusaetzliche Voraussetzungen haben. Fuer lokale
unsigned Beta-Artefakte ist `npm run quality:desktop-beta:installer` der
reproduzierbare Abnahmepfad. Das Gate nutzt intern
`CSC_IDENTITY_AUTO_DISCOVERY=false`, belaesst den Installer unsigned, schreibt
aber EXE-Metadaten und prueft VersionInfo, `NotSigned`-Status,
Installer-Smoke und Release-Doku-Abgleich.

Der Desktop-Smoke nutzt die unpacked App aus `release/win-unpacked` und prueft,
dass der Produktions-Renderer startet.

Der gepackte Desktop-Renderer nutzt einen stabilen lokalen Origin auf
`127.0.0.1`, damit `localStorage`-Daten ueber App-Neustarts erreichbar
bleiben.

## Aktuelles lokales Installer-Artefakt

- Installer: `release/Bauplan Buddy Setup 0.0.2-beta.17.exe`
- Blockmap: `release/Bauplan Buddy Setup 0.0.2-beta.17.exe.blockmap`
- Updater-Metadaten: `release/beta.yml`
- Groesse: `120014645` Bytes
- SHA256: `94FD70F54B5F393A9431BAB3E765F81D8372A449DEC8ED498B00C59C2EA1E360`
- `beta.yml` Release-Date: `2026-07-09T14:44:26.599Z`

Automatisiert geprueft sind Default-Installationspfad, Installer-Installation,
Start, lokal authentifizierter Browser-Kontext fuer Projekt-/Backup-Flows,
echter App-Neustart, echter Electron-Login, Backup-Export, Backup-Import,
nativer Update-Panel-Check und Bereinigung. Die letzte ausstehende
Freigabe ist die manuelle Windows-Installer-QA ueber den interaktiven
NSIS-One-Click-Start aus Explorer, insbesondere fuer sichtbare
SmartScreen-/Trust-Hinweise der unsigned Beta und die native
Druckdialog-Pruefung. Das Abnahmeprotokoll liegt in
`docs/DESKTOP_BETA_MANUAL_QA.md` und ist auf deutsche Beta-Abnahmesprache
umgestellt.

Nachkontrolle vom 14.06.2026: Das komplette lokale Installer-Gate wurde nach
dem `esbuild`-/`tsx`-Security-Update, der Capability-Schicht und dem deutschen
Recovery-Polish erneut ausgefuehrt. `Get-FileHash`, Dateigroesse und
`release/beta.yml` wurden gegen das lokale Installer-Artefakt geprueft. Die
dokumentierte SHA256, Groesse und `beta.yml` Release-Date stimmen mit
`release/Bauplan Buddy Setup 0.0.2-beta.17.exe` ueberein.

Nachkontrolle vom 06.07.2026: Das normale Beta-Gate, das kombinierte
unpacked Desktop-Gate, der unsigned Installer-Build, die Installer-
Verifikation, der Installer-Smoke und der Release-Doku-Abgleich laufen nach
der Installer-Gate-Erweiterung gruen.

Nachkontrolle vom 09.07.2026: Das lokale Installer-Gate wurde nach bestehender
Nutzerinstallation erneut geprueft. Build, Verify und unpacked Smoke liefen
gruen; der Installer-Smoke laesst vorhandene lokale Installationen unter
`%LOCALAPPDATA%\Programs\bauplan-buddy` jetzt unangetastet und nutzt fuer die
automatisierte Installation nur noch das temporaere Smoke-Verzeichnis. Das
lokale Installer-Artefakt hat Groesse `120014645` Bytes, SHA256
`94FD70F54B5F393A9431BAB3E765F81D8372A449DEC8ED498B00C59C2EA1E360` und
`beta.yml` Release-Date `2026-07-09T14:44:26.599Z`. Release-Doku-Abgleich,
Artefakt-Hygiene und der dokumentierte Beta-Changeset bleiben gruen; offen
bleibt nur die interaktive Windows-QA aus Explorer.

Nachkontrolle vom 08.07.2026: Der Import-Graph wurde fuer die offenen
Quarantaene-/Cleanup-Bloecke aktualisiert. `temp-backup`,
`legacy-sidebar`, `legacy-page`, `old-core-page`, `module-state`,
`feature-component`, `component-alt`, `service-backend`, `shared-type` und
`ui-shared` sind weiterhin vom sichtbaren Desktop-Beta-Pfad getrennt.
`src/main.tsx`, `src/App.tsx`, `src/WebApp.tsx` und die Desktop-Preloader
ziehen keine alten Seiten-, Cloud-/API-, Realtime-, Supabase-, WebSocket- oder
zweite UI-Pattern-Pfade in die Produktoberflaeche. `AuthContext` bleibt die
bewusste Offline-Bruecke fuer die lokale Desktop-Beta. Staging bleibt leer;
die 163 fremden Dirty-Dateien bleiben separat gruppiert und werden nicht mit
dem dokumentierten Beta-Release-Changeset vermischt.
