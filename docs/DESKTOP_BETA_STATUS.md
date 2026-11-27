# Desktop Beta Status

> **Paketbeobachtung und historische Berichte.** Die folgenden Artefakt-Bloecke
> beschreiben vorhandene Dateien. Aktueller Quellcode-Pruefstand:
> [Beta-Testlauf](BETA_TEST_GATE.md); Einordnung: [Dokumentation](README.md).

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

Stand: `0.0.2-beta.17`

Nachkontrolle vom 29.07.2026:

- Am 30.08.2026 wurde der erste gemeinsame Server-Vertikalschnitt fuer den
  Einkaufsprozess angelegt. Der neue `procurement-service` stellt
  mandantengefilterte Bestellungen, Teilwareneingaenge und
  Lieferantenrechnungen ueber einen gemeinsamen API-Vertrag fuer Web und
  Desktop bereit. Schreibzugriffe verlangen authentifizierten Mandanten-,
  Benutzer- und Rollenkontext; unbekannte Rollen bleiben gesperrt.
- Bestellungen und Lieferantenrechnungen tragen eine ganzzahlige Revision.
  Wareneingang, Rechnungsanlage, Freigabe und Zahlungskennzeichnung reservieren
  diese Revision atomar; ein veralteter Client erhaelt HTTP 409, statt einen
  neueren Stand zu ueberschreiben. Der Drei-Wege-Abgleich beruecksichtigt auch
  bereits erfasste Rechnungen und blockiert kumulative Uebermengen.
- Eine neue Prisma-Migration fuehrt dezimale Materialmengen,
  mandantenbezogene Wareneingangsnummern, Lieferantenrechnungen sowie ein nur
  anhaengbares Einkaufs-Auditmodell ein. Zusammengesetzte Fremdschluessel
  verhindern, dass eine Lieferantenrechnung Bestellung oder Lieferant eines
  anderen Mandanten referenziert.
- Dieser Serverpfad ist vorbereitet und gebaut, aber nicht als regulaere
  Datenquelle der Desktop-Beta aktiviert. Der lokale Workspace bleibt die
  freigegebene Quelle, bis Login, Abnahme mit einer anonymisierten Kopie echter
  Pilotdaten und Rueckfallstrategie bestanden sind.
- Das API-Gateway validiert Bearer-Tokens jetzt serverseitig bei Supabase und
  uebernimmt Mandant und Plattformrolle ausschliesslich aus den
  authentifizierten `app_metadata`. Fehlende Konfiguration oder Claims sperren
  den Zugriff. Die vorhandenen Stripe-Routen bleiben mit HTTP 503 bewusst
  deaktiviert, bis Preislisten- und Webhook-Persistenz fachlich abgenommen
  sind.
- Fuer den lokalen Einkaufsbestand gibt es jetzt ein geschlossenes
  `schemaVersion: 1`-Transferformat. Die Server-Vorschau validiert Bestell-,
  Wareneingangs- und Rechnungsbeziehungen, leitet Istmengen ausschliesslich aus
  den Wareneingaengen ab, meldet fehlende zentrale Projekte und liefert einen
  SHA-256-Hash. Der Admin-Commit akzeptiert nur exakt diesen Hash und die
  Bestaetigung `IMPORT_LOCAL_PROCUREMENT`, laeuft serialisierbar in einer
  Transaktion und hinterlegt je Mandant genau eine Importquittung.
- Fuer die kontrollierte Abnahme existiert im Einkaufsbereich eine
  Admin-Pilotoberflaeche. Sie wird nur mit
  `VITE_PROCUREMENT_MIGRATION_PILOT=true` eingeblendet und laedt den API-Client
  erst beim Start der Vorschau. Standardmaessig bleibt sie unsichtbar und
  erzeugt keine Serveranfrage. Vor dem einmaligen Import zeigt sie Zielbestand,
  fehlende Projekte und den SHA-256-Hash, verlangt die exakte zweite
  Bestaetigung und sichert das gepruefte Quellpaket lokal. Aendert sich der
  lokale Einkaufsstand nach der Vorschau, wird der Commit verworfen. Auch nach
  erfolgreichem Import bleiben die lokalen Daten unveraendert; eine
  automatische Umschaltung oder laufende Synchronisierung findet nicht statt.
- Nach dem Commit fuehrt der Pilot eine getrennte, rein lesende Serverabnahme
  aus. Sie berechnet den Quellhash erneut und vergleicht Importquittung,
  erwartete Zaehler sowie die exakten lokalen Ursprungs-IDs aller Bestellungen,
  Wareneingaenge und Lieferantenrechnungen. Erst wenn alle Kontrollen passen,
  erscheint der Import als vollstaendig nachgeprueft. Eine fehlgeschlagene
  Nachpruefung veraendert keine Daten und kann manuell wiederholt werden.
- Ein eigener PostgreSQL-End-to-End-Lauf setzt eine leere Testdatenbank auf,
  wendet alle gesperrten Migrationen an und startet den gebauten
  Procurement-Service. Mit ausschliesslich synthetischen Daten prueft er
  Admin-Gate, Hashbindung, zwei konkurrierende Erstimporte, eindeutige
  Importquittung, Nachpruefung, Wiederholschutz und Mandantentrennung. Die
  Backend-Sicherheits-Pipeline fuehrt Angebots- und Einkaufstest in getrennten
  Datenbanken aus.
- Die Admin-Pilotoberflaeche exportiert dafuer eine gesonderte anonymisierte
  Einkaufskopie. Sie ersetzt Lieferanten, Personen, Adressen, Freitexte,
  Kostenstellen, Belegnummern und alle internen IDs durch konsistente
  synthetische Werte. Projekt- und Positionsbeziehungen sowie Mengen, Preise,
  Einheiten, Steuern und Status bleiben pruefbar; Zeitwerte werden mit ihren
  Abstaenden in einen synthetischen Zeitraum ab 2035 verschoben. Der
  Backend-Lauf akzeptiert diese Datei nur ausserhalb des Repositories und
  blockiert unbekannte Felder, Rohidentitaeten oder unverschobene Datumswerte.
- Import, technische Nachpruefung und produktive Pilotfreigabe sind jetzt drei
  getrennte Entscheidungen. Erst die exakte Admin-Bestaetigung
  `AUTHORIZE_PROCUREMENT_SERVER_ROLLOUT` erzeugt eine revisionsgesicherte,
  auditierte Go-Freigabe. Mit `REVOKE_PROCUREMENT_SERVER_ROLLOUT` kann sie
  jederzeit ebenfalls revisionsgesichert widerrufen werden. Der Widerruf
  loescht keine Belege und die aktuelle Desktop-Version schaltet durch diese
  Entscheidung allein weder automatisch auf den Server noch vom lokalen
  Workspace weg.
- Am 30.07.2026 wurde die gemeinsame Backend-Basis fuer Angebotspipeline und
  Kapazitaetsbedarf gehaertet. Alle `/quotes`-Routen erhalten den validierten
  Mandantenkontext genau einmal vor der Router-Ausfuehrung. Pipeline-Aenderungen
  sind fuer Admin, Manager und Benutzer erlaubt; Pipeline-Einstellungen nur
  fuer Admin und Manager. Gast oder fehlende/ungueltige Rolle bleibt
  schreibgeschuetzt.
- Forecasts und Pipeline-Einstellungen liefern eine `updatedAt`-Revision.
  PATCH-Anfragen muessen den zuletzt gelesenen Stand als `expectedUpdatedAt`
  mitsenden. Veraltete Revisionen sowie parallele Erstanlagen werden mit HTTP
  409 abgewiesen, statt neuere Daten zu ueberschreiben. Die bedingte
  Aktualisierung und Historieneintraege laufen in einer Transaktion.
- Die Zuordnung lokaler Pipeline-Angebote wird mit `schemaVersion: 1` ueber
  einen mandantengefilterten, rein lesenden Server-Preview berechnet. Nur eine
  eindeutige ID- oder Angebotsnummern-Zuordnung ohne vorhandenen Forecast gilt
  als sicher uebertragbar. Kunden-, Betrag- und Gueltigkeits-Treffer bleiben
  manuelle Hinweise; Mehrfachzuordnungen werden blockiert. Der Browser
  entscheidet diese Zuordnung nicht mehr anhand eines vollstaendigen
  Serverbestands.
- Am 31.07.2026 wurde der Fresh-Deploy aller vier Backend-Migrationen in einem
  eigenen PostgreSQL-18-Wegwerfcluster erfolgreich abgenommen. Der Test startet
  den gebauten Quote-Service und bestaetigt parallele Erstanlagen und
  Folgeaenderungen mit jeweils genau einem Erfolg und einem HTTP 409.
  Angebotsnummern sind jetzt je Organisation eindeutig; zusammengesetzte
  Fremdschluessel blockieren mandantenfremde Forecast-, Kapazitaets- und
  Historienverknuepfungen. Zwei erfolgreiche Aenderungen wurden im gemeinsamen
  Prisma-Outbox-Schema persistiert.
- Die Desktop-Pipeline bleibt weiterhin local-first. Eine Umschaltung auf
  gemeinsame Serverdaten erfolgt erst nach einer gesicherten Abnahme der
  Vorschau mit einer realen Kopie lokaler Angebote. Es
  existiert damit noch keine behauptete Web-/Desktop-Synchronisierung.
- Automatisierte Playwright-Smokes verwenden den dedizierten Port `4173` und
  starten immer einen eigenen Vite-Prozess. Eine parallel geoeffnete manuelle
  Vorschau auf `5173` wird nicht mehr als Testserver wiederverwendet und kann
  das Qualitaetsgate daher nicht unbemerkt unterbrechen.
- Der lokale Windows-Unpacked-Build ist gegen einen kurzzeitigen
  `EPERM`-/`EBUSY`-Lock beim Umbenennen des frisch entpackten Electron-Ordners
  gehaertet. `app-builder-lib` `26.15.7` enthaelt Rename-Retries und danach
  einen Copy/Delete-Fallback fuer den vollstaendig extrahierten Buildordner.
  `scripts/patch-electron-builder-windows.cjs` prueft diese Schutzmechanismen
  anhand konkreter Codemarker und bricht bei unbekannten Versionen bewusst ab.
  Der Fallback wurde im lokalen Installer-Gate bei einem realen `EPERM`-Lock
  erfolgreich durchlaufen.
- Die LV-Pruefansicht erlaubt die kontrollierte Korrektur von Kurztext, Menge,
  Einheit und Positionsart. Geaenderte Positionen muessen erneut geprueft
  werden, bevor ein Angebotsentwurf angelegt werden kann. Die Kalkulationstabelle
  bleibt auf kleinen Breiten in einem eigenen horizontalen Scrollbereich.
- GAEB DA XML kann lokal aus `.x83`, `.x84` und `.xml` eingelesen werden. Der
  Adapter uebernimmt Ordnungszahlen, Kurztexte, Mengen, Einheiten und vorhandene
  Preise in denselben LV-Pruefflow. Binaere GAEB-Altformate werden mit einer
  klaren Meldung abgewiesen und nicht als Text geraten.
- Strukturierte LV-Tabellen aus CSV, XLS und XLSX werden lokal ueber die
  vorhandene Tabellenbibliothek gelesen. Das kontrollierte Mapping erkennt OZ,
  Kurztext, Langtext, Menge, ME, EP, GB und Positionsart; unpassende Tabellen
  werden ohne geratenen Import abgewiesen. Die Excel-Bibliothek wird erst bei
  der Dateiauswahl als separater Lazy-Chunk geladen.
- Der lokale Bankimport verarbeitet neben CSV jetzt ISO-20022-Kontoauszuege im
  Format CAMT.053. XML mit DTD/Entities, falsche CAMT-Dokumente, Dateien ueber
  5 MB und Fremdwaehrungsumsaetze werden nicht als EUR-Umsaetze uebernommen.
  CSV und CAMT nutzen dieselben Fingerabdruecke, Matching-Regeln und lokalen
  Zuordnungen.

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
- Einkauf und Lieferungen
- Teilwareneingänge und Lieferantenrechnungen mit Drei-Wege-Abgleich
- Rollen und Berechtigungen
- Einstellungen

Im lokalen Beschaffungsfluss werden Wareneingänge positionsbezogen erfasst,
als Projekt-Istkosten übernommen und gegen Lieferantenrechnungen abgeglichen.
Unbelegte Mengen bleiben für Freigabe und Zahlung gesperrt.

Experimentelle Demo-, Admin- und Integrationsbereiche sind nicht Teil der
sichtbaren Beta-Oberflaeche.

GoBD-Konformitaet, finale Rechnungspflichtangaben, E-Rechnung und
automatischer Bankabgleich sind noch nicht produktiv freigegeben. Der
verbindliche Umsetzungsrahmen steht in
`docs/COMPLIANCE_AND_BANKING_ROADMAP.md`. Die sichtbare Desktop-Beta darf
deshalb nur als lokale Beta fuer Datenerfassung, Drucklayout, Exportpruefung
und manuelle QA beschrieben werden, nicht als rechts- oder steuerlich
abgenommene Buchhaltungsloesung.

Ein eigener Produktstrang fuer professionelle LV- und Angebotskalkulation ist
in `docs/OFFER_LV_CALCULATION_ROADMAP.md` dokumentiert. Ziel ist ein starkes
Angebotswerkzeug fuer grosse Leistungsverzeichnisse, z. B. Stahlbau-,
Schlosser-, Ausbau- oder TGA-LVs von grossen GU-/Industrieprojekten. PDF-,
GAEB- und Tabellenimport, Kalkulationsrezepte, lokale Erfahrungswerte und
Planmengenpruefung sind inzwischen kontrolliert in den sichtbaren Angebotsflow
eingebunden. Vollautomatische KI-Preisfreigabe und unbeaufsichtigte
Planmengenermittlung bleiben bewusst ausserhalb der Beta.

Am 30.07.2026 wurde der reale Firmenbestand `Kalkulationen 2026` rein lesend
inventarisiert. Von 127 erkannten Projektpaketen enthalten 24 bereits LV,
primaere Kalkulation und Plan-PDF. `src/domain/companyArchive.ts` bildet die
erste sichere Klassifikationsschicht: Sicherungskopien, `.xlk`, Kopien, leere
Dateien und Ordnervorlagen werden ausgeschlossen; jedes potentielle
Lernprojekt bleibt `requiresReview`. Eine sichtbare Ordnerauswahl oder
automatische Uebernahme von Archivpreisen ist damit noch nicht aktiviert.

Am 12.07.2026 wurde als erster technischer Baustein der LV-Domain-Parser
`src/domain/tenderLv.ts` ergaenzt. Er strukturiert extrahierten LV-Text in
Projekt-/LV-Metadaten, Titel, Ordnungszahlen, Positionen, Mengen, Einheiten
und Bedarfspositionen. Der Baustein ist inzwischen ueber den lokalen
PDF-/LV-Import, die Prueftabelle und die Kalkulationsmaske mit dem sichtbaren
Angebotsflow verbunden.

Ebenfalls am 12.07.2026 wurde `src/domain/tenderCalculation.ts` als
Kalkulationskern ergaenzt. Er berechnet aus Material, Lohnstunden, Lohnsatz,
Geraet, Nachunternehmer, Gemeinkosten, Risiko und Marge reproduzierbare
Einheitspreise, Positionssummen, Hauptsumme und getrennte Bedarfspositionssumme.
Damit ist die spaetere LV-Kalkulationsmaske fachlich vorbereitet, ohne schon
eine sichtbare automatische Preisfreigabe anzubieten.

