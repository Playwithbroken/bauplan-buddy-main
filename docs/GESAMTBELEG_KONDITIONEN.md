# Gesamtbeleg-Nachlässe und Zuschläge

Stand: 09.10.2026. Quellcode-Erweiterung, keine Produktions- oder Installerfreigabe.

## Bedienung

In `/quotes` einen unversendeten, unbenutzten Entwurf über **Bearbeiten** öffnen.
Unter den Positionen gibt es **Nachlass oder Zuschlag auf den Gesamtbeleg**:
Art, Prozent oder fester Nettobetrag, Wert und eigene Bezeichnung für den Beleg.
Die Vorschau zeigt Positionssumme, signierte Korrektur und die endgültige Nettosumme.
**Keine** entfernt die Kondition ausdrücklich. Öffnen oder Eingeben speichert nichts.
Dies ist eine Belegkondition, kein zahlungsabhängiges Skonto.

Erlaubt ist genau eine Gesamtbeleg-Kondition zusätzlich zu den bestehenden
Positionsanpassungen. Nachlass höchstens 100 % bzw. die Positionssumme;
Prozentzuschlag höchstens 1.000 %. Werte haben höchstens zwei Nachkommastellen.
Ein fester Zuschlag auf einen Beleg mit Positionssumme null wird abgewiesen.
Netto bleibt nichtnegativ und höchstens 1 Billion EUR. Die bestehende maximale
Positionsanzahl von 500 bleibt erhalten.

## Rechenregel und Folgebelege

1. Positionsanpassung einmal auf den Basis-Einzelpreis anwenden, EP auf vier Stellen runden.
2. Jede Menge × wirksamer EP auf Cent runden; diese Positionsbeträge summieren.
3. Prozentkorrektur auf dieser Summe berechnen und separat auf Cent runden.
   Festbeträge sind bereits Centbeträge. Nachlass abziehen, Zuschlag addieren.
4. Für Belege mit Gesamtbeleg-Kondition wird die Steuer auf die gesamte angepasste
   Bemessungsgrundlage eines einheitlichen Steuersatzes gerundet. Keine Mischsteuersätze.

Beispiel: Positionssumme 292,50 EUR; Nachlass 5 % = 14,63 EUR;
Netto 277,87 EUR; Steuer 19 % = 52,80 EUR; Gesamt 330,67 EUR.
Nicht das Endergebnis nochmals mit 95 % multiplizieren: die separat gerundete
Korrektur muss sich mit den im Beleg gezeigten Beträgen exakt abstimmen lassen.

