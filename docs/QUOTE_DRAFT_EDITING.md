# Angebotsentwürfe bearbeiten und Positionspreise anpassen

Stand: 08.10.2026. Im Quellcode umgesetzt; keine Produktions- oder Installerfreigabe.

Ergänzung 09.10.2026: [Gesamtbeleg-Nachlässe und Zuschläge](GESAMTBELEG_KONDITIONEN.md)
sind inzwischen im zentralen Editor und in der vollständigen AB-/Rechnungskette
ergänzt. Die nachfolgenden Einschränkungen zum Gesamtbeleg beschreiben den
historischen Erststand vom 08.10.; für diese Erweiterung gilt der verlinkte neue Stand.

## Bedienung und Grenzen

In der zentralen Angebotsübersicht (`/quotes`) öffnet **Bearbeiten** einen frisch
vom Server geladenen Entwurf. Angebotsnummer und Kunde bleiben unverändert.
Bearbeitbar sind Bauvorhaben, optionales Gültigkeitsdatum, Positionsüberschrift,
Langtext, Reihenfolge, Menge, Einheit und Verkaufspreis. Neue Positionen lassen
sich ergänzen; vorhandene werden mit ihren zentralen IDs aktualisiert.

Je Position gibt es **Keine**, **Nachlass** oder **Zuschlag**. Basis-Einzelpreis und
Prozent bleiben im Angebot gespeichert. Nachlass: 0–100 %, Zuschlag: 0–1.000 %,
jeweils höchstens zwei Nachkommastellen. Der wirksame Netto-Einzelpreis wird
einmal auf vier Nachkommastellen kaufmännisch gerundet; anschließend wird jede
Position auf Cent gerundet und die Summe aus diesen Centbeträgen gebildet.
UI-Integerrechnung und Server-Decimalrechnung verwenden dieselbe Regel.
Eingaben, die beim bisherigen JSON-Zahlenformat Stellen verlieren würden, werden
im Editor abgewiesen, statt einen abweichenden Speicherbetrag zu versprechen.

Auftragsbestätigung und Rechnung übernehmen den wirksamen Einzelpreis aus dem
Angebot – nicht erneut den Prozentsatz. Dadurch entsteht kein doppelter Rabatt.
Der zentrale Versand-Snapshot berechnet Netto und Steuer mit derselben
positionsweisen Rundung wie die bestehende AB-/Rechnungskette. Ein älterer Beleg
mit abweichender gespeicherter Summe wird nicht stillschweigend korrigiert oder
versendet (`quote_totals_require_review`). Für §13b bleibt die vorhandene
ausdrückliche Steuerentscheidung erforderlich; ein Preisnachlass entscheidet
nicht über die steuerliche Einordnung.

Der ältere zentrale Erstellungsweg verlor bisher den Positionsrabatt: Der Client
übertrug den ungekürzten EP, der Server ignorierte das angezeigte Gesamtfeld.
Er überträgt jetzt wirksamen EP und geprüfte Preisanpassung. Die Vorschau verwendet
ebenfalls die neue Cent-Rundung. Ein noch nicht unterstützter Gesamtbeleg-Nachlass
wird ausdrücklich abgewiesen.

Gesamtbeleg-Nachlässe, ein eigener Prozent-/Basispreis-Ausweis im Kunden-PDF,
Kundenwechsel im bestehenden Angebot und neue Revisionen bereits versendeter
Angebote sind noch nicht enthalten. Die älteren lokalen Angebotswege sind damit
nicht automatisch vollständig vereinheitlicht.

## Schutz vor Verlust und Überschreiben

- Nur ADMIN, MANAGER und USER dürfen freie Entwürfe bearbeiten. Eine verbindliche
  Statusentscheidung bleibt ADMIN/MANAGER vorbehalten; GUEST bleibt ausgeschlossen.
- Inhaltsänderungen benötigen die geladene `expectedUpdatedAt`-Revision. Der
  Server sperrt zuerst die Quote-Zeile innerhalb einer Transaktion und liest den
  aktuellen tenantgebundenen Stand. Veraltete Speicherstände erhalten 409.
- SENT, APPROVED, REJECTED, CONVERTED sowie Angebote mit Projekt,
  Auftragsbestätigung oder irgendeinem Versand-Snapshot sind geschützt. Das gilt
  auch bei fehlgeschlagenem Versand, dessen unveränderter Snapshot erneut
  verwendet werden kann. Der alte PATCH-Endpunkt kann diese Sperre nicht umgehen;
  versendete/verwendete Angebote lassen sich auch dort nicht löschen oder auf
  Entwurf zurücksetzen. SENT wird nicht per freiem Status-PATCH gesetzt.