Am 12.07.2026 wurde mit `src/domain/tenderLearning.ts` der erste lokale
Erfahrungswerte-Baustein ergaenzt. Angenommene Kalkulationsansaetze koennen als
Quelle fuer spaetere LV-Positionen normalisiert werden; Vorschlaege entstehen
deterministisch aus Textaehnlichkeit, Einheit und Positionsart und werden immer
mit Quelle, Score und Konfidenz ausgegeben. Damit ist der "selber lernende"
Angebotsflow vorbereitet, ohne externe KI, Cloud-Upload oder automatische
Preisfreigabe einzufuehren.
Die Vorschlagsbewertung ist inzwischen konservativ gehaertet: Abweichende
Einheiten oder Positionsarten sowie Notizpositionen werden vollstaendig
ausgeschlossen. Mindestens ein gemeinsamer technischer Begriff ist Pflicht;
allgemeine Ausfuehrungswoerter reichen nicht fuer einen Erfahrungswert.
Erfahrungswerte zeigen ausserdem ihren Preisstand als `aktuell`, `pruefen` oder
`veraltet`. Ab 181 Tagen ist hoechstens mittlere, nach 365 Tagen nur niedrige
Konfidenz moeglich. Ungueltige Quelldaten werden verworfen; alte Werte bleiben
mit Quelle und Alter sichtbar und werden nicht automatisch fortgeschrieben.
Bei mindestens drei fachlich vergleichbaren Erfahrungswerten zeigt die App den
Median der berechneten Einheitspreise. Ein Vorschlag mit mehr als 35 Prozent
Abweichung wird als `Preisausreisser` markiert und auf niedrige Konfidenz
begrenzt. Mit weniger Quellen wird ausdruecklich keine belastbare Preisbandbreite
behauptet.
Deutsche Umlaute und ae/oe/ue/ss-Schreibweisen werden im lokalen
Textaehnlichkeitsvergleich normalisiert. Damit finden echte LV-Texte wie
`Geländer` dieselben kontrollierten Erfahrungswerte wie ASCII-Schreibweisen
aus GAEB-, Excel- oder PDF-Importen.
Die Erfahrungswerte sind seitdem als `tenderExperiences` Teil des gemeinsamen
lokalen Workspace-Datenvertrags und werden dadurch mit der normalen
Datensicherung transportiert. Sichtbare Modul-Collections bleiben getrennt,
damit der Lernspeicher nicht als normale CRUD-Seite, Route oder Navigation
auftaucht.
Zusaetzlich fuehrt `src/domain/tenderQuoteDraft.ts` berechnete LV-Positionen in
das bestehende Angebotspositionsformat `CommercialLineItem` ueber. Damit kann
ein spaeterer Importflow aus einem LV einen lokalen Angebotsentwurf mit
Positionszeilen, Projekt-/LV-Kontext und Warnungen erzeugen, ohne ein zweites
Angebotsmodell aufzubauen.
Mit `src/domain/tenderImportSession.ts` gibt es seitdem auch einen kontrollierten
Zwischenstand fuer den spaeteren sichtbaren Importflow: LV-Text wird geparst,
explizite Kalkulationsansaetze werden angewendet, Erfahrungswerte werden mit
Quelle gesammelt und erst nach ausdruecklicher Freigabe uebernommen.
Die Angebotsseite enthaelt nun eine erste sichtbare Importflaeche
`Angebot aus LV vorbereiten`: Eingefuegter LV-Text wird zuerst lokal geprueft.
Die Vorschau zeigt LV-/Projektkontext, erkannte Positionen, Bedarfspositionen,
Entwurfssumme und Pruefhinweise. Erst danach kann ein lokaler, editierbarer
Angebotsentwurf angelegt werden. Ohne freigegebene Kalkulationsansaetze bleiben
Einheitspreise bei 0 und die App meldet, dass Positionen und Kalkulation zu
pruefen sind.
Seit dem naechsten Schritt koennen in dieser Pruefansicht pro erkannter
LV-Position Material, Lohnstunden, Lohnsatz, Geraet, Nachunternehmer,
Gemeinkosten, Risiko und Marge erfasst werden. `LV pruefen` berechnet daraus
die Entwurfssumme neu; `Angebotsentwurf anlegen` uebernimmt diese Werte als
lokale Angebotspositionen.
Kalkulierte LV-Positionen werden beim Anlegen des Entwurfs zusaetzlich als
lokale `tenderExperiences` gespeichert, sofern ein echter Kostenansatz
vorhanden ist. Leere Nullpreis-Positionen werden nicht als Erfahrungswert
uebernommen. Dadurch koennen spaetere aehnliche LV-Positionen Vorschlaege aus
dem eigenen lokalen Verlauf erhalten.
Diese Vorschlaege werden in der LV-Pruefansicht jetzt sichtbar mit Quelle,
Konfidenz und Score angezeigt und koennen per `Vorschlag uebernehmen` in die
Kalkulationsfelder geschrieben werden. Danach berechnet `LV pruefen` die
Entwurfssumme aus dem uebernommenen Ansatz neu.
Seit 13.07.2026 koennen gepruefte Kostenansaetze direkt als lokale
Kalkulationsvorlage gespeichert werden. Vorlagen liegen im bestehenden
`tenderExperiences`-Vertrag, werden bei erneutem Speichern stabil aktualisiert
und erscheinen in spaeteren aehnlichen LV-Positionen als bewusst zu
uebernehmender Vorschlag. Eine zweite Preisbibliothek wurde nicht eingefuehrt.
Die Angebotsseite enthaelt dafuer nun auch eine kompakte Verwaltung mit Suche,
Gewerk, Bearbeitung aller Kalkulationswerte, Tastatursteuerung und
bestaetigtem Loeschen. Aenderungen bleiben nach Reload erhalten.
Der lokale PDF-Export wird inzwischen per dynamischem Import erst beim Export
eines Angebots oder einer Rechnung geladen. Seit 23.07.2026 wird auch die
umfangreiche sichtbare Einstellungsoberflaeche als eigener Lazy-Chunk geladen,
waehrend Speicher-, Backup-, Audit-, Bank- und Drucklogik weiterhin nur einmal
in `SettingsPage` verdrahtet ist. Danach wurde das Dashboard nach demselben
Muster als praesentationsnaher Lazy-Chunk ausgelagert; Kennzahlen und
Store-Zugriffe bleiben im bestehenden `DashboardPage`-Pfad. Anschliessend
wurden die sechs Modul-Zusammenfassungen fuer Projekte, Kunden, Angebote,
Rechnungen, Kalender und Dokumente in eine gemeinsame Lazy-Komponente
ausgelagert und der alte doppelte Summary-Code aus `WebApp.tsx` entfernt. Der
Hauptchunk ist dadurch von 500.968 ueber 484.238, 482.390 und 471.360 auf
469.490 Byte gesunken. Die Drucklayout-Vorschau nutzt jetzt denselben
ausgelagerten Settings-Bereich und die gemeinsame Print-Layout-Funktion.
Zusätzlich wurde die doppelte Positionsvorschau in Angebots- und
Rechnungslisten in eine gemeinsame kleine Komponente verschoben; der Hauptchunk
liegt danach bei 469.300 Byte. Kundenkontaktdaten und Dokument-Dateistatus
werden ebenfalls durch kleine gemeinsame Darstellungskomponenten ausgegeben;
Bearbeiten, Persistenz und Dateizugriffe bleiben unverändert im bestehenden
Produktpfad. Durch die kleinen Komponenten-Grenzen liegt der Hauptchunk aktuell
bei 469.440 Byte. Der Einstellungs-Chunk umfasst 20.450 Byte, der
Dashboard-Chunk 2.850 Byte und der Modulsummary-Chunk 10.960 Byte.
Die lesenden Angebots- und Rechnungskonditionen sind ebenfalls aus der grossen
Entity-Liste herausgeloest. Warnungen und Pflichtfeldstatus stammen weiterhin
aus den bestehenden zentralen Prueffunktionen; Speichern, Finalisieren,
Zahlungsstatus und Mahnlogik wurden nicht dupliziert. Nach dieser
Komponentengrenze liegt der Hauptchunk bei 469.720 Byte.
Der gemeinsame Listenzeilenkopf mit Titel, Status, Metadaten und lokalem
Kunden-/Projektkontext ist ebenfalls zentralisiert. Dashboard und Kernlisten
verwenden damit dieselben Statusfarben; der Kontext wird pro Zeile nur einmal
aufgeloest. Der Hauptchunk liegt danach bei 469.870 Byte.
Die rechte Bedienleiste der Kernlisten ist als gemeinsame responsive
UI-Komponente gekapselt. Sie rendert nur die vom Produktcontroller erlaubten
Status-, Zuordnungs-, Export-, Druck-, Rechnungs-, Gutschrift-, Mahn-,
Dokument- und Loeschaktionen; die fachlichen Freigaberegeln und Handler bleiben
einmalig in `WebApp.tsx`. Der Hauptchunk liegt nach dieser UI-Grenze bei
470.700 Byte.
Auch die gemeinsame Modul-Werkzeugleiste fuer Anlegen, Suche, Statusfilter,
Sortierung sowie Dokumentimport und -verlinkung ist praesentationsnah
ausgelagert. Entwurf, Filterzustand, Sortierung und Aktionen bleiben einmalig
in `EntityPage` verdrahtet. Der Hauptchunk liegt danach bei 471.190 Byte.
Der gemeinsame Basisteil des Listeneintrags-Editors mit Titel, Beschreibung,
Betrag, Tastatursteuerung, Positionszeilen und Fehlermeldung ist ebenfalls als
kontrollierte UI-Komponente ausgelagert. Validierung, Speichern und
Abbrechen bleiben in `EntityList`. Der Hauptchunk liegt danach bei 471.610
Byte.
Am 23.07.2026 wurde `react-router-dom` zusammen mit `react-router` von der
betroffenen Version 6.30.4 auf 7.18.1 aktualisiert. Die in React Router 7
ueberfluessigen Future-Flags wurden entfernt; der sichtbare Hash-Router und der
reduzierte Desktop-Beta-Routenumfang bleiben unveraendert. `npm audit` meldet
danach keine Schwachstellen. Der Hauptchunk liegt mit React Router 7 bei
471.540 Byte; der gemeinsame React-/Router-Chunk liegt bei 263.420 Byte.
Kundenkontaktfelder und Angebotskonditionen sind als kontrollierte
Spezialeditoren aus `EntityList` herausgeloest. Die bestehenden State-Objekte,
Datums- und Wertevalidierungen sowie Save-/Export-/Druckpfade bleiben
unveraendert. Der Hauptchunk liegt danach bei 471.710 Byte.
Der Editor fuer Rechnungspflichtangaben ist nun ebenfalls als kontrollierte
UI-Komponente gekapselt. Alle Feldwerte laufen weiterhin durch denselben
`editingInvoiceFields`-State und denselben Update-Handler; Pflichtfeld-,
Nummern-, Datums-, Steuer- und Skontopruefungen bleiben einmalig in
`EntityList`. Der Hauptchunk liegt danach bei 471.790 Byte.
Der groesste JavaScript-Chunk ist aktuell das nur bei Bedarf geladene
Excel-Modul mit 499.549 Byte und bleibt unter dem harten Limit von 512.000
Byte. Weitere grosse Oberflaechen sollen nach demselben Muster getrennt werden.
Seit 13.07.2026 kann derselbe gepruefte LV-Zwischenstand als versionierte
JSON-Pruefdatei oder Excel-kompatible CSV-Datei exportiert werden. Beide
Ausgaben enthalten korrigierte Positionen, LV-Quellenpreise,
Kalkulationsansaetze, berechnete Einheitspreise und Summen sowie Warnungen.
Nach einer Positionsaenderung bleibt der Export gesperrt, bis `Aenderungen
pruefen` den Zwischenstand neu berechnet hat. CSV-Textzellen sind gegen
Tabellen-Formelinjektion abgesichert.
Ebenfalls seit 13.07.2026 bietet der Tabellenimport kontrollierte Profile fuer
Standard-LVs sowie typische Goldbeck- und MBN-Spaltenbezeichnungen. Die Profile
koennen automatisch erkannt oder bewusst ausgewaehlt werden. Nicht passende
Kopfzeilen werden abgewiesen; dabei wird ein alter Import-Zwischenstand geleert,
damit er nicht irrtuemlich als neue Datei weiterverarbeitet wird. Die
Auftraggeberprofile muessen vor einer breiten Freigabe noch mit realen,
versionierten Beispieldateien der jeweiligen Exportvarianten erweitert werden.
Seit 13.07.2026 koennen unbekannte Tabellenkopfzeilen zusaetzlich ueber eigene
lokale Profile zugeordnet werden. Der Editor verwaltet Name, Auftraggeber und
Aliasse fuer alle acht LV-Spalten, validiert die Pflichtzuordnung und ist per
Enter/Escape bedienbar. Eigene Profile werden im bestehenden Workspace
normalisiert, mit Backup/Restore gesichert und koennen eingebaute Profile weder
ueberschreiben noch loeschen. Wird ein aktives eigenes Profil geloescht, faellt
der Import automatisch auf `Automatisch erkennen` zurueck.
Grosse gepruefte LVs koennen nun nach OZ, Kurztext, Langtext und Einheit
durchsucht werden. Zusaetzliche Arbeitsfilter zeigen gezielt Positionen ohne
Kalkulation, mit Pruefhinweis, Bedarfspositionen oder bereits kalkulierte
Positionen. Die Trefferzahl bleibt sichtbar und ein gemeinsamer Reset entfernt
Suche und Statusfilter ohne Positionsdaten zu veraendern.
Vorhandene lokale Kalkulationsvorlagen koennen nun auf mehrere ausgewaehlte
LV-Positionen angewendet werden. Eine Sicherheitsabfrage weist auf das
Ueberschreiben bestehender Werte hin. Nur Positionen mit passender Einheit und
Positionsart werden uebernommen; inkompatible Positionen werden gezaehlt und
uebersprungen. Danach sperrt der ungepruefte Kalkulationsstand Export und
Angebotsanlage bis zur erneuten Berechnung.
Excel-gestuetzte Schnellkalkulationsvorlagen erkennen deutsche
Anfragebegriffe nun auch mit echten Umlauten, z. B. `Geländer`, `Länge`,
`Höhe` oder `Außentreppe`. Der Abgleich normalisiert diese Schreibweisen auf
die vorhandenen ASCII-Keywords und vermeidet damit eine zweite Vorlagenlogik.
Bauuebliche Masse in Anfragen werden fuer diese Vorlagen ebenfalls
normalisiert: `mm` und `cm` werden in Meter umgerechnet, `B x T` wird als
Breite und Laenge/Ausladung uebernommen und Stueckzahlen wie `1 St` werden fuer
Stueckvorlagen erkannt.
Nullwerte, unlesbare Werte und unvollstaendige `B x T`-Paare bleiben gesperrte
Pflichtfelder, statt halb erkannte Masse als Kalkulationsbasis zu verwenden.
Unscharfe Angaben wie `ca.`, `circa`, `etwa` oder `~` werden sichtbar als
Pruefhinweis gemeldet. Verweise auf `gem. Plan` oder `Planunterlagen` warnen
ebenfalls und halten fehlende Masse als Pflichtfeld offen.
Die Freigabe unterscheidet harte und pruefpflichtige Staende: Vollstaendige
harte Werte koennen direkt vorbereitet werden, Circa-Werte markieren den
Excel-Lauf als `mit Pruefung`, und die LV-Position bleibt bei Warnungen bis zur
fachlichen Klaerung gesperrt.
Die angezeigte Erkennungssicherheit wird konservativ gekappt: Offene
Pflichtfelder koennen hoechstens 45 Prozent, pruefpflichtige Warnfaelle
hoechstens 65 Prozent erreichen.
Manuelle Korrekturen laufen durch dieselbe Validierung wie automatisch
erkannte Werte. Leere, negative oder Nullwerte koennen Pflichtfelder nicht
scheinbar erfuellen.
Materialgueten und Oberflaechen wie `S235JR`, `S355JR`, `feuerverzinkt`,
`FVZ`, `Pulverbeschichtung` oder `walzblank` werden auf die vorhandenen
Vorlagenwerte normalisiert. Eindeutige Montageangaben werden als enthalten
oder bauseits erkannt. Unklare Formulierungen wie `Montage nach Aufwand`
bleiben ein offenes Pflichtfeld, erzeugen einen Pruefhinweis und koennen nicht
ungeprueft an Excel uebergeben werden.
Beschriftete Baustellenorte sowie Formulierungen wie `Montage in Augsburg`
werden begrenzt erkannt. Deutsche Ortsnamen mit Umlauten und Bindestrichen
bleiben erhalten; nachfolgende Kalkulationsangaben werden nicht als Teil des
Ortes uebernommen.
Automatisch erkannte, manuell geaenderte und fehlende Werte werden jetzt an
den Eingabefeldern und in der Excel-Zellzuordnung mit ihrer Herkunft gezeigt.
Die Kalkulationsstation ist als eigener Lazy-Chunk in die sichtbare lokale
Angebotsroute eingebunden; es entsteht keine parallele Angebotsseite.
Sichtbare Bezeichnungen, Hinweise und generierte LV-Texte der Station wurden
auf korrektes Deutsch mit Umlauten umgestellt. Interne IDs, Parser-Keywords
und vorhandene Workbook-Dateinamen bleiben kompatibel.
Die beiden sichtbaren Aktionen erzeugen jetzt echte lokale Dateien. Die
Excel-Uebergabe schreibt typisierte Eingaben in die definierten Zellen,
bereitet Rueckgabe-Zellen vor und dokumentiert Herkunft, Pruefhinweise sowie
LV-Text auf einem zweiten Blatt. Der LV-Text kann separat heruntergeladen
werden. Die Arbeitsmappe enthaelt nun ein versioniertes, transparentes
Kalkulationsmodell ohne vorbelegte Preise. Materialkosten, Lohnstunden,
Lohnsatz, Geraet, Nachunternehmer, Gemeinkosten, Risiko und Marge werden je
Einheit eingegeben. Die Formeln entsprechen dem lokalen Kalkulationskern und
berechnen direkte Kosten, Zuschlagsbetraege, Einheitspreis und Gesamtpreis.
Firmenspezifische Preislisten und abweichende Zuschlagsmodelle bleiben ein
bewusst zu pruefender Vorlagenschritt.
Unter `Einstellungen > Kalkulationsstammdaten` koennen jetzt Lohnsatz,
Gemeinkosten, Risiko und Marge lokal gepflegt werden. Neue Excel-Uebergaben
tragen diese Werte als sichtbare, weiterhin aenderbare Vorschlaege ein.
Material, Geraet und Nachunternehmer bleiben positionsbezogen. Der Wert 0
bedeutet bewusst `nicht vorbelegen`. Die Stammdaten sind Teil von Backup-Schema
3; alte Sicherungen ohne dieses Feld werden mit leeren Kalkulationswerten
wiederhergestellt.
Berechnete `.xlsx`-Arbeitsmappen lassen sich nun lokal zuruecklesen. Die
Station zeigt EK, VK, Einheitspreis und Gesamtpreis, meldet fehlende
Rueckgabe-Zellen und warnt bei einer Abweichung zwischen Menge mal
Einheitspreis und Gesamtpreis. Dateien ueber 10 MB, andere Formate und
abweichende Vorlagenkennungen werden blockiert. Der komplette Rueckweg wurde
mit einer lokal erzeugten und befuellten Arbeitsmappe im sichtbaren
Angebotsarbeitsplatz geprueft.
Eine vollstaendige und widerspruchsfreie Excel-Rueckgabe kann jetzt bewusst als
normaler lokaler Angebotsentwurf uebernommen werden. Die Station baut genau eine
`CommercialLineItem`-Position und uebergibt sie an denselben Workspace-Speicher
wie manuell oder aus einem LV angelegte Angebote. Warnungen, fehlende Werte und
Abweichungen zwischen Menge, Einheitspreis und Gesamtpreis sperren die
Uebernahme. Derselbe eingelesene Stand kann nur einmal uebernommen werden; das
neue Angebot bleibt nach Reload erhalten und nutzt die vorhandenen Bearbeiten-,
Export-, Druck- und Rechnungsflows.
Die komplette LV-Positionstabelle mit Suche, Arbeitsfiltern, Auswahl,
Massenanwendung und Kalkulationsfeldern liegt nun in einem eigenen lazy
geladenen UI-Chunk. Der normale App-Start laedt diese schwere Arbeitsflaeche
erst, wenn eine LV-Pruefung sichtbar wird.

Am 14.07.2026 wurden zwei weitere reale Goldbeck-Anfragen aus dem lokalen
LV-Testbestand technisch und visuell geprueft. Die dreiseitige
Qualitaetsbeschreibung `BI2291` enthaelt fuer Aufstiegsleitern nur den Verweis
`Hoehe gem. Planunterlagen`; das neunseitige LV `BN0180` enthaelt dagegen
konkrete Pruefmengen fuer Gelaender, Handlaeufe und Leitern der Haeuser A-H.
Beide PDFs enthalten selbst keine Lage-, Grundriss- oder Detailplaene. Die App
darf deshalb ohne separat importierte Planquelle keine Planmenge behaupten.

Als erster sicherer Planabgleich ist `src/domain/tenderPlanQuantity.ts`
umgesetzt und in die LV-Prueftabelle eingebunden. Pro Position lassen sich
Planname, Plannummer, Revision, Seite und eine manuell ermittelte Planmenge
erfassen. Erst eine ausdruecklich bestaetigte Messung mit Revision erzeugt den
Status `stimmt ueberein` oder eine absolute/prozentuale Abweichung. Unbekannte
oder veraltete Revisionen, unpassende Einheiten und ungepruefte Vorschlaege
werden nicht als bestaetigte Planmenge verwendet. Die ausgeschriebene LV-Menge
bleibt immer als eigene Quelle erhalten.

Bestaetigte Abweichungen erzeugen nun einen sichtbaren Mengen-Vorschlag in der
LV-Zelle. Die App schreibt die Planmenge weiterhin nicht automatisch in die
LV-Menge; Nutzer koennen sie nur ueber `Planmenge ins LV uebernehmen` bewusst
in das Mengenfeld uebertragen. Unbestaetigte oder automatische Vorschlaege
bleiben fuer diese Aktion gesperrt.

Plan-PDFs und bestaetigte Messbelege werden nun dauerhaft ueber den gemeinsamen
Workspace gespeichert. Der Datensatz enthaelt einen stabilen LV-Schluessel,
eine inhaltsbasierte Dokument-ID, Revision, Seite, Menge, Kalibrierung und
Messpunkte. Beim erneuten Import desselben LV wird der letzte Beleg der Position
wieder angezeigt. In Electron wird die PDF-Datei in den bestehenden lokalen
Dokumentspeicher kopiert und dadurch vom vorhandenen Dokument-Backup erfasst;
im Browser bleibt es bewusst bei Metadaten und Messbeleg ohne Dateikopie.
Eine erste kontrollierte Vektorerkennung fuer gerade, gestrichene PDF-Pfade ist
umgesetzt. Nach einer gueltigen Seitenkalibrierung erscheinen erkannte Pfade als
auswaehlbare Laengenvorschlaege. Nahe Kalibrier- und Laengenmesspunkte rasten an
Vektorendpunkten ein. Erst die bewusste Auswahl uebernimmt Punkte und Menge als
`method: vector` mit mittlerer Konfidenz; die normale Pruefung und Bestaetigung
bleiben Pflicht. Fuer `m2` werden zusaetzlich geschlossene, gerade und
geometrisch gueltige Konturen als kalibrierte Flaechenvorschlaege angeboten.
Kurven, selbstschneidende Flaechen, reine Fuellungen, uebergrosse
Operatorlisten und nicht kalibrierte Werte werden konservativ ausgeschlossen.
Geschlossene Konturen erscheinen nicht als Laengenvorschlag. Eine automatische
Zuordnung zu LV-Positionen ist weiterhin nicht umgesetzt. Fuer `St` gruppiert
die App ausserdem mindestens zwei geometrisch
identische, geschlossene Vektorkonturen verschiebungsunabhaengig als
Symbolvorschlag. Nur nach bewusster Auswahl werden die Mittelpunkte als
Zaehlnachweis markiert und die Anzahl als `method: vector` uebernommen. Einzelne
oder abweichende Konturen werden nicht mitgezaehlt. Einfache identische Konturen
werden unabhaengig vom Drehwinkel gruppiert; Spiegelungen und Skalierungen
bleiben bewusst ausgeschlossen. Doppelte Schlusspunkte aus verschiedenen
PDF-Zeichenoperationen werden normalisiert. Jedes vorgeschlagene Vorkommen kann
vor dem Speichern einzeln ab- und wieder angewaehlt werden. Menge, Messpunkte und
Nachweis verwenden ausschliesslich die gepruefte Auswahl.

