# Original und Angebotsrevision vergleichen

Stand 09.10.2026. Im Quellcode umgesetzt und mit synthetischen Daten geprüft.
Noch nicht in der normalen Installation aktiviert; keine Veröffentlichung.

Anschließende Ergänzung: [Revisionshinweise auf Kunden-PDFs und im Versand](ANGEBOTSREVISION_PDF.md)
im Quellcode umgesetzt. Die unten genannten Testzahlen beschreiben den
Vergleichsschritt; die PDF-Erweiterung dokumentiert ihre neueren Nachweise separat.

Die anschließende [Absicherung des Beta-Testbefehls](BETA_TEST_GATE.md) schließt
die unten beschriebene Testentdeckungslücke für den verbindlichen gemeinsamen
Prüflauf. Ein direkter Jest-Suchlauf bleibt lediglich eine Entwicklerdiagnose.

## Bedienung

In der zentralen Angebotsliste öffnet „Änderungen vergleichen“ den Vergleich
einer Revision mit ihrem unmittelbaren Original. Beim Original ohne eigene
Vorgängerrevision wird der direkte Nachfolger verglichen. Zwischenstände mit
Vorgänger und Nachfolger vergleichen sich mit ihrem Vorgänger; der spätere
Nachfolger hat einen eigenen Vergleichsknopf.

Der Vergleich lädt beide Belege frisch. Er zeigt:

- Originalnummer, Revisionsnummer, Änderungsgrund und gespeicherte Zeitstände;
- beide Nettosummen und die genaue Nettodifferenz inklusive Gesamtbeleg-Kondition;
- neue, entfallene, geänderte und unveränderte Positionen;
- Änderungen an Überschrift, Langtext, Menge, Einheit, Abrechnungs-Einzelpreis,
  Kategorie, Positionsanpassung und relativer Reihenfolge;
- Änderungen an Bauvorhaben, Gültigkeit und Gesamtbeleg-Nachlass/-Zuschlag;
- einen Hinweis, wenn die gespeicherte Briefvorlage geändert wurde.

Unveränderte Positionen sind zunächst ausgeblendet und über einen Filter sichtbar.
Desktop zeigt Original/Revision nebeneinander; das Smartphone untereinander.
Lange Texte umbrechen. „Stand aktualisieren“ lädt nur neu. Filtern und Schließen
lösen keine Schreibanfrage und keine Warnung über ungespeicherte Eingaben aus.

Neue Belegnummer, Erstellungszeit und Status allein sind keine Leistungsänderung.
Positionsbeträge werden vor Gesamtbeleg-Konditionen gezeigt; die Angebotssummen
enthalten diese Kondition einmal. Einzelpreise dürfen vier Nachkommastellen haben,
Positions-/Angebotssummen und ihre Differenz werden auf zwei Stellen dargestellt.
Keine Umsatzsteuer-, Istkosten-, Nachkalkulations- oder Gewinnberechnung.

## Eindeutige Zuordnung statt Textvergleich

Die Revisionserstellung speichert atomar eine unveränderliche Zuordnung zwischen
alter und neuer Positions-ID in `QuoteRevision.positionLinks`. Nur der Server
erstellt diese Zuordnung; der Client darf sie nicht mitsenden. Fehlende oder
widersprüchliche Kopierergebnisse rollen Entwurf und Verknüpfung zurück.

Eine spätere Bearbeitung ändert die Zuordnung nicht. Löschen und Neuanlegen
derselben Leistung wird deshalb korrekt als entfallen plus neu angezeigt.
Gleiche Überschriften/Langtexte werden nicht verwechselt. Einfügen oder Entfernen
einer Position kennzeichnet nicht pauschal die verbleibenden Positionen als
verschoben: verglichen wird die relative Reihenfolge der erhaltenen Positionen.

Der Vergleich prüft die gegenseitige Original-/Nachfolger-Verknüpfung, gleiche
Kunden-ID, Originalversion, EUR-Währung, eindeutige IDs, Preispräzision,
Positionsanpassungen und gespeicherte Summen mit der gemeinsamen Centrechnung.
Unklare Daten werden nicht als verlässliche Vergleichszahlen angezeigt.
Bei Ladefehlern gibt es eine ausdrückliche Wiederholungsmöglichkeit. Antworten
eines geschlossenen Fensters oder früheren Kontos werden verworfen.

