# Zentrale Geschäftsführungsübersicht

Stand: 03.10.2026. Implementierter Baustein, keine Freigabe der gesamten App.

## Verfügbar

Im zentralen Datenmodus (`VITE_USE_API=true`) führt `/dashboard` zur neuen Ansicht
„Ihre Firma in Zahlen“. Sie verwendet die Firmendaten des angemeldeten Kontos,
nicht die lokale Beispieldatenbank. Web und Desktop nutzen denselben Renderer;
ein neuer Windows-Installer wurde hierfür noch nicht gebaut oder abgenommen.
Der getrennte lokale/offline Dashboard-Pfad bleibt unverändert.

- Kalenderjahr und einzelne Monate ab 2000 bis zum aktuellen Berliner Kalenderjahr.
- Fakturierte Rechnungen netto, freigegebene Eingangsrechnungen netto und deren
  ausdrücklich nicht als Gewinn bezeichneter Belegsaldo.
- Vorjahresbetrag und prozentuale Änderung bei positiver Vorjahresbasis;
  laufende Jahre werden mit dem gleichen Vorjahres-Kalendertag verglichen.
- Aktuell offene Kundenrechnungen brutto, überfällige Kundenrechnungen,
  freigegebene offene Lieferantenrechnungen netto, Entwürfe und Belege in Prüfung.
- Fälligkeitsstruktur des heutigen offenen Bestands, mit getrennten Kunden-/
  Lieferantenbeträgen und Belegnachweis je Fälligkeitsgruppe.
- Zweifarbiges Monatsdiagramm, aufklappbare exakte Monatstabelle und kleine
  BWA-Vorstufe mit explizit nicht verfügbaren Buchhaltungszeilen.
- Schlichte Karten, beschriftete Filter, mobile Anordnung, helle/dunkle Darstellung,
  sichtbare Fokusmarkierungen und seitlich scrollbar begrenzte Tabellen.

### Monats- und Jahresdownload

**Letzter voller Monat** wechselt direkt zum vorherigen Kalendermonat, im
Januar zum Dezember des Vorjahres. Für den gewählten Monat oder das Jahr
enthält **Kleine BWA als PDF** den Belegsaldo, den Vorjahresvergleich und
verfügbare bestätigte Bankzahlungen. Der Datenstand steht im PDF.

**Rechnungsbelege als CSV** enthält fakturierte Ausgangsrechnungen, zugehörige
Storno- und Verrechnungszeilen sowie freigegebene Eingangsrechnungen. Das Feld
**Bauvorhaben** zeigt die gespeicherten Zuordnungen. Eine Sammelrechnung steht
einmal mit ihrem gesamten Nettobetrag und den beteiligten Bauvorhaben in der
Datei. Für die einzelnen Kostenanteile gilt die Einkaufs-Nachkalkulation.
Je Datei sind bis zu 5.000 Belegzeilen möglich. Bei Bedarf einzelne Monate
exportieren. Die Liste zeigt bei jedem Download den aktuellen Datenstand.

Mit **Rechnungsübergabe an die Buchhaltung** kann ein Admin oder Manager
aus derselben Auswertung eine feste CSV vorbereiten. Beim ersten Mal enthält
die Datei den vollständigen Belegstand. Weitere Versionen enthalten je Zeile
**Neu**, **Geändert** oder **Entfallen**. Die Nachweis-ID bleibt stabil.
Bei Änderungen oder Entfällen stehen die bereits übergebenen Werte neben
den aktuellen Werten. „Entfallen“ bedeutet, dass die Zeile aus der Auswertung
dieses Zeitraums gefallen ist. Stornobuchungen und Verrechnungen sind eigene
Belegzeilen.

Mit **Belege prüfen** lässt sich eine vorbereitete oder frühere bestätigte
Rechnungsübergabe direkt in der App nach Belegnummer, Referenz,
Geschäftspartner und Bauvorhaben durchsuchen. Die Suche findet auch die
bisherigen Angaben. Die Ansicht zeigt die gewählte Version und bei
geänderten Belegen die abweichenden Werte unter „Bisher“ und „Neu“.
Sie verwendet denselben gespeicherten Stand wie die jeweilige CSV.
Hinterlegte Originaldateien können dort pro Beleg geladen werden. Bei
entfallenen Belegen steht der Nachweis aus der vorigen Übergabe zur
Verfügung, sofern die Version eine Prüfsumme gespeichert hat. Der Download
prüft die Datei gegen diese Prüfsumme. Die Grenze für Einzeldateien liegt
bei 20 MiB.

Die Datei kann nach dem Vorbereiten erneut geladen und abgebrochen werden.
Erst **Als übergeben bestätigen** setzt den Vergleichsstand. Inzwischen
eingegangene Änderungen erscheinen im nächsten Vergleich. Die letzte
bestätigte Datei kann bytegleich erneut geladen werden. Monat und
Jahr haben eigene Vergleichsstände. Der Änderungsdownload vergleicht die
Rechnungsfelder aus der CSV. Kleine BWA und Banknachweise sind separat abrufbar.