Der sichere Datenvertrag fuer solche spaeteren Vektor-/OCR-Vorschlaege ist
vorbereitet: automatische Messungen erhalten stabile IDs, Quelle, Konfidenz und
Planstand, bleiben aber immer `proposed`. Der Vergleichskern behandelt sie
dadurch als `Pruefung erforderlich`, bis ein Nutzer den Beleg manuell
bestaetigt.

Als automatische Analysebausteine existieren ein lokaler PDF-Textlayer-Analyzer
und eine manuell gestartete Bild-OCR fuer explizite Planmengen. Die OCR rendert
die aktuelle Planseite in einem eigenen, auf 3000 x 2200 Pixel begrenzten
hochaufgeloesten Arbeitsbild und verwendet Tesseract mit lokal paketiertem
deutschem Sprachmodell, Worker und WASM-Core; waehrend der Erkennung ist kein
CDN-Zugriff erforderlich. Ein sichtbarer `OCR abbrechen`-Flow beendet den Worker
und verwirft spaete Ergebnisse. Optional kann ein rechteckiger `OCR-Bereich`
direkt im Plan markiert und die OCR-Ausrichtung auf 0, 90, 180 oder 270 Grad
gesetzt werden. Nur der Ausschnitt wird erkannt; der Nachweis nennt Bereich und
Ausrichtung. Beide Wege erkennen kontrollierte Hinweise wie
`Anzahl: 8 St`, `Gesamtlaenge: 278,5 m` oder `Flaeche: 12,25 m2`, filtern nach
passender LV-Einheit und erzeugen daraus nur OCR-/Textvorschlaege. Die Quellen
erscheinen getrennt als `Textvorschlaege aus PDF` und
`OCR-Vorschlaege aus Planbild`; jeder Treffer zeigt seine Sicherheit.
Echte deutsche OCR-Zeichen wie `Länge`, `Fläche`, `Stück`, `m²` und `m³`
werden vor dem Mengenabgleich auf die lokalen LV-Einheiten normalisiert.
Treffer derselben Einheit werden zusaetzlich mit technischen Begriffen aus
Titel und Langtext der LV-Position abgeglichen. Die UI zeigt `Positionsbezug:
Stark`, `Teilweise` oder `Kein eindeutiger Positionsbezug` und sortiert den
fachlich naechsten Treffer zuerst. Dieser lokale Begriffsabgleich ist nur eine
Ranghilfe und keine automatische fachliche Freigabe.
Ein kleiner kontrollierter Metallbau-Wortschatz beruecksichtigt dabei
eindeutige Gleichbegriffe wie `Gelaender`, `Absturzsicherung` und `Umwehrung`.
Umlaut- und ae/ue-Schreibweisen werden normalisiert; Aliase derselben
Bauteilgruppe erhoehen die Trefferstaerke nur einmal.
Mehrere starke Treffer werden als nicht eindeutige Zuordnung gemeldet. Ein
einzelner starker Treffer, reine Teiltreffer und fehlender Positionsbezug haben
jeweils eigene Hinweise. Bei Uebernahme wird die sichtbare Zuordnungsbegruendung
im Nachweis gespeichert; sie ersetzt nicht die manuelle Planpruefung.
Nutzer koennen einen Vorschlag als Messwert uebernehmen, muessen ihn aber
weiterhin ueber die normale LV-Zeile mit Revision und Bestaetigung pruefen.
Vorschlaege werden nicht automatisch in die bestaetigte Planmenge eingerechnet.
Wenn ein Textvorschlag uebernommen wird, speichert die App ihn als lokalen
Planbeleg mit `method: ocr`, Konfidenz und `review: proposed`. Damit bleibt die
Herkunft nachvollziehbar; lokale Bild-OCR und Vektorvorschlaege nutzen denselben
Pruefpfad. Scanqualitaet, Aufloesung und Planbeschriftung beeinflussen das
OCR-Ergebnis, deshalb erfolgt keine automatische Mengenuebernahme.
Die LV-Zelle kennzeichnet gespeicherte Belege sichtbar nach Herkunft und
Pruefstatus, z. B. `Text-/OCR-Vorschlag` plus `Vorschlag, nicht geprueft` oder
eine manuelle Messung plus `Geprueft`.
Wenn fuer dieselbe LV-Position mehrere Planbelege vorliegen, zeigt die Zelle den
bestaetigten aktuellen Beleg zuerst und listet weitere OCR-/Vektor- oder alte
Belege unter `Weitere Planbelege`. Dadurch bleibt ein frueher Textvorschlag
nach einer manuellen Bestaetigung nachvollziehbar, ohne die Hauptbewertung zu
ueberschreiben.

Ein einzelner aktiver Planbeleg kann nun nach einer Sicherheitsabfrage
verworfen werden. Die App setzt ihn auf `review: rejected`, behaelt Quelle,
Planstand und Messdaten als sichtbare Historie und schliesst ihn aus der
Planmengensumme aus. Andere manuelle, OCR- oder Teilbereichsbelege derselben
Position bleiben unveraendert.

Am 16.07.2026 wurde der Mehrfachbeleg-Abgleich gegen Doppelzaehlungen gehaertet.
Jeder Planbeleg kann jetzt als `Gesamtmenge der LV-Position` oder als
`Teilmenge aus diesem Planbereich` gekennzeichnet werden. Nur ausdruecklich
markierte Teilmengen werden addiert. Mehrere bestaetigte Gesamtmengen sowie
eine Mischung aus Gesamtmenge und Teilmengen werden als Pruefkonflikt angezeigt
und koennen nicht in die LV-Menge uebernommen werden. Bestehende Belege bleiben
rueckwaertskompatibel und gelten als Gesamtmenge. Auswahl und Mengenart bleiben
nach Reload und erneuter Bearbeitung erhalten.

Ebenfalls am 16.07.2026 wurde die Planumfang-Pruefung ergaenzt. Teilmengen
erhalten einen eindeutigen Bereichsnamen, z. B. `Haus A-D`, `Haus E-H` oder
`Achse 1-4`. Optional wird pro LV-Position eine erwartete, kommagetrennte
Bereichsliste gepflegt. Die LV-Zelle zeigt erwartete, bestaetigte und noch
offene Bereiche. Fehlende, doppelte, unbenannte oder unerwartete Teilbereiche
blockieren die Planmenge und deren Uebernahme ins LV. OCR-/Vektorvorschlaege
gelten weiterhin nicht als abgedeckt, solange sie nicht bestaetigt wurden.

Mehrere Teilmessungen koennen nun auch auf derselben PDF-Seite angelegt werden.
`Weitere Teilmessung` uebernimmt Datei, Planstand und vorhandene
Seitenkalibrierung, startet jedoch ohne Messpunkte des vorherigen Bereichs.
Jeder bestaetigte Bereich erhaelt eine stabile bereichsbezogene Beleg-ID. Wenn
ein bestehender Gesamtbeleg in eine Teilmenge umgewandelt wird, ersetzt die App
den alten Entwurf gezielt; beim bewussten Hinzufuegen bleiben alle bereits
bestaetigten Bereiche erhalten.

Die erste grafische Kalibrierung und Messung ist seit 14.07.2026 sichtbar
umgesetzt. Der Nutzer kann an einer LV-Position ein lokales Plan-PDF oeffnen,
die Seite wechseln, eine bekannte Referenzstrecke markieren und anschliessend
Laengen, Flaechen oder Stueckzahlen erfassen. Der Messwert wird zusammen mit
Dateiname, Planname, Plannummer, Revision und Seite in den bestehenden
Planvergleich uebernommen. PDF und Messdialog werden lazy geladen; der normale
App- und LV-Start bleibt davon getrennt.

Die Planansicht ist weiterhin ein manuell zu bestaetigendes Pruefwerkzeug.
Gespeicherte Electron-PDFs lassen sich aus derselben LV-Position erneut
oeffnen; Revision, Seite, Kalibrierung und Messpunkte werden wiederhergestellt
und unter derselben Dokument-ID weiterbearbeitet. Bei manueller Dateiauswahl
werden alte Punkte nur fuer dieselbe inhaltsbasierte PDF-ID uebernommen.
Zoom, Fit und ein separates Verschieben-Werkzeug sind in der Planansicht
umgesetzt. Der sichtbare Zoom reicht von 25 bis 300 Prozent; Messpunkte bleiben
in stabilen PDF-Seitenkoordinaten gespeichert, sodass Zoom, Fit und Pan keine
Messwerte veraendern. Automatische Planerkennung und eine produktionsreife
Freigabe grosser Planstaende bleiben offen.

Kalibrierungen derselben Planseite werden jetzt zusaetzlich als eigener
lokaler Seitenbeleg gespeichert. Sobald eine weitere LV-Position dieselbe
Plan-PDF, Seite und Revision nutzt, uebernimmt der Messdialog die vorhandene
Referenzstrecke automatisch. Die neue Position behaelt eigene Messpunkte und
einen eigenen Planpruefbeleg; alte Positionsmessungen werden dadurch nicht
ueberschrieben.

Neue Planrevisionen derselben LV-Position und Planidentitaet markieren aeltere
Belege automatisch als `superseded`. Diese alten Belege bleiben im lokalen
Workspace als Historie erhalten, werden aber nicht mehr in die aktuelle
Planmenge eingerechnet. Die LV-Zelle zeigt einen Hinweis, wenn solche alten
Planstaende vorhanden sind.

Fuer grosse Planseiten speichert die Messgeometrie nun zusaetzlich einen
Arbeitsbereich aus den gesetzten Messpunkten. Beim Wiederoeffnen wird dieser
Bereich als Rechteck in der Planansicht markiert. Er dient der Orientierung und
veraendert keine Laengen-, Flaechen- oder Stueckberechnung.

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

Am 29.07.2026 wurde derselbe sichtbare Bankimport um CAMT.053 erweitert und
die bisherige CSV-Sonderlogik nach `src/domain/bankTransactions.ts`
verschoben. Der lokale XML-Parser liest Buchungsdatum, Kredit/Debit,
EUR-Betrag, Gegenpartei, Verwendungszweck und End-to-End-Referenz. DTD und
Entities werden vor dem Parsen abgewiesen; ungueltige CAMT-Dokumente,
Fremdwaehrungen und Dateien ueber 5 MB werden nicht als EUR-Umsaetze
gespeichert. CSV und CAMT werden gemeinsam dedupliziert und ueber
kontrollierte Matchingregeln abgeglichen.

Der automatische Abgleich ist anschliessend in
`src/domain/bankMatching.ts` isoliert und gehaertet worden. Nur positive
Zahlungseingaenge duerfen Ausgangsrechnungen automatisch treffen. Eine exakte
Rechnungsreferenz und der Bruttobetrag bilden die primaere Regel; ohne Referenz
ist nur ein eindeutiger offener Kandidat mit identischem Kundennamen, Betrag und
plausiblem Buchungsdatum zulaessig. Ausgaenge, Gutschriften, bereits bezahlte
Rechnungen, Teilreferenzen und mehrdeutige Treffer bleiben zur manuellen
Pruefung offen. Die verwendete Matchingregel wird am Umsatz gespeichert.
Automatische und manuelle Zuordnungen sowie das Entfernen einer Zuordnung
erzeugen nach erfolgreicher Umsatzspeicherung einen verketteten
Rechnungs-Audit-Eintrag. Das Journal speichert dafuer nur Umsatzfingerabdruck,
Zuordnungsart und Matchingregel, nicht Gegenpartei oder Verwendungszweck.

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

Nachkontrolle vom 29.07.2026: Der Uebergang vom Rechnungsentwurf zur
finalisierten Rechnung wurde als harter Integritaets-Guard umgesetzt.
Fehlende Pflichtangaben und ungueltige Rechnungswerte blockieren
`Finalisiert`; `Bezahlt` ist erst nach erfolgreicher Finalisierung zulaessig.
Workspace-Aenderungen werden vor der React-Zustandsaenderung persistiert.
Steuerrelevante Rechnungsaktionen schreiben das Audit-Journal und den
Workspace ueber einen gemeinsamen lokalen Commit-Helfer. Schlaegt das Journal
fehl, wird der Workspace nicht geschrieben; schlaegt der Workspace fehl, wird
das Journal auf den vorherigen Stand zurueckgesetzt. Ein gezielter
Playwright-Fall prueft Pflichtfeldabweisung, Zahlung vor Finalisierung sowie
beide Schreibfehlerrichtungen mit simuliertem `QuotaExceededError`.

Die Nachkontrolle vom 29.07.2026 wurde auf den lokalen Bankabgleich erweitert.
Automatischer Import, manuelle Zuordnung und Entfernen einer Zuordnung
verwenden nicht mehr den alten nachgelagerten Audit-Einzelschreibpfad.
Bankumsatz und zugehoerige Audit-Ereignisse werden gemeinsam vorbereitet.
Ein Audit-Key-Fehler weist die Zuordnung ab; ein Bank-Key-Fehler setzt das
vorbereitete Journal zurueck. Der bestehende vollstaendige Angebots-,
Rechnungs- und Bankflow prueft beide Fehler mit unveraenderter Auswahl,
persistiertem Umsatz und identischer Audit-Kette.

Ein weiterer Integritaetsguard vom 29.07.2026 verhindert den stillen Neustart
eines beschaedigten Audit-Journals. Der produktive Pfad prueft jetzt JSON-
Struktur, jeden normalisierten Eintrag und die vollstaendige lokale Hash-Kette.
Bei einem Fehler werden Rechnungs- und Bankabgleichsaenderungen sowie der
lokale Backup-Export blockiert; der rohdatensparsame Supportbericht bleibt
verfuegbar. Backup-Restore validiert das komplette Journal vor Bestaetigung
und vor dem ersten Schreibvorgang. Playwright prueft eine hash-manipulierte
Laufzeitkette und ein manipuliertes Backup. Der alte still-fehlertolerante
`readAuditJournal()`-Zugang wurde entfernt.

Der Fail-closed-Integritaetsguard vom 29.07.2026 umfasst jetzt auch
`bauplan_beta_bank_transactions`. Der alte Leser, der Parse- und
Strukturfehler still als leere Liste behandelte, wurde entfernt. Eine
gemeinsame Domain-Pruefung erkennt ungueltige Struktur, Fremdwaehrung,
ungueltige oder doppelte Umsaetze und das lokale 500-Umsatz-Limit.
Beschaedigte lokale Bankdaten blockieren Import, Zahlungsbestaetigung und
Backup-Export. Restore prueft die vollstaendige Liste vor Bestaetigung.
Gezielte Unit- und Playwright-Tests sichern Neu-Berechnung der Fingerprints,
Overwrite-Schutz und Restore-Abweisung.

Die Rechnungs-PDF-Ausgabe wurde am 29.07.2026 an denselben finalisierten
Datensatz gekoppelt. In Entwuerfen wird die PDF-Aktion nicht angeboten; die
Druckansicht bleibt als Pruefweg verfuegbar. Auch ein durch Restore
unvollstaendiger oder mit ungueltigen Konditionen belasteter finalisierter
Datensatz kann keine Rechnungs-PDF erzeugen. Ein Laufzeit-Guard sichert
zusaetzlich Aufrufe ausserhalb der sichtbaren Aktion ab.

Der erste E-Rechnungs-Vorbereitungsblock vom 29.07.2026 fuehrt eine zentrale
EN16931-Readiness-Pruefung ein. Sie bewertet Finalisierung, Kerndaten,
strukturierte Parteienanschriften, codierte Positionseinheiten,
Steuerkategorien, Zahlungsart, Profilwahl und Validator-Anbindung. Dieselbe
Bewertung erscheint in der Rechnungsansicht sowie im Einzel- und
Rechnungs-/Audit-Pruefexport. Wegen der 2026 geaenderten Norm und des noch
abzustimmenden Migrationspfads wird kein XML erzeugt und keine
E-Rechnungskonformitaet behauptet.

Der Zahlungsartenblock vom 29.07.2026 speichert im lokalen Rechnungsprofil
BT-81 als `58` fuer SEPA-Ueberweisung oder `30` fuer Ueberweisung. Alte
Profile migrieren beim Lesen auf `58`. Rechnungs-PDF, Druckansicht,
Einzelexport und Supportmetadaten weisen den Code nachvollziehbar aus. Die
Readiness-Pruefung verlangt fuer `58` eine checksum-gueltige IBAN und fuer
`30` mindestens eine Kontokennung.

Der Parteienadressblock vom 29.07.2026 fuehrt fuer Rechnungsstammdaten,
Kunden und Rechnungs-Snapshots ein gemeinsames `PostalAddress`-Modell ein.
Die Eingaben bestehen aus Strasse, PLZ, Ort und ISO-Laendercode; der
Druckfreitext wird daraus abgeleitet. Rechnungen aus Angeboten uebernehmen
Verkaeufer- und Kaeuferanschrift zum Erstellzeitpunkt und die Pruefexporte
geben beide strukturiert aus. Bestehender Adressfreitext bleibt kompatibel,
wird jedoch nicht fehleranfaellig erraten und gilt bis zur manuellen
Strukturierung als unvollstaendig.

Der Profil- und Positionscodeblock vom 14.08.2026 macht das vorbereitete
E-Rechnungs-Zielprofil im lokalen Rechnungsprofil auswaehlbar und haelt es
ueber Reload sowie Backup/Restore stabil. Gebraeuchliche, eindeutig
zuordenbare Mengeneinheiten werden zentral in UNECE-Codes ueberfuehrt; bei
unbekannten Einheiten und Steuersatz `0` wird bewusst kein Code geraten. Die
Readiness-Pruefung bleibt trotz vollstaendiger Daten rot, solange kein
gepruefter externer EN16931-/Profil-Validator angebunden ist. Es wird
weiterhin weder XML erzeugt noch E-Rechnungskonformitaet behauptet.

Die Konditions- und Rechnungs-Readiness-Anzeige wird seit dem 14.08.2026 erst
bei Bedarf als gemeinsamer UI-Chunk geladen. Angebot und Rechnung verwenden
weiterhin dieselbe Komponenten- und Domainlogik; lediglich deren sichtbare
Darstellung liegt nicht mehr im Startbundle. Das senkt den groessten
JavaScript-Chunk von 511.958 auf 508.973 Byte und schafft wieder belastbare
Reserve fuer die naechsten kontrollierten E-Rechnungsfelder.

Der XRechnung-Kennungsblock vom 14.08.2026 speichert elektronische
Verkaeufer- und Empfaengeradressen jeweils zusammen mit ihrer Scheme-ID sowie
die Kaeuferreferenz beziehungsweise Leitweg-ID. Neue Rechnungen uebernehmen
die Verkaeuferkennung als Snapshot aus dem lokalen Rechnungsprofil;
Empfaengerkennung und Referenz werden rechnungsspezifisch gepflegt. Reload,
Einzelexport, Pruefexport und Backup/Restore verwenden dieselben Werte. Auch
bei vollstaendigen XRechnungsdaten bleibt die Readiness bis zur Anbindung eines
geprueften Profil-Validators bewusst nicht freigegeben.
Das erweiterte Rechnungspflichtformular wird ebenfalls erst beim Bearbeiten
einer Rechnung geladen. Zusammen mit dem Konditionschunk liegt der groesste
Produktionschunk nach diesem Block bei 507.567 statt zuvor 511.958 Byte.