Die Oberfläche ist für ADMIN, MANAGER und USER vorgesehen; GUEST löst dort keine
Abfrage aus. Das ersetzt keine serverseitige Gateway/JWT-Berechtigungsabnahme.
Der Vergleich genehmigt, versendet und speichert nichts. Nicht gespeicherte
Änderungen aus anderen Fenstern werden nicht eingerechnet.

## Datenbank und Auslieferung

Die neue additive Migration
`20261009170000_quote_revision_position_links` folgt auf
`20261009150000_quote_revisions` und ergänzt eine nullable JSONB-Spalte mit
Array-/Längenkontrolle. Der bestehende Unveränderlichkeits-Trigger schützt auch
die neue Spalte. Alte Verknüpfungen werden nicht nachträglich umgeschrieben:
fehlende Zuordnungen bleiben unbekannt. Die Oberfläche erklärt diese Grenze,
statt alte Positionen anhand ihres Texts oder ihrer Nummer zu erraten.

Beide Migrationen zuerst isoliert gegen PostgreSQL abnehmen und danach gemeinsam
mit kompatiblen Services, Prisma-Client und Frontend ausliefern. Das neue Backend
ist nicht mit dem alten Datenbankschema kompatibel. Nicht einzelne Dateien in
die laufende Installation kopieren.

## Nachweise

- Normaler Frontend-Testlauf: 145 Suiten / 1.063 Tests bestanden.
  Testinventar um die Vergleichstests und bereits konfigurierte Angebots-
  Bearbeitungs-/Revisions-/API-Tests ergänzt; keine Tests aus der Schranke entfernt.
- Das Inventar enthält 146 deklarierte Dateien. Die vorhandene
  `src/services/__tests__/invoiceGenerationService.test.ts` wurde im normalen
  Jest-Lauf nicht entdeckt, auch nicht mit einem eigenen frischen Cache.
  Separater Aufruf mit `--runTestsByPath`: eine Suite / 16 Tests bestanden.
  Insgesamt wurden damit 146 unterschiedliche Suiten / 1.079 Tests bestanden;
  die Ursache der abweichenden normalen Testentdeckung bleibt vor Freigabe
  zu klären. Der Inventarcheck allein beweist keine tatsächliche Testentdeckung.
- 22 gezielte Frontend-Tests für Vergleich und Dialog bestanden, darunter doppelte
  Texte, Reihenfolge, Hinzufügen/Entfernen, Konditionen, Centdifferenzen, veraltete
  Preisangaben, falsche Verknüpfungen, Kontowechsel, Wiederholen und Schließen.
- 90 Angebots-, 82 Rechnungs- und 12 Lieferschein-Tests bestanden. Neue echte
  Express-HTTP-Tests mit simulierten Transaktionen prüfen die feste Zuordnung,
  Wiederholung nach Positionsersetzung und Rückrollen bei fehlenden Kopien.
  Sie beweisen keine PostgreSQL-Sperren oder Trigger. Migrationstests sind statisch.
- Frontend-, Quote- und Invoice-TypeScript-Prüfungen bestanden; Prisma-Client aus
  dem erweiterten Schema erfolgreich generiert.
- Tatsächlicher Vergleichsdialog in isoliertem Chromium bei 1440 × 1080 und
  390 × 844 geprüft: Bildschirmgrenzen, Textumbruch, exakte Nettodifferenz,
  Filter, Aktualisieren und Schließen. Keine Schreibanfragen, Schließwarnungen
  oder Seitenfehler. Vier Screenshots visuell geprüft; nur synthetische HTTP-Daten.
- Echte DB-Generalprobe um unveränderliche Positionszuordnungen, deren Erhalt
  nach identischer Positionsersetzung und Revision → AB erweitert. Der Aufruf
  scheiterte weiterhin bei `local-status`, vor DB-Erstellung/Migration; die lokale
  Docker-Linux-Engine ist nicht erreichbar. Kein bestandener Datenbank-Nachweis.
- Normale `dist/index.html` und `release/win-unpacked/resources/app.asar` per
  SHA256 unverändert. Keine Firmenmigration, SMTP-Mail, Installation,
  Veröffentlichung, Domain oder zusätzlichen Hostingkosten.
  Der eigene UI-Testserver auf Port 4197 wurde anschließend beendet.

Offen bleiben echte DB-/Gateway-/Windows-Abnahme,
Nachträge für bereits angenommene Aufträge und kontrollierte Revisionsrücknahme.
Vergleichsausdruck, Belegfreigabe und automatisches Zurückschreiben aus dem
Vergleich sind nicht Teil dieser Erweiterung. Marktreife/Fehlerfreiheit ist
damit nicht behauptet.