Neu vorbereitete Rechnungsübergaben enthalten zusätzlich Fälligkeit,
gespeicherte Bauvorhabennummern, Steuerbehandlung, Umsatzsteuer und Brutto
sowie Dateiname und gespeicherte SHA-256-Prüfsumme des verfügbaren Nachweises.
Auf Ausgangsrechnungen, Stornos und Anzahlungsverrechnungen beziehen sich
Steuer und Brutto auf die jeweilige Zeile. Bei Eingangsrechnungen werden
Umsatzsteuer und Brutto am Original geprüft und bleiben in der CSV leer.
Bestätigte §-13b-Fälle werden anhand des gespeicherten Nachweises ausgewiesen.
Die CSV enthält Dateiverweise. **Belegpaket als ZIP** bündelt dieselbe
versionsgebundene CSV mit den verfügbaren Lieferantenoriginalen,
freigegebenen Ausgangs-PDFs und gebuchten Storno- oder Teilstorno-XMLs.
Bei einer Änderungsdatei enthält das Paket die Dateien der neuen und
geänderten Belege. Die Belegliste ordnet jeden Eintrag über seine
Nachweis-ID zu und weist fehlende sowie entfallene Dateien aus. Bei älteren
Übergaben ohne gespeicherte Dateiprüfsummen dokumentiert die Belegliste
diesen Stand. Die App prüft die gespeicherte Prüfsumme jeder angeforderten
Datei, bevor das Paket bereitsteht.

Ein Paket ist auf 500 Belegdateien, 20 MiB je Beleg und 64 MiB unkomprimierte
Nutzdaten begrenzt. Bei umfangreichen Jahresübergaben kann ein einzelner
Monat gewählt werden. Die CSV lässt sich separat laden.

Nach dem Formatwechsel können die neuen Angaben bereits übergebene Belege als
**Geändert** ausweisen. Ihre Nachweis-ID bleibt dieselbe. Vorher vorbereitete
und bestätigte Dateien sind weiterhin bytegleich abrufbar. Die erweiterte CSV
ist für die Abstimmung mit der Buchhaltung vorgesehen.