Der Validator-Policy-Block vom 14.08.2026 ersetzt die unsichere boolesche
Validatorfreigabe durch einen vollstaendigen Versionsnachweis. Freigegebenes
Ziel sind XRechnung 3.0.2, KoSIT Validator 1.6.3, Konfiguration 2026-08-31 und
CEN-Regeln 1.3.16. Fehlt der Validator oder weicht nur eine Komponente ab,
bleibt die strukturierte Ausgabe gesperrt. Einstellungen und Pruefexport nennen
dasselbe Ziel; ein noch unveroeffentlichter Snapshot kann keine Freigabe
ausloesen.
Nach dem Policy-Block liegt der groesste Produktionschunk bei rund 508.140
Byte und damit weiterhin unter dem Beta-Limit von 512.000 Byte.

Der Validator-Lieferkettenblock vom 14.08.2026 fuehrt ein einziges Manifest
fuer App, Tests und Release-Preflight ein. Darin stehen die offiziellen
KoSIT-/XRechnung-Paketnamen, Downloadquellen, Groessen und SHA-256-Werte.
`quality:beta` akzeptiert den bewusst nicht installierten Zustand, blockiert
aber einen unvollstaendigen oder nicht hashgleichen Paketbestand. Der
eingebaute Preflight-Selbsttest prueft diese drei Zustaende ohne temporaere
Release-Dateien zu erzeugen. Eine Java-Runtime ist noch nicht gebuendelt;
deshalb bleibt die E-Rechnungsausgabe unabhaengig vom Manifest gesperrt.
Der Windows-Release-Verifier kontrolliert zusaetzlich direkt im erzeugten
`app.asar`, dass dieses Manifest wirklich im Desktop-Paket enthalten ist.

Der Runtime-Pin vom 14.08.2026 erweitert dasselbe Manifest um Eclipse Temurin
JRE 21.0.12+8 fuer Windows x64 samt offizieller Groesse, SHA-256-Wert und
Lizenzverweis. Readiness verlangt kuenftig auch diese exakte Runtime-Version.
Der Preflight erwartet damit entweder keinen lokalen Bestand oder alle drei
Artefakte: Runtime, KoSIT Validator und XRechnung-Konfiguration.
Der zugehoerige Provisionierungsbefehl arbeitet atomar und hashgeprueft in
einem ignorierten `.cache` ausserhalb des paketierten `electron`-Baums. Das
verpflichtende Gate prueft nur den Downloadplan ohne Netzwerkzugriff; dadurch
laden normale Builds keine Drittsoftware im Hintergrund.
Die lokal vorbereitete Runtime entpackt alle drei Archive mit ZIP-Pfadschutz,
startet Temurin und den KoSIT-Standalone-JAR und schreibt ihren Policy-Marker
erst nach erfolgreicher Pruefung. Der normale Beta-Pfad darf weiterhin ohne
Runtime laufen; ein kuenftiger Compliance-Release kann den Bestand mit dem
strikten Runtime-Preflight verpflichtend machen.
Windows-Desktop-Builds verlangen diesen strikten Stand inzwischen und liefern
die Laufzeit ausserhalb von `app.asar` mit. Der Unpacked-Verifier gleicht die
Policy ab und startet Temurin sowie KoSIT direkt aus dem Release-Verzeichnis.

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

- Das Security-Gate `npm run audit:security` blockiert alle nicht aufgeloesten
  Moderate-, High- und Critical-Findings. Es akzeptiert nur nachgewiesene
  Sicherheits-Backports und die unten dokumentierte, bis 31.10.2026 befristete
  React-Router-RSC-Ausnahme.
- `npm run audit:prod` verwendet denselben strengen Guard mit `--omit=dev` fuer
  den Produktionsgraph. Das Script laeuft lokal, im CI-Beta-Gate und im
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
- Am 23.07.2026 wurden die inzwischen neu betroffenen Pins aktualisiert:
  `dompurify@3.4.12`, `hono@4.12.31` und `shell-quote@1.10.0`. Der ungenutzte
  `shadcn`-Generator wurde mit seiner MCP-/Hono-Abhaengigkeitskette entfernt;
  `npm audit fix` aktualisierte unter anderem `tar`, `axios`, `js-yaml`,
  `brace-expansion` und `fast-uri` auf gepatchte Versionen. `npm audit` meldet
  danach 0 Vulnerabilities. Die fruehere temporaere Jest-Ausnahme wurde aus
  `scripts/check-security-audit.cjs` entfernt; Moderate-, High- und
  Critical-Findings blockieren wieder ausnahmslos.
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
  Groesse `203876625` Bytes,
  SHA256 `D61A2D73FE51B7C5C7E2F6027B2AFC31508946D3A0454D42E955BF8FCCC44755`
  und `beta.yml` Release-Date `2026-08-27T15:00:56.608Z` in die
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
getrackt. Am 09.07.2026 wurden die 724 historisch getrackten `coverage/`-
Artefakte in einem eigenen Cleanup-Block aus Git entfernt. `npm run
artifact:hygiene` blockiert damit wieder alle getrackten Build-/Release-/
Playwright-/Test- und Coverage-Ausgaben.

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
- Angebots- und Rechnungspositionen lokal erfassen, in Listen anzeigen, fuer
  Netto-, Rabatt-, Steuer- und Bruttoberechnung verwenden sowie in Export, PDF
  und Druckansicht ausgeben
- Einzelne Angebots-/Rechnungsexporte und der Rechnungs-/Audit-Export enthalten
  strukturierte Positionsdaten mit Beschreibung, Menge, Einheit, Einzelpreis,
  Zeilensumme, Netto-Summe und Quelle (`line-items` oder `legacy-amount`).
- Lokaler Bankabgleich per CSV importiert Bankumsaetze, dedupliziert gleiche
  Umsaetze, ordnet Rechnungen automatisch ueber Rechnungsnummer und
  Bruttobetrag zu und erlaubt eine manuelle Zuordnung, wenn der Bruttobetrag
  zur Rechnung passt. Die Zuordnungsquelle wird als `auto` oder `manual`
  gespeichert und im Rechnungs-/Audit-Export ausgegeben. Automatischer
  Bankabruf bleibt ausgeblendet.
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
- Angebote: Pipeline, lokales Angebotsvolumen, Positionen, Kunde/Projekt-
  Kontext, JSON-Export, lokale PDF-Ausgabe und Druckansicht inklusive
  Kontextdaten.
- Rechnungen: Rechnungsstatus, offene Summe, Positionen, Kunde/Projekt-
  Kontext, JSON-Export, lokale PDF-Ausgabe und Druckansicht inklusive
  Kontextdaten.
- Kalender: Terminstatus, naechster Termin und Kunde/Projekt-Kontext.
- Dokumente: Statusuebersicht, Import, Verlinkung, Oeffnen, Kunde/Projekt-
  Zuordnung und Missing-File-Hinweis fuer lokale Dateien.
- Einstellungen: lokale Datenverwaltung, Backup/Restore, Supportbericht,
  Drucklayout mit optionalem Logo, Logogroesse, Logo-Position,
  Briefkopf/Brieffuss, Papierformat, Ausrichtung, Raendern, lokalem
  CSV-/CAMT.053-Bankabgleich mit manueller Rechnungszuordnung und Update-Panel.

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

Nachkontrolle vom 11.07.2026: Die Druckansicht fuer Angebote und Rechnungen
zeigt lokale Positionszeilen als Tabelle mit Beschreibung, Menge, Einheit,
Einzelpreis und Summe. Der Playwright-Smoke prueft diese Tabelle in
Angebots- und Rechnungs-Druckfenstern. Danach liefen `npm run quality:beta`,
`npm run build:desktop:win:unpacked`,
`npm run verify:desktop-release:win:unpacked` und
`npm run smoke:desktop:win:unpacked` gruen; `release\win-unpacked\Bauplan
Buddy.exe` startete im Desktop-Smoke erfolgreich.

Nachkontrolle vom 11.07.2026: Dashboard, Angebotsliste und Rechnungslisten
verwenden fuer sichtbare Summen dieselben Berechnungshelfer wie Export, PDF und
Druckansicht. Angebote zeigen den Betrag nach Rabatt bzw. Positionssumme;
Rechnungen zeigen den Bruttobetrag, waehrend Netto, Steuer, Skonto und
Positionsdaten weiter in Details, Exporten, PDF und Druckansicht ausgewiesen
werden. Die Druckansicht und die Rechnungsmaske vermeiden sichtbare
Test-/Folgt-Sprache und verweisen neutral auf Pflichtangaben, Drucklayout und
rechtliche Freigabehinweise. `npm run quality:beta` und
`npm run quality:desktop-beta:installer` liefen danach vollstaendig gruen.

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

## Historisches Installer-Artefakt vom 27.08.2026

Die folgenden Werte und Abnahmen gehoeren zum damaligen Paket. Fuer das
heute vorhandene Artefakt gilt nur der Beobachtungsblock am Dokumentanfang;
die damalige QA ist nicht auf die andere Datei uebertragbar.

- Installer: `release/Bauplan Buddy Setup 0.0.2-beta.17.exe`
- Blockmap: `release/Bauplan Buddy Setup 0.0.2-beta.17.exe.blockmap`
- Updater-Metadaten: `release/beta.yml`
- Groesse: `203876625` Bytes
- SHA256: `D61A2D73FE51B7C5C7E2F6027B2AFC31508946D3A0454D42E955BF8FCCC44755`
- `beta.yml` Release-Date: `2026-08-27T15:00:56.608Z`

Automatisiert geprueft sind Default-Installationspfad, Installer-Installation,
Start, lokal authentifizierter Browser-Kontext fuer Projekt-/Backup-Flows,
echter App-Neustart, Backup-Export und Backup-Import. Zusaetzlich legt der
Smoke in einem isolierten nativen Electron-Profil ein Projekt an, beendet die
App vollstaendig und prueft nach erneutem Start denselben festen Origin,
erhaltenen Login, Projektpersistenz und das native Update-Panel. Die letzte
ausstehende
Freigabe ist die manuelle Windows-Installer-QA ueber den interaktiven
NSIS-One-Click-Start aus Explorer, insbesondere fuer sichtbare
SmartScreen-/Trust-Hinweise der unsigned Beta und die native
Druckdialog-Pruefung. Das Abnahmeprotokoll liegt in
`docs/DESKTOP_BETA_MANUAL_QA.md` und ist auf deutsche Beta-Abnahmesprache
umgestellt.

Der Desktop-Release-Workflow veroeffentlicht nicht mehr versehentlich von
einem manuellen Branch-Lauf: `publish` ist standardmaessig aus, jeder
Publish-Lauf verlangt einen vorhandenen Tag `v<package-version>`, checkt genau
diesen Tag aus und laesst Electron Builder nur signierte Artefakte erzeugen.
Der anschliessende GitHub-Release-Schritt ist die einzige aktuelle
Veroeffentlichungsstufe. Die atomare Spiegelung auf den generischen
Update-Endpunkt `updates.bauplanbuddy.com` bleibt eine separate offene
Produktionsaufgabe; das Update-Panel bleibt bis dahin deaktiviert.

Die Publish-Verifikation prueft Windows jetzt zweistufig: Der NSIS-Installer
und die gepackte Haupt-EXE muessen beide `Authenticode: Valid` mit dem
konfigurierten SHA-256-Zertifikatfingerabdruck melden. Fuer macOS stehen die
Apple-Secrets auch im eigentlichen Build bereit; `forceCodeSigning=true`,
`codesign`, Gatekeeper, Notarisierungs-Staple und `APPLE_TEAM_ID` bilden dort
eine geschlossene Freigabegrenze. Diese signierten Plattformpfade koennen
lokal ohne die spaeteren Zertifikate nicht positiv ausgefuehrt werden, ihre
Negativ- und Verdrahtungsgrenzen werden jedoch vom Beta-Gate geprueft.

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
automatisierte Installation nur noch das temporaere Smoke-Verzeichnis.
Release-Doku-Abgleich, Artefakt-Hygiene und der dokumentierte Beta-Changeset
blieben damals gruen; die historische Artefaktreferenz steht im Abschnitt
`Historisches Installer-Artefakt vom 27.08.2026`. Damals blieb die interaktive
Windows-QA aus Explorer offen. Heutige offene Abnahmen stehen im Masterplan.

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

Nachkontrolle vom 16.07.2026: Sichtbare Beta-Texte und vorbereitete
Quarantaene-Module wurden auf Mojibake und ungueltige UTF-8-Dateien geprueft.
Die letzten fehlerhaften Umlaute in Auth-, Billing-, Chat-, Datenbank-,
Dokumentations-, Ressourcen-, Team-, E-Mail-, Nachkalkulations- und
Beschaffungsdateien sind korrigiert. `src/beta-smoke.test.ts` durchsucht nun
bei jedem Beta-Gate alle Textdateien unter `src`, `docs` und `e2e` nach
typischen Encoding-Schaeden. Damit wird auch verhindert, dass eine spaeter aus
der Quarantaene uebernommene Seite wieder beschaedigte Zeichen in die
Produktoberflaeche bringt.

Nachkontrolle vom 24.07.2026: Der experimentelle Quote-Service wurde als
getrennter Backend-Sicherheitsblock gehaertet. Ein partielles PATCH ohne
Status kann Angebote nicht mehr auf `DRAFT` zuruecksetzen. Die
Angebotsnummernvergabe verwendet die hoechste vorhandene Jahresnummer und
wiederholt die Erstellung ausschliesslich bei einer von der eindeutigen
Datenbankregel erkannten Nummernkollision. Conversion-Jobs speichern ihre
Mandantenzuordnung und antworten fuer fremde Mandanten mit `404`. Der
Tenant-Header wird vor der Routenausfuehrung normalisiert und validiert.

Der Backend-pnpm-Workspace besitzt jetzt eine reproduzierbare Definition und
ein Lockfile; tote oder falsch aufgeloeste interne Paketverweise wurden
bereinigt. 8 gezielte Quote-Sicherheitstests, der vollstaendige
Quote-Service-Build und `pnpm audit --prod --audit-level high` laufen gruen.
Der Desktop-Pfad bleibt local-first und importiert diesen experimentellen
Backend-Service weiterhin nicht. `npm run quality:beta` lief danach mit 158
Unit-Tests und 33 Playwright-Kernflows vollstaendig gruen.

Die Nachkontrolle umfasst inzwischen 11 Quote-Sicherheitstests. Projektbezug
und Projektnummern im Conversion-Flow sind mandanten- bzw. kollisionssicherer,
gleichzeitige Conversion-Anfragen desselben Mandanten verwenden denselben
aktiven Job und alte abgeschlossene Jobdaten werden nach 24 Stunden entfernt.
PR-CI und der woechentliche Security-Workflow besitzen getrennte Backend-Gates,
ohne den local-first Desktop-Build vom experimentellen Backend abhaengig zu
machen.

Die harte Mehrprozess-Garantie fuer genau ein Projekt je Mandant und Angebot
ist jetzt als Prisma-Constraint plus getrennte Migration umgesetzt. Eine
vollstaendige Baseline ermoeglicht frische Datenbanken; bestehende Datenbanken
werden nach Backup und Dublettenpruefung einmalig auf die Baseline gesetzt.
Die Constraint-Migration bricht bei Dubletten ab und loescht keine
Geschaeftsdaten. Schema und Migrationserwartung wurden lokal validiert; der
Backend-CI-Job fuehrt den Fresh-Deploy auf echtem PostgreSQL 15 aus, da lokal
kein Docker-Daemon verfuegbar war.

Nachkontrolle vom 29.07.2026: Neue npm-Advisories wurden konservativ
abgearbeitet. Electron Builder `26.15.7`, PostCSS `8.5.25`, ESLint `9.39.5`,
`@eslint/js` `9.39.5` und `ts-jest` `29.4.12` sind installiert.
`brace-expansion` wird je Major-Zweig auf die Sicherheits-Backports
`1.1.17`, `2.1.3` und `5.0.8` festgelegt. Das Security-Gate liest fuer jeden
von `npm audit` gemeldeten Installationspfad die tatsaechliche Paketversion
und akzeptiert eine transitive Kette nur, wenn alle Advisory-Wurzeln
nachweislich gepatcht sind.

React Router bleibt auf `7.18.2`. Fuer
`GHSA-qwww-vcr4-c8h2` gilt bis einschliesslich 31.10.2026 eine eng begrenzte
Ausnahme: Das Advisory betrifft ausschliesslich instabile RSC-APIs; Bauplan
Buddy verwendet deklaratives `HashRouter`-Routing und weder RSC noch Server
Actions. Ein Upgrade auf den gepatchten 8er-Zweig ist derzeit nicht
kompatibel, weil dieser Node `>=22.22.0` sowie React/React DOM `>=19.2.7`
verlangt. Spaetestens zum Ablaufdatum wird die Ausnahme entfernt, verlaengert
oder durch ein kontrolliertes React-/Router-Upgrade ersetzt. Jedes andere
moderate, hohe oder kritische Finding blockiert weiterhin `quality:beta`.
`npm run audit:prod` verwendet seit dieser Nachkontrolle denselben Guard mit
`--omit=dev`. Dadurch gelten Backport-Pruefung, Ablaufdatum und harte
Blockierung unbekannter Findings fuer Gesamt- und Produktionsgraph identisch.

Nachkontrolle vom 31.07.2026: Der manuelle Bestätigungsflow für vorgeschlagene
Pipeline-Zuordnungen ist fail-closed abgeschlossen. Eine Bestätigung muss
zuerst erfolgreich im vorhandenen Workspace gespeichert werden; bei einem
Persistenzfehler werden keine Serverdaten verändert. Der Server prüft die
bestätigte ID erneut, schützt vorhandene Forecast-Daten und behandelt auch
Fingerprint-Treffer mit Serverdaten als nicht überschreibbar.

Die Workspace-Normalisierung ergänzt neue Felder aus Beispieldaten nur noch
bei exakt gleicher bekannter Beispiel-ID. Reale oder importierte Datensätze
werden nicht mehr anhand ihrer Listenposition mit Musterterminen, Stunden oder
Notizen vermischt. Der neue Pflicht-Smoke kopiert ein lokales Angebot, prüft
Bestätigung, persistierte Zuordnung, Sicherungsdownload, revisionsgeschützten
PATCH und den Zustand nach Reload. `quality:beta` wurde in kontrollierten
Einzelgates mit 195 Unit-Tests, 37 Playwright-Flows, Produktionsbuild und
Bundle-Budget vollständig grün abgenommen. Quote-Service-Quality, Backend-
Produktionsaudit und der isolierte PostgreSQL-18-Test sind ebenfalls grün.

Die Pipeline-Vorschau kann zusätzlich eine strikt anonymisierte Abnahmedatei
erzeugen. Sie übernimmt keine Freitexte oder Originalidentitäten und ersetzt
IDs, Personen, Beträge, Stunden sowie Termine durch synthetische Werte, während
fachlich relevante Gleichheitsbeziehungen erhalten bleiben. Der Backend-
Parser akzeptiert ausschließlich dieses enge Schema und weist unbekannte
Felder, echte ID-Formate und Originaljahre geschlossen zurück.

Der bestehende PostgreSQL-Wegwerfcluster kann eine solche Datei optional
außerhalb des Workspaces einlesen, synthetische Serverangebote anlegen,
Vorschlag und Bestätigung durchspielen, Pipelinewerte revisionsgeschützt
schreiben und ein anonymes Abgleichprotokoll ohne Überschreiben erzeugen. Ein
unvollständiger Lauf endet fehlerhaft. Parser-Gate, Quote-Service-Quality und
ein vollständiger synthetischer Dateiprobelauf sind grün. Der noch offene
fachliche Schritt bleibt ein lokaler Lauf mit einer aus echten Firmendaten
erzeugten anonymisierten Datei; Rohdaten werden dafür weder ins Repo noch in
CI übernommen.

