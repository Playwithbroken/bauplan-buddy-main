# Zentrale Kunden-Auftragsbestätigung und Rechnungsübernahme

Der fachliche Grundvertrag stammt vom 01.10.2026. Spaetere Nachweise stehen
einzeln datiert; alte Testzahlen beschreiben ihren damaligen Stand. Aktueller
Gesamtpruefstand: [Beta-Pruefprotokoll](BETA_TEST_GATE.md). Keine Produktionsfreigabe.

## Direkter Bedienweg und echte lokale Abnahme vom 29.10.2026

Der Link nach dem Erstellen eines zentralen AB-Entwurfs oeffnet direkt die
Registerkarte Auftragsbestaetigungen. Die Rechnungsseite verarbeitet nur
bekannte Registerkarten als Navigationshinweis und entfernt diesen danach.
Persoenliche Dichte/Hilfetexte und spaetere Registerwahl bleiben erhalten;
das gilt auch fuer einen Link innerhalb der bereits geoeffneten Seite.

Die reproduzierbaren Laborbefehle und ihr enger Umfang stehen im
[Backend-Einstieg](../backend/README.md). Der zentrale Nachweis wird im
[Beta-Pruefstand](BETA_TEST_GATE.md) gefuehrt; Details und Fehlversuche im
[Umsetzungsjournal](DIALOG_FENSTER_UND_ENTWUERFE.md#echte-lokale-belegkette-vom-29102026).
Der fruehere Test mit Service-Kontextheadern bleibt ein eigener Nachweis;
echte lokale JWT-/Gateway-Pruefung ist keine gehostete oder steuerrechtliche Freigabe.

## Mitarbeiteranzeige an Rechnungsfenstern, 04.11.2026

Die zentrale Rechnungspruefung und das Grunddatenfenster zeigen mit echter
Firmenanmeldung andere berechtigte Mitarbeiter am selben Rechnungsbeleg.
Namen kommen ausschliesslich aus User.firstName/lastName; keine E-Mail als
Ersatz. Der Gateway verifiziert JWT und aktive Firmenmitgliedschaft, der
Rechnungsdienst ordnet den Provider-Subject ueber supabaseId dem internen
User zu und prueft aktive Rolle/Firma erneut. Dieser Weg setzt den bestehenden
internen Dienst hinter dem authentifizierten Gateway voraus.

Eigene Sitzungsnonce, monotone Sequenz, viewing/editing und optional eine feste
aktive Bereichskennung sind die Clientangaben. Keine Preise, Notizen oder
geaenderten Feldinhalte. Der Server
stuft editing bei nicht mehr ergaenzbarem Beleg auf viewing zurueck. Andere
Firmen, fremde Sitzungen und Rollen ohne Rechnungspruefrecht bleiben gesperrt.
Mehrere Fenster desselben Mitarbeiters erscheinen als eine Person.

Die additive InvoicePresenceLease-Tabelle ist kurzlebiger gemeinsamer Zustand,
kein Buchungs-/Revisionsverlauf. Datenbankzeit, 30 Sekunden Gueltigkeit und
fuenf Sekunden Erneuerung; maximal vier aktive Sitzungen je Mitarbeiter/Beleg.
Der eigene User-Datensatz und anschliessend die Sitzung werden kurz gesperrt,
damit parallele Anlage, Sequenzen und Schliessen eindeutig bleiben. Ein
Schliessnachweis verhindert das Wiederbeleben durch spaete Join-/Heartbeat-
Anfragen. Aeltere Zeilen werden nach 24 Stunden bei weiterer Nutzung bereinigt.
Zusammengesetzte Fremdschluessel binden Firma, Rechnung und internen User;
Loeschen von Rechnung/User raeumt deren reine Anwesenheitszeilen auf.

Die Oberflaeche verwirft alte Konto-/Belegantworten. Bei nicht bestaetigter
Verbindung oder zu alter Antwort zeigt sie Unsicherheit statt "niemand".
Versteckte/geschlossene Fenster melden sich bestmoeglich ab; bei Abbruch,
Abmeldung oder Prozessende greift spaetestens der kurze Ablauf. Bei zwischen-
zeitlicher Tokenaenderung kann die konservative Identitaetsgrenze den direkten
Schliessaufruf verwerfen; der Ablauf bleibt der Rueckfallweg.

Das ist eine Anwesenheitsanzeige, keine exklusive Sperre oder gemeinsame
Textbearbeitung. Der bestehende Versionskonflikt beim Grunddatenspeichern
bleibt massgeblich und behaelt eigene Eingaben bis zum ausdruecklichen
Abgleich/Schliessen. Angebote und Planung sind noch nicht angebunden.
Keine Finanzwerte, Rechenversion oder Rechnungsstatus durch
die Anzeige geaendert; keine Demo-Namen oder globale WebSocket-Demo aktiviert.
Migration und passender Dienst muessen vor dem Client bereitstehen. Lokale
Testmigration und Testpaket sind keine gehostete oder installierte Freigabe.

### Benannte aktive Eingabebereiche, 04.11.2026

Das Grunddatenfenster markiert fuenf zusammengehoerige Bereiche mit stabiler
Mitarbeiterfarbe und Profilname: Leistung, Kaeuferreferenz, Zahlung,
elektronische Adressen und Kontaktstelle. Tastaturfokus in einem Eingabefeld
meldet ausschliesslich service, buyer_reference, payment,
electronic_addresses oder seller_contact. Innerhalb eines Bereichs bleibt
die Kennung erhalten; beim Verlassen wird sie geloescht. Eingaben, Auswahl,
Cursorposition und Freitext werden nicht ueber diesen Kanal uebertragen.
Die Namensmarkierung ersetzt kein Eingabeelement und blockiert keine Bedienung.

API und additive Migration 20261104030000_invoice_presence_fields begrenzen
die Kennungen auf editing. Omission/null loescht den Bereich; alter V1-Client
ohne Bereichsdaten bleibt gueltig. Antworten duerfen die optionale Erweiterung
ebenfalls auslassen. Nicht mehr ergaenzbare Belege liefern viewing ohne
Bereich. Mehrere aktive Fenster desselben Mitarbeiters koennen verschiedene
Bereiche markieren; jede Bereichskennung hat ihren eigenen Ablauf. Die UI
zeigt nur frische bestaetigte Kennungen; Ausfall, Konto-/Belegwechsel und
veraltete Bestaetigung entfernen die Rahmen. Die 5s-Abfrage ist kein
sofortiges Live-Coediting. Keine exklusiven Feldsperren und keine appweite
Excel-aehnliche Zusammenarbeit. [Aktueller Pruefstand](BETA_TEST_GATE.md#letzter-dokumentierter-gesamtlauf).

## Gemeinsame Bearbeitung von Angebotsentwuerfen, 05.11.2026

Der zentrale Entwurfseditor zeigt andere berechtigte Mitarbeiter am selben
Angebot. Die Anzeige markiert Angebotsbezug, gespeicherte Positionen und
Konditionen. Neue lokale Positionen zeigen den gemeinsamen Positionsbereich.
Der Editor verwendet denselben frontendseitigen
Sitzungs-/Fokus-/Ablaufkern wie die Rechnungsfenster, mit einem eigenen
Angebotsadapter und eigener angebotsgebundener SQL-Sitzungstabelle.
Firmenanmeldung und aktuelle Angebotsrechte ADMIN/MANAGER/USER sind notwendig.
Keine Demo-Namen und keine Anwesenheit an unsynchronisierten lokalen Belegen.

Die additive Migration 20261104040000_quote_presence bindet Firma, Angebot
und internen User ueber zusammengesetzte Fremdschluessel. Profilname und
Mitgliedschaft kommen vom Server; Provider-Subject wird auf den internen User
abgebildet und nach der User-Sperre erneut geprueft. Anfragen enthalten nur
Sitzungsnonce, Modus, monotone Sequenz und optional reference, positions oder
conditions. Bei positions kann eine gespeicherte Positionskennung mitkommen.
Die Migration 20261105020000_quote_position_presence ergaenzt den SQL-Vertrag.
Die API prueft die Zuordnung zum Angebot und blendet geloeschte Positionen
aus. Unbekannte Kennungen, Werte und behauptete Namen/Firmen werden
abgewiesen. SQL begrenzt Kennungen ebenfalls auf editing. 30s Gueltigkeit,
5s Erneuerung, maximal vier eigene aktive Fenster je Angebot und geschlossene
Nonces gelten wie bei Rechnungen. Mehrere Fenster derselben Person koennen
verschiedene Bereiche mit eigenem Ablauf anzeigen.

Versendete/angenommene oder mit Projekt, AB, Versand, Folgerevision bzw.
aktiver Umwandlung geschuetzte Angebote liefern viewing ohne Bereich.
Die Anzeige erteilt kein Bearbeitungsrecht. Die bestehende verbindliche
updatedAt-Pruefung beim Speichern bleibt erhalten; eigene ungespeicherte
Eingaben werden beim Konflikt nicht durch fremde Werte ersetzt. Anwesenheit
aendert keine Angebotsversion, Mengen, Einzelpreise, Summen oder Belegketten.
Der Rahmen folgt beim Umsortieren der gespeicherten Positionskennung. Bei
Eingabefokus an einer gespeicherten Position kommt die Kennung fuer
Ueberschrift, Beschreibung, Menge, Einheit, Basispreis, Preisanpassung oder
Prozent hinzu. Die API behaelt den Positionsrahmen im Vertrag fuer aeltere
Clients und liefert den Feldrahmen als optionale Erweiterung.
[Aktueller Pruefstand](BETA_TEST_GATE.md#letzter-dokumentierter-gesamtlauf).

## E-Rechnungs-Grunddaten, 29.10.2026

### Externer XML-Prueflauf fuer Entwuerfe

Die Vorpruefung bietet jetzt „XML-Entwurf extern prüfen“. Ein GET bereitet
nur die Datengrundlage vor; erst der bewusste Klick erzeugt eine temporaere
UBL-XRechnung und startet den echten KoSIT-Validator. Der erste Umfang ist
auf EUR-Entwuerfe mit deutscher Aussteller-/Kundenanschrift, gespeicherter
deutscher Aussteller-USt-ID, vollstaendigen Grunddaten im Datenformat 2,
positiven Standardsteuersaetzen oder ausdruecklich bestaetigtem § 13b
und exakt passender generischer V1-Rechenversion oder gepruefter Format-1-
AB-Verknuepfung begrenzt. Mehrere positive Steuersaetze, Datum/Zeitraum,
Barzahlung und Ueberweisung sind technisch unterstuetzt. Alle Betraege,
Mengen und hochpraezisen Einheitspreise kommen aus dem geprueften Snapshot.
Altbelege ohne eindeutige Rechenbasis, andere Nullsteuerfaelle, Abschlaege und gespeicherte
Nachlass-/Zuschlagskontexte werden nicht stillschweigend umgerechnet.

Die USt-ID ist eine Grenze dieses ersten Ausgabewegs. Andere zulaessige
Unternehmenskennungen nach [BR-CO-26](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-CO-26/)
sind noch nicht angebunden; eine Steuernummer wird nicht als solche Kennung
umgedeutet. Das ist keine steuerliche Anwendbarkeits- oder USt-ID-Pruefung.
Aktueller Zielstand: XRechnung 3.0.2, KoSIT 1.6.3, Konfiguration 2026-08-31,
CEN-Regeln 1.3.16; offizielle [Versionen](https://xeinkauf.de/xrechnung/versionen-und-bundles/)
und [Konfiguration](https://github.com/itplr-kosit/validator-configuration-xrechnung/releases/tag/v2026-08-31)
am 29.10.2026 geprueft. Der bestehende hashgepruefte Validator-Adapter wird
ohne Beschaffungsrouter oder Mail-Worker wiederverwendet.

Der Anfrageschluessel bindet den gesamten generierten Inhalt, die gespeicherte
Rechenversion und Grunddatenrevision. Nach dem externen Lauf wird erneut
gelesen; jede relevante Aenderung verwirft das Ergebnis. Bei Fehlern wird
kein frueherer Erfolg stehen gelassen; neue Pruefung verlangt erneutes Laden.
Firmen-/Rollenwechsel und Schliessen verwerfen alte Antworten. Der Server
erlaubt nur einen externen Lauf zugleich, mit begrenzter Laufzeit und
Berichtsgroesse. Administratoren/Manager sehen Regelcodes und Klartext;
HTML und beliebig eingereichtes XML werden nicht verarbeitet oder angezeigt.

Dies ist bewusst ein **nicht gespeicherter Entwurfsprueflauf**. Er aendert
keine Rechnung und erzeugt weder Zahlung, Versandauftrag noch endgueltige
XML-Datei zum Herunterladen. Nach Schliessen/Neuladen ist der Erfolg weg.
XML-/Berichthashes und Zeit/Revision bezeichnen nur die geladene Datenkopie;
eine dauerhaft gespeicherte Ausgabe mit Abnahme-/Finalisierungsvertrag
bleibt offen. `exportAvailable: false`, `persisted: false`. Kein Backfill
und keine neue Tabellenmigration. Die allgemeine Daten-Vorpruefung behaelt
ohne gespeicherten finalen Nachweis `validation: NOT_RUN`.

### Ergaenzung: bestaetigtes § 13b im XML-Entwurf, 30.10.2026

Der Prueflauf unterstuetzt jetzt `REVERSE_CHARGE_13B`, wenn im gespeicherten
Beleg Nachweistext, bestaetigender Benutzer, gueltiger Bestaetigungszeitpunkt
und der Hinweis „Steuerschuldnerschaft des Leistungsempfängers“ vorliegen.
Alle gespeicherten Positionen muessen den Steuersatz 0 und die intakte
V1-Rechenversion den Steuerbetrag 0,00 haben. Keine neue steuerliche
Anwendbarkeitsentscheidung durch den Prueflauf.

Die XML-Positionen und die einzige Steueraufschluesselung verwenden `AE`.
Die Aufschluesselung enthaelt `VATEX-EU-AE` und den gespeicherten Hinweis.
Die Kunden-USt-ID wird aus dem eingefrorenen Beleg in die Kunden-Steuerkennung
uebernommen. Dieser erste deutsche Ausgabeweg verlangt deutsche USt-IDs
beider Seiten. Alternative erlaubte Unternehmenskennungen sind noch nicht
angebunden; das ist eine Implementierungsgrenze und keine allgemeine
Anforderung fuer alle rechtlich moeglichen Faelle. Formpruefung ist keine
Registrierungs-/Gueltigkeitspruefung der USt-ID oder des Nachweises.

Die vorhandene Datenbanksperre fuer V1-Rechnungen schuetzt auch Nachweistext,
Bestaetiger und Zeitpunkt vor nachtraeglicher Aenderung. Der Prueflauf
schwaecht diese Sperre nicht ab. Sein Fingerprint bindet diese drei Fakten
zusaetzlich; Unitproben weisen auch bei identischem XML unterschiedliche
Pruefstaende nach. Erlaubte neue Grunddatenrevisionen waehrend eines echten
Prueflaufs verwerfen weiterhin das Ergebnis mit 409. Aktuelle Stammdaten reparieren keinen alten Beleg ohne
gespeicherte Kundenkennung. Standard-0-Prozent wird auch bei einem Freitext
mit „steuerfrei“ oder „§ 13b“ nicht als `AE`, `E`, `Z` oder `O` geraten;
fuer diese weiteren Nullsteuerfaelle fehlt ein ausdruecklicher Datenvertrag.

Primaerregeln am 30.10.2026 geprueft:
[BR-AE-01](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-AE-01/),
[BR-AE-02](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-AE-02/),
[BR-AE-10](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-AE-10/),
[VATEX-Codeliste](https://docs.peppol.eu/poacc/billing/3.0/codelist/vatex/) und
[§ 14a Abs. 5 UStG](https://www.gesetze-im-internet.de/ustg_1980/__14a.html).
Der unveraenderte gepinnte KoSIT-Regelstand bleibt die technische Laufzeit.
Keine neue Migration, keine Ausgabe-/Archivierungsfreigabe und kein Versand.

### Ergaenzung: Rechnungen aus bestaetigten Auftragsbestaetigungen, 30.10.2026

Ein eigener nur lesender Adapter erkennt eine Rechnung ohne generischen
Rechensnapshot ausschliesslich an genau einer gespeicherten, fakturierten
AB-Verknuepfung. Format-1-Snapshot, Hash, Firma, Kunde, Projekt, Angebots-ID,
Rechnungs-ID und Versions-/Fakturierungsstand muessen passen. Metadaten allein
oder aktuelle Angebots-/Stammdaten aktivieren diesen Weg nicht.

Die Rechnung muss mit den eingefrorenen Aussteller-/Kundendaten samt
Bestellreferenzen uebereinstimmen. Jede Position wird ueber ihre gespeicherte
AB-Position zugeordnet; IDs/Positionen muessen eindeutig sein. Titel, Langtext,
Einheit, Originalmenge, hochpraeziser Preis und Steuersatz werden gegen die
AB geprueft. Summen und Positionsnetto werden mit dem unveraenderten AB-
Rechenvertrag geprueft. Unbekannte Konditionsmetadaten und dokumentweiter
Nachlass/Zuschlag bleiben gesperrt.

Die temporaere XML-Projektion heisst ORDER_CONFIRMATION_LINE_VAT_V1. Sie
uebernimmt die urspruengliche zeilenweise Steuer-Rundung einschliesslich
gespeichertem Steuerbetrag und bildet genau eine Steueraufschluesselung.
Sie schreibt keinen generischen Rechensnapshot und aendert weder AB noch
Rechnung. Der eigene generische V1-Rechnungskern bleibt unveraendert.
Bei unterschiedlichen Rundungsergebnissen wird kein Betrag still korrigiert.
Der echte externe Validator entscheidet ueber die Ausgabe; eine Abweisung
wird angezeigt und ist keine Buchungskorrektur.

Der Unterschied ist mit echten KoSIT-Faellen belegt: Zwei Positionen zu
0,03 EUR behalten netto 0,06, Steuer 0,02 und brutto 0,08 EUR. Der gepinnte
Regelstand akzeptiert diese kleine Rundungsdifferenz. 300 solche Positionen
behalten netto 9,00, Steuer 3,00 und brutto 12,00 EUR; diese Ausgabe wird
mit BR-S-09 abgewiesen. Das sind technische synthetische Referenzfaelle,
keine allgemeine steuerliche Freigabe einer Rundungsmethode.
[BR-S-09](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-S-09/),
[BR-CO-14](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-CO-14/) und
[BR-CO-15](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-CO-15/)
wurden am 30.10.2026 mit den tatsaechlichen Berichten abgeglichen.

Der Fingerprint bindet auch AB-ID, AB-Version, Snapshot- und Fakturierungs-
Requesthash. Nach dem Lauf wird die gesamte gespeicherte Verknuepfung erneut
geprueft. Die normale Vorpruefung benennt den AB-Ursprung und die erhaltene
Rundung. Nur dieselben ADMIN-/MANAGER-Rechte, keine zusaetzliche Schreibaktion,
keine Migration oder Backfill, kein XML-Download oder dauerhafter Freigabestatus.

### Ergaenzung: dokumentweiter Nachlass und Zuschlag im XML-Entwurf, 04.11.2026

Die bisherige Konditionssperre ist fuer genau den geprueften Format-1-AB-Weg
erweitert. Ein gespeicherter fester oder prozentualer Dokumentnachlass bzw.
Zuschlag darf bei genau einem Steuersatz temporaer ausgegeben werden. Alle
bisherigen Verknuepfungs-, Identitaets-, Positions- und Summenpruefungen gelten
weiter. Der vollstaendige eingefrorene Konditionssatz muss mit dem bestehenden
AB-Rechenvertrag und den Konditionsmetadaten jeder Rechnungsposition passen.
Unbekannte Schluessel, abweichende Gruende/Basen/Betraege, gemischte Steuersaetze
und Konditionen ohne echte AB-Verknuepfung bleiben gesperrt.

Die nur lesende Projektion ORDER_CONFIRMATION_DOCUMENT_ADJUSTMENT_V1 behaelt
Originalpreise und Positionsnetto. Ein eigenes UBL-AllowanceCharge enthaelt
Richtung, Grund, Betrag und Steuerkategorie; prozentuale Konditionen zusaetzlich
Prozent und Ausgangsbasis. LineExtensionAmount bleibt die urspruengliche
Positionssumme, TaxExclusiveAmount ist der gespeicherte angepasste Nettobetrag.
AllowanceTotalAmount bzw. ChargeTotalAmount macht die Differenz ausdruecklich.
Die gespeicherte Steuer und Bruttosumme werden unveraendert uebernommen.

Entscheidend ist der vorhandene Rechenvertrag: Ohne Kondition gilt weiterhin
die zeilenweise Steuer-Rundung. Mit ausdruecklicher Kondition gilt die bereits
gespeicherte Dokumentberechnung. Zwei Positionen zu 0,03 EUR mit 5 Prozent
Nachlass behalten deshalb Nachlass 0,00, netto 0,06, Steuer 0,01 und brutto
0,07 EUR; der konditionslose Fall bleibt bei Steuer 0,02 und brutto 0,08 EUR.
Kein nachtraeglicher Wechsel des Rechnungsmodells, kein generischer Backfill.
Fuer AE gelten weiterhin die ausdruecklichen §-13b-Nachweise und Kennungen;
Standard-Nullsteuer wird nicht aus Text geraten.

Primaerregeln am 04.11.2026 abgeglichen:
[AllowanceCharge](https://docs.peppol.eu/poacc/billing/3.0/syntax/ubl-invoice/cac-AllowanceCharge/),
[BR-CO-13](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-CO-13/),
[BR-S-08](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-S-08/) und
[BR-AE-08](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-AE-08/).
Unveraenderte gepinnte Validatorlaufzeit. Quellrevision und Hash bleiben im
Prueffingerprint; Quellaenderungen verwerfen den laufenden Nachweis. Die
Vorpruefung erklaert die gespeicherte Kondition, behaelt aber NOT_RUN und
exportAvailable:false. Kein finaler XML-Download, gespeicherter Freigabestatus,
Versand oder neue Migration. Ausgefuehrter Korpus und echte Web-/Windows-
Belegketten stehen im [aktuellen gezielten Nachlauf](BETA_TEST_GATE.md#aktueller-gezielter-nachlauf-ab-konditionen-im-xml-entwurf--04112026).

### Ergaenzung: gespeicherte XML-Pruefkopien, 04.11.2026

Ein eigener bewusster Speichervorgang ergaenzt den bisherigen fluechtigen
Prueflauf. Er erzeugt den XML-Entwurf ausschliesslich aus den gespeicherten
Belegdaten und startet KoSIT erneut. Nur eine akzeptierte Ausgabe wird als
versionierte **Pruefkopie des Entwurfs** gespeichert, gemeinsam mit den exakten
XML-/HTML-Pruefberichten, dem gepinnten Regelstand, Zeitpunkt, Benutzer und
Quellfingerprint. Keine vom Client eingespeiste XML-Datei oder Freigabe.
Der allgemeine Vorpruefungsstatus bleibt NOT_RUN und exportAvailable:false;
dieser neue Nachweis ist ausdruecklich keine endgueltige Rechnungsfreigabe.

POST /invoices/:id/xml-artifacts verlangt den geladenen Fingerprint, einen
stabilen Idempotenzschluessel und SAVE_INVOICE_XML_CHECKPOINT. Erst nach
erfolgreicher externer Pruefung sperrt eine kurze SQL-Transaktion Rechnung
und verknuepfte AB, liest die Quelle erneut und legt die naechste Version an.
Quellaenderungen, vorhandene Zahlung/Versandauftrag, unpassende Konditionen
oder abgewiesene XML verhindern das Speichern. Der Java-Lauf haelt keine
lange Datenbanktransaktion offen. Wiederholung derselben Anforderung liest
dieselbe gespeicherte Version; fremde Rechnung oder veraenderter Inhalt
mit gleichem Schluessel werden verworfen. Ein verlorener Erfolg wird ueber
den Schluessel lesend gesucht, bevor derselbe Vorgang erneut versucht wird.

Die additive Migration 20261104010000_invoice_xml_artifact fuehrt eine eigene
Tabelle mit zusammengesetztem Firmen-/Rechnungs-Fremdschluessel ein. Ein
Datenbanktrigger sperrt Aendern/Loeschen und erzwingt fortlaufende Versionen
unter derselben Rechnungssperre. Keine Bestandsbelege umgeschrieben. Der
Nachweis bindet Metadaten und alle drei Binaerinhalte mit SHA-256; jeder
Download prueft sie erneut. Das erkennt Beschaedigung und abweichende
Zuordnung, ersetzt aber keinen Schutz vor einem Datenbankbesitzer, keine
revisionssichere Betriebs-/Backup-/Aufbewahrungsfreigabe.

GET /invoices/:id/xml-artifacts liest die letzten 20 Metadatensaetze oder
gezielt einen Speicherschluessel. Der Vergleich mit der aktuellen Quelle
kennzeichnet passende und fruehere Staende. Der Download ueber
/:id/xml-artifacts/:artifactId/document verlangt den Nachweishash und liefert
die unveraenderten gespeicherten XML-Bytes als Anhang mit Pruefkopie-Dateinamen,
auch fuer einen ausdruecklich angezeigten frueheren Stand. Keine neue
Generierung und kein neuer Validatorlauf beim Download. Die Oberflaeche
prueft zusaetzlich den XML-Hash und verwirft spaete Antworten nach Firmenwechsel.
Nur ADMIN/MANAGER; fremde Firmen sehen keinen Nachweis. Rohes Berichts-HTML
wird nicht angezeigt. Begrenzt auf 5 MiB XML und je 20 MiB Bericht; vorhandene
einzelne Validatorbelegung und Zeitgrenzen gelten weiterhin.

Die Belegbetraege, Rechenversion und der DRAFT-Status bleiben unveraendert.
Kein Versandauftrag, kein Mail-Worker und keine automatische Fakturierung.
Der endgueltige Ausgabe-/Freigabe-/Archivierungs- und Versandvertrag bleibt
ein eigener Schritt. Migration und Dienst muessen vor dem passenden Client
bereitstehen; eine gepruefte lokale Testmigration ist kein Produktionsrollout.

### Ergaenzung: elektronische Adressen und Kontaktstelle

Der optionale Bereich „Elektronische Rechnungsadressen und Kontaktstelle
ergänzen“ erfasst jetzt ausdruecklich vereinbarte Absender-/Empfaenger-E-Mail
sowie Name oder Abteilung, Telefonnummer und E-Mail der eigenen Kontaktstelle.
Die Ergaenzung muss vollstaendig sein und erneut bestaetigt werden. Beide
elektronischen Adressen werden mit Kennung `EM` gespeichert. Andere
Kennungsschemata, etwa Peppol-Teilnehmerkennungen, sind in diesem Schritt
nicht unterstuetzt; eine Leitweg-ID im Referenzfeld wird nicht umgedeutet.
Technische Einordnung von `EM`: [Information des Bundes zu BT-34/BT-49](https://e-rechnung-bund.de/standard-xrechnung-3-0-1/).
Das ist eine Feldzuordnung, keine aktuelle Profil-/Peppol- oder Normfreigabe.

Die Ergaenzung nutzt Datenformat 2 innerhalb derselben Revisionshistorie.
Datenformat 1 bleibt lesbar und wird nicht automatisch ergaenzt. Der Service
verhindert das Zurueckschreiben eines Datenformats ohne bereits gespeicherte
Kontaktdaten. Wiederholung eines frueheren erfolgreichen Versuchs liest die
aktuelle Revision; sie stellt keine alte Revision wieder her. Die bisherigen
Rechenversionen der Rechnung werden dadurch nicht geaendert. Keine weitere
Tabellenmigration ueber `20261029010000_invoice_einvoice_details` hinaus;
Shared-Paket, Service und Oberflaeche brauchen einen abgestimmten Upgrade-Stand.

Die formale Eingabepruefung unterstuetzt einfache ASCII-E-Mail-Adressen und
plausible Telefonnummern. Sie prueft weder Erreichbarkeit noch Kontoinhaber
oder Empfaengerregistrierung. Daten werden nicht aus aktuellen Stammdaten
geraten. Neue PDF-Ausgaben verwenden die unten beschriebene Druckversion;
XML-Ausgabe und externer Versand bleiben eigene Schritte.

### PDF-Ausgabe der gespeicherten Grunddaten

Der zentrale PDF-Download laedt jetzt die neueste intakte Grunddatenrevision
mit dem gespeicherten Aussteller. Neue Versand-Snapshots halten zusaetzlich
`presentation.invoiceDetailsVersion: 1` fest. Diese Druckversion gibt
Leistungsdatum/-zeitraum und Kaeuferreferenz nebeneinander aus. Zahlung und
gegebenenfalls Kontaktstelle/einzelne elektronische Rechnungsadressen folgen
unter den Summen in zwei Spalten. Lange Werte werden ohne Abschneiden
umgebrochen und bei Bedarf auf Folgeseiten fortgesetzt. Hoch-/Querformat,
Firmen-CI, Dokumenttexte und die sichtbare Briefpapierwahl bleiben verbunden.

Vorhandene Versand-Snapshots ohne Druckversion behalten den bisherigen
Inhalt und Aufbau, auch wenn Grunddaten darin bereits zu Audit-Zwecken
gespeichert waren. Alte Rechnungen ohne Grunddaten erhalten keine erfundenen
Leistungs-/Kontaktangaben. Falscher Datenhash, unpassende Beleg-IBAN,
fehlende Daten bei gesetzter Druckversion oder unbekannte Druckversion
blockieren die Ausgabe. Preise, Positionen, Steuern und Summen werden nicht
veraendert. Keine Umschaltung vorhandener Rechenversionen und kein Backfill.

Die PDF-Ausgabe ist keine XRechnung und keine belegspezifische externe
Normvalidierung. Zwei synthetische Muster dienen der Layoutpruefung; der
[aktuelle Pruefstand](BETA_TEST_GATE.md#echte-lokale-pdf-grunddatenabnahme)
beschreibt den begrenzten Web-/Windows-Nachweis.

Unter Rechnungen → Mehr → „E-Rechnung: Daten prüfen“ oeffnet „Grunddaten
ergänzen“ einen getrennten Editor. ADMIN/MANAGER erfassen ein ausdrueckliches
Leistungsdatum oder einen vollstaendigen Zeitraum, die vom Kunden mitgeteilte
Kaeuferreferenz / Leitweg-ID und die Zahlungsart. Ueberweisung und
SEPA-Ueberweisung verwenden ausschliesslich die gueltige IBAN des gespeicherten
Rechnungsausstellers; Barzahlung verlangt keine IBAN und erzeugt keinen
Zahlungseingang. Bestellnummer, Ansprechpartner, Rechnungsdatum und aktuelle
Stammdaten werden nicht als Ersatz eingesetzt.

Jeder bewusste Speichervorgang braucht die Pruefbestaetigung und erzeugt eine
unveraenderbare Version. Erwartete Version, Versuchsschluessel, Firmen- und
Rollengrenzen sichern den Schreibweg. Nach unbestaetigtem Speichern bleiben
Eingaben erhalten und gesperrt; „Gespeicherten Stand prüfen“ liest den
Serverstand ohne erneuten Schreibversuch. Bei nicht erfolgreicher Abfrage
bleibt die Sperre erhalten. Ungespeicherte Eingaben loesen die gemeinsame
Schliesswarnung aus; Firmenwechsel verwerfen ueberholte Antworten.

Nur EUR-Entwuerfe ohne bisherigen Versandauftrag sind ergaenzbar. Der
Versandauftrag und die Grunddatenerfassung sperren dieselbe Rechnungszeile;
sein Snapshot haelt die dazugehoerige Grunddatenversion mit Hash fest.
Fruehere Versionen bleiben erhalten. Originalpositionen, Preise, Steuern,
Summen und Zahlungsstand werden nicht nachberechnet oder veraendert.

Die Vorpruefung liest diese gespeicherten Angaben, einschliesslich der
elektronischen Adressen und Kontaktstelle aus Datenformat 2. Sie erzeugt
keine Normfreigabe: Weitere Kennungsschemata, der zentrale
XML-/Steuerkategorien-/Rechenversionsvertrag und externe belegspezifische
Validierung fehlen weiterhin. Der Editor weist auf die neue PDF-Ausgabe
und die weiterhin gesperrte XML-/Normfreigabe hin. Kein Backfill vorhandener Rechnungen.
Neue Migration `20261029010000_invoice_einvoice_details` sowie Datenbankclient,
Service und Oberflaeche gemeinsam ausrollen; kein Upgrade einer bestehenden
Firma durch diesen lokalen Entwicklungsschritt.

## Bedienweg

1. Bei einem angenommenen, zentral gespeicherten Angebot „Auftragsbestätigung“ auswählen. Lokale Musterangebote besitzen keine zentrale ID und werden nicht ersatzweise übernommen.
2. Belegdatum, optionalen Liefer-/Leistungstermin, Bestellnummer des Kunden, „Ihr Zeichen / Ansprechpartner“, Konditionen und Steuerbehandlung ausdrücklich prüfen. Die zentrale Quote speichert derzeit keine vollständigen Angebotsbedingungen und keinen eigenständigen globalen Rabatt-/Steuerstand. Fehlende Bedingungen werden nicht erfunden oder als automatisch übernommen behauptet. Der Steuermodus eines bereits erfolgreich versendeten zentralen Angebots muss passen.
3. Zentralen Entwurf erstellen. Positionen, Mengen, Verkaufspreise, Steuer, Summen, Rechnungs-/Lieferanschrift, Aussteller und CI werden unveränderlich gespeichert. Keine internen Katalogkosten im Kundenbeleg.
4. Unter Rechnungen → Kunden-Auftragsbestätigungen den Stand prüfen, PDF in A4 Hoch-/Querformat herunterladen und ausdrücklich freigeben. Das Angebot darf sich zwischen Übernahme und Freigabe nicht inhaltlich geändert haben.
5. Für die Rechnung muss das zu diesem Angebot gehörige zentrale Projekt existieren; gegebenenfalls zuerst die vorhandene Angebots-Projektumwandlung verwenden. Projekt, Datum, Fälligkeit, vollständige Leistung und bisherige Abrechnung prüfen. Bei § 13b Anwendbarkeit gesondert bestätigen und Nachweisgrundlage angeben.
6. „Vollständigen Rechnungsentwurf erstellen“ übernimmt den freigegebenen Stand ohne erneutes Abtippen. Die verknüpfte Rechnung erscheint in der bestehenden Rechnungsübersicht als DRAFT. Erzeugung/Freigabe sind kein E-Mail-Versand.

## Nicht bestaetigte Speicherversuche vom 29.10.2026

Bei einem nicht bestaetigten Erstellen, Freigeben oder Abrechnen sperrt die
Oberflaeche weitere Schreibversuche und die betroffenen Eingaben. Die Angaben
bleiben sichtbar. „Gespeicherten Stand prüfen“ liest ausschliesslich die
zentralen AB-Daten zu diesem Angebot und uebernimmt den vorhandenen Stand.
Eine bereits verknuepfte Rechnung wird angezeigt und die Rechnungsuebersicht
aktualisiert; dabei wird weder neu gespeichert noch versendet.

Scheitert die Abfrage oder fehlt ein schon bekannter Beleg, bleibt die
Uebernahme gesperrt. Bei einer erfolgreichen unveraenderten Rueckmeldung
ist eine erneute bewusste Pruefung erforderlich. Wird nach unbestaetigter
Neuanlage noch kein AB gefunden, bleiben die Eingaben und derselbe
Versuchsschluessel erhalten; erneutes Erstellen erfordert neue Bestaetigung.
Die leere Abfrage beweist keinen Abbruch einer moeglicherweise noch laufenden
Transaktion. Die bestehenden Serversperren, Versions- und Wiederholregeln
bleiben deshalb die verbindliche Absicherung.

Eine bekannte ungeklaerte Freigabe/Abrechnung bleibt auch nach Schliessen,
Listenaktualisierung und erneutem Oeffnen des Details gesperrt. Ein vollstaendiges
Neuladen liest den zentralen Stand regulaer neu; die Sperrliste ist keine
Offline-Warteschlange. Firmen-/Rechtewechsel verwerfen alte Pruefantworten.
Nachweise und Grenzen: [Pruefprotokoll](BETA_TEST_GATE.md) und
[Umsetzungsjournal](DIALOG_FENSTER_UND_ENTWUERFE.md#unbestaetigte-speichervorgaenge-vom-29102026).

## Technische Steuer- und Konditionsfaelle vom 29.10.2026

Bei Standard-0-Prozent verlangt jetzt auch das Formular vor dem ersten
Speicherversuch einen Steuerhinweis. Ungueltiger Steuersatz bzw. fehlender
Hinweis halten die Erstellung gesperrt. Eine Aenderung erfordert neue
Pruefbestaetigung. § 13b bleibt ein eigener Modus; die Rechnungsuebernahme
verlangt die Nachweisangabe, eine ausdrueckliche Anwendbarkeitsbestaetigung
und danach die erneute Gesamtbelegpruefung. Es wird keine Bescheinigung
automatisch validiert und keine Steuerbefreiung aus einer Freitextlaenge abgeleitet.

Technische Referenzfaelle mit echtem JWT in Browser und separatem Windows-
Paket sind im [Pruefstand](BETA_TEST_GATE.md#technische-rechnungs-sonderfallabnahme)
belegt. Unterstuetzt wird in dieser Kette weiterhin genau ein Steuersatz je
EUR-Beleg. Mischsteuervorgaben werden nicht still uebernommen.
Ohne Belegkondition bleibt die bisherige zeilenweise Steuerrundung erhalten;
mit Belegkondition wird die Steuer auf die angepasste Gesamtbasis des einen
Satzes berechnet. Gespeicherte Kalkulationspreise werden nicht auf zwei
Stellen zurueckgeschrieben. Bestehende Belege werden nicht nachtraeglich
mit einer anderen Rechenregel neu bewertet.

Die zentrale Vorpruefung gibt keinen XML-Export frei. Standard-0-Prozent mit
manuellem Hinweis ist noch keine eindeutig codierte XML-Steuerkategorie.
Kategorie, passende Rechenversion und Normvalidierung muessen vor der
zentralen E-Rechnungsausgabe gesondert festgelegt und fachlich abgenommen werden.

## Schutzmechanismen

- Eigenes `CustomerOrderConfirmation`-Modell, nicht die Lieferanten-Auftragsbestätigung des Einkaufs.
- Ein AB-Beleg pro Quote; firmenbezogene Jahresnummer AB-YYYY-NNNNN. Gleiche Nummer in unterschiedlichen Firmen zulässig.
- Transaktionen und Sperren für Angebotsstand, Zustandswechsel, Nummern und Rechnungsübernahme. Gleiche Anfragen werden nach Parallelklick oder verlorener Erfolgsantwort wiederverwendet, abweichender Inhalt als Konflikt abgewiesen.
- DRAFT → CONFIRMED → INVOICED mit Version und Freigabeakteur/-zeit. Inhalt und Freigabemetadaten unveränderlich, kein Löschen.
- Zusammengesetzte Firmen-Fremdschlüssel und zusätzliche Quote/Kunde/Projekt/Rechnung-Schutzschlüssel: Nachträgliche Neuzuordnung eines Elternbelegs kann die Kette nicht still einer anderen Firma, einem anderen Kunden oder Angebot zuweisen.
- Nur ADMIN/MANAGER dürfen ABs samt Preisen lesen, erstellen, freigeben, abrechnen und herunterladen. Feinere konfigurierbare Einzelrechte bleiben offen; keine behauptete globale Korrektur aller Preisrechte in anderen Modulen.
- Spätere Katalog-, Firmen-, Kunden-, Adress- und Angebotsänderungen ändern nach AB-Freigabe die übernommenen Rechnungsdaten nicht.
- Decimal: Netto je Position auf Cent HALF_UP, Steuer je gerundeter Position auf Cent HALF_UP. Positive Mengen bis acht, nichtnegative Einheitspreise bis vier Nachkommastellen; EUR, maximal 500 Positionen. Weicht die Angebotssumme von der gerundeten Positionssumme ab, wird die Übernahme zur Prüfung gesperrt. Die AB-Anzeige formatiert Dezimalstrings direkt ohne JavaScript-Number-Präzisionsverlust. Im PDF werden Geldwerte auf Nutzerwunsch nur zur Anzeige auf zwei Stellen HALF_UP gerundet; gespeicherte Kalkulationswerte und Mengenpräzision bleiben unverändert.
- Rechnungspositionen erhalten AB-ID/Nummer und explizite Positionsmetadaten; Darstellung und Versandvorbereitung sortieren diese, statt Datenbankabfragereihenfolge vorauszusetzen.
- Jede vorhandene, nicht stornierte Projekt-Rechnung sperrt eine erneute vollständige Abrechnung. Die ältere allgemeine Rechnungserstellung darf den AB-Weg nicht umgehen. Arbeitszettel-Zusatzleistungen benötigen weiterhin eigenen fachlich geprüften Bezug.
- § 13b ist ein gesonderter Modus, nicht nur Nullprozent. Nachweis und bewusste Bestätigung bei Rechnungsübernahme zwingend; keine automatische steuerliche Fachentscheidung/Zertifizierung.

## Druck und CI

Briefkopf mit Weißraum, gestapelter Adresse, Trennlinien, kompakter Tabelle und wiederholtem Tabellenkopf; mehrseitige Belege mit Firmenfuß und Seitenzahlen. Gespeicherte Primärfarbe, Firmenname und Dokumentfuß werden verwendet; eingebettete PNG-/JPEG-Logos ohne Netzwerkzugriff. WebP wird von diesem PDFKit-Weg noch nicht gerendert; für diesen Pilotweg PNG/JPEG verwenden. Freie Layoutgestaltung und übrige CI-Optionen bleiben offen.

Synthetische Muster: `output/pdf/Auftragsbestaetigung-Muster-portrait.pdf` und `...-landscape.pdf`, ursprünglich zwei beziehungsweise drei Seiten; intern vierstelliger Einheitspreis, unterschiedliche Rechnungs-/Lieferadresse, Entwurfskennzeichnung. Ursprünglich alle fünf gerenderten Seiten visuell geprüft; keine echten Steuerdaten. Auf Nutzerwunsch zeigt der AB-PDF-Renderer Geldwerte inzwischen auf genau zwei Nachkommastellen gerundet (z. B. 185,57 €). Mengen und gespeicherte Kalkulationspreise bleiben unverändert präzise. Das kommentierte Hochformat-Muster wurde erneut mit getrennten Positionsüberschriften/Langtexten erzeugt und hat jetzt drei Seiten; das vorhandene Querformat-Muster ist noch der frühere Prüfstand.

## Kundenreferenzen pro Auftrag (01.10.2026)

- Im Erstellungsdialog sind `customerOrderNumber` (maximal 100 Zeichen) und `customerReference` (maximal 150 Zeichen) optional eingebbar. Keine Änderung des Kundenstamms, keine erfundenen Standardwerte. Einzeilige, getrimmte Texte; Steuer-/Zeilenumbruchzeichen und Überlängen werden serverseitig abgewiesen.
- Beide Angaben gehören zum unveränderlichen AB-Snapshot und dessen Hash. Ein wiederholter Erstellungsversuch mit anderer Referenz ist ein Konflikt. Änderung im Dialog setzt die Prüfbestätigung zurück; Firmen-/Angebotswechsel leert die Eingaben.
- Bei der vollständigen Rechnungsübernahme werden die Referenzen aus dem bestätigten AB-Snapshot in `Invoice.customerSnapshot` kopiert. Der Client darf dabei keine neue Referenz überschreiben. Rechnungsliste, PDF und Versand-Snapshot/E-Mail-Text verwenden den gespeicherten Stand. Keine automatische E-Mail.
- Die Belegprüfung zeigt die Referenzen nur lesend. Digitale AB-PDFs drucken sie rechts unter dem Firmenkontakt neben Titel/Belegnummer; bei Briefpapier rechts neben der Empfängeranschrift. Rechnungs-PDFs zeigen sie im Kopf vor den Rechnungsmetadaten. Lange Texte umbrechen ohne Anschriften/Positionen zu überlagern.
- Leere Angaben werden nicht in normalisierte Anfragen/Snapshots eingefügt: ältere Belege und ihre Hashes bleiben gültig und erhalten keine Leerlabels. Es werden keine bestehenden Belege nachträglich verändert. Diese Felder verwenden vorhandene JSON-Spalten und benötigen keine zusätzliche Schema-Migration; die bereits dokumentierte Aktivierung des zentralen Belegablaufs bleibt erforderlich.
- Der Datenbanktrigger schützt den AB-Inhalt; diese Ergänzung führt keinen neuen allgemeinen Unveränderlichkeitstrigger für `Invoice.customerSnapshot` ein. Direkte Datenbankadministration ist kein regulärer Bearbeitungsweg. Historische Versand-Snapshots werden nicht neu zusammengestellt.
- Noch nicht in lokalen Altbelegen, Angebot/Lieferschein oder E-Rechnungs-XML erfasst bzw. weitergereicht; keine Behauptung einer vollständigen elektronischen Bestellreferenz-Kette.

Prüfung der Kundenreferenzen vor der Positionsüberschriften-Ergänzung: Invoice-Service-Build und 29 Tests, 105 Frontend-Suites / 653 Tests, Beta-Typecheck, Web-Build und gezielter Lint erfolgreich. HTTP-/PostgreSQL-Labortest prüft Übernahme, API-Ausgabe, Wiederholkonflikte, unerlaubte Übernahme-Overrides und echte AB-/Rechnungs-PDF-Inhalte; eigene Testdatenbank danach entfernt. PDF-Textprüfung verwendet `pdftotext` oder eine über `CUSTOMER_REFERENCE_QA_PYTHON` angegebene Python-Laufzeit mit pdfplumber (hier gebündelte Codex-Laufzeit). Keine bestehende Firma migriert, kein Installer neu gebaut/veröffentlicht.

Damals geprüfte PDF-Regression: 24 synthetische Scratch-PDFs für AB/Rechnung × kurze/maximal lange/fehlende Referenzen × Hoch-/Querformat × digital/Briefpapier sowie das Hochformat-Muster: 25 PDFs / 59 Seiten. Texte, optionale Auslassung, A4-Abmessungen, Druckränder und zwei Geldnachkommastellen automatisch geprüft; alle Seiten gerendert und visuell geprüft. Das finale Muster hatte zu diesem Prüfstand zwei Seiten mit unveränderten Gesamtsummen; seit der Positionsüberschriften-Ergänzung sind es drei Seiten. Reproduzierbar aus `backend`: `pnpm exec tsx scripts/generate-customer-order-pdf-qa.ts --orientation portrait --references-qa`; danach Poppler rendern und `scripts/verify-customer-reference-pdfs.py` mit PDF/Pillow-Laufzeit ausführen. Das vorhandene finale Querformat-Muster bleibt bewusst der frühere Prüfstand; Querformatvarianten wurden als temporäre Regression geprüft.

## Positionsüberschrift und Langtext (02.10.2026)

- Im Angebotsdialog → „Position hinzufügen“ gibt es eine optionale Positionsüberschrift (150 Zeichen, einzeilig) und ein mehrzeiliges Beschreibungsfeld für den Langtext (maximal 4.000 Zeichen). Über „Position … bearbeiten“ lassen sich beide Texte erneut öffnen; eine Überschrift kann entfernt werden. Bestehende Positionen bleiben ohne erfundene Überschrift gültig.
- Die Überschrift wird getrennt als `QuoteItem.metadata.positionTitle` gespeichert und in der Quote-API als `title` ausgegeben. Die neue Quote-Eingabe prüft Textgrenzen; PATCH ohne neue Positionen erhält gespeicherte Überschriften. Die ausdrückliche Ersetzung einer Position ohne `title` entfernt deren Überschrift.
- Die zentrale AB friert `lines[].title` und `description` ein. Änderungen allein an Überschrift oder Langtext sind Bestandteil der Quell-/Snapshot-Hashprüfung. Die Vollabrechnung übernimmt die gespeicherte Überschrift in `InvoiceItem.metadata`; Rechnungs-API und Versand-Snapshot verwenden diesen Stand. Kein automatischer E-Mail-Versand.
- Angebots-PDFs (lokal und zentral), zentrale AB-/Rechnungs-PDFs drucken die Überschrift fett und den Langtext normal darunter innerhalb derselben Tabellenposition. Lange Positionen laufen explizit über Folgeseiten mit wiederholtem Tabellenkopf weiter; Überschrift und erste Langtextzeile bleiben zusammen. Mengen, Preise und Positionssummen werden auf Folgeseiten nicht erneut ausgegeben. Der digitale lokale Seitenzähler wurde für sicheren Druck weiter nach innen gesetzt.
- Keine neue Schema-Migration für diese Texte; vorhandene JSON-Spalten werden verwendet. Historische AB-/Versand-Snapshots werden nicht neu geschrieben. Die Aktivierung der zuvor dokumentierten zentralen Belegkette bleibt erforderlich.
- Der Firmenkatalog unterstützt eigene Überschrift und Langtext; Migration und Prüfnachweise stehen im [Katalogstand](POSITION_CATALOG_AND_DOCUMENT_CHAIN.md). Die anschließende Erweiterung umfasst nun auch zentrale Arbeitszettel → Rechnungsentwurf sowie Angebot → zentralen Lieferschein: optionale Titel, 4.000-Zeichen-Texte und native Mehrseiten-PDFs. Ältere lokale Alternativwege und der unabhängige lokale Rechnungseditor sind nicht automatisch umgestellt. Noch kein neuer angemeldeter Gateway-/Browser-/installierter Desktop-Abnahmenachweis für diese Ergänzung.

Prüfung: Common-/Quote-/Invoice-Service-Build, 31 Invoice-Service-Tests und 42 Quote-Sicherheitstests; 105 Frontend-Suites / 656 Tests, Beta-Typecheck, Web-Build und gezielter Lint erfolgreich. Der HTTP-/PostgreSQL-Test `pnpm test:customer-order-chain` prüft Textlänge/Steuerzeichen, Übernahme, API-/PDF-Ausgabe und eingefrorene Texte nach Änderung des Quellangebots. Die eigene Labordatenbank wurde danach entfernt; keine vorhandene Firmendatenbank geändert und kein Installer gebaut/veröffentlicht.

PDF-Nachweis: 20 native synthetische PDFs (AB/Rechnung: kurze/lange Texte × Hoch-/Querformat × digital/Briefpapier; zentrales Angebot: kurze/lange Texte × Hoch-/Querformat), vier lokale Angebots-PDFs mit langem Text und das aktualisierte Hochformat-Muster: 25 PDFs / 58 Seiten. Alle Seiten gerendert und visuell geprüft; automatische Prüfung von Schriftgewicht, vollständigem Langtext, A4, Druckrändern, einmaligen Geldzellen und unveränderten Mustersummen. Temporäre PDF-/PNG-Dateien nach Prüfung entfernt.

Reproduktion: aus `backend` `pnpm exec tsx scripts/generate-customer-order-pdf-qa.ts --orientation portrait` und `pnpm exec tsx scripts/generate-position-text-pdf-qa.ts`; aus dem Repo `node backend/node_modules/tsx/dist/cli.mjs scripts/generate-local-position-text-qa.ts`. Alle Scratch-PDFs per `pdftoppm -png -r 90` unter ihrem Basisnamen in `tmp/pdfs/position-text-qa` rendern, das finale Muster als `Final` dort rendern, anschließend `scripts/verify-position-text-pdfs.py` mit PDF/Pillow-Laufzeit ausführen und alle gerenderten Seiten prüfen. Der bestehende Vite-Hinweis zum Terminservice ist nicht behoben.

## Historische Grundpruefung vom 01.10.2026

- `pnpm test:customer-order-chain`: echte HTTP-Router/Prisma in einer eigenen neuen lokalen Datenbank. Parallel-/Wiederholanfragen, zwei Firmen, gesperrte Rolle/fremde Belege, Versionen, Angebotsänderung, Rundungs-/Versandsteuerkonflikt, eingefrorene Daten, bestehende Rechnung, Legacy-Umgehung, §-13b-Nachweis und PDF in beiden Formaten geprüft. Eigene Datenbank danach entfernt.
- Invoice-Service: 21 Tests erfolgreich, einschließlich strikter Eingaben/Kalenderdaten, Nullsteuer/Reverse Charge, Decimal, Hash, Migration, Positionsreihenfolge und mehrseitiger PDFs.
- UI-Komponentenregression: echte API-Dialogweiterleitung, ausdrückliche Übernahme/Freigabe/Vollabrechnung, Wiederverwendung, keine lokale Ersatznummer, kein automatischer Fehlerretry, Quellprojektfilter, §-13b-Prüfung und verspätete Antwort nach Firmenwechsel.
- `pnpm test:central-backup`: aktuelles Schema mit 60 Tabellen zweimal unabhängig wiederhergestellt. Snapshots/Hashes, Freigabemetadaten und Quote/Projekt/Rechnungsreferenzen identisch; Unveränderlichkeits-/Elternschutz nach Restore aktiv. Drei eigene Datenbanken und temporäre Sicherung entfernt; lokale Laborschlüssel, kein produktiver Cloudbetrieb.
- Konfigurierte Beta-Suite: 104 Suites / 646 Tests erfolgreich; Renderer-Typecheck, Web-Build, Testinventar, gezielter Lint der neuen Komponenten/API und Invoice-Service-Build erfolgreich. Bestehender nicht blockierender Vite-Hinweis zum Terminservice bleibt.

## Zentrale Suche in Auftragsbestätigungen

Die Übersicht durchsucht den Firmenbestand nach Auftrags- und Angebotsnummer,
Kundenname, Projekt, Kundenbestellnummer, Ansprechpartner und verknüpfter
Rechnungsnummer. Kundenname und Referenzen stammen aus dem gespeicherten
Belegstand. Der Statusfilter wird serverseitig angewendet. Die Übersicht zeigt
bis zu 25 Treffer je Abruf und bietet „Weitere Auftragsbestätigungen laden“ an.
Die Sortierung verwendet Anlagezeit und Belegkennung, damit auch zeitgleich
angelegte Belege eindeutig durchblättert werden können.

Der Abruf ist auf Admins und Manager des jeweiligen Firmenkontos beschränkt.
Die Angebotsübernahme und die Wiederherstellung eines unsicheren
Schreibvorgangs verwenden ihren bestehenden Abruf nach Angebotskennung.

## Offene Grenzen vor Firmenbetrieb

- Noch kein AB-E-Mail-Dispatch/Worker; bestehender Rechnungsversand bleibt gesonderter Vorgang.
- Keine AB-Stornierung, bearbeitbaren Entwürfe, Nachträge oder Ersatzrevisionen. Nach Angebotsänderung blockiert der Entwurf. Benötigt wird ein eigener nachvollziehbarer Aufhebungs-/Revisionsablauf, keine Datenbanklöschung als Abkürzung.
- `CustomerOrderBillingInvoice` (Migration `20261112050000_customer_order_billing_invoices`) verknüpft prozentuale und feste Abschläge (`ADVANCE`) mit dem Auftrag. Der Schlussrechnungsentwurf (`FINAL`) speichert den Zahlungsnachweis auf der Abzugsposition. Unterstützt sind vollständig ausgeglichene Abschläge sowie die nachfolgend beschriebene Übernahme geprüfter Teilzahlungen vor Leistungsausführung. Für Buchungen am selben Tag erfasst der Bearbeiter die Uhrzeiten und den Belegnachweis. Eine Neubuchung macht den dazugehörigen Uhrzeitnachweis ungültig. Teilzahlungen und unbezahlte, versendete Abschläge können nach dem unten beschriebenen Abgleich übernommen werden. XML übernimmt den belegten Bruttobetrag als `PrepaidAmount`, verweist auf die Abschlagsrechnungen und weist im Belegtext die Netto- und Steuerbeträge aus. PDF, Freigabe und Versand prüfen den gespeicherten Nachweis gegen den aktuellen Zahlungsstand. Entwürfe können nach korrigierten Buchungen einen neuen Zahlungsnachweis erhalten. Bei weggefallenen Abschlägen prüft und speichert die App nach ausdrücklicher Bestätigung auch den korrigierten Zahlbetrag. Die Migration `20261117030000_final_invoice_draft_recalculation` schützt die Belegverknüpfung und beschränkt Änderungen der Abzugssummen auf belegte Entwürfe vor Freigabe, Versand und Zahlung. Das Audit speichert den vorherigen Nachweis und alte sowie neue Summen. Frühere XML-Prüfkopien werden als älterer Stand angezeigt. Teil-/Mengenfortschreibung, Einbehalte und Nachträge bleiben offen. [§ 14 Abs. 5 UStG](https://www.gesetze-im-internet.de/ustg_1980/__14.html)
- Teilweise bezahlte und vollständig unbezahlte, versendete Abschläge können nach datumgebundener Prüfung mit `TRANSFER_UNPAID_ADVANCE_BALANCES` und aktuellem `paymentReviewHash` in eine Schlussrechnung übergehen. Netto und Steuer werden aus den echten Eingängen centgenau zugeordnet. Bei Zahlung am Leistungstag sind Uhrzeiten und Belegnachweis erforderlich. `OrderAdvanceTransfer` verbindet den unbezahlten Rest eindeutig mit der Schlussrechnung. Im Entwurf bleibt die ursprüngliche Forderung offen; ab Freigabe ist ihre Zahlungserfassung gesperrt, mit Versand wird der Rest nur noch bei der Schlussrechnung ausgewiesen. PDF und XML erläutern den Bezug und die Restübernahme. Die Geschäftsführung erhält eine datierte Umbuchung samt Belegnachweis. Nach einer zusätzlichen Zahlung vor Freigabe aktualisiert der bestätigte Entwurfsabgleich Zahlbetrag und Restübernahme gemeinsam; alte und neue Werte werden protokolliert. Standard- und §-13b-Muster mit Teilzahlung, Korrektur, echtem Entwurfsabgleich, Freigabe und Endzahlung wurden in PostgreSQL geprüft; KoSIT hat beide XML-Prüfkopien angenommen (19.11.2026). Versand wurde ausschließlich als Testzustand nachgestellt. Bereits freigegebene Belege mit Restübernahme können noch nicht rückabgewickelt werden; Stornos sind deshalb gesperrt. Die Erweiterung `20261121010000_unpaid_order_advance_transfers` übernimmt auch Forderungen ohne vorherigen Eingang: keine erfundenen Zahlungsbuchungen, kein bezahlter Steuerabzug, vollständige offene Restübernahme. Ein noch nicht versendeter Abschlagsentwurf bleibt gesperrt. Die nachträgliche Erfassung eines ersten Eingangs vor Leistungsausführung und dessen Rücknahme wurden vor Freigabe im Entwurfsabgleich geprüft. Vier PostgreSQL-Fälle mit 19 % und § 13b, jeweils nur unbezahlten bzw. kombiniert mit teilweise bezahltem Abschlag, wurden am 21.11.2026 erfolgreich durchlaufen; alle vier XML-Prüfkopien wurden von KoSIT angenommen. Erfasste Eingänge vom Folgetag der Leistungsausführung bis zum Schlussrechnungsdatum mindern den Zahlbetrag als separate Zahlung. Der Beleg nennt die zugehörige Abschlagsrechnung. Vorauszahlungsbeträge und deren Steueranteil bleiben getrennt. Der gespeicherte Nachweis bindet Zahlungsbuchungen und ihre Beträge an den Belegstand. Die Migration `20261121020000_post_service_advance_receipts` sperrt Einzelkorrekturen der verwendeten Zahlung auf bereits freigegebenen Schlussrechnungen, auch bei fehlender Restforderung.
- Vollständige Angebotsbedingungen/Rabatte, Mischsteuer, weitere Währungen, datierte Katalogpreise und E-Rechnungsfreigabe der neuen Kette gesondert abnehmen.
- Die damalige Grundpruefung verwendete Service-Kontextheader. Der Nachlauf vom 29.10.2026 ergaenzt echte lokale JWT-/Gateway-/Browserpruefung; der jeweils belegte Windows-Stand steht im Beta-Pruefprotokoll. Gehosteter Betrieb, installierter Firmenplatz, Last und steuerrechtliche Fachabnahme bleiben gesondert nachzuweisen.
- Migration `20261001020000_customer_order_confirmation` und vorherige Katalogmigration nur in eigenen Labor-Datenbanken angewendet. Keine bestehende Firma migriert, nichts veröffentlicht. Aktivierung: Ziel prüfen, sichern, vorhandenen Migrations-Preflight durchführen, Backend/Client gemeinsam aktualisieren, Firmenfall angemeldet in Web und installiertem Programm abnehmen.