- Status-PATCHs ändern keine Positionen mehr. Inhalt und Status dürfen nicht in
  einer Anfrage vermischt werden. Projektübernahme verlangt ein angenommenes
  Angebot. Versandaufnahme verwendet denselben Zeilen-Lock und prüft unter dem
  Lock nochmals die Version des vorher erstellten Snapshots; keine echte Mail
  wird durch diese Änderungen automatisch versendet.
- Der Server ignoriert übermittelte Positionssummen und übernimmt beim Bearbeiten
  keine fremden Positions-IDs, Kundenzuordnungen oder Client-Metadaten. Bestehende
  sonstige Positionsdaten bleiben erhalten. Bei fachlichen Änderungen werden
  veraltete Preisreferenzen und der alte Kalkulationslauf-Link entfernt; reine
  Bauvorhabensänderungen behalten unveränderte Referenzen.
- Ein Doppelklick erzeugt keinen zweiten Speicheraufruf. Automatische PATCH-
  Wiederholungen sind deaktiviert. Erst eine Bestätigung mit passender Angebots-ID
  und neuer Revision entfernt den Sitzungsentwurf. Bei Fehlern bleiben die Eingaben
  erhalten; **Aktuellen Stand prüfen** ersetzt sie nicht.
- Schließen fragt bei Änderungen nach; während des Speicherns ist Schließen
  blockiert. Der Zwischenentwurf liegt nur in sessionStorage, getrennt nach Firma,
  Mitarbeiter und Angebot. Wiederherstellen ist ausdrücklich und nur bei derselben
  zentralen Ausgangsrevision möglich. Kein dauerhafter oder verschlüsselter Backup.

Die visuelle Prüfung fand außerdem einen gemeinsamen Dialogfehler: Die erste
Größenmessung lief vor dem Einhängen des Portal-Inhalts und blieb bei 240 px.
`DialogFrame` reagiert jetzt auf den tatsächlich eingehängten Inhaltsknoten und
misst sofort erneut. Das hilft auch den anderen Dokumentfenstern. Bewegungs-,
Größen- und mobile Begrenzungsregeln bleiben bestehen.

## Abnahme

Aktueller Lauf: 142 Frontend-Suites / 1.021 Tests bestanden. Quote-Service: 68,
Invoice-Service: 75 und Delivery-Service: 12 Tests bestanden (zusammen 155;
inklusive HTTP-Tests mit gemockter Transaktion, keine neue PostgreSQL-Abnahme).
Frontend-Beta-Typecheck und Quote-Service-Typecheck bestanden.

Frontend-Gesamtsuite und gezielte Tests für Eingaben, Wiederherstellung,
Speicherkonflikte, bestätigte Revisionen, API-Retry-Schutz und Erstellungsadapter
wurden ausgeführt. Backend: Quote-Sicherheits-/HTTP-Tests mit gemockter Transaktion
sowie bestehende Invoice-/Delivery-Suites. Die Decimal-Rechentests vergleichen
angepasste Angebotspreise mit der tatsächlichen `confirmationTotals`-Funktion
einschließlich Halbcentfällen und 0/7/19 % Steuer.

Ein isolierter Headless-Browser prüft den wirklichen Editor bei 1440 × 1080 und
390 × 844: passende Anfangshöhe, kein horizontaler Dialogüberlauf, Prozentfelder,
genau ein ausdrücklicher Speicherklick, keine JavaScript-Seitenfehler. Screenshots:
`tmp/quote-edit-ui-qa/`. Diese Prüfung verwendet ausschließlich synthetische Auth-
und HTTP-Antworten und ersetzt keine echte Login-/Datenbankprüfung.

Der PostgreSQL-Laborlauf `test:customer-order-chain` wurde um echte parallele
Entwurfsänderungen, Mandanten-/Rollenschutz und Nachlass/Zuschlag bis zur
bestätigten AB und Rechnungsentwurf erweitert. Seine Ausführung scheiterte bei
`local-status`, weil die lokale Docker-Linux-Engine nicht läuft – vor Anlage einer
Testdatenbank. Dieser neue Integrationsabschnitt ist deshalb noch **nicht** als
bestanden zu betrachten. Wiederholung bei laufenden lokalen Diensten:

```powershell
pnpm --dir backend run test:customer-order-chain
```

Es wurde keine bestehende Firmen-Datenbank verändert, keine Mail geschickt und
kein neuer Installer erstellt. Normale `dist/index.html` und Release-ASAR blieben
nach Hashvergleich unverändert. Offen: echte PostgreSQL-/JWT-Abnahme, isolierter
Windows-Build und Bedien-/Druckabnahme, vollständige Angebotsrevisionen und
Gesamtbeleg-Preiskonditionen mit sauberer Übernahme in alle Folgedokumente.