Nachkontrolle des Abnahmelaufs vom 31.07.2026: Der Wegwerfcluster migriert und
verifiziert nun neben allen synthetischen Angebotswerten auch Planungsjahr,
Zielauslastung und die Wochenkapazitäten für Konstruktion, Werkstatt und
Montage. Der Abgleichbericht weist das Einstellungsergebnis separat aus; ein
fehlgeschlagener Einstellungs-PATCH lässt den gesamten Lauf fehlschlagen. Der
PostgreSQL-18-Dateiprobelauf, die Outbox-Zählung und alle Quote-Service-Gates
sind grün.

Die local-first Desktop-Pipeline besitzt jetzt den kontrollierten Übergang
vom gewonnenen Angebot zum Projekt. Die Aktion ist ausschließlich bei
`Auftrag erhalten` sichtbar und zeigt vor dem Speichern Projektnummer, Kunde,
Auftragswert, Ausführungszeitraum, Bereichsstunden und Positionsanzahl.
Projekt und Angebot werden atomar über `quoteId` und `projectId` verknüpft;
Angebotspositionen werden als eigener Projekt-Snapshot kopiert. Vorhandene
Verknüpfungen verhindern Doppelanlagen auch nach Reload. Ein gezielter
Domänentest und der vollständige Playwright-Flow sind grün. Der separate
Backend-Cutover bleibt weiterhin von der offenen anonymisierten
Firmendaten-Abnahme abhängig.

Die vollständige Beta-Abnahme nach diesem Block ist mit 207 Unit-Tests und
39 Playwright-Kernflows grün. Produktionsbuild und Bundle-Budget bleiben
innerhalb der festgelegten Grenze.

Ein paralleler Qualitätslauf hat während einer Desktop-Paketierung `dist`
neu erzeugt und dadurch einen gehashten Vite-Chunk unter Electron Builder
ausgetauscht. Alle öffentlichen Produktions- und Desktop-Buildskripte
verwenden deshalb jetzt eine gemeinsame Workspace-Sperre in `%TEMP%`. Ein
kontrollierter Test mit zwei parallelen Builds bestätigt, dass der zweite
Lauf wartet und beide ohne Dateikollision enden. Der danach wiederholte
unpacked Windows-Build, die Release-Verifikation und der Start-Smoke sind
grün.

Projektplanung Stufe 5 ist im sichtbaren local-first Pfad umgesetzt. Jedes
Projekt kann genau einen editierbaren Metallbauplan mit zwölf
Standardarbeitspaketen erhalten. Die Planung umfasst Soll-/Ist-Termine,
Arbeitstage, Bereich, Planstunden, Verantwortliche, Vorgänger, Status und
fachliche Meilensteine. Gantt und Wochenlast verwenden dieselben
persistierten Phasen; eine Verzögerung kaskadiert auf abhängige Folgephasen
und verändert deren Wochenlast. Vier Domänentests sowie Desktop- und
390-px-Playwright-Flows sind grün.

Die Gesamt-Abnahme nach der Projektplanung ist am 31.07.2026 mit 220
Unit-Tests und 41 Playwright-Kernflows gruen. Typecheck, Lint,
Security-Audit, Produktionsbuild und Bundle-Budget sind ebenfalls gruen. Der
groesste Hauptchunk liegt mit 508534 von erlaubten 512000 Byte innerhalb des
Budgets. Anschliessend wurden der unpacked Windows-Build, die
Release-Verifikation fuer `0.0.2-beta.17` und der Start-Smoke der
`Bauplan Buddy.exe` erfolgreich ausgefuehrt.

Projektplanung Stufe 6 besitzt jetzt reale lokale Mitarbeiterkapazitaeten.
Mitarbeiterstammdaten enthalten Bereich, Qualifikationen, Wochenstunden,
Aktivzeitraum und einen auf 80 bis 85 Prozent begrenzten planbaren Anteil.
Urlaub, Krankheit, manuell gepflegte Feiertage und Betriebsurlaub reduzieren
die Netto-Verfuegbarkeit; Zusatzkapazitaet wird getrennt addiert. Die
Bereichstabelle vergleicht Verfuegbarkeit und konkrete Projektwochenlast und
meldet auch Bedarf ohne vorhandenes Personal als Engpass.

Die Gesamt-Abnahme nach diesem Kapazitaetsblock ist am 31.07.2026 mit 225
Unit-Tests und 43 Playwright-Kernflows gruen. Auch Typecheck, Lint,
Scope-/Importkontrolle, Security-Audit, Produktionsbuild und Bundle-Budget
sind erfolgreich. Der Hauptchunk liegt nach der gezielten Auslagerung des
Workspace-Normalisierers bei 510606 von erlaubten 512000 Byte. Der danach
erzeugte unpacked Windows-Build wurde verifiziert und erfolgreich gestartet.

Projektplanung Stufe 7 ist im gleichen Projektmodul umgesetzt. Ein zentraler
lokaler Risikokatalog liefert wiederverwendbare Kategorien, Stufen und
Standardauswirkungen. Projektrisiken verlangen Grund, Gegenmassnahme und
Verantwortlichen; Wetter- und Fremdleistungsrisiken zusaetzlich eine konkrete
Phase. Phasen-, Liefer-, Projekt- und Kapazitaetspuffer sowie die getrennte
Managementreserve werden anhand von Soll-/Ist-Abweichungen und offenen
Risiken bewertet. Verbrauchte Budgets und ein nicht mehr gedeckter Endtermin
erzeugen nachvollziehbare Warnungen. Blockierte oder verspaetete Phasen
koennen ohne dokumentierte Massnahme nicht gespeichert werden.

Die Gesamt-Abnahme nach Stufe 7 ist am 31.07.2026 mit 230 Unit-Tests und 46
Playwright-Kernflows gruen. Typecheck, Lint, Scope-/Importkontrolle,
Security-Audit, Produktionsbuild und Bundle-Budget sind ebenfalls gruen. Die
gezielte Aufteilung von Workspace-Normalisierung und Pipeline-Domaene haelt
den Hauptchunk bei 507014 von erlaubten 512000 Byte. Der unpacked
Windows-Build `0.0.2-beta.17` wurde anschliessend verifiziert und erfolgreich
gestartet.

Projektplanung Stufe 8 verbindet Angebotswahrscheinlichkeit, Projektphasen,
Mitarbeiterkapazitaet und Projektrisiken im bestehenden Dashboard. Sicher,
erwartet, maximal und ein auswaehlbares Mehrfachgewinn-Szenario werden je
Bereich und Kalenderwoche verglichen. Die Monatsansicht stellt lokales
Auftragsvolumen und Stundenbedarf gegen die planbare Kapazitaet; Soll-/Ist-
Endtermine und gefaehrdete Projekte bleiben sichtbar. Wochenfreigaben fuer
Vertrieb, Kalkulation und Projektleitung speichern Verantwortlichen,
Entscheidung und Datenfingerprint. Planungsdaten-Aenderungen entwerten den
alten Stand. Die Projektanlage eines gewonnenen Angebots ist ohne drei
aktuelle Freigaben fuer seine Ausfuehrungswoche blockiert. Diese lokale
Rollenpruefung ersetzt noch kein serverseitiges Multi-User-RBAC.

Die Gesamt-Abnahme nach Stufe 8 ist am 03.08.2026 mit 242 Unit-Tests und 50
Playwright-Kernflows gruen. Die vier Zielbreiten 1366, 1920, 768 und 390
Pixel sind per Screenshot und Seitenscroll-Pruefung abgedeckt. Typecheck,
Lint, Scope-/Importkontrolle, Security-Audit und Produktionsbuild sind
erfolgreich. Nach Auslagerung des gemeinsam verwendeten Freigabekerns liegt
der groesste Hauptchunk bei 509395 von erlaubten 512000 Byte.

Die operative Plan/Ist-Nachkalkulation verwendet nun optionale interne
Personalvollkostensaetze aus dem bestehenden Mitarbeiterstamm. Neue
Plan-Zuweisungen und Ist-Buchungen speichern den damaligen Satz als Snapshot;
spaetere Satz-Aenderungen wirken nicht rueckwirkend. Bewertete Stunden und
Teilkosten bleiben sichtbar, eine Kostenabweichung wird aber nur bei
vollstaendiger Plan- und Ist-Abdeckung berechnet. Damit werden fehlende
Saetze nicht irrefuehrend als 0 Euro behandelt. Die Auswertung umfasst noch
keine Material-, Maschinen- oder Fremdleistungskosten und keine Erloes- oder
Gewinnrechnung. Interne Saetze liegen in dieser lokalen Beta noch
unverschluesselt im Windows-Benutzerprofil und in lokalen Sicherungen; der
Windows-Zugang und Sicherungsdateien muessen entsprechend geschuetzt werden.

Der kontrollierte Datenquellen-Rollout beginnt mit einem standardmäßig
abgeschalteten Server-Schattenmodus. Nur der exakte Wert
`VITE_QUOTE_PIPELINE_ROLLOUT_MODE=shadow` aktiviert rein lesende
Übersichts- und Einstellungsabfragen. Die Oberfläche vergleicht alle
zugeordneten Pipelinefelder und Bereichsstunden, meldet fehlende oder
serverexklusive Angebote und verändert weder lokale noch zentrale Daten. Bei
einem nicht erreichbaren Backend bleibt die lokale Pipeline aktiv; unbekannte
Rollout-Werte werden als lokaler Betrieb behandelt.

Der nächste, weiterhin standardmäßig abgeschaltete Rollout-Schritt ist jetzt
implementiert. Nur `VITE_QUOTE_PIPELINE_ROLLOUT_MODE=server` zusammen mit
einer exakten Benutzer-ID in `VITE_QUOTE_PIPELINE_SERVER_PILOT_IDS` macht die
gelesenen Serverwerte zur sichtbaren Pipeline-Datenquelle und aktiviert
revisionsgeschützte Schreibzugriffe. Folgeeingaben werden serialisiert; bei
fehlender Zuordnung, Offlinefehler oder HTTP 409 wird die Bearbeitung
geschlossen gesperrt und ein bewusstes Neuladen angeboten. Weder der lokale
Standardmodus noch der rein lesende Schattenmodus wurden dadurch umgestellt.
Benutzer ohne passende Pilot-ID bleiben sichtbar im lokalen Standardmodus;
für sie werden keine Pipeline-Serverendpunkte aufgerufen.

Freigegebene Pipeline-Piloten besitzen nun direkt am Rollout-Status eine
lokale technische Diagnose. Sie protokolliert ausschließlich aggregierte
Lade- und Schreibergebnisse, Laufzeiten, Konflikte und Zuordnungsblockaden in
einem versionierten Schema mit maximal 20 Ereignissen. Der sichere JSON-Export
weist seine Datenschutzgrenzen explizit aus; unbekannte Ereignistypen oder
ungültige Zeitstempel aus manipuliertem Local Storage werden verworfen.
Benutzer-, Angebots- und Kundendaten sowie bearbeitete Freitexte sind nicht
Bestandteil des Schemas. Es werden keine Diagnosedaten zentral übertragen.

Auf dieser Diagnose liegt nun eine automatische, vollständig transparente
Pilotbewertung. Sie unterscheidet `Datenbasis noch unzureichend`, `Go`,
`Beobachten` und `No-Go`, zeigt Stichprobengröße und auslösende Gründe und ist
auch Bestandteil des sicheren JSON-Berichts. Die fest dokumentierten Grenzen
betreffen Lade-/Schreibfehlerquote, Konfliktquote und maximale Ladezeit. Ein
`No-Go` empfiehlt sichtbar den Rollback, verändert die Datenquelle aber nicht
automatisch.

Die Pilotsteuerung besitzt jetzt zusätzlich ein getrenntes, lokal
gespeichertes Governance-Protokoll. Pilotstart und -ende sind revisioniert;
jede Freigabeentscheidung wird mit verantwortlicher Person, Zeitstempel,
zugehöriger Zeitraumrevision, damaliger automatischer Bewertung und Datenbasis
als neue Version angehängt. Die Oberfläche zeigt geplante, aktive und beendete
Zeiträume sowie die vollständige Entscheidungshistorie. Der eigene JSON-Export
deklariert den enthaltenen Namen ausdrücklich und bleibt frei von Angebots-,
Kunden- und Freitextdaten. Die Governance-Dokumentation löst weiterhin keine
verdeckte Rollout-Umschaltung aus.

Zeitraum und Entscheidungshistorie des Pipeline-Piloten werden im Servermodus
jetzt zentral pro Mandant persistiert. Getrennte Zeitraum- und
Entscheidungsendpunkte prüfen eine ganzzahlige Revision atomar, beantworten
veraltete oder parallele Writes mit HTTP 409 und erzeugen Outbox-Ereignisse.
Nur Administratoren und Manager dürfen schreiben. Zusammengesetzte
Fremdschlüssel sichern auch auf Datenbankebene, dass Entscheidungen nie einem
Protokoll eines anderen Mandanten zugeordnet werden. Bei Nichterreichbarkeit
bleibt der lokale Cache ausschließlich lesbar. Ein erkannter lokaler Altstand
vor einem noch leeren Serverprotokoll wird nicht überschrieben, sondern bis zu
einer expliziten zentralen Übernahme gesperrt.

Diese Übernahme ist jetzt als kontrollierter Zwei-Schritt-Ablauf umgesetzt.
Administratoren und Manager erhalten zunächst eine strikt validierte Vorschau,
die keine Daten schreibt. Erst eine gesonderte Bestätigung importiert den
Altstand atomar in einen weiterhin leeren Mandantenstand und erhält dabei
Protokoll-, Zeitraum- und Entscheidungsversionen sowie deren Zeitpunkte. Der
Server vermerkt Importzeit und Akteur, erzeugt ein Outbox-Ereignis und weist
Wiederholungen, parallele Importe und manipulierte Verträge geschlossen ab.
Der isolierte PostgreSQL-Test deckt Vorschau-ohne-Write, Rollen- und
Mandantengrenzen, Historientreue und HTTP-409-Konflikte ab.

Jede bestätigte Übernahme erzeugt nun zusätzlich einen eigenen zentralen
Importbeleg. Vorschau und Commit berechnen denselben SHA-256-Hash über ein
kanonisches, versioniertes JSON der validierten Quelle. Der Beleg hält
Quellrevisionen, Entscheidungsanzahl, Importzeit und den authentifizierten
Akteur fest und wird zusammen mit dem Pilotprotokoll mandantengefiltert gelesen.
Die Oberfläche zeigt den vollständigen Hash und bietet einen datensparsamen
JSON-Download, der die serverseitig protokollierte Benutzer-ID nicht offenlegt.
Datenbank-Checks sichern Hashformat, Algorithmus, Kanonisierungsstand und
zulässige Quellzähler zusätzlich ab.

Der Desktop vertraut nach einer Übernahme nicht allein auf deren HTTP-Antwort.
Vor dem Commit muss er den lokalen Altstand mit dem Vorschau-Hash als getrennte
ausstehende Sicherheitskopie speichern. Anschließend liest er das zentrale
Protokoll erneut und schließt die Quelle nur dann als verifiziertes lokales
Archiv ab, wenn dessen Importbeleg denselben Hash trägt. Dadurch lässt sich auch
eine verlorene Commit-Antwort nach Reload kontrolliert versöhnen. Bei
Speicherfehlern findet kein Commit statt; bei fehlendem oder abweichendem Beleg
bleibt die lokale Quelle erhalten, die Oberfläche zeigt eine
Integritätsabweichung und sperrt weitere Governance-Schreibvorgänge.

Die Pilot-Governance besitzt jetzt zusätzlich eine explizite zentrale
Rollout-Freigabe. Nur Administratoren dürfen sie mit gesonderter Bestätigung
aktivieren oder entziehen. Aktivierung ist ausschließlich während eines aktiven
Pilotzeitraums und auf Basis der aktuellen fachlichen Go-Entscheidung mit
technischer Go-Bewertung zulässig. Alle Aktionen erhöhen die Protokollrevision
und werden als mandantensichere append-only Ereignisse gespeichert. Eine neue
Entscheidung oder Zeitraumänderung entzieht eine aktive Freigabe automatisch in
derselben Transaktion. Die Oberfläche zeigt Status und Historie; der eigentliche
Deployment-Schalter bleibt weiterhin ein separater bewusster Vorgang.

Für weiteren Ausbau wurde außerdem die Bank-Domänenlogik als eigener
`workspace-finance`-Chunk abgetrennt. Der zuvor nur noch 2.146 Bytes unter dem
Budget liegende größte Einstiegschunk sinkt damit um rund 12,6 KB und besitzt
wieder belastbare Reserve.

Am 03.08.2026 wurde die personengenaue Arbeitspaketplanung im vorhandenen
Projektmodul ergänzt. Projektphasen besitzen streng normalisierte
Qualifikationsanforderungen und persönliche Planstundenzuweisungen. Der
Phasendialog bietet ausschließlich Mitarbeiter des passenden Bereichs an,
kennzeichnet fehlende Qualifikationen und verhindert Überplanung sowie
ungültige Zuweisungen auch im Store-Adapter. Unbekannte Altzuweisungen können
gezielt entfernt werden. Der Personal-Tab vergleicht Zuweisungen aus allen
Projekten je Mitarbeiter und ISO-Kalenderwoche mit der um Urlaub, Krankheit,
Feiertage, Betriebsurlaub und Zusatzzeit korrigierten planbaren Kapazität.
Breite Tabellen scrollen auf 768 und 390 Pixeln ausschließlich intern; der
komplette Zuweisungsdialog samt Primäraktion wurde bei 390 Pixeln visuell und
per Bounding-Box geprüft.

Am 03.08.2026 wurde derselbe Projektbereich um lokale Ist-Stunden erweitert.
Es existiert kein zweiter Legacy-Zeitstore: Projekt-, Phasen- und
Mitarbeiterbezug liegen im gemeinsamen Workspace und werden beim Laden sowie
vor dem Schreiben normalisiert. Ein Tageslimit von insgesamt 24 Stunden pro
Mitarbeiter wird im Dialog sichtbar und zusätzlich im Store-Adapter
durchgesetzt. Historische Einträge blockieren das versehentliche Löschen des
zugehörigen Projekts oder Mitarbeiters. `Ist/Kosten` deckt Anlegen, Bearbeiten,
Löschen und Reload ab; `Plan/Ist` zeigt Planstunden, Ist-Stunden,
Stundendifferenz und Planverbrauch pro Arbeitspaket. Backup-Schema 9 nimmt die
Einträge automatisch mit. Die Daten sind nur für Projektsteuerung und
Nachkalkulationsplanung freigegeben, nicht für Lohnabrechnung, gesetzliche
Arbeitszeitnachweise oder eine Kostenbewertung ohne freigegebene
Stundensätze.

Am 10.08.2026 wurde die Nachkalkulation im selben Projektbereich um Material-,
Maschinen-/Geräte- und Fremdleistungskosten erweitert. Jede Projektphase kann
für diese drei Kostenarten ein optionales Nettobudget tragen; ein leerer Wert
gilt als noch nicht geplant, 0 Euro als bewusst ohne Budget. Ist-Kosten werden
mit Leistungsdatum, Phase, Beschreibung, Lieferant und Referenz im gemeinsamen
Workspace gespeichert. Projekt- und Phasenbezug werden beim Laden und vor
jedem Schreiben geprüft. Historische Direktkosten verhindern ein
versehentliches Löschen des Projekts.

