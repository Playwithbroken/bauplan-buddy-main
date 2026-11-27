# Freigabesperre: Rechnungen, Angebote und Kalkulation

Grundvertrag: 08.09.2026. Datierte Nachlaeufe ergaenzen diesen Verlauf;
aktueller ausgefuehrter Pruefstand: [Beta-Pruefprotokoll](BETA_TEST_GATE.md).
Historische Inventar-/Formatangaben sind keine heutige Profilfreigabe.

## Technischer Sonderfall-Nachlauf vom 29.10.2026

Die lokale Kundenbelegkette ist um echte JWT-/Gateway-/SQL-Nachweise fuer
§ 13b, manuell begruendete Standard-Nullsteuer, Nachlass/Zuschlag und halbe
Centbetraege in Browser und separatem Windows-Paket ergaenzt.
[Umfang und Referenzfaelle](BETA_TEST_GATE.md#technische-rechnungs-sonderfallabnahme).
Das Formular verhindert einen Standard-0-Prozent-Speicherversuch ohne Hinweis.
Diese synthetische Rechen-/Bedienabnahme ersetzt keine steuerliche
Anwendbarkeitsentscheidung oder fachlich freigegebenen Musterbelege.

Die zentrale E-Rechnungsvorpruefung bleibt lesend und ohne XML-Freigabe.
Der neue separate Entwurfsprueflauf erzeugt eine temporaere UBL-XRechnung
fuer den explizit begrenzten V1-/EUR-/Deutschland-Umfang mit positiver
Standardsteuer oder ausdruecklich belegtem/bestaetigtem § 13b und nutzt
den echten KoSIT-Validator. Das fluechtige Ergebnis wird bei Quellaenderung
verworfen und nicht als endgueltiger belegspezifischer Nachweis gespeichert.
Kein XML-Download oder Versand. [Umfang und Grenzen](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#externer-xml-prueflauf-fuer-entwuerfe).
Eine getrennte Grunddatenerfassung speichert nun ausdrueckliches
Leistungsdatum/-zeitraum, Kaeuferreferenz und Zahlungsart als unveraenderbare
Versionen. Sie ist auf EUR-Entwuerfe ohne Versandauftrag begrenzt, veraendert
keine Rechnungswerte. Neue PDF-Ausgaben uebernehmen die intakte gespeicherte
Revision mit ausdruecklicher Druckversion; alte Versand-Snapshots ohne diese
Version behalten ihren bisherigen Aufbau. Kein Nachweis zentraler XML-Konformitaet.
[Vertrag und Grenzen](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#e-rechnungs-grunddaten-29102026).
Die optionale Ergaenzung im Datenformat 2 erfasst jetzt beide elektronischen
E-Mail-Adressen mit Kennung EM und eine vollstaendige eigene Kontaktstelle.
Vorherige Revisionen bleiben unveraendert; andere Kennungsschemata und eine
Empfaenger-/Peppol-Anbindung sind weiterhin offen. Das ist weder eine
Erreichbarkeits- noch eine Profilvalidierung.
Fuer einen manuellen Standard-Nullsteuerhinweis fehlt insbesondere noch
die eindeutige maschinenlesbare Steuerkategorie. Die bisherige AB-Rundung
und die eigene generische V1-Rechenversion duerfen vor der Ausgabe nicht
stillschweigend vermischt oder fuer Altbelege nachtraeglich umgeschaltet werden.
Der temporaere §-13b-Prueflauf codiert inzwischen AE mit gespeichertem
Hinweis und Kundenkennung, bindet auch den Nachweis/Bestaetigungsstand und
wird mit echtem KoSIT geprueft. Eine gepruefte Format-1-AB-Verknuepfung kann
jetzt ebenfalls temporaer ausgegeben werden: Originalbetraege und zeilenweise
Steuer-Rundung bleiben erhalten, kein generischer Backfill. Der echte
Validator akzeptiert bzw. verwirft die Ausgabe; keine automatische Korrektur.
Andere Nullsteuerkategorien, weitere Rechenversionen/Konditionskontexte und
dauerhaft freigegebene zentrale XML-Ausgabe bleiben offen.

## Begrenzter XML-Konditionsnachlauf vom 04.11.2026

Der temporaere Prueflauf unterstuetzt nun auch feste/prozentuale Nachlaesse
und Zuschlaege aus einer vollstaendig geprueften Format-1-AB-Verknuepfung mit
einem Steuersatz. Originalpreise, Positionsnetto und gespeicherte Endbetraege
bleiben erhalten; die Kondition wird als eigenes UBL-AllowanceCharge abgebildet.
Der vorhandene Dokument-Rechenvertrag gilt einschliesslich auf null gerundetem
Nachlass. Keine Umstellung anderer Belege auf eine neue Rundungsmethode.
Unbekannte oder abweichende Konditionsdaten bleiben gesperrt.
[Vertrag und Grenzen](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#ergaenzung-dokumentweiter-nachlass-und-zuschlag-im-xml-entwurf-04112026).

Echter KoSIT-Korpus sowie Belegketten in Browser und separatem Windows-Paket
bestanden fuer den begrenzten Umfang. Das aendert weder die steuerliche
Musterfreigabe noch den fehlenden dauerhaften XML-Ausgabe-/Archivierungsvertrag.
Kein XML-Download, keine finale Freigabe und kein externer Versand.

## Gespeicherter XML-Entwurfsnachweis vom 04.11.2026

Ein eigener bewusster Vorgang kann nun nach erneuter erfolgreicher KoSIT-
Pruefung eine versionierte XML-Pruefkopie mit Originalbytes und Berichten
speichern und herunterladen. Die gespeicherte Version ist unveraenderbar;
ihre Quellrevision bleibt sichtbar. Dies betrifft den technischen Nachweis
eines DRAFT-Stands, keine endgueltige Ausgabe-/Rechnungsfreigabe. Der allgemeine
Vorpruefungsstatus bleibt unveraendert. Belegbetraege, Steueranwendbarkeit,
fachliche Musterfreigabe und externer Versand werden dadurch nicht entschieden.
[Speichervertrag und Grenzen](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#ergaenzung-gespeicherte-xml-pruefkopien-04112026).

## Lokaler Wiederholungsnachweis, 05.10.2026

Der [erste aktuelle lokale Abnahmeblock](LOCAL_BETA_ABNAHME_2026-10-05.md)
bestand mit isolierten synthetischen Firmen, echten lokalen Auth-/API-/OCR-
Wegen und unabhängigem SQL-Restore. 903 Frontend-Tests in 131 Suiten und
Typecheck bestanden. Angebots-/AB-/Rechnungsentwurf, Arbeitszettel,
Restmengen, Istkosten und Geschäftsführungszahlen sind im beschriebenen
Laborumfang erneut geprüft. Dies erfüllt nicht die unten geforderten realen
Beleg-/LV-Korpora, steuerlichen Musterfreigaben, Windows-Gesamtabnahme oder
vollständigen produktiven Recovery-Nachweise. Veröffentlichung bleibt gesperrt.

Ergänzend am 05.10.2026: [aktuelles Windows-Laborpaket](WINDOWS_LOCAL_BETA_ABNAHME_2026-10-05.md)
mit realen Electron-Scan-/Wareneingangs- und Neustartprüfungen sowie gemeinsamen
JWT-Fachfällen bestanden. Nicht installiertes synthetisches Labor; die echten
Beleg-/LV-Korpora, Referenzkalkulationen und Installer-/Update-/Praxisfreigaben
werden dadurch nicht ersetzt.

## Aktueller Nachweisstand E-Rechnungsprüfung, 22.09.2026

Kalkulations-Erweiterung 05.10.2026: [Assistent und Ausbauplan](KALKULATION_ASSISTENT_PLAN.md).
Historische Verkaufspreise sind von Kostenansätzen getrennt; aktuelle Quellen,
Mengen-/Technikprüfung, geschützte Entwurfsübernahme und fehlende Kostenbasis
werden sichtbar geprüft. Diese synthetischen Nachweise ersetzen weder den
realen LV-Korpus noch zentrale freigegebene Kostenrezepte und eine belegte
Positions-Nachkalkulation. Die Veröffentlichungssperre bleibt bestehen.

Der zentrale Eingang validiert direkte UBL-/CII-XML-Rechnungen aus Upload und E-Mail sowie eingebettetes ZUGFeRD-/Factur-X-XML mit KoSIT. Ergebnis, Regelstand, geprüfter Dokumenthash sowie XML- und HTML-Bericht werden unveränderbar gespeichert; ohne bestandenen und hash-passenden Nachweis ist die Übernahme serverseitig gesperrt. Migration `20260922010000_document_einvoice_validation` ist im lokalen Pilot angewendet. Vor Veröffentlichung bleibt die fachliche Positiv-/Negativkorpus-Abnahme für sämtliche freigegebenen Profile erforderlich. Ältere Tabellenangaben, die die technische Integration als offen nennen, sind durch diesen Nachweisstand ersetzt.

## Entscheidung

Bauplan Buddy wird nicht oeffentlich als produktionsreif veroeffentlicht, bis
alle Muss-Kriterien dieses Dokuments nachweislich bestanden sind. Eine gruen
angezeigte Oberflaeche oder ein erfolgreicher Build ersetzt keine fachliche,
steuerliche und kaufmaennische Abnahme.

## Ehrlicher Ist-Stand

| Bereich | Bereits belastbar | Vor Veroeffentlichung noch offen |
| --- | --- | --- |
| Eingangsrechnung | Zentraler Bestell-, Wareneingangs- und Rechnungsabgleich mit Rollen, Revision und Sperren; UBL-/CII-XML-Grunddaten sowie eingebettetes CII aus ZUGFeRD-/Factur-X-PDF werden strukturiert eingelesen; Originalbelege und eingebettetes XML erhalten eine nachvollziehbare SHA-256-Spur | Offizielle EN-16931-/Profilvalidierung, Steuerdaten und Feldnachweise vervollstaendigen; neue Migrationen im Pilot und spaeter in Produktion ausrollen |
| Scan/OCR | Text-PDFs werden echt gelesen; Bilder und gescannte PDFs werden lokal mit Tesseract erkannt; keine automatische Freigabe | Testkorpus, Feldkonfidenz statt nur Dokumentkonfidenz, Tabellen-/Mehrseitenqualitaet, Dubletten und verpflichtende Sichtpruefung |
| Ausgangsrechnung | UBL-Generator, EN-16931-/XRechnung-Pruefregeln und lokaler KoSIT-Validator sind vorhanden | Zentraler revisionssicherer Rechnungskern, mehrere Steuersaetze, Abschlag/Endrechnung, Gutschrift/Storno, aktuelle Formatprofile und Versandnachweis |
| Angebote | LV-, GAEB-DA-XML-, Tabellen- und PDF-Import, Kalkulationssnapshot, Erfahrungswerte und PDF-Ausgabe | Zentraler freigegebener Angebotsstand, revisionssichere Nummerierung/PDFs, Nachtraege und verpflichtender Summenvergleich |
| Kalkulation | Material, Lohn, Geraet, Nachunternehmer, Gemeinkosten, Risiko, Marge, Deckungsbeitrag und Vorlagen | Zentrale Dezimalberechnung, Lohnnebenkosten, Verschnitt, Preisstand/Teuerung, Staffel-/Lieferantenpreise, Szenarien, Soll-Ist-Rueckfluss und Freigabeworkflow |

Der fruehere simulierte Rechnungs-OCR-Aufruf wurde aus dem aktiven Pfad
entfernt. OCR-Ergebnisse sind nur Vorschlaege und werden niemals selbststaendig
freigegeben, gebucht oder bezahlt.

## Muss-Gate A: Eingangsrechnungen verstehen

Akzeptierte Quellen:

- XRechnung als UBL und CII
- ZUGFeRD/Factur-X mit strukturiertem XML als fuehrendem Inhalt
- PDF mit Textschicht
- gescanntes PDF sowie PNG, JPG und TIFF

Verpflichtender Ablauf:

1. Originaldatei unveraendert speichern, SHA-256 bilden und Eingang protokollieren.
2. Strukturierte Daten vor OCR bevorzugen; XML ist bei hybriden Rechnungen fuehrend.
3. Aussteller, Rechnungsnummer, Datum, Leistungszeitraum, Waehrung, Netto,
   Steuer je Satz, Brutto, Faelligkeit, IBAN, Bestell-/Projektbezug und Positionen extrahieren.
4. Jede Information erhaelt Quelle, Seite/Position und Konfidenz.
5. Dubletten je Mandant, Lieferant, Rechnungsnummer und Beleg-Hash sperren.
6. Bestellung, Wareneingang und Rechnung positionsweise vergleichen.
7. Unklare, steuerlich unvollstaendige oder abweichende Belege bleiben gesperrt.
8. Freigabe und Zahlung sind getrennte Rechte und werden vollstaendig protokolliert.

Abnahme: Mindestens 200 anonymisierte reale Belege aus den benoetigten Formaten;
100 Prozent Erkennung der strukturierten Pflichtfelder, mindestens 98 Prozent
korrekte Kopfwerte bei gut lesbaren Scans und kein falsch automatisch
freigegebener Beleg. Kritische Werte muessen immer bestaetigt werden.

## Muss-Gate B: Normgerechte Rechnungen schreiben

- Alle Pflichtangaben nach Paragraph 14 UStG und zutreffende Sonderhinweise
- EN 16931 als semantische Basis
- XRechnung in der jeweils freigegebenen KoSIT-Version, UBL und bei Bedarf CII
- ZUGFeRD/Factur-X in einem geeigneten EN-16931-Profil, aktuell zu pruefende Version 2.5.2
- Mehrere Umsatzsteuersaetze, steuerfreie Positionen und Reverse Charge
- Abschlags-, Teil-, Schluss-, Storno- und Berichtigungsrechnung
- Eindeutige mandantenbezogene Nummern ohne Race Condition
- Festgeschriebener Freigabestand; Korrektur nur als neues Dokument
- Maschinenlesbare Datei, menschenlesbare Darstellung und Anlagen
- Validierung mit offiziellen Regeln unmittelbar vor Freigabe und Versand

Abnahme: Positiv- und Negativkorpus gegen den aktuellen KoSIT-Validator;
Summenabgleich auf Cent-Ebene; Steuerberater prueft Muster aller verwendeten
Rechnungsarten. Kein Versand bei Validatorfehlern.

## Muss-Gate C: Professionelle Angebote

- Angebot und interne Kalkulation strikt getrennt, aber nachvollziehbar verknuepft
- Versionen, Gueltigkeit, Zahlungsbedingungen, Alternativen, Bedarfspositionen und Nachlaesse
- GAEB-Import ohne stilles Raten binaerer oder unbekannter Formate
- Freigegebener PDF-Stand mit Hash und unveraenderbarer Historie
- Angebotsvergleich gegen Auftrag, Einkauf, Ist-Stunden, Nachtraege und Ergebnis
- Mehrbenutzer-Konflikte werden erkannt; keine letzte Speicherung gewinnt still

Abnahme: 50 reale anonymisierte LVs, darunter grosse und fehlerhafte Dateien;
Summen stimmen zwischen Import, Kalkulation, Angebot, PDF und Server exakt.

## Muss-Gate D: Kalkulation auf dem naechsten Level

Der Zielkern rechnet ausschliesslich mit Dezimalwerten und speichert je Position:

- Materialmenge, Verschnitt, Lieferantenpreis, Rabatt, Fracht und Preisstand
- produktive Lohnstunden, Verrechnungssatz, Lohnnebenkosten und Kolonnenleistung
- Geraetezeit, interner/externer Satz, Ruest- und Stillstandskosten
- Nachunternehmer, Fremdleistung und zugehoerige Risikoreserve
- Baustellengemeinkosten, allgemeine Geschaeftskosten und positionsbezogene Zuschlaege
- Mengen-, Termin-, Preis- und Ausfuehrungsrisiko getrennt
- Zielmarge, Deckungsbeitrag und Untergrenze
- optimistisches, realistisches und pessimistisches Szenario
- Quelle, Preisdatum, Bearbeiter, Pruefer und Freigabestand

Nach Projektabschluss werden nur gepruefte Ist-Werte als neue Erfahrung
angeboten. Das System darf historische Werte nicht ungeprueft als aktuellen
Marktpreis ausgeben.

Abnahme: Referenzkalkulationen werden unabhaengig in einer kontrollierten
Tabelle nachgerechnet. Jede Position und jede Zuschlagsstufe stimmt auf den Cent;
fehlende Kostenbasen blockieren Marge und Freigabe.

## Reihenfolge der Umsetzung

Technischer Nachweis vom 10.09.2026: Die Geschaeftspartner-Migration wurde auf
einem vollstaendig temporaeren PostgreSQL-Cluster sowohl als Neuinstallation als
auch mit vorbereiteten Alt-Kunden, Alt-Lieferanten und kombinierten Rollen
erfolgreich ausgefuehrt. Dublettensperre, Rollenverknuepfung, optimistische
Korrektur, Mandantentrennung und Fremdschluessel fuer Angebote, Projekte,
Rechnungen und Lieferscheine sind automatisiert geprueft. Dies ersetzt nicht den
Backup-/Restore-Nachweis und die fachliche Pruefung der echten Firmendaten.

1. Neue Originalbeleg- und Geschaeftspartner-Migration im Pilot pruefen und den spaeteren Produktionsspeicher samt Backup-/Restore-Nachweis abnehmen.
2. Importierte Kunden mit Status `NEEDS_REVIEW` fachlich pruefen; erst die bestaetigte Korrektur aktiviert sie fuer neue Belege.
3. Zentraler Ausgangsrechnungskern mit sicherer Nummerierung und Validator-Gate.
4. Feldgenaue Quellen/Konfidenzen und einen fachlichen Pruefworkflow fuer XML-, PDF- und OCR-Vorschlaege integrieren.
5. Angebote und Kalkulationssnapshots vollstaendig zentralisieren.
6. Kalkulationskern um Preisstand, Lohnnebenkosten, Verschnitt, Szenarien und Soll-Ist-Lernen erweitern.
7. Reale anonymisierte Testkorpora, Fachabnahme, Steuerberaterabnahme und zweiwoechiger Firmenpilot.

## Gesetzliche und technische Referenzbasis

- Paragraph 14 UStG und zutreffende UStDV-Regeln
- BMF-Schreiben und FAQ zur E-Rechnung, Stand Maerz 2026
- EN 16931
- KoSIT XRechnung und offizielles Validator-Bundle
- FeRD ZUGFeRD/Factur-X, aktuell vor Implementierung erneut pruefen
- GoBD inklusive Aenderung vom 14.07.2025

Standards und Rechtslage werden im Build nicht fest behauptet: Ein geplanter
Abhaengigkeitsjob muss neue KoSIT-/FeRD-Releases melden. Die produktive
Freigabe bleibt bis zur geprueften Aktualisierung gesperrt.