Über **DATEV-Belege** lässt sich vor dem Download prüfen, wie viele neue
Eingangs- und Ausgangsbelege als PDF in der gewählten Version vorliegen.
Größere Übergaben werden automatisch in nummerierte, einzeln ladbare
ZIP-Dateien mit höchstens 500 Belegen und 64 MiB unkomprimierten Nutzdaten
aufgeteilt. Jedes ZIP enthält die PDF-Originale und eine eigene
`document.xml` nach Version 6.0. Die stabile DATEV-Beleg-ID bleibt über
Monats- und Jahresübergaben erhalten. **DATEV-Belegliste laden** liefert
eine separate CSV mit Belegnummer, DATEV-Beleg-ID, ZIP- und Dateiname und
Prüfsumme. Sie weist PDFs über 20 MB, neue Belege ohne verfügbares PDF,
geänderte und entfallene Belege aus. Über den Verlauf der bestätigten
Übergaben sind die DATEV-Dateien für frühere Versionen abrufbar.
Strukturierte Buchungsdaten und die direkte Anbindung bleiben offen.
Vor dem Einsatz ist ein Importtest in einem DATEV-Testbestand erforderlich.
[DATEV-Spezifikation](https://developer.datev.de/de/file-format/details/datev-xml-interface-online/getting-started-).

**Banknachweise an die Buchhaltung** führt einen eigenen Vergleich für den
gewählten Monat oder das Jahr. Enthalten sind bestätigte Kunden- und
Lieferantenzahlungen sowie Kundenrückzahlungen nach Bankdatum. Skonto steht
auf der jeweiligen Lieferantenzahlung in einer eigenen Spalte. Fällt ein
Zahlungsnachweis aus dem bestätigten Bestand, erscheint er als **Entfallen**
mit dem früheren Belegbezug und Betrag.
Bei nachträglicher Zuordnung erscheint der Nachweis im nächsten Vergleich
des ursprünglichen Bankmonats. Die vorbereitete Datei bleibt bis zur
bestätigten Übergabe unverändert und kann bytegleich erneut geladen werden.

Der **Verlauf der Rechnungsübergaben** und der **Verlauf der Bankübergaben**
zeigen frühere bestätigte Versionen für den gewählten Monat oder das
gewählte Jahr. Zu jeder Version stehen Bestätigungszeitpunkt, soweit
verfügbar der Name des bestätigenden Firmenkontos und die Zahl der neuen,
geänderten und entfallenen Zeilen. Die damalige CSV lässt sich direkt
erneut laden. Bei Rechnungsübergaben gibt es zusätzlich das Belegpaket
der gewählten Version. Ein erneuter Download verändert den Vergleichsstand
nicht.

Im Bauvorhaben zeigt der Reiter **Ausgangsrechnungen** in der Nachkalkulation
die belegten EUR-Nettowerte des gewählten Rechnungsjahres, einschließlich
Stornos und übernommener Anzahlungen. Einkauf und Arbeitszeiten haben ihre
eigenen Nachweise. Bei neu eingelesenen Rechnungen prüft der Posteingang explizite
BV-/Projektangaben gegen Projektnummer und Bauvorhabenname. Ist ein eindeutiger
Treffer einem anderen Projekt zugeordnet als die gewählte Bestellung, erfordert
die Übernahme eine dokumentierte Begründung.

## Definitionen und ehrliche Grenzen

`Invoice.issueDate` und `SupplierInvoice.invoiceDate` bestimmen die Monatszuordnung.
Die Zahlen basieren auf dem jeweils heutigen Belegstatus. Eine nachträgliche
Statusänderung kann frühere Monatswerte verändern. Es gibt noch keine eingefrorenen
Buchungsperioden oder vollständige historische offene Posten.

Ausgangsrechnungen: `SENT`, `PAID` und `OVERDUE` zählen zur Fakturierung.
`DRAFT` wird getrennt ausgewiesen; `CANCELLED` nicht gezählt. Aktuell offene
Kundenrechnungen sind `SENT`/`OVERDUE`; erst ein Fälligkeitsdatum vor dem heutigen
Berliner Kalendertag zählt als überfällig. Eine heute fällige Rechnung ist nicht
automatisch überfällig. Zentral manuell erfasste Kunden-Teilzahlungen werden seit
03.10.2026 vom Brutto-Restbetrag abgezogen. Bankumsätze und Lieferanten-Teilzahlungen
fehlen weiterhin als zentrale Datenquelle.

Eingangsrechnungen: `APPROVED`/`PAID` zählen genau einmal zu freigegebenen
Belegkosten; `PENDING_REVIEW` separat, `REJECTED` nicht. Lieferantenstatuswerte
sind kein Bankabgleich. Bestellungen `ORDERED`, `PARTIALLY_RECEIVED`, `RECEIVED`
werden nur als Bestellvolumen referenziert, nicht erneut als Kosten abgezogen.
Projektzuordnungen und Nebenkostenaufteilungen vervielfachen die Rechnung nicht.

Fremdwährungen werden nicht mit erfundenen Wechselkursen umgerechnet; bei
ausgeschlossenen Belegen erscheint vor den Kennzahlen ein Teilübersichts-Hinweis.
Zukünftig datierte Belege zählen nicht zu Ist-Zahlen. Zukünftige Monate enthalten
keine Prognose; ihre Auswahl erklärt dies ausdrücklich.

Serverseitig wird mit Decimal und Cent-Rundung je Beleg gerechnet. Geldwerte
werden als Strings mit zwei Nachkommastellen übertragen und auch bei großen
Zahlen ohne JavaScript-Centverlust angezeigt. Das Diagramm verwendet numerische
Skalen; Tooltip und Tabellen verwenden die originalen Cent-Strings.

Eine BWA basiert auf der Finanzbuchführung; eine Rechnungsübersicht allein ist
kein Ersatz dafür. Fachlicher Bezug: [DATEV – Transparente Auswertungen](https://www.datev.de/web/de/unternehmen/loesungen/rechnungswesen/controlling/transparente-auswertungen).
Die darauf gestützte Produktentscheidung ist eine klar gekennzeichnete BWA-Vorstufe,
keine Behauptung einer DATEV-Verbindung oder steuerberaterseitigen Abstimmung.

## Schutz und Ausfallsicherheit

`GET /api/invoices/management-report?year=YYYY` läuft durch den bestehenden
JWT-Gateway und den Invoice-Service. Nur `ADMIN`/`MANAGER` dürfen die Analyse
lesen. Der Mandant kommt aus dem geprüften Kontext. Zusätzliche Query-Felder,
mehrfache/ungültige Jahreswerte und zukünftige Jahre werden abgelehnt.
`USER` sieht im Dashboard stattdessen seinen Arbeitsbereich, ohne Report-Anfrage.
Diese Zugriffsbeschränkung gilt für diesen Report, nicht als Zusicherung, dass
damit sämtliche anderen Finanz-Endpunkte bereits granular berechtigt wären.

Eine Repeatable-Read-Transaktion liest Belege und Kunden-Zahlungseinträge konsistent. Höchstens
50.000 Belege je Quelle sowie 50.000 relevante Zahlungseinträge; ein überschrittenes Limit oder Lesefehler erzeugt 503,
keine erfolgreiche Teil- oder Nullauswertung. Erfolgreiche Antworten werden
mit `Cache-Control: private, no-store` ausgeliefert. Das Frontend validiert
Antwortschema, Cent-Strings, Daten und Monatsreihen. Beim Wechsel des Kontos,
Mandanten, Jahres oder erneuten Laden werden alte Zahlen verworfen; verspätete
Antworten werden ignoriert und Requests abgebrochen.

## Für die echte BWA noch erforderlich

1. Zentraler Buchungs-/Kontenbestand mit fachlich abgestimmter Kontenzuordnung,
   Buchungsperioden, Storno/Gutschriften und nachvollziehbaren Abschlussständen.
2. Löhne und Lohnnebenkosten, Bestandsveränderungen/unfertige Leistungen,
   Abschreibungen, Zinsen und Ertragsteuern. Bereits vorhandene lokale Zeit- und
   Projektkosten dürfen nicht ungeprüft zusätzlich als zentrale Kosten eingehen.
3. Bankabgleich, Lieferanten-Teilzahlungen und geprüfte historische Zahlungsnachweise.
   Die neue manuelle Kunden-Erfassung ist kein Nachweis einer Bankanbindung.
4. Buchhaltungsimport oder explizite Anbindung, Abstimmung mit Steuerberatung
   und Tests gegen Referenz-Monatsabschlüsse.
5. Danach Kostenarten, belastbares Betriebsergebnis, Plan/Ist, Liquidität,
   Projektprognosen, abgestimmter Export, abweichendes
   Geschäftsjahr und serverseitig granulare Finanzberechtigungen.
6. Lasttest/DB-Indizes und aggregierte Abschlussdaten für große Firmen sowie
   Abnahme desselben Workflows in einem frisch gebauten Windows-Installer.

## Belegnachweis (03.10.2026)

- Unter Fakturiert, freigegebenen Eingangsrechnungen und offenen Kundenrechnungen
  öffnet „Belege ansehen“ die zugrunde liegende Liste. Rechnungsnummer,
  Geschäftspartner, Datum, Fälligkeit, Status und Betrag sind nachvollziehbar.
- Ausgangs- und Eingangsrechnungen folgen Monat/Jahr, offene Kundenrechnungen
  bleiben jahresübergreifend und brutto. Lieferanten-Rechnungsnummer separat.
- 50 Belege pro Seite; Gesamtsumme über alle Seiten, pro Beleg centgenau gerundet.
  Bei verkleinertem Bestand wird eine nicht mehr vorhandene Seite zurückgesetzt.
  Abweichungen zur zuvor geladenen Übersicht werden kenntlich gemacht.
- Eigener rollen- und mandantengeschützter Endpunkt
  `/invoices/management-report/documents`; strikte Filter, no-store,
  konsistente Datenbanktransaktion und Obergrenze 50.000 Belege.
- Fehler zeigen keine Ersatzdaten. Monats-/Firmenwechsel verwerfen alte Antworten.
  Keine automatische Buchung, kein Bankabgleich, keine vollständige BWA.
- Erweiterung geprüft: 26 gezielte Frontend-Tests und 44 Invoice-Service-Tests,
  Typecheck, ESLint, Backend- und Web-Build erfolgreich. Echter JWT-Gateway-Test
  bestätigt Summenabgleich, Monatsfilter, Brutto-Offenbestand, Pagination,
  Rollen/Mandantentrennung, ungültige Abfragen und 503 bei fehlender Quelle.
- Browser: alle drei Belegarten und Monatswechsel geprüft; bei 390 px kein
  seitenweiter Überlauf. Belegtabelle bleibt lokal seitlich scrollbar.
  `output/management-evidence-desktop.png` zeigt ausschließlich Testdaten.
- Nach unterbrochenem manuellem Test wurde die exakt zu diesem Lauf gehörende
  Testdatenbank samt drei lokalen Testkonten anhand ihrer Herkunft geprüft und
  entfernt. Vorhandene Firmendaten blieben unverändert.

## Belegdetails und Originalzugriff (03.10.2026)

- Rechnungsnummer im Belegnachweis öffnet eine lesbare Detailansicht. Sie zeigt
  Rechnungsdatum, Fälligkeit, aktuellen Status, Kunden-/Lieferantenname, Projekt
  bzw. Hauptbestellung und gespeicherte Kundenbestellnummer/Ansprechpartner.
- Positionen mit fetter Überschrift und Langtext, exakte Mengen und centgenaue
  Beträge. Einzelpreise mit zwei Nachkommastellen; interne Preisgenauigkeit
  unverändert. Gespeicherte Nebenkosten werden separat gezeigt und nicht addiert.
- Ausgangsrechnungen: Netto/Steuer/Brutto und vorhandene PDF-Erstellung in A4
  Hoch-/Querformat auf Blanko oder Briefpapier. Unvollständige historische
  Druckdaten können weiterhin vom vorhandenen PDF-Endpunkt abgelehnt werden.
- Eingangsrechnungen: Netto, gespeicherte Originaldatei zum Download oder klare
  Kennzeichnung eines fehlenden Originals. Steuer/Brutto werden nicht aus einem
  pauschalen Steuersatz geschätzt, da verlässliche Summenfelder hierfür fehlen.
- Eigene Detail-/Originalendpunkte unter `/invoices/management-report/documents`,
  serverseitig ADMIN/MANAGER und eigene Firma; no-store, maximal 5.000 Positionen.
  Originalbytes werden gegen Größe und SHA-256 geprüft und nur als Download
  ausgeliefert. Vorhandener DB-Schutz gegen Originaländerung bleibt erhalten.
- Änderungen seit dem Laden der Liste werden angezeigt. Beim Schließen oder
  Firmenwechsel werden laufende Detail-/Originalanfragen abgebrochen. Nach dem
  Schließen startet auch ein verspätetes PDF-Ergebnis keinen Download mehr.
- Nachweise: 44 gezielte Frontend-Tests, 46 Invoice-Service-Tests, Typecheck,
  ESLint sowie Invoice-Service- und Web-Build erfolgreich. Realer JWT-Gateway-Test prüft Details, Positionstitel,
  Beträge, rollen-/firmengeschützte Originalbytes, 404 bei fehlendem Original,
  Original-Unveränderbarkeit und 503 bei absichtlich inkonsistentem Testoriginal.
- Browserprüfung mit getrennten Testkonten: Ausgangs-/Eingangsdetail, PDF- und
  Originalaktion sowie mobile Ansicht bei 390 px. Screenshots
  `output/management-document-*.png` enthalten ausschließlich Testdaten.
- Downloadtests prüfen gespeicherten Dateinamen, Byteanzahl, Freigabe der
  Download-URL und Verwerfen eines verspäteten PDF-Ergebnisses nach dem Schließen.
  Der abschließende automatisierte JWT-Testlauf war erfolgreich und hat seine
  eigenen Testkonten und die frisch angelegte Testdatenbank entfernt. Auch der
  unterbrochene manuelle Lauf wurde anhand seiner exakten Herkunft bereinigt;
  bestehende Firmendaten wurden nicht verändert.

## Fälligkeiten und Altersstruktur (03.10.2026)

- Acht lückenlose, überschneidungsfreie Gruppen: 1–30, 31–60, 61–90 und mehr
  als 90 Tage überfällig; heute fällig; in 1–7 bzw. 8–30 Tagen und später fällig.
  Der heutige Berliner Kalendertag bildet die Basis; gespeicherte Fälligkeitsdaten
  werden als Kalendertage behandelt, ohne Verschiebung durch Zeitumstellung.
- Nur offene Kundenrechnungen `SENT`/`OVERDUE` brutto und freigegebene offene
  Lieferantenrechnungen `APPROVED` netto. Bezahlte, stornierte, abgelehnte, noch
  nicht freigegebene, fremdwährungs- und zukünftig ausgestellte Belege fehlen
  bewusst. Künftige Fälligkeiten bereits ausgestellter Belege bleiben enthalten.
- Heutiger offener Bestand unabhängig vom ausgewählten Berichtsjahr/-monat.
  Es sind keine historischen offenen Posten, bestätigten Zahlungsströme oder
  Liquiditätsprognosen. Netto-Lieferantenbeträge werden nicht mit Brutto-
  Kundenbeträgen verrechnet. Vorzeichen und Cent-Rundung je Beleg bleiben erhalten.
- Desktop: Vergleichstabelle. Handy: kompakte Karten mit beiden Beträgen und
  Beleganzahlen, ohne seitliches Verschieben der Fälligkeitsdarstellung. Die
  separate Belegliste darf weiterhin innerhalb ihrer eigenen Tabelle scrollen.
  Die mobile Browserprüfung hat diese Darstellungsentscheidung ausgelöst.
- Ein Betrag öffnet genau seine Fälligkeitsgruppe; außerdem lässt sich der ganze
  offene Kunden-/Lieferantenbestand öffnen. Lieferantenbelege führen korrekt zum
  Eingangsdetail. Zwischenzeitlich geänderte Fälligkeiten werden dort kenntlich gemacht.
- Der bestehende Belegendpunkt erlaubt jetzt `kind=supplier_open` und optional
  `dueBucket` für beide offenen Belegarten. Monatsfilter und Fälligkeitsfilter
  für fakturierte/freigegebene Periodenwerte werden abgelehnt. Rollen-/Firmenschutz,
  konsistente Transaktion, no-store und Belegobergrenzen bleiben bestehen.
- Das Frontend prüft alle acht Gruppen, ihre Reihenfolge und den exakten Cent-
  und Anzahlabgleich mit offenen/überfälligen Summen. Belegantworten müssen den
  angefragten Filter sowie passende Fälligkeitsdaten und Statuswerte enthalten.
  Backend und Frontend müssen gemeinsam aktualisiert werden: Fehlende neue
  Antwortfelder führen zur Fehlermeldung, nicht zu erfundenen Nullgruppen.
- Nachweise: 53 gezielte Frontend-Tests in vier Suites bestanden; nach dem letzten
  mobilen Layoutwechsel die beiden betroffenen Report-Suites mit 47 Tests erneut
  bestanden. Invoice-Service: 50 Tests, inklusive Tagesgrenzen, Zeitumstellung,
  Schaltjahr, exakter großer/vorzeichenbehafteter Beträge und gefilterter Pagination.
  Typecheck, gezieltes ESLint sowie Backend- und abschließender Web-Build erfolgreich.
- Echter JWT-Gateway/DB-Test: alle acht Gruppen für beide Belegarten stimmen mit
  ihren Datenbank-gefilterten Listen überein, auch bei gewähltem Vorjahr. Rollen,
  fremde Firmen, manipulierte Header, ungültige Filter und 503 bei fehlender
  Lieferantenquelle geprüft. Kein Versand, keine Zahlungsbuchung.
- Browser: Desktop 1265 px und Handy 390 px; Vorjahr/Monat und Lieferanten-/
  Kunden-Belegaufruf geprüft. Bei 390 px kein seitenweiter Überlauf. Screenshots
  `output/management-due-desktop.jpg` und `output/management-due-mobile.jpg`
  zeigen ausschließlich synthetische Laborbelege.
- Manueller Laborlauf ordnungsgemäß mit `finish` beendet: seine Testkonten und
  frisch angelegte Testdatenbank wurden entfernt. Browser-Testtab geschlossen und
  Größenüberschreibung zurückgesetzt. Vorhandene Firmendaten bleiben unverändert.
  Die Fixture kann für weitere Tests neu erzeugt werden.

## Manuelle Kunden-Zahlungseingänge (03.10.2026)

- Zugang über **Rechnungen → Zahlungseingänge & Restbetrag** sowie aus den
  Kunden-Belegdetails der Geschäftsführung. Nur ADMIN/MANAGER, serverseitig
  aus dem geprüften JWT-Firmenkontext; keine Browser-Preis-/Rechtefreigabe.
- Positive, versendete EUR-Kundenrechnungen unterstützen Teil-/Vollzahlungen:
  Cent-Strings, Zahlungsdatum bis zum heutigen Berliner Kalendertag und nicht
  vor Rechnungsdatum, Zahlungsart, eindeutiger Belegbezug, optionale Notiz und
  explizite Bestätigung des tatsächlich geprüften Eingangs.
- Eine Zahlung reduziert den aktuellen Brutto-Restbetrag in Übersicht,
  Fälligkeitsgruppen, Belegnachweis und Detail. Nettoumsatz und ursprüngliche
  Rechnungsbeträge ändern sich nicht. Erst der vollständig erfasste Bruttobetrag
  setzt PAID; eine Korrektur öffnet den korrekten Restbetrag wieder.
- Korrektur ausschließlich als begründeter neuer REVERSAL-Eintrag. Original,
  Betrag, Referenz, Erfassungszeit und Bearbeiter bleiben erhalten. Kein Löschen,
  keine Rücküberweisung. UI nennt dies ausdrücklich eine Korrektur der Erfassung.
- Migration `20261003010000_invoice_manual_payments`: eigene Tenant-/Invoice-/
  Actor-Fremdschlüssel, nur eine Gegenbuchung pro Original, unveränderbare Zeilen,
  SQL-Prüfungen für Cent-Balance, Datum, Dubletten, Korrektur und geschützte
  Rechnungsköpfe. Keine automatische Übernahme lokaler Browser-Zahlungen und
  keine Umschreibung bestehender Rechnungen. Technische Append-only-Sicherung,
  keine Behauptung einer abgeschlossenen GoBD-/Steuerberaterabnahme.
- Provider-Login-ID wird ausdrücklich zum aktiven Datenbank-Firmenkonto aufgelöst;
  fremde oder inaktive Bearbeiter können nicht eingetragen werden. Ein erster
  echter FK-Test hatte diese unterschiedliche Identität aufgedeckt und wurde
  vor dem erfolgreichen Wiederholungslauf korrigiert.
- Schreibvorgänge sperren dieselbe Rechnung innerhalb einer Transaktion.
  Doppelversuche sind idempotent, widersprüchliche Schlüssel, Doppelzahlungen
  und Überzahlungen werden abgewiesen. Bei unbestätigter Antwort hält die UI
  denselben Vorgang mit demselben Schlüssel für einen sicheren Wiederholversuch;
  das Schließen bleibt möglich. Keine automatische Neuanlage mit neuer ID.
- Altdaten mit PAID, aber ohne zentrale Einträge: offen 0 aufgrund des Status,
  erfasster Betrag 0 und deutlicher Hinweis auf fehlenden Nachweis. Es werden
  keine Bankeingänge, historischen Salden oder Zahlungszeitpunkte erfunden.
  Nachträgliche Übernahme braucht einen gesonderten fachlich geprüften Ablauf.
- Grenzen: noch kein Bankimport/-abgleich, Skonto, Vorauszahlung, Gutschriften-
  zuordnung, Fremdwährung, Lieferantenzahlung, Kontenbuchung oder vollständige BWA.
  Obergrenze 500 Erfassungen je Rechnung; Platz für jede zugehörige Gegenbuchung
  ist reserviert (insgesamt maximal 1.000 Einträge). 50.000 relevante Einträge je Report.
- Echte PostgreSQL-/JWT-Abnahme im frisch migrierten Wegwerflabor: Teil-/
  Vollzahlung, Wiederöffnung durch Gegenbuchung, gleiche/parallele Anfragen,
  Überzahlung, Dubletten, Header-Spoofing, Rollen-/Firmentrennung, SQL-Änderungs-/
  Löschsperren, unveränderter Umsatz und exakt abgestimmte Restbeträge. Fehlende
  Zahlungstabelle erzeugt 503 statt Null-/Teilsummen.
  Auch Commit ohne zugehörige PAID-Änderung wird durch eine verzögerte SQL-
  Constraint-Prüfung abgewiesen. Der Grenzfall 500 Eingänge plus alle 500
  Gegenbuchungen wurde in der echten migrierten Datenbank bestanden; weitere
  Eingänge sind gesperrt, sämtliche Originale bleiben korrigierbar.
- Browserprüfung mit ausschließlich synthetischen Belegen: Zugriff aus
  Rechnungen und Geschäftsführung, Zahlung 10,00 EUR (Rest 29,00 → 19,00),
  begründete Korrektur (zurück 29,00); 390/320 px ohne Seiten-/Dialog-Querüberlauf.
  Bilder: `output/invoice-payments-desktop.png`, `output/invoice-payments-mobile.png`,
  `output/invoice-payments-correction-mobile.png`.
- Pilot-/Produktions-Rollout bleibt offen: Backup/Restore-Nachweis, gemeinsam
  aktualisierte API und Web-/Desktop-Oberfläche, Anwendung der Migration auf
  fachlich geprüften Firmendaten sowie Abnahme im frisch gebauten Windows-Installer.
  In diesem Schritt wurde die Migration nur in Wegwerf-Testdatenbanken angewendet.
- Prüfnachweise: gesamter Frontend-Regressionslauf 113 Suites / 741 Tests grün;
  anschließend alle sechs betroffenen Suites mit finalen Zusatzprüfungen erneut
  ausgeführt: 68 Tests grün. Invoice-Service: 57 Tests grün. Typecheck, gezieltes
  ESLint, Backend-Build und abschließender Web-Build erfolgreich. Die bestehende
  Vite-Warnung zu dynamischem/statischem appointmentService-Import bleibt bestehen.
- Der manuelle Browser-Laborlauf wurde mit `finish` beendet. Seine synthetischen
  Konten und frisch erzeugte Datenbank wurden entfernt; eigene Testtabs geschlossen
  und Größenüberschreibung zurückgesetzt. Echte Firmendaten unverändert. Der
  nicht-manuelle JWT-/DB-Lauf wurde nach den letzten SQL-/Report-Sicherungen erneut
  ausgeführt; die Fixture ist jederzeit aus dem Testskript neu erzeugbar.

## Zentraler Bankimport – Prüfliste (03.10.2026)

Die folgende Prüfstufe ergänzt den Zahlungskern, ohne Zahlen zu verändern:
UTF-8-CSV-Vorschau, unverändertes Original/SHA-256, eindeutige Buchungs-IDs je
Konto, atomarer Dubletten-/Konfliktschutz und Firmen-Importhistorie sind umgesetzt.
Sie erzeugt keine Zahlungen, Bankkontostände, Kosten oder bestätigten Zuordnungen.
Die oben genannten Grenzen des Zahlungskerns gelten weiter für den tatsächlichen
Bankabgleich; „kein Bankimport“ ist durch diese ausdrücklich ungeklärte Prüfstufe
ergänzt, nicht durch automatische Buchführung ersetzt.

Echter JWT-/DB-Lauf bestätigt unveränderte Jahreswerte, offene Posten,
Fälligkeitsgruppen und Rechnungssalden vor/nach Import. Kapazität 5.000, beschädigte
Quelle, fehlende Tabelle, Rollen/Firmen, Wiederholung und gleichzeitige Importe
wurden geprüft. Migration nur im Wegwerflabor, nicht auf Firmendaten.
Bedienung, CSV-Vertrag, Nachweise und nächste Abnahme:
[Bankimport-Prüfstufe](BANK_STATEMENT_REVIEW_IMPORT.md).

## Banknachweis an vorhandene Eingänge anbinden (03.10.2026)

Die erste manuelle Zuordnung ist umgesetzt: Positive EUR-Bankbuchung an einen
bereits erfassten, nicht korrigierten Überweisungseingang mit exakt gleichem
Betrag und Datum verbinden; nur aktive ADMIN/MANAGER und mit Prüfvermerk sowie
ausdrücklicher Bestätigung. Quelle und unveränderbare LINK/UNLINK-Historie werden
geprüft. Korrektur der Zahlung erfordert vorheriges Aufheben der Verbindung.
Die Zuordnung erzeugt keine Zahlung und verändert keine Reportzahlen. Genau das
wurde über echten JWT-/DB-Weg einschließlich Konkurrenz und voller
Korrekturkapazität geprüft. Eine CSV-Zuordnung ist keine unabhängige Bestätigung
durch die Bank. Geprüfte neue Bankeingänge sind in der folgenden Fortschreibung
beschrieben. Teil-/Sammelzuordnung, Lieferantenzahlungen, Live-Kontenstand,
historische Zahlungsberichte und vollständige BWA bleiben offen.
Migration nur im Wegwerflabor, kein Firmen-/Installer-Rollout.
Details und aktuelle Nachweise: [Bankimport und Zuordnung](BANK_STATEMENT_REVIEW_IMPORT.md).

## Geprüfte neue Bankeingänge (04.10.2026)

Ein tatsächlicher, noch nicht erfasster Eingang kann nach exakter Rechnungsprüfung
aus einer positiven EUR-Bankbuchung ausdrücklich erfasst werden. Zahlung und
Nachweis werden gemeinsam gespeichert; Brutto-Restbetrag, offener Belegnachweis
und Fälligkeitssummen aktualisieren sich. Fakturierter Netto-Umsatz und ursprünglicher
Rechnungsbetrag ändern sich nicht. Voller Ausgleich setzt den Status PAID.
Der CSV-Import selbst sowie LINK/UNLINK vorhandener Zahlungen verändern keine Zahlen.

Gleicher Betrag/Tag auf derselben Rechnung wird bei neuer Bankerfassung konservativ
zur Dublettenprüfung gesperrt. Ursprung bleibt nach Aufheben erhalten; keine zweite
Zahlung durch verlorenen Belegbezug. Geänderter Restbetrag/Quellenhash, konkurrierende
Schreibvorgänge, ungültiger Status/Währung und Teilbuchung werden abgefangen.
Fehlende/beschädigte Quellen liefern 503, nicht eine falsche Erfolgsmeldung.

Echter JWT, neue migrierte Wegwerf-DB und absichtlicher API-Ausfall nach Eingang/
Status-Schreiben geprüft: kompletter Rollback und sichere identische Wiederholung.
Browserbeispiel: 7,00 EUR Eingang, Rest 119,00 → 112,00 EUR; nach Aufheben keine zweite
Neuerfassung möglich. Die 320-px-Prüfung führte zum kürzeren Dialogkopf; Rechnungsliste
wird nach dem Bankdialog neu geladen und zeigt Fremdwährungen korrekt.
Migration nur im Labor. Kein Firmeneinsatz, keine neue Windows-Abnahme,
keine unabhängige Bankbestätigung, kein Live-Kontenstand und weiterhin keine
vollständige BWA. Details: [Bankimport und Neuerfassung](BANK_STATEMENT_REVIEW_IMPORT.md).

## Wiederverwendbare Bank-Spaltenprofile (04.10.2026)

Die zentrale Prüfliste unterstützt explizit gespeicherte Firmen-Mappings für
abweichende CSV-Spaltennamen und deklarierte Zusatzspalten. Profil und Original
bleiben unverändert nachweisbar; neue/fehlende Spalten oder beschädigte Profile
führen nicht zu stillen Ersatzwerten. Kein Bankabruf oder automatische Zahlung.
Die neuen echten JWT-/DB-Tests bestätigen unveränderte Rechnungssalden,
Jahreswerte, offene Posten und Fälligkeiten durch Profile und Bankimport.
Kapazität, Firmentrennung, Quellen-/Profilhash und vollständiger API-Rollback
geprüft. Migration nur im Labor; Bankanbieter-Referenzkorpus und vollständige
BWA-/Bankabnahme bleiben offen. [Bedienung und Nachweise](BANK_STATEMENT_REVIEW_IMPORT.md).

## Nachweise des vorherigen Übersichtsschritts

- Vollständiger aktuell ausgeführter Frontend-Testlauf: 111 Suites, 695 Tests grün.
  Die Inventarliste enthält 112 konfigurierte Dateien; diese Zahl ist nicht die
  Anzahl tatsächlich ausgeführter Suites. Neue Report-Tests werden ausgeführt.
- Invoice-Service: 42 Tests grün, darunter sieben neue Berechnungs-/Grenzfalltests.
- Beta-Typecheck, gezieltes ESLint sowie Frontend- und Invoice-Service-Build grün.
- Weg über echten lokalen JWT-Login, Produktions-Gateway/Router und frisch
  migrierte Wegwerf-Datenbank: Monats-/Jahres-/Vorjahresbeträge, Centwerte,
  Rollenverweigerung, manipulierte Header, Mandantentrennung, heutige offene Posten,
  Entwurf/Prüfung/Fremdwährung/Zukunft, Query-Validierung und no-store geprüft.
- Kontrolliert fehlende Eingangsrechnungsquelle liefert 503; nach Wiederherstellung
  wieder 200. Kein Mailversand, keine Änderung echter Geschäftsbelege.
- Browserprüfung: Desktop, 900 px, 390 px und 320 px; Monats-/Jahreswechsel,
  Diagramm, Tabellen, helle/dunkle Darstellung und kein seitenweiter Querüberlauf.
  Screenshots unter `output/management-report-*.png` zeigen nur Labor-Firmendaten.
- Nach Ende des manuellen Tests wurde geprüft, dass dessen eigene Testdatenbank
  und Managerkonto bereits entfernt waren; die Wiederherstellungsprüfung musste
  nichts löschen. Keine produktiven Firmendaten wurden verändert.

Wiederholbare Prüfung: `pnpm exec tsx scripts/test-local-auth-gateway.ts
--field-documents --manual` im Backend. Nur validierte Loopback-Testdienste;
manuellen Lauf mit `finish` beenden, damit eigene Testkonten und die frisch
angelegte Testdatenbank entfernt werden. Keine produktiven Zugangsdaten nutzen.