Der Tab `Ist/Kosten` deckt Anlegen, Bearbeiten, bestätigtes Löschen und
Reload-Persistenz ab. `Plan/Ist` zeigt die Direktkosten pro Kostenart sowie
Gesamtkosten aus Personal und Direktkosten. Abweichungen werden ausschließlich
bei vollständigen Satz- und Budgetdaten ausgegeben, fehlende Daten niemals als
0 Euro interpretiert. Die 390-Pixel-Dialoggeometrie und der komplette E2E-Flow
sind automatisiert geprüft. Diese lokale Projektnachkalkulation ersetzt weder
Buchhaltung noch ein GoBD-konformes Belegarchiv.

Im selben Abschlusslauf wurden neu veröffentlichte Abhängigkeitsbefunde
bereinigt. Electron läuft auf der gepatchten 41er-Linie, PDF.js auf 6.2.108;
DOMPurify, Undici, JS-YAML, Nano ID, Fast URI und Brace Expansion werden über
geprüfte Fixversionen aufgelöst. `npm audit` meldet 0 Befunde. Der globale
Minimatch-Override wurde nach einem reproduzierbaren Windows-Paketierungsfehler
entfernt; sichere TypeScript-ESLint- und Electron-Builder-Versionen lösen die
Ketten ohne veränderte Dateifilter auf.

`npm run quality:desktop-beta:installer` ist mit 267 Unit-Tests, 54 E2E-Tests,
Produktionsbuild, Electron-41-Unpacked-Start und isoliertem Installer-Smoke
vollständig grün. Der aktuelle unsignierte Installer ist 152.207.948 Bytes groß und hat
den SHA-256-Hash
`18968BB14ED46B3E1DA9F472C171D71CAA297498DA9384741818CFF4E74EB154`.

Die Projektansicht besitzt nun zusätzlich eine konservative
Deckungsrechnung. Der lokale Netto-Auftragswert wird mit denselben bewerteten
Personal- und Direktkostendaten verknüpft; es entsteht kein zweiter
Nachkalkulationsstore. Unvollständige Planwerte zeigen nur den erfassten
Teilstand und sperren Plan-Deckungsbeitrag, Planmarge und Kostenverbrauch.
Laufende Projekte zeigen `Ist-Kosten bisher`, aber keinen vermeintlich
endgültigen Gewinn. Ist-Deckungsbeitrag und Istmarge werden erst nach
Projektabschluss, Abschluss aller Phasen und vollständiger Ist-Bewertung
berechnet. Fachliche Unit-Tests und ein E2E-Kontrollfall prüfen Auftragswert,
Plan-/Ist-Kosten, Kostenverbrauch, Deckungsbeitrag und Marge einschließlich
der Ansichten bei 768 und 390 Pixeln.

Der gleiche `Plan/Ist`-Bereich zeigt nun den lokalen Abrechnungsstand aus den
bereits vorhandenen projektbezogenen Rechnungen. Nur finalisierte Rechnungen
zählen; Entwürfe bleiben außen vor, Gutschriften mindern den fakturierten
Nettowert und stornierte Zahlungsbestätigungen gelten wieder als offen. Die
Ansicht weist fakturiert, bezahlt, offen, noch nicht fakturiert sowie mögliche
Überfakturierung oder Überzahlung getrennt aus. Ein eigener Unit-Testblock und
der Projekt-E2E prüfen Rechnung, Gutschrift, Zahlung, Reload-Persistenz und die
Ansichten bei 768 und 390 Pixeln. Teilzahlungen und ausgezahlte Gutschriften
sind weiterhin keine getrennten Zahlungsereignisse; die Oberfläche benennt
diese Grenze und behauptet keine Buchhaltungsfunktion.

# Firmenarchiv-Lernprüfung

Die Angebotsseite kann Firmenarchive als ZIP lokal und ohne Entpacken der
Dateiinhalte prüfen. Der Import klassifiziert LV, Kalkulationen,
Auftraggeberpläne sowie Aufträge/Nachträge und erzeugt nur explizit bestätigte
Lernprüfungen. Preise werden weder erkannt noch automatisch angewendet, bevor
Positionszuordnung und kaufmännische Freigabe erfolgt sind.

Der reale BI2290-Projektordner wurde lokal als vollständiger Lernkandidat
erkannt: 138 Datei-Einträge, 69,4 MB entpackte Größe, 3 LV-Quellen,
13 Kalkulationen, 7 Auftraggeberpläne und 3 Auftrags-/Nachtragsquellen. Die
Originaldateien und extrahierten vertraulichen Inhalte bleiben außerhalb von
Git. Die allgemeine Quellen- und Freigabelogik ist in
`docs/COMPANY_ARCHIVE_LEARNING.md` festgehalten.

Die zunächst gespeicherte V1-Vormerkung wurde zu einer versionierten lokalen
V2-Lernprüfung erweitert. Eine stabile ID verhindert Dubletten. Die sichtbare
Arbeitsliste bleibt nach Reload erhalten und trennt Quellenprüfung,
Positionszuordnung sowie kaufmännische Freigabe. Prüfdatei-Export und bestätigtes
Löschen befinden sich nur an dieser gespeicherten Lernprüfung; Quelldateien und
andere lokale Geschäftsdaten werden dabei nicht verändert.

Die Lernprüfung besitzt jetzt zusätzlich eine begrenzte lokale Inhaltsanalyse.
Nach erneuter Auswahl des ursprünglichen ZIP werden ausschließlich die
vorgemerkten LV-, Kalkulations- und Auftragsquellen entpackt. GAEB,
tabellarische LV-Dateien und textlesbare PDFs verwenden die bestehenden
Importparser; Excel-Kalkulationen werden nur auf Strukturmerkmale geprüft.
Volltexte, Quelldateien und Preise werden nicht gespeichert. Jeder erkannte
LV-Posten bleibt bis zur einzelnen Bestätigung oder Verwerfung offen. Offene
Positionen und fehlgeschlagene Quellen sperren den Abschluss der
Quellenprüfung; Positionszuordnung und kaufmännische Freigabe bleiben danach
separate Gates. Unit-Tests prüfen Extraktionsgrenzen, GAEB-/Excel-Auswertung
und Persistenz. Der Browser-Smoke prüft den realen Dateidialog, Einzelentscheid,
Reload und die 390-Pixel-Ansicht.

Auf dieser Quellenanalyse baut nun eine getrennte Positionszuordnung auf.
Jede lesbare Excel-Kalkulation wird als stabiler Kandidat aus Quellenpfad,
Dateiname, Arbeitsblättern und Strukturmerkmalen geführt; Preise und Zellwerte
werden dabei nicht gespeichert. Bestätigte LV-Positionen müssen einzeln einer
Kalkulationsquelle zugeordnet werden. Mehrfach verwendete Quellen werden
sichtbar gewarnt. Erst eine vollständige Zuordnung schließt das zweite Gate und
öffnet die kaufmännische Prüfung, ohne Angebot oder Preis zu verändern.
Normalizer und Domänentests verhindern, dass manipulierte lokale Gate-Flags,
veraltete IDs oder Zuordnungen zu verworfenen LV-Positionen einen Prüfschritt
überspringen. Der E2E-Flow deckt Zuordnung, Abschluss, Reload und 390 Pixel ab.

Die kaufmännische Prüfung wertet nun ausschließlich eindeutig beschriftete
Beträge aus Excel-Kalkulationen und textlesbaren Auftrags-PDFs aus. Jeder Wert
muss einzeln bestätigt oder verworfen werden. Projekt-, Auftrags- und
Gesamtsummen bleiben reine Belege. Nur ein bestätigter Einheitspreis aus einer
Kalkulationsquelle mit eindeutiger 1:1-Zuordnung zu einer bestätigten
LV-Position darf in den bestehenden lokalen Erfahrungswertbestand übernommen
werden. Mehrfachzuordnungen sperren das Lernen. Der E2E-Flow prüft zusätzlich,
dass dieser Erfahrungswert nach Reload erhalten bleibt und weder Kalkulation
noch Angebot automatisch verändert.

Einheitspreise erhalten zusätzlich eine rechnerische Plausibilitätsprüfung.
Wenn genau eine Positionssumme und eine belastbare LV-Menge vorliegen, wird
`Menge × Einheitspreis` mit der bestätigten Positionssumme verglichen. Eine
Abweichung über 0,5 Prozent, mehrere aktive Einheitspreise oder mehrere aktive
Positionssummen sperren den Erfahrungswert. Die Projektprüfung selbst kann als
dokumentierter Vorgang abgeschlossen werden. Dieselben Regeln werden beim
Laden erneut auf gespeicherte Erfahrungswerte angewendet, sodass manipulierte
lokale Gate-Daten keine widersprüchlichen Preise einschleusen können.

Archiv-Erfahrungswerte sind jetzt über die vorhandene `sourceProjectId` mit
ihrer Lernprüfung verknüpft. Das Angebotsmodul gleicht den Vorschlagsspeicher
mit allen normalisierten aktiven Prüfungen ab. Eine Neuprüfung, ein fachlicher
Reset oder das Löschen der Lernprüfung entfernt dadurch verwaiste
`archive-experience-*`-Werte. Manuelle Vorlagen und reguläre
Projekterfahrungen werden nicht angefasst. Unit- und E2E-Tests decken Freigabe,
Reload, Löschung und die gezielte Bereinigung ab.

Das Desktop-Backup verwendet nun Schema 13 und sichert Firmenarchiv-
Lernprüfungen gemeinsam mit ihren Erfahrungswerten. Restore validiert die
vollständige Prüfungsliste vor der ersten Datenänderung und übernimmt nur
Archivpreise mit einer im selben Backup enthaltenen aktiven Freigabe. Backups
bis Schema 9 bleiben lesbar, erzeugen aber keine erfundene Lernhistorie. Der
Browser-Smoke deckt Freigabe, Backup, Löschung, Restore und erneuten Widerruf
als zusammenhängenden Nutzerablauf ab.

Freigegebene Archivpreise werden im LV-Workbench jetzt ausdrücklich als
Firmenarchivwert mit Projektquelle, Freigabedatum, Preisalter und
Plausibilitätsstatus angezeigt. Erst der Benutzerbefehl `Vorschlag übernehmen`
setzt den Kalkulationsansatz. Der daraus angelegte Angebotsentwurf speichert je
Position einen normalisierten Herkunftssnapshot; dieser bleibt nach Reload,
Backup und einem späteren Widerruf des Lernwerts nachvollziehbar. Das Ersetzen
des LV-Texts sowie manuelle Positions-, Preis- oder Vorlagenänderungen entfernen
offene Übernahmezuordnungen, damit keine Quelle auf ein anderes LV übertragen
wird. Domain-Tests und der reale Archiv-E2E decken diese Grenzen ab.

LV-Angebote speichern nun zusätzlich die verwendeten Material-, Lohn-, Geräte-,
Nachunternehmer-, Gemeinkosten-, Risiko- und Margenansätze als normalisierten
internen Kalkulationssnapshot. Direkte Kosten, Plankosten und Verkauf werden
aus den Einzelansätzen reproduzierbar neu berechnet. Ein Deckungsbeitrag wird
nur gezeigt, wenn alle Direktpreise eine Kostenbasis besitzen; reine
Einheitspreisübernahmen bleiben ausdrücklich `nicht belastbar`. Manuelle
Änderungen an den Angebotspositionen entfernen den veralteten Snapshot und die
zugehörige offene Kalkulationsherkunft.

# Dokumentbezogene E-Rechnungsprüfung

Die Windows-Desktop-App enthält eine fest versionierte Java-/KoSIT-Runtime für
XRechnung 3.0.2. Finalisierte Rechnungen werden aus derselben lokalen
Rechnungsquelle deterministisch als UBL erzeugt. Der Hauptprozess prüft das
konkrete XML und speichert XML, XML-Prüfbericht und HTML-Prüfbericht mit
SHA-256-Nachweisen im App-Datenbereich. Der Nachweis ist an Rechnungs-ID,
Rechnungsnummer und Zielprofil gebunden und wird im verketteten Audit-Journal
protokolliert. XML und Prüfbericht können direkt an der Rechnung geöffnet
werden. Das Desktop-Backup nimmt XML, XML-Prüfbericht und HTML-Prüfbericht nur
als vollständigen Satz auf. Beim Restore werden Dateigröße, tatsächlicher
SHA-256-Wert, gespeicherter Nachweis-Hash sowie Rechnungs-ID und
Rechnungsnummer erneut geprüft. Alte, unvollständige oder manipulierte
Sicherungen verlieren den E-Rechnungsnachweis fail-closed, statt auf nicht
mehr vorhandene Prüfdateien zu verweisen. Das ist noch keine pauschale GoBD-
oder steuerliche Produktfreigabe; externe fachliche Abnahme bleibt vor einer
Produktivfreigabe offen.

# Gemeinsame Repository-Basis

Projekte, Kunden und Angebote verwenden fuer ihre sichtbaren Basisoperationen
jetzt den
gemeinsamen `EntityRepository`-Vertrag auf dem vorhandenen lokalen
`WorkspaceRepository`. Der Adapter verhindert doppelte IDs und stille Updates
unbekannter Datensaetze; Loeschungen bleiben beziehungsbewusst. Damit entsteht
keine zweite Web-/Desktop-Datenhaltung. Die gleiche Schnittstelle kann spaeter
von einem Cloud-Adapter implementiert werden, waehrend Desktop local-first
bleibt. Der einfache Angebotsentwurf aus einer geprueften Excel-Kalkulation
verwendet den Adapter ebenfalls. Teilupdates werden gegen den neuesten
Repository-Stand zusammengefuehrt, damit neuere Pipeline-Felder nicht durch
einen aelteren UI-Snapshot verloren gehen.

Spezielle Projektplanung, Angebots-Pipeline, LV-Lernwerte und Rechnungs-Audit
bleiben als zusammenhaengende Workspace-Transaktionen erhalten. Fuer
Rechnungsdaten und Audit-Journal existiert jetzt eine gemeinsame auditierte
Unit-of-Work: Das Journal wird vor dem sichtbaren Rechnungsstand geschrieben;
schlaegt die Workspace-Persistenz fehl, wird das Journal sofort auf den
vorherigen Stand zurueckgesetzt. Ein fehlgeschlagener Rollback wird als
kritischer Zustand separat gemeldet und blockiert die weitere Arbeit.

Anlegen, Bearbeiten, Statuswechsel, Kund-/Projektzuordnung und das Loeschen von
Rechnungsentwuerfen laufen ueber diesen Pfad. Finalisierte Rechnungen werden
auch in den Mutationshandlern gegen Bearbeiten, Neuzuordnung und Loeschen
gesperrt. Audit-Details werden vor dem Hash in ihre tatsaechliche JSON-Form
normalisiert; dadurch koennen optionale `undefined`-Werte die Hashkette nach
einem Reload nicht beschaedigen. E-Rechnungsdateien und KoSIT-Nachweise bleiben
ein kontrollierter nachgelagerter Dateisystemprozess und werden nicht als Teil
dieser lokalen Zwei-Schluessel-Transaktion ausgegeben.

Excel- und LV-Import melden nach einem Speicherfehler keinen Phantom-Erfolg
mehr. Repository- und Beziehungslogik liegen im separaten
`workspace-domain`-Chunk. Stabile fachliche Hilfen fuer Kalkulation, LV,
Konditionen und Projekt-Istwerte liegen zusaetzlich im
`workspace-business`-Chunk. Der Hauptchunk liegt nach dem atomaren
Gesamt-Restore bei 476015 Bytes; der groesste Produktionschunk bleibt mit 499549 Bytes
unter dem 512000-Byte-Gate.

# Kalender- und Dokumentkonsolidierung

Kalendertermine und Dokumentmetadaten verwenden fuer Anlegen, Bearbeiten,
Statuswechsel, Zuordnung und Loeschen jetzt ebenfalls den gemeinsamen
`EntityRepository`-Vertrag. Rechnungen bleiben wegen ihrer Audit-Anforderungen
bewusst auf der separaten auditierten Unit-of-Work. Damit existiert fuer die
sichtbaren Basisoperationen keine zweite Kalender- oder Dokumentdatenhaltung.

Fuer importierte Dokumentdateien existiert eine eng begrenzte Desktop-IPC.
Sie kann nur regulaere Dateien strikt unterhalb des app-eigenen Ordners
`Dokumente\Bauplan Buddy` loeschen. Verlinkte Originaldateien, andere
Dokumentordner, Verzeichnisse und Symlinks sind ausgeschlossen. Scheitert die
Metadatenspeicherung nach einem Import, wird die gerade erstellte Kopie wieder
entfernt. Bei einer Neu-Zuordnung wird die neue Kopie erst in den Metadaten
verankert und danach die alte app-eigene Kopie geloescht. Schlaegt ein Schritt
fehl, zeigt die App eine konkrete Meldung statt einen Phantom-Erfolg.

Die automatisierte Abdeckung prueft den erlaubten und verbotenen Pfadraum,
Import-Rollback bei vollem Browser-Speicher, das Entfernen der alten Kopie bei
Neu-Zuordnung, das Entfernen der aktuellen Kopie beim Loeschen sowie den Schutz
verlinkter Originaldateien.

Reset und Backup-Restore verwalten denselben Dateilebenszyklus. Ein bestaetigter
Reset entfernt alte importierte Kopien erst nach erfolgreicher Umstellung des
Workspace. Beim Restore werden neu geschriebene Kopien vor dem
Workspace-Schreibpunkt bei Fehlern zurueckgerollt. Nach erfolgreicher
Workspace-Persistenz werden nur alte Kopien entfernt, die im neuen Stand nicht
mehr referenziert sind. IPC-Fehler bleiben als Dateihinweis sichtbar und fuehren
nicht zu unbehandelten Promise-Fehlern. E2E deckt abgebrochenen Reset,
bestaetigten Reset und Restore-Rollback bei simuliertem Speichermangel ab.

# Atomarer Gesamt-Restore und E-Rechnungsdateien

Der Restore schreibt Workspace, Archivpruefungen, Nummernkreise, Drucklayout,
Rechnungs- und Kalkulationsprofil, Audit-Journal sowie Bankumsaetze jetzt ueber
eine gemeinsame LocalStorage-Transaktion. Vor dem ersten Schreibzugriff werden
alle Rohwerte gesichert. Scheitert ein Schreibzugriff, werden vorhandene Werte
bytegleich zurueckgesetzt und neu angelegte Schluessel entfernt. Ein gesondert
gemeldeter Rollback-Fehler gilt als kritischer Zustand; in diesem Fall werden
neu geschriebene Dateien vorsorglich nicht geloescht, weil sie bereits vom
teilweise verbliebenen Datenstand referenziert sein koennten.

Auch importierte Dokumente und E-Rechnungsnachweise folgen diesem Ablauf.
Erfolgreich geschriebene E-Rechnungsdateien werden waehrend des Restore
protokolliert. Schlaegt eine spaetere Pruefdatei oder die Datentransaktion fehl,
entfernt die App nicht referenzierte Teilkopien ueber eine eigene, eng begrenzte
Electron-IPC. Sie erlaubt nur regulaere Dateien strikt unterhalb des
app-eigenen Dokumentordners oder des E-Rechnungs-Pruefordners. Verzeichnisse,
Symlinks, Ordnerwurzeln, verlinkte Originale und beliebige Benutzerpfade bleiben
geschuetzt. Unit- und Playwright-Tests decken erfolgreichen Commit,
Schreibfehler, erfolgreichen und fehlgeschlagenen Rollback sowie die physische
Bereinigung einer nur teilweise wiederhergestellten E-Rechnung ab.

# IPC-Sender-Haertung

Alle invoke-basierten Desktop-Handler werden seit dem 21.08.2026 ueber einen
gemeinsamen Sender-Guard registriert. Ein IPC-Aufruf wird nur akzeptiert, wenn
er aus dem Hauptframe eines bekannten Bauplan-Buddy-Haupt- oder
Auslagerungsfensters kommt und dessen URL dieselbe App-Origin beziehungsweise
denselben lokalen App-Dateiraum verwendet. Fremde Origins, DevTools-/fremde
WebContents, unbekannte Fenster und eingebettete Subframes erhalten
`untrusted_sender`, bevor Dateisystem, Updater, Benachrichtigung, Diagnostik
oder E-Rechnungsvalidator erreicht werden.