Die steuerliche Bemessungsgrundlage folgt der Trennung von Positionssumme und
Beleg-Nachlässen/-Zuschlägen in [Peppol BIS Billing, Regeln BR-S-08 und BR-S-09](https://docs.peppol.eu/poacc/billing/3.0/bis/).
Das ist keine Aussage, dass der vollständige Beleg bereits als XRechnung oder
ZUGFeRD validiert wurde. Die zentrale E-Rechnungs-Ausgabe dieser Konditionen fehlt noch.
§ 13b bleibt ein gesonderter, ausdrücklich bestätigter Steuerkontext mit Nachweis;
ein Rabatt aktiviert weder § 13b noch irgendeine Steuerbefreiung.

Browser und Dienste verwenden denselben reinen Integer-Rechenkern in
`backend/common/src/documentAdjustment.ts`. Gespeicherte Einzelpreise und
Positionsbeträge bleiben durch die Gesamtbeleg-Kondition unverändert.
Eine proportionale Centverteilung ist für spätere Auswertungen vorbereitet,
aber noch nicht an tatsächliche Positionskosten oder historische Lernpreise angebunden.

Der zentrale Versand-Snapshot, die Kunden-Auftragsbestätigung und die vollständige
Rechnung übernehmen die Kondition und die finalen Summen genau einmal. Auch der
lokale Angebots-PDF-Download berücksichtigt sie. PDFs zeigen Positionssumme,
Kondition, Netto, Steuer und Endbetrag separat. AB-Prüfung und Rechnungsübersicht
zeigen die übernommene Kondition ebenfalls an.

## Speicherung und Schutz

Keine neue Datenbankmigration. Die validierte Kondition wird im reservierten,
servergeschriebenen JSON-Feld `metadata.documentAdjustment` auf **allen** Positionen
gespeichert. Alle Zeilen müssen dieselbe Kondition tragen; eine einzelne fehlende,
widersprüchliche oder manipulierte Zeile wird nicht als gültiger Gesamtbeleg gedeutet.
Kunden-Stammdaten und Briefvorlagen werden dafür nicht zweckentfremdet.
Die Wiederholung in Positionsmetadaten ist eine Übergangslösung; eine spätere
dedizierte Belegspalte muss bestehende Snapshots und Hashes erhalten.

Client-Summen, Steuerbeträge und berechnete Korrekturbeträge sind nicht autoritativ.
Die API berechnet sie selbst. Alte Bearbeitungsclients ohne das neue Eingabefeld
behalten die vorhandene Kondition; nur explizites `null` entfernt sie.
Versionsvergleich, Mandantenfilter, Zeilensperre, Rollen und die Sperre versendeter,
angenommener oder weiterverwendeter Angebote bleiben aktiv.
Der Editor verwirft seine Eingaben erst, wenn eine neuere Serverrevision auch die
erwartete Kondition und Nettosumme bestätigt; eine unvollständige Bestätigung
belässt den Sitzungsentwurf für eine separate Prüfung.
Die bestehende klassische Formular-Datenstruktur kann Gesamtbeleg-Nachlässe an
die zentrale Erstellung übergeben; neue Zuschläge werden im Entwurfseditor erfasst.

AB-Snapshots werden vor Freigabe/Abrechnung zusätzlich gegen die enthaltene
Kondition nachgerechnet. Rechnungsanzeige, PDF und Versand prüfen Konsistenz mit
den gespeicherten Summen. Die normale Projekt-Rechnungserstellung darf bei einer
verknüpften Angebots-Kondition den AB-Ablauf nicht umgehen.
Historische Belege ohne Kondition werden nicht neu berechnet oder migriert;
ihre bestehende positionsweise Steuer-Rundung bleibt unverändert.

Eine Änderung der Belegkondition invalidiert die bisherigen Preis-Lernreferenzen.
Angenommene Angebote mit Belegkondition werden vorerst aus den historischen
Einzelpreis-Vorschlägen ausgeschlossen: der ungekürzte EP ist nicht der endgültige
Verkaufspreis. Kein automatisches Lernen mit irreführenden Margen.
Ungespeicherte Konditionen gehören zum bestehenden kontogetrennten Sitzungsentwurf.

## Nachweise und offene Abnahme

- Angebotsdienst: 74 erfolgreiche Tests, darunter echte HTTP-Router mit simulierten
  Transaktionen. Prozent/Festbetrag, Grenzwerte, Centverteilung, alte Clients,
  explizite Entfernung, gefälschte Beträge, Mandanten und gesperrte Belege geprüft.
- Rechnungsdienst: 81 erfolgreiche Tests. Neue HTTP-Prüfung führt beide Arten von
  Nachlass und Zuschlag durch AB-Erstellung, Freigabe und einmalige Rechnung;
  Nachweis-/§-13b-Prüfung sowie Hash- und Summenkonflikte sind enthalten.
  Diese HTTP-Prüfung verwendet eine simulierte DB, nicht PostgreSQL.
- Lieferscheindienst: 12 erfolgreiche Tests; preisfreie Nachweise bleiben unverändert.
- Frontend: 142 Testsuiten mit 1.030 erfolgreichen Tests; vollständige Typprüfung
  erfolgreich. Zusätzlich Typprüfungen beider bearbeiteten Backend-Dienste und
  Build des gemeinsamen Pakets erfolgreich. Insgesamt 167 relevante Backend-Tests
  (74 Angebot + 81 Rechnung + 12 Lieferschein).
- Isolierte Chromium-Prüfung des tatsächlichen Editors: Desktop 1440 × 1080 und
  Smartphone 390 × 844; Eingaben, Nettovorschau, genau ein explizites Speichern,
  keine Konsolenfehler, kein horizontaler Überlauf. Synthetische HTTP-Antworten,
  kein Beweis für echte Anmeldung oder Firmen-Datenbank.
- Sechs native Muster-PDFs mit je 24 Positionen: Angebot, AB und Rechnung jeweils
  A4 Hoch-/Querformat, insgesamt 17 Seiten. Texte, Summen und Geometrie geprüft;
  alle sechs Summenseiten zusätzlich gerendert und visuell kontrolliert.
  Dateien: `output/pdf/gesamtbeleg-qa/`; Generierung und Prüfung sind reproduzierbar
  über `generate-document-adjustment-pdf-qa.ts` und `verify-document-adjustment-pdfs.py`.

Die echte PostgreSQL-Rehearsal wurde um die Gesamtbeleg-Kondition erweitert,
aber in diesem Schritt **nicht erfolgreich ausgeführt**: die lokale Docker-Linux-
Engine ist nicht erreichbar. Reale Firmenbestände, Migrationen, normale Installation,
Release-Dateien und Veröffentlichung wurden nicht verändert. Der aktuelle Quellcode
ist noch nicht als neues Windows-Installationspaket abgenommen.
Hashvergleich bestätigt unverändert: `dist/index.html` und
`release/win-unpacked/resources/app.asar`. Der nur für die synthetische UI-Prüfung
gestartete lokale Server auf Port 4197 wurde anschließend beendet.

Fortschreibung 09.10.2026: [Revisionen kommunizierter Angebote](ANGEBOTSREVISIONEN.md)
anschließend im Quellcode ergänzt; echte DB-/Windows-Abnahme bleibt offen.

Nächste Punkte: echte DB-/JWT-Abnahme, isolierter Windows-Test,
zentrale E-Rechnungs-Ausgabe mit Belegkorrekturen,
Mischsteuersätze und fachlich korrektes Lernen aus angepassten Ist-Verkaufspreisen.
Keine Teil-/Abschlagsrechnung und keine automatische Nachkalkulationsbuchung durch
diesen Arbeitsschritt. Markt- oder Fehlerfreiheit ist damit nicht nachgewiesen.