Die Navigation- und IPC-Pruefung verwenden damit dieselbe zentrale
Origin-Regel. Ein Static-Smoke blockiert neue direkte `ipcMain.handle`-
Registrierungen ausserhalb des Guards; Unit-Tests sichern Hauptframe,
Fensterzugehoerigkeit und Origin getrennt ab.

# Lokaler Renderer-Server

Der gepackte Desktop-Renderer verwendet den festen Loopback-Port `43877`.
Damit bleibt die Browser-Origin ueber App-Neustarts stabil und die lokale
`localStorage`-Datenbasis erreichbar. Ein belegter Port fuehrt bewusst zu einer
klaren Startfehlermeldung, statt auf eine andere Origin auszuweichen und dort
faelschlich einen leeren Datenstand anzuzeigen. Eine bewusst gesetzte,
gueltige `BAUPLAN_DESKTOP_RENDERER_PORT`-Vorgabe bleibt fuer kontrollierte
Diagnosefaelle moeglich, erzeugt aber eine getrennte lokale Origin.

Der Server akzeptiert ausschliesslich `GET` und `HEAD` sowie exakt den
  `Host`-Header `127.0.0.1:<konfigurierter Port>`. Andere Methoden werden mit
`405`, abweichende Host-Header mit `400` beendet, bevor eine Datei gelesen
wird. Der Windows-unpacked Smoke prueft Zufallsport, Renderer-Ursprung,
geschuetzten IPC-Ping und beide HTTP-Ablehnungen direkt an der gepackten EXE.

# Renderer-Sandbox und Berechtigungen

Haupt- und Auslagerungsfenster setzen `sandbox`, `contextIsolation` und
`webSecurity` explizit, lassen keine Node-Integration und keine WebView-Tags zu
und erlauben keine unsicheren Inhalte. Ein `will-attach-webview`-Guard blockiert
eingebettete Electron-WebViews zusaetzlich auf Ereignisebene.

Renderer-Berechtigungen folgen einer Minimal-Allowlist. Nur
`clipboard-sanitized-write` ist fuer bestehende Kopieraktionen aus einem
bekannten Bauplan-Buddy-Fenster auf der App-Origin erlaubt. Zwischenablage-
Lesen, Kamera/Mikrofon, Standort, Browser-Benachrichtigungen, MIDI und alle
anderen nicht freigegebenen Rechte werden von Permission-Request- und
Permission-Check-Handlern abgewiesen. Der gepackte Smoke prueft fehlendes
Node-`require` sowie abgewiesene Standort- und Benachrichtigungsrechte.

# Script-CSP mit Nonces

Der Produktions-Renderer verwendet fuer `script-src` kein pauschales
`unsafe-inline` mehr. Fuer jede ausgelieferte HTML-Antwort wird ein
kryptografisch zufaelliger Nonce erzeugt, in alle benoetigten Script-Elemente
eingetragen und nur fuer genau diese Antwort im CSP-Header freigegeben.
Externe App-Skripte bleiben auf `'self'` begrenzt; Verbindungen sind auf die
eigene Origin, Worker auf App-Origin oder `blob:` und Frames sowie Plugins auf
`none` beschraenkt.

Inline-Eventattribute wurden aus Start-, Recovery- und Druckansicht entfernt.
Die Aktionen werden ueber gebundene Event-Listener aus den bereits per Nonce
freigegebenen Skripten ausgefuehrt; `script-src-attr` steht deshalb auf `none`.
Unit-Tests pruefen Nonce-Injection, Policy und das Verbot neuer Inline-
Eventattribute. Der gepackte Smoke prueft CSP-Header, alle tatsaechlichen
Script-Nonces, React-Renderstart und fehlende CSP-Ausfuehrungsfehler. Der
Playwright-Drucktest bestaetigt zusaetzlich die funktionsfaehige Druckaktion
ohne Inline-Handler.

Die Desktop-Typografie verwendet ausschliesslich den lokalen Windows-/
Systemschrift-Stack. Google-Font-Imports, Preconnects und DNS-Prefetches wurden
entfernt; Produktions-`style-src` und `font-src` erlauben keine externen
Schriftanbieter mehr. Damit bleibt die Oberflaeche beim Offline-Start stabil
und uebermittelt beim Laden keine Font-Anfrage an Dritte. Unit-, Static- und
gepackter Desktop-Smoke sichern diese Grenze.

Dateizugriffe folgen nun ebenfalls einer exakten Freigabe. Ohne Dateidialog
darf der Renderer nur regulaere, nicht verlinkte Dateien im app-eigenen
Dokumentordner oder im E-Rechnungs-Pruefordner lesen, pruefen und oeffnen.
`Dokumente`, Desktop, Downloads, Bilder und der allgemeine App-Datenordner sind
keine pauschalen Lesewurzeln mehr. Eine Dateiauswahl gibt nur die ausgewaehlte
Datei frei, nicht deren Elternordner oder Nachbardateien. Diese Freigaben werden
versioniert im Hauptprozess gespeichert und nach einem Neustart wieder
hergestellt. Alte Verknuepfungen verlangen einmalig eine ausdrueckliche
Neu-Zuordnung. Symlinks und Verzeichnisse werden vor Lesen und Oeffnen
abgewiesen; Schreibziele bleiben auf den app-eigenen Dokumentordner begrenzt.
Beim Ersetzen oder Loeschen einer externen Verknuepfung widerruft die App die
alte exakte Freigabe und persistiert den bereinigten Freigabestand.

Eine Pfadfreigabe allein reicht nicht zum Oeffnen oder Schreiben. Eine zentrale
Dateityp-Policy erlaubt nur die fuer Dokumente, Office, Bilder, GAEB, Archive
und E-Rechnungsnachweise benoetigten Erweiterungen. Ausfuehrbare Dateien,
Windows-Verknuepfungen und Skriptdateien werden im nativen Dateidialog, bei der
tatsaechlichen Dialogrueckgabe sowie erneut vor Lesen, Schreiben und
`shell.openPath` abgewiesen. Damit kann eine kompromittierte Renderer-Aktion
keine ausgewaehlte EXE oder CMD-Datei ueber Windows starten.

# Datenschutz in der Desktop-Diagnostik

Das technische Hauptprozess-Log wird bei jedem regulaeren App-Start neu
angelegt und enthaelt keine Renderer-Konsolenmeldungen. Verbleibende Start-,
Fenster-, IPC- und Prozessfehler werden vor dem Schreiben begrenzt; lokale
Benutzerpfade, E-Mail-Adressen, IBAN-aehnliche Werte sowie URL-Parameter und
Fragmente werden entfernt. Die Diagnose-IPC gibt nur den neutralen
Logdateinamen statt des absoluten Benutzerpfads an den Renderer weiter. Damit
bleibt die fuer den Beta-Support notwendige Startdiagnostik nutzbar, ohne
ungepruefte Projekt-, Kunden- oder Rechnungsinhalte aus der UI zu sammeln.

# Geschuetzter Desktop-Renderer-Start

`ELECTRON_START_URL` ist nur noch fuer einen ungepackten Entwicklungsprozess
gueltig und muss auf eine explizite HTTP-Loopback-Origin mit Port zeigen.
Fremde Hosts, HTTPS-, Datei- und Zugangsdaten-URLs werden verworfen. Ein
gepackter Windows-Build ignoriert die Umgebungsvariable vollstaendig und
startet immer den app-eigenen Renderer auf seinem festen Loopback-Port.
Damit kann eine manipulierte Prozessumgebung keine fremde Webseite mit der
privilegierten Desktop-Preload-API laden. Der gepackte Smoke startet die EXE
absichtlich mit einer fremden `ELECTRON_START_URL` und prueft die lokale Origin
sowie `isDev: false`.

# Begrenzte privilegierte UI-Aktionen

Auslagerungsfenster werden anhand ihrer normalisierten internen Route
dedupliziert. Ein erneuter Aufruf fokussiert das bestehende Fenster, statt eine
zweite Instanz zu erzeugen; insgesamt sind hoechstens vier unterschiedliche
Auslagerungsfenster gleichzeitig erlaubt. Unsichere oder URL-aehnliche Routen
werden auf einen neutralen internen Fallback reduziert. Die UI behaelt den
aktuellen Dialog bei erreichtem Limit offen und nennt eine konkrete
Loesungsaktion. Systembenachrichtigungen sind zusaetzlich auf drei Aufrufe pro
zehn Sekunden begrenzt, damit ein kompromittierter Renderer den Windows-
Benachrichtigungsbereich nicht unbegrenzt fluten kann.

# Gehaerteter Desktop-Updater

Der Updater gibt keine rohen `electron-updater`-Objekte, Download-URLs,
Release-HTML oder internen Fehlermeldungen mehr an den Renderer weiter.
Sichtbar sind nur eine syntaktisch gepruefte Versionsnummer, ein optionales
ISO-Freigabedatum, der Installationsstatus und begrenzte nichtnegative
Fortschrittswerte. Check und Download koennen nicht parallel oder doppelt
gestartet werden; ein Download braucht eine zuvor gemeldete neue Version und
eine Installation einen abgeschlossenen Download. Die Einstellungen spiegeln
diese Zustandsmaschine und deaktivieren den Downloadbefehl ohne verfuegbares
Update. Das Release-Gate akzeptiert genau einen generischen Provider mit der
festen Origin `https://updates.bauplanbuddy.com/desktop`.

# Begrenzte E-Rechnungsnachweise und Dateilebenszyklus

KoSIT-Pruefberichte werden vor dem Einlesen mit `lstat` als regulaere Dateien
geprueft und duerfen je XML- oder HTML-Bericht hoechstens 20 MiB gross sein.
Fehlende, leere, verlinkte oder groessere Berichte verwerfen den gesamten
Validierungslauf und entfernen dessen Arbeitsverzeichnis. Abgelehnte,
unvollstaendige oder wegen eines lokalen Speicherfehlers nicht protokollierbare
Pruefungen bereinigen ihre drei temporaeren Dateien ebenfalls. Nach einer
erfolgreichen Wiederholungspruefung werden alte Nachweise erst entfernt,
nachdem neuer Rechnungsstand und Audit-Eintrag atomar gespeichert wurden. Die
UI behauptet bei einer Ablehnung nicht mehr, ein spaeter nicht erreichbarer
Bericht sei gespeichert. Das bereinigte Hauptprozess-Log ist pro App-Lauf auf
512 KiB begrenzt und wird beim Erreichen der Grenze kontrolliert neu begonnen.

# Integritaet der gebuendelten E-Rechnungs-Runtime

Der Electron-Hauptprozess vertraut nicht mehr auf die veraenderbare
`runtime-state.json` allein. Das freigegebene Lieferketten-Manifest bindet die
komplette entpackte Java-, KoSIT- und XRechnung-Konfiguration mit einem
deterministischen SHA-256-Baumfingerabdruck (431 Dateien). Vor jedem
Validator-Start muessen Policy, Artefaktmetadaten, Dateianzahl, Gesamtgroesse
und Inhalt exakt passen. Zusaetzliche, ausgetauschte oder symbolisch verlinkte
Dateien sperren die Funktion fail-closed. Vorbereitungsskript und Hauptprozess
verwenden dafuer dieselbe Prueflogik.

# Rechnungs- und Audit-Konsistenz bei Sicherungen

Das lokale Audit-Journal wird nicht mehr nach 1.000 Eintraegen abgeschnitten.
Datensicherung und Wiederherstellung pruefen zusaetzlich zur Hashkette die
fachliche Verbindung zwischen Rechnungsstand und Nachweis: eindeutige IDs und
Rechnungsnummern, gueltige Finalisierungs- und Zahlungszeitpunkte, passendes
Finalisierungs- beziehungsweise Gutschriftereignis, Zahlungsnachweis sowie
hoechstens eine Gutschrift je Ausgangsrechnung. Eine inkonsistente Sicherung
wird vor Benutzerbestaetigung und vor dem Schreiben lokaler Dateien abgewiesen.
Neue Audit-Eintraege verwenden den versionierten, kollisionsresistenten
Kettenhash `sha256-v2`. Bestehende `fnv1a`-Eintraege werden nicht umgeschrieben,
sondern anhand ihres Praefixes weitergeprueft; eine neue SHA-256-Spitze kann
deshalb sicher auf die unveraenderte historische Kette verweisen. Der Hash ist
weiterhin keine geheime HMAC, externe Zeitstempelung, digitale Signatur oder
vollstaendige GoBD-Zertifizierung.
- Rechnungs-Auditketten besitzen in der Windows-Desktop-App nun zusätzlich
  einen mit Electron `safeStorage` (unter Windows: Betriebssystemschutz)
  verschlüsselten lokalen Prüfpunkt. Der Main Process verwaltet dessen festen
  Pfad; der Renderer kann keinen Speicherort vorgeben. Beim App-Start sowie vor
  Rechnungs- und Bankabgleichsänderungen werden Journal-Kopf und Eintragszahl
  geprüft. Normale Änderungen dürfen den Prüfpunkt nur vorwärts fortschreiben;
  Backup-Restore und Datenreset nutzen einen ausdrücklich getrennten,
  konfliktgeprüften Austauschpfad. Bei Abweichung bleiben Rechnungsänderungen
  gesperrt und eine dauerhafte Warnung wird angezeigt.
- Der geschützte lokale Prüfpunkt verbessert die Erkennung nachträglicher
  lokaler Journal-Ersetzung und Rollbacks, ist aber kein externer Zeitstempel,
  keine qualifizierte Signatur und kein unabhängiges WORM-Archiv. Ein Angreifer
  mit vollständiger Kontrolle über das Windows-Benutzerkonto oder den laufenden
  App-Prozess bleibt außerhalb dieses lokalen Schutzmodells.
- Desktop-Datensicherungen und der Rechnungs-/Audit-Export werden bei einem
  fehlenden oder widersprüchlichen Prüfpunkt blockiert. Gültige Backups führen
  nur den nicht sensiblen Prüfstatus mit. Der Supportbericht bleibt im
  Konfliktfall verfügbar und enthält ausschließlich `required`, `available`,
  `valid`, Status und einen technischen Fehlercode, jedoch weder Journal-Hash,
  verschlüsselten Inhalt noch lokalen Ankerpfad.
- Ein gültiges, vollständig geprüftes Bauplan-Buddy-Backup kann einen erkannten
  Ankerkonflikt nun kontrolliert reparieren. Der Flow ist ausschließlich beim
  Backup-Import erreichbar und verlangt nach der normalen Restore-Bestätigung
  eine zweite Sicherheitsbestätigung. Der Main Process akzeptiert Recovery nur,
  wenn tatsächlich ein initialisierter, abweichender Prüfpunkt vorliegt; normale
  Fortschreibung, Reset und Exporte können diese Operation nicht auslösen.
  Konfliktantworten geben den geschützten Journal-Kopf nicht an den Renderer
  zurück. Ist die verschlüsselte Ankerdatei selbst unlesbar oder der
  Betriebssystemschutz nicht verfügbar, bleibt Recovery bewusst ein Supportfall.
- Der gepackte Windows-Smoke verwendet jetzt für jeden Lauf ein eigenes
  temporäres `userData`-Verzeichnis. Er prüft den echten Electron-`safeStorage`-
  Lifecycle im gebauten Produkt: Initialisierung, monotone Fortschreibung,
  Konflikterkennung ohne Preisgabe des geschützten Kopfes, Ablehnung von
  Recovery ohne Konflikt sowie bestätigbare Konflikt-Recovery. Das Testprofil
  wird auch bei Start- oder Prüffehlern entfernt; produktive Benutzerdaten
  werden vom Smoke nicht geöffnet oder verändert.

# Kernlisten vor Auswertungen

Am 27.08.2026 wurden die sichtbaren Arbeitsmodule bei 1366, 768 und 390 Pixeln
erneut geprüft. Nach Anlegen, Suche und Filter erscheint jetzt zuerst die
konkrete Datensatzliste; Status-, Summen- und Kontextauswertungen folgen
danach. Das gilt insbesondere für Angebote und Rechnungen. Auf der
Angebotsseite stehen Firmenarchiv, LV-Prüfung, Kalkulationsvorlagen und
Excel-Kalkulation weiterhin vollständig zur Verfügung, verdrängen aber nicht
mehr die vorhandenen Angebote aus dem ersten Arbeitsbereich. Die geprüften
Ansichten erzeugen keinen horizontalen Seitenüberlauf.

Das Drucklayout wurde im selben Lauf mit optionalem Logo, Briefkopf,
Brieffuß, Papierformat, Ausrichtung, Rändern und Vorschau kontrolliert. Ein
verbliebener sichtbarer ASCII-Ersatz in der Beschreibung des Audit-Exports
wurde zu `Nachprüfung` korrigiert und in den Copy-Smoke aufgenommen. Der
gezielte Typecheck, 12 Copy-/Scope-Tests und alle 44 Desktop-Beta-E2E-Smokes
laufen nach der Änderung grün.

# Druckvorschau im installierten Electron-Produkt

Am 27.08.2026 hat der erweiterte Installer-Smoke eine zuvor nur im Browser
funktionierende Druckvorschau als Desktop-Lücke erkannt: Die allgemeine
Electron-Fensterpolicy blockierte auch das interne `about:blank`-Druckfenster.
Die Policy erlaubt jetzt ausschließlich das feste interne Vorschaufenster mit
den Abmessungen 980 x 760. Externe URLs, benannte Fenster und zusätzliche
Fensterfeatures bleiben gesperrt. Das Vorschaufenster läuft ohne Preload,
Node-Zugriff und privilegierte Desktop-API; weitere Popups und Navigationen
werden dort blockiert.

Der echte Installer-Smoke prüft nach Installation und App-Neustart nun drei
gepackte Druckpfade: Drucklayout-Vorschau aus Einstellungen, Druckansicht eines
Angebots und Druckansicht einer Rechnung. In jeder Ansicht werden
Dokumentüberschrift und `Drucker-Einstellungen öffnen` geprüft, `window.print`
kontrolliert ausgelöst und die Abwesenheit von `window.desktop` bestätigt.

# Logoanordnung in lokalen PDF-Dateien

Am 27.08.2026 wurde zusätzlich der gemeinsame lokale PDF-Export für Angebote
und Rechnungen gegen die beiden auswählbaren Logoanordnungen geprüft. Bei
`Über dem Briefkopf` begann der Briefkopf zuvor an derselben Y-Position wie das
Logo und konnte dieses in der heruntergeladenen PDF überlagern. Der gemeinsame
Headerfluss reserviert jetzt zuerst Logohöhe und Abstand, bevor der Briefkopf
gesetzt wird. `Neben dem Briefkopf` bleibt eine gemeinsame Zeile mit begrenzter
Textbreite. Beide Varianten verwenden weiter denselben Exportweg und sind mit
gezielten Layouttests abgesichert.
### Einkauf: schreibgeschuetzter Serverpilot

Nach dokumentierter Rollout-Freigabe kann ein Admin den zentralen
Einkaufsbestand jetzt geraetebezogen als schreibgeschuetzte Datenquelle
oeffnen. Die Ansicht zeigt Serverbestellungen, Bestellvolumen und
Eingangsrechnungsabgleich, blendet aber alle schreibenden Aktionen aus. Die
lokale Datenquelle wird dabei nicht veraendert. Widerruf, fehlende Freigabe
oder ein nicht erreichbarer Server fuehren fail-closed zur lokalen Ansicht.
Vor jeder Serveraktivierung rekonstruiert der Client das kanonische
Importpaket mit dessen dauerhaft gespeicherten Quellzeitpunkt und wiederholt
Hash-, Zaehler- und Ursprungs-ID-Pruefung. Lokale Abweichungen sperren den
Servermodus.
Der Serverstatus und die Einkaufsuebersicht verlangen ein eigenes Leserecht;
Gastprofile erhalten weder Zaehler noch Belegdaten.

Der zentrale Einkauf besitzt zusaetzlich eine zweite, unabhaengige
Schreibfreigabe. Alle sechs mutierenden Beleg-Endpunkte pruefen diese Sperre
serverseitig vor ihrer Fachlogik. Die exakten Freigabe- und Widerrufaktionen
sind revisionsgeschuetzt und auditiert; Rollenrechte, Mandantentrennung und
Belegrevisionen bleiben danach weiterhin wirksam. Der normale Rollout-Widerruf
schaltet eine aktive Schreibphase mit ab. Ohne diese Freigabe bleibt der
sichtbare Serverpilot schreibgeschuetzt.

Die ersten zentralen Arbeitsaktionen sind nun in der Desktop-Oberflaeche
verdrahtet: Bestellfreigabe, positionsweiser Wareneingang,
Freigabe einer geprueften Lieferantenrechnung und administrative
Zahlungskennzeichnung. Nach jeder Mutation wird der Serverbestand neu geladen.
Projektleitung und Team sehen nur die fuer ihr Profil vorgesehenen Aktionen.
Mit `VITE_PROCUREMENT_SERVER_REQUIRED=true` blockiert ein Verbindungsfehler die
gesamte Einkaufsbearbeitung, statt auf einen moeglicherweise veralteten lokalen
Stand zurueckzufallen.

Am 02.09.2026 wurde der zentrale Wareneingang um einen Erfassungsdialog mit
Teilmengen (bis drei Nachkommastellen), Eingangsdatum, Lieferanten-Lieferscheinnummer
und Notiz erweitert. Mengenfelder starten leer; die Uebernahme aller Restmengen
ist eine separate Aktion. Ueberlieferungen werden vor dem Senden abgewiesen,
die serverseitige Revisions- und Mengenpruefung bleibt unveraendert wirksam.
Die Historie zeigt gebuchte Belege und Positionsmengen. Nach einem unbestaetigten
Ergebnis bleibt die Bearbeitung bis zum expliziten Neuladen gesperrt. Ein bereits
bestaetigter Wareneingang wird bei fehlgeschlagenem Nachladen nicht als ungespeichert
gemeldet. Dialog- und Integrationstests pruefen diese Faelle sowie die Team-Sperre
fuer Rechnungsfreigaben.

Die zentrale Lieferantenrechnung kann jetzt direkt an einer bestellten oder
gelieferten Bestellung erfasst werden. Rechnungsnummer, Rechnungsdatum,
Faelligkeit und positionsweise Mengen/Nettopreise werden mit der erfassten
Bestellrevision an den bestehenden Server-Endpunkt uebergeben. Mengen starten
leer; Bestellpreise sind als pruefbare Vorgabe sichtbar. Bereits berechnete
Mengen beruecksichtigen alle nicht abgelehnten Rechnungen dieser Bestellung.
Abweichende Rechnungswerte werden nicht an Bestell- oder Liefermengen angepasst:
der serverseitige Drei-Wege-Abgleich entscheidet ueber den Pruefstatus.
Die Erfassung loest weder eine Freigabe noch eine Zahlung aus und ist keine
vollstaendige Steuerbuchung. Bekannte doppelte Lieferanten-Rechnungsnummern
werden schon im Dialog gesperrt; die Datenbank bleibt fuer konkurrierende
Erfassungen massgeblich. Bei unbestaetigtem Ergebnis oder fehlgeschlagenem
Nachladen sperrt die Ansicht weitere Buchungen bis zum expliziten Neuladen.
Dialog- und Integrationstests decken Dezimaleingaben, Datumspruefung, Dubletten,
Teilrechnungen, schreibgeschuetzten Betrieb und Verbindungsfehler ab.

Zentrale Bestellungen lassen sich jetzt als Admin oder Projektleitung fuer das
Unternehmen oder ein Serverprojekt anlegen. Die neue Stammdatenabfrage
`GET /procurement/order-options` liefert nur firmenzugehoerige Artikel, aktive
Lieferanten und nicht abgeschlossene/stornierte Projekte. Die Bestellerfassung
enthaelt mehrere Positionen, Nettopreise in EUR, Liefertermin, Prioritaet,
Kostenstelle und Notiz. Artikelpreise sind pruefbare Vorgaben, Mengen starten
leer. Es werden keine lokalen Projekt-IDs in zentrale Bestellungen uebernommen.
Der Server prueft auch beim Speichern Lieferantenstatus und Projektzugehoerigkeit,
weist doppelte Artikel und ungueltige Mengen/Preise ab und berechnet
Positionssummen mit Decimal-Multiplikation. Neue Belege bleiben bis zur separaten
Freigabe `PENDING_APPROVAL`; es erfolgt kein Versand an Lieferanten. Unbestaetigte
Speicherantworten sperren weitere Anlagen bis zum expliziten Neuladen.
Fehlende zentrale Stammdaten muessen separat angelegt werden; es gibt keinen
lokalen Ersatzbestand im zentralen Erfassungsdialog.

Admins koennen im bereits freigegebenen zentralen Schreibbetrieb unter
`Lieferanten und Artikel verwalten` neue Stammdaten anlegen und den vorhandenen
Bestand nach Name oder Nummer durchsuchen. Lieferanten enthalten Nummer, Name
und optionale Kontakt-/Adressdaten; neue Lieferanten sind aktiv. Artikel
enthalten Nummer, Name, Kategorie, Einheit, Nettopreis in EUR und optional einen
aktiven Standardlieferanten derselben Firma. Neue Nummern werden nach Trimmen
ohne Beachtung der Gross-/Kleinschreibung auf Dubletten geprueft, auch bei
parallelen Anlagen. Alle Anlagen sind adminpflichtig, an die zentrale
Schreibfreigabe gebunden und werden in derselben Transaktion auditiert.
Projektleitungen nutzen den neuen Bestand ueber die Bestellauswahl, erhalten
aber keine Stammdaten-Schreibrechte. Dieser Schritt bietet bewusst keine
Aenderung oder Loeschung bestehender Stammdaten: alte Belege und Lagerbestaende
bleiben unveraendert. Zahlungsbedingungen sind nur eine Notiz, keine automatisch
angewandte Rechnungsfaelligkeit. Bei unbestaetigter Speicherung muss vor einer
Wiederholung neu geladen und die Nummer in der Stammdatenverwaltung geprueft
werden. Eine erstmalige Servereinrichtung ohne Import/Rollout ist hiermit noch
nicht eingefuehrt.

Am 03.09.2026 wurde die zentrale Admin-Verwaltung um Lieferantenstatuswechsel
erweitert: aktiv, inaktiv oder gesperrt. Jede Aenderung erfordert eine
Begruendung, eine explizite Bestaetigung und den zuletzt geladenen
`updatedAt`-Stand. Der Server verwendet diesen als optimistisches Revisionstoken,
erhoeht ihn streng monoton und protokolliert Vorher-/Nachherstatus und Grund in
derselben Transaktion. Veraltete oder parallele Aenderungen werden mit HTTP 409
abgewiesen. Die gemeinsame Einkaufssperre serialisiert Statuswechsel mit
Bestellanlage und Bestellfreigabe. Nicht aktive Lieferanten werden sowohl aus
der Bestellauswahl ausgeschlossen als auch beim Anlegen/Freigeben erneut
abgewiesen. Bereits bestellte Lieferungen und Rechnungen bleiben bearbeitbar;
es wird nichts automatisch storniert oder geloescht. Die UI sperrt Wiederholungen
nach unbestaetigtem Ergebnis bis zur Bestandspruefung. Allgemeine Namens-,
Einheiten- und Preisaenderungen sowie Loeschungen sind weiterhin nicht enthalten.

Als naechster Schritt am 03.09.2026 sind zentrale Artikelpreisvorgaben durch
Admins aenderbar. `Preis ändern` verlangt einen anderen Nettopreis (ab null,
maximal vier Nachkommastellen), einen Grund und eine ausdrueckliche Bestaetigung.
Der Server prueft Mandant, Adminrecht, aktive Schreibfreigabe und den exakten
`updatedAt`-Stand; parallele/veraltete Aenderungen werden abgewiesen. Nur
`InventoryItem.unitPrice` und dessen monotoner Revisionstoken werden veraendert.
Das Audit speichert alten/neuen Preis und Begruendung atomar. Bestell- und
Rechnungspositionen, Belegbetraege, Einheiten und Lagerzahlen bleiben erhalten.
Neu geladene Bestelloptionen liefern den aktuellen Preis als pruefbare Vorgabe;
bereits offene Bestellformulare werden nicht still angepasst. Die Aenderung ist
keine nachtraegliche Neukalkulation und keine automatische Aenderung eines
Angebots. Unbestaetigte Antworten sperren Wiederholung bis zur Bestandspruefung.
Namens-/Einheitenaenderungen und Loeschungen bleiben separat offen.

Die bereits protokollierten Stammdatenereignisse sind jetzt fuer Admins direkt
am Lieferanten/Artikel unter `Historie` sichtbar. Angezeigt werden Anlage,
Status- und Preiswechsel mit Zeitpunkt, protokollierter Bearbeiter-ID/Rolle,
Vorher-/Nachherwert und Begruendung. Ein fehlender historischer Wert wird als
nicht dokumentiert gekennzeichnet; importierte Stammdaten ohne Einzelereignisse
erhalten keine erfundene Historie. Die Abfrage ist nur lesend, strikt auf Firma,
Datensatz und passende Ereignistypen begrenzt und liefert keine rohen Payloads.
Je Seite werden 20 Eintraege geladen; ein stabiler Zeitpunkt/ID-Cursor erlaubt
das Nachladen aelterer Ereignisse auch bei identischen Zeitpunkten. Ladefehler
erhalten bereits geladene Seiten. Verspaetete Antworten eines zuvor geoeffneten
Datensatzes werden ignoriert. Im schreibgeschuetzten Serverpilot koennen Admins
Stammdaten und Historie ansehen, aber weder anlegen noch Status/Preis aendern.

Der zentrale Einkauf besitzt jetzt eine nur lesende Rechnungspruefansicht
`Abgleich ansehen`. Sie zeigt je Rechnungsposition bestellte/gelieferte Mengen,
Mengen anderer nicht abgelehnter Rechnungen, verbleibenden Wareneingang und die
aktuelle Rechnungsmenge. Bestell- und Rechnungspreis, Preisabweichung und die
bestehende Zwei-Prozent-Toleranz werden getrennt ausgewiesen. Die betrachtete
Rechnung wird aus den Vergleichsrechnungen ausgeschlossen. Der Server liest
einen konsistenten Repeatable-Read-Stand mit Bestell-/Rechnungsrevision und
berechnet die heutige Diagnose, ohne einen Beleg oder das Audit zu aendern.
Gespeicherter Pruefstatus und aktueller Vergleich sind bewusst getrennt; spaetere
Lieferungen oder Teilrechnungen koennen Unterschiede erklaeren. Dies ist keine
Rekonstruktion des damaligen Pruefstands und keine automatische Freigabe oder
Statusaktualisierung. Bei verschiedenen Waehrungen und mehrfacher Zuordnung
derselben Bestellposition wird kein automatisches Gesamtergebnis ausgegeben.
Ein Bestellpreis null erhaelt keinen erfundenen Prozentwert. Admin,
Projektleitung und Team koennen lesen, auch im schreibgeschuetzten Pilot;
Gast und fremde Mandanten werden serverseitig abgewiesen.

Die zentrale Rechnungsfreigabe vertraut jetzt nicht mehr auf diesen gespeicherten
Pruefstatus. Unter derselben mandantenweiten Schreibsperre liest sie Rechnung,
Bestellung, aktuelle Wareneingaenge und alle anderen nicht abgelehnten Rechnungen
neu und berechnet den Abgleich atomar. Eine inzwischen belegte Liefermenge wird
auch dann mit HTTP 409 gesperrt, wenn der Beleg zuvor `MATCHED` war. Verschiedene
Waehrungen oder doppelte Bestellpositionszuordnungen liefern keine unsichere
Freigabe. Aktuelle Preisabweichungen ueber zwei Prozent bleiben Admins vorbehalten.
Bei Erfolg speichert der Server den aktuellen Pruefstatus und auditiert alten und
neuen Status, Bestellrevision und einen etwaigen Preisabweichungs-Override. Die
Oberflaeche bietet die erneute Serverpruefung auch fuer zuvor gesperrte Rechnungen
an, damit spaetere Wareneingaenge eine legitime Freigabe ermoeglichen; Teamprofile
erhalten weiterhin keine Freigabeaktion.

Fehlerhafte oder doppelte zentrale Lieferantenrechnungen koennen jetzt von Admins
und Projektleitungen kontrolliert abgelehnt werden. Der Dialog verlangt einen
Grund und eine ausdrueckliche Bestaetigung; nach jeder Textaenderung muss erneut
bestaetigt werden. Der Server prueft separates Ablehnungsrecht, Mandant, aktive
Schreibfreigabe, exakte Belegrevision und den Status `PENDING_REVIEW`. Rechnung
und Positionen werden nicht geloescht. Stattdessen wechselt der Beleg versioniert
auf `REJECTED`, und alter/neuer Status, Pruefstatus, Grund, Bearbeiter und Revision
werden in derselben Transaktion auditiert. Dadurch belegt die Rechnung bei
spaeteren Drei-Wege-Abgleichen keine Liefermenge mehr. Teamprofile koennen
Rechnungen weiterhin erfassen und pruefen, aber weder freigeben noch ablehnen.
Bei einer unbestaetigten Serverantwort bleibt ein zweiter Versuch bis zum
expliziten Neuladen gesperrt.

Admins und Projektleitungen koennen die zentrale Rechnungshistorie nun direkt
am Beleg oeffnen, auch im schreibgeschuetzten Serverpilot. Die Historie zeigt
Erfassung, Freigabe, Ablehnung und Zahlungskennzeichnung mit protokolliertem
Zeitpunkt, Bearbeiter-ID/Rolle, Status- und Revisionswechsel, Pruefstatus,
gepruefter Bestellrevision, Admin-Preisentscheidung und Ablehnungsgrund, soweit
diese Fakten tatsaechlich protokolliert wurden. Importierte Altbelege ohne
Einzelereignisse erhalten keine erfundenen Angaben. Der Server liefert hoechstens
20 Eintraege je Seite in stabiler Zeitpunkt/ID-Reihenfolge und prueft Cursor
gegen Firma, Rechnung und erlaubte Ereignistypen. Roh-Payloads und fachfremde
Auditereignisse bleiben verborgen; das Lesen veraendert weder Beleg noch Audit.
Team und Gast erhalten keinen Zugriff auf Bearbeiter- und Entscheidungsverlauf.

Offene zentrale Bestellanforderungen koennen jetzt durch Admin oder
Projektleitung abgelehnt werden. Pflichtgrund, erneute Bestaetigung nach jeder
Textaenderung, separates Rollenrecht, Mandant, aktive Schreibfreigabe und exakte
Bestellrevision werden serverseitig geprueft. Nur `PENDING_APPROVAL` ist zulaessig.
Bestellung und Positionen bleiben erhalten; Status, Revision, Bearbeiter und Grund
werden atomar auditiert. Es entsteht weder eine Lieferantennachricht noch eine
Lager- oder Rechnungsbuchung. Teamprofile sehen Freigabe und Ablehnung nicht.
Zusaetzlich akzeptiert der Rechnungsanlage-Endpunkt jetzt nur noch tatsaechlich
bestellte, teilweise gelieferte oder vollstaendig gelieferte Bestellungen.
Direkte API-Aufrufe fuer beantragte, abgelehnte oder stornierte Bestellungen
scheitern geschlossen, auch wenn die lokale Oberflaeche sie ohnehin nicht anbot.

Noch nicht belieferte oder berechnete Bestellungen im Status `APPROVED` oder
`ORDERED` koennen nun durch Admin oder Projektleitung begruendet storniert werden.
Der Server prueft Bestellrevision und Pflichtbestaetigung unter der gemeinsamen
Schreibsperre und verweigert das Storno, sobald ein Wareneingang, eine empfangene
Positionsmenge oder irgendeine Lieferantenrechnung existiert. Damit bleibt die
Belegkette auch bei spaeter abgelehnten Rechnungen nachvollziehbar. Das Storno
loescht nichts, versendet nichts und schreibt Status, Revision, Bearbeiter und
Grund atomar ins Audit. Die UI kennzeichnet vorhandene Folgebelege und deaktiviert
die Aktion bereits sichtbar; die Serverpruefung bleibt massgeblich.

Admins und Projektleitungen koennen ausserdem die Bestellhistorie im Schreib- und
Lesebetrieb oeffnen. Anlage, Freigabe, Ablehnung und Storno werden mit Zeitpunkt,
Bearbeiter, Status-/Revisionswechsel und dokumentiertem Grund dargestellt. Die
Abfrage ist mandanten- und bestellgebunden, auf erlaubte Ereignisse beschraenkt,
mit stabilen 20er-Seiten versehen und gibt keine Roh-Payloads aus. Team und Gast
erhalten weder Bestellhistorie noch Freigabe-, Ablehnungs- oder Stornoaktionen.

Aktive zentrale Bestellungen koennen jetzt kontrolliert neu terminiert werden.
Admin und Projektleitung duerfen den erwarteten Liefertermin fuer `APPROVED`,
`ORDERED` und `PARTIALLY_RECEIVED` aendern oder bewusst entfernen. Pflichtgrund,
explizite Bestaetigung, Mandant, aktive Schreibfreigabe und exakte Revision werden
serverseitig geprueft; unveraenderte Termine und geschlossene Status scheitern mit
Konflikt. Termin und Revision werden atomar aktualisiert und der alte/neue Termin
erscheint in der bestehenden Bestellhistorie. Status, Mengen, Preise und Folgebelege
bleiben unveraendert; eine Lieferantennachricht wird nicht automatisch versendet.

Bestellmengen und Nettopreise koennen fuer noch nicht belieferte und nicht
berechnete Bestellungen in `APPROVED` oder `ORDERED` als kontrollierter Nachtrag
geaendert werden. Admin/Projektleitung muessen alle vorhandenen Positionen, die
aktuelle Revision, Pflichtgrund und exakte Bestaetigung uebermitteln. Der Server
verhindert fehlende, fremde oder doppelte Positionen, validiert Mengen und Preise,
berechnet Positions- und Bestellwerte selbst und schreibt nur echte Aenderungen.
Sobald Wareneingang, empfangene Menge oder irgendeine Lieferantenrechnung existiert,
ist der Nachtrag gesperrt. Die Historie zeigt alten/neuen Gesamtwert und pro
geaenderter Position Artikel, Menge und Preis; Roh-Auditdaten bleiben verborgen.

Zusaetzlicher Bedarf wird jetzt als verknuepfte Nachbestellung statt als
Ueberschreiben des Ursprungsbelegs erfasst. Fuer `ORDERED`, `PARTIALLY_RECEIVED`
und `RECEIVED` koennen Admin/Projektleitung 1-100 neue Artikelpositionen mit
Pflichtgrund und Bestaetigung anlegen. Lieferant, Projekt, Waehrung und Kostenstelle
werden geerbt; der neue Beleg startet erneut in `PENDING_APPROVAL`. Ausgangsrevision
und Kindbeleg werden atomar geschrieben, sodass parallele Doppelanlage mit derselben
Revision scheitert. Eine neue mandantenbezogene Datenbank-Fremdschluesselbeziehung
haelt die Belegkette fest. UI und Historie zeigen Ausgangs- und Nachbestellungen
in beiden Richtungen; es wird keine Lieferantennachricht automatisch versendet.
