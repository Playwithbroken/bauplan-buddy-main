# Bestelldateien, Lieferanten-AB und Lieferübersicht

Stand: 04.10.2026. Implementiert und im isolierten lokalen Auth-/Datenbanklabor geprüft; keine Produktionsfreigabe.

## Bedienung

Im zentralen Bereich **Einkauf und Lieferungen → Zentraler Dokumenteneingang** eine PDF-/Bilddatei hochladen. Der vorhandene IMAP-Eingang verwendet dieselbe Auslesewarteschlange, sofern ein Firmenpostfach bereits eingerichtet ist. Es wurde kein echtes Postfach verbunden.

- **Bestellung prüfen:** Lieferant und Artikel müssen eindeutig in den aktiven Firmenstammdaten vorhanden sein. Firma oder Projekt auswählen, Original kontrollieren und die Übernahme ausdrücklich bestätigen. Es entsteht eine zentrale Bestellung zur Freigabe mit Belegnummer, Datum, Mengen und Preisen aus der Datei. Katalogpreise ersetzen keine Belegpreise. Der Import versendet nichts und protokolliert keinen bereits erfolgten Versand.
- **Lieferanten-AB prüfen:** Die App sucht die eigene Bestellnummer, prüft Lieferant und Positionen und vergleicht mit dem unveränderlichen Nachweis der tatsächlich versendeten Bestellfassung. Mengen, Preise, Währung, Nettosumme und Termine werden verglichen. Eindeutig zugeordnete Abweichungen können nach ausdrücklicher Prüfung als abweichende Bestätigung dokumentiert werden; die Bestellung wird dabei nicht stillschweigend geändert.
- **Original herunterladen:** Die vorhandene Originaldatei bleibt beim Beleg. Ein verknüpfter Bestell-/AB-Beleg und eine dateibasierte Lieferantenbestätigung sind durch Datenbanktrigger gegen spätere Änderung beziehungsweise Löschung geschützt. Diese technische Eigenschaft ist keine pauschale Zusage vollständiger GoBD-Konformität.
- **Lieferübersicht:** Artikel, Lieferant, Bestellung und Projekt suchen; offene, überfällige oder vollständige Positionen filtern. Die Tabelle zeigt bestellt, bestätigt, tatsächlich angekommen und offen. Bestätigte Positionstermine haben Vorrang; ein bloßer Wunschtermin wird ausdrücklich als nicht zugesagt gekennzeichnet.

Beispiel: 100 Stück bestellt, 100 Stück bestätigt, 60 Stück nach physischer Kontrolle als Wareneingang gebucht → 40 Stück offen. Eine AB oder ein hochgeladener Lieferschein allein erhöht keine angekommene Menge. Bei einer manuellen AB ohne Positionsdaten erfindet die App keine bestätigte Menge.

## Preisverlauf im Rechnungsabgleich

Im zentralen Einkauf zeigt **Rechnung prüfen** bei offenen Rechnungen den aktuellen Abgleich vor der Freigabe. Preisänderungen gegenüber früheren Belegen stehen oben im Fenster. Die Freigabe verwendet die im Dialog geprüfte Belegversion. Bereits abgeschlossene Belege oder Konten ohne Freigaberecht nutzen **Abgleich ansehen**.

Berechtigte Personen sehen den letzten belegten Nettopreis je Einheit. Der Vergleich sucht ab dem Rechnungsdatum 56 Tage zurück und verwendet nur frühere freigegebene oder bezahlte Rechnungen mit Originalbeleg. Lieferant, zugeordneter Artikel, Mengeneinheit und Währung müssen übereinstimmen. Unterschiedliche Preise am selben letzten Vergleichstag werden zur Klärung angezeigt.

Der Vergleich nennt Belegnummer und Belegdatum und zeigt, um wie viel sich der Preis geändert hat. Positionsrabatte und Positionszuschläge fließen ein. Gemeinsame Fracht- oder Rüstkosten bleiben im separaten Nebenkostenblock. Bei anderer Rechnungsmenge erinnert der Hinweis an mögliche Staffelpreise. Die Ursache einer Abweichung wird im Einkauf geprüft. Der Preisverlauf hat keine Auswirkung auf Freigabe und Zahlungsstatus. Für direkt einem Bauvorhaben zugeordnete Rechnungen ohne Artikelpositionen steht dieser Vergleich nicht zur Verfügung.

**Vergleichsbeleg öffnen** lädt das konkrete Original zur Position. Dateigröße und Prüfsumme müssen vor Vorschau und Download mit dem gespeicherten Nachweis übereinstimmen. PDF-Seiten lassen sich direkt im Fenster durchblättern. **Zurück zum Abgleich** führt zur geprüften Rechnungsposition zurück.

Die Geldwirkung vergleicht den aktuellen Positionsnettobetrag mit dem früheren Netto-Einzelpreis für die heute berechnete Menge. Die Übersicht summiert rechnerische Mehrkosten und Ersparnisse separat und nennt die Anzahl der Positionen mit Vergleichspreis. Positionen ohne eindeutigen Vergleich und gemeinsame Nebenkosten bleiben außen vor.

Im freigegebenen zentralen Schreibbetrieb können Admin und Projektleitung in der Einkaufsübersicht **Preis zur Klärung markieren**. Der Vermerk bleibt mit Bearbeiter und Zeitpunkt an der Position sichtbar. Mit **Klärung abschließen** wird das Ergebnis dokumentiert. Die Rechnungshistorie enthält beide Einträge. Wer denselben Vermerk zeitgleich bearbeitet, muss den aktuellen Stand neu laden. Die Freigabe ist eine separate Aktion.

Die Rechnungsübersicht zeigt berechtigten Personen die Zahl offener Preisklärungen je Rechnung. Nach dem Speichern wird die Übersicht aktualisiert. Kann sie nicht geladen werden, bleibt der gespeicherte Vermerk im Rechnungsabgleich sichtbar und die Übersicht fordert zum Neuladen auf.

Über **Offene Preisklärungen** lässt sich die Rechnungsliste auf betroffene Belege eingrenzen. Ein erneuter Klick zeigt wieder alle Rechnungen. Die Auswahl erscheint, sobald für die vorhandenen Rechnungen vollständige Angaben vorliegen.

Die Suche in der zentralen Rechnungsliste findet Rechnungsnummern, Lieferanten, Bestellungen und zugeordnete Bauvorhaben. Suchtext und Auswahl offener Preisklärungen lassen sich gemeinsam verwenden.

## Unterstützter Erkennungsumfang

Dies ist ein konservativer erster Import, kein universeller Leser beliebiger Lieferantenlayouts. Digitale PDFs werden als Text gelesen, gescannte PDFs und PNG/JPEG/TIFF über den vorhandenen lokalen OCR-Weg. Übernahmen bleiben prüfpflichtig. OCR unter 85 % Texterkennung, widersprüchliche Summen, unbekannte Positionsspalten, fehlende Pflichtangaben oder uneindeutige Zuordnung sperren die Übernahme.

Der aktuell geprüfte explizite Aufbau sieht beispielsweise so aus:

```text
Auftragsbestätigung
AB-Nummer: AB-2026-42
Bestellnummer: BE-2026-17
Datum: 04.10.2026
Lieferant: Metall GmbH
Liefertermin: 20.10.2026
Währung: EUR
Pos. Bezeichnung Menge Einheit Einzelpreis Gesamtpreis
1 Profil 100,00 Stk. 20,00 2000,00
Nettobetrag: 2000,00 EUR
```

Eine Bestelldatei verwendet den Titel `Bestellung` und keine AB-Nummer. Mit einer zusätzlichen Spalte `Liefertermin` werden explizite Termine je Position gelesen. Unterschiedliche Positionstermine bleiben einzeln erhalten; daraus wird kein erfundener Gesamttermin gebildet. Datumsangaben müssen als gültiges `TT.MM.JJJJ` oder `JJJJ-MM-TT` vorliegen.

Noch nicht automatisch übernommen werden insbesondere Kalenderwochen, mehrdeutige Zahlen wie `1.234`, mehrzeilige oder unbekannte Tabellenlayouts, mehrere Bestellreferenzen in einer AB, Teilbestätigungen ohne alle Bestellpositionen, Alternativartikel und unklare Artikelbezeichnungen. Hier bleibt der Originalbeleg zur manuellen Klärung; die bestehende manuelle Lieferantenbestätigung kann genutzt werden. Maximal 100 vollständig lesbare Positionen und 500 geprüfte Bestellkandidaten werden unterstützt. Zusätzliche Lieferantenprofile müssen anhand echter, freigegebener Belege geprüft werden.

## Sicherheits- und Speicherregeln

- Nur der angemeldete eigene Mandant wird verwendet. Übergebene Rollen-/Mandantenheader bestimmen weder Rechte noch Firmenzuordnung.
- Lesen ist mit Einkaufs-Leserecht möglich; Bestellung und AB benötigen die vorhandenen Fachrechte und einen aktiv freigegebenen zentralen Schreibbetrieb.
- Der Server liest das Original vor jeder Übernahme erneut, prüft Datei-/Auslese-Hash sowie aktuelle Bestellrevision und rechnet beziehungsweise ordnet neu zu.
- Originalverknüpfung, Lieferantenbestätigung/Bestellung und Audit werden gemeinsam in einer serialisierbaren Transaktion gespeichert. Konkurrierende oder doppelte Übernahmen werden verhindert; auch ein nachgelagerter Datenbankfehler darf keine Teilbuchung hinterlassen.
- Reine Wareneingangsbuchungen ändern zwar die technische Bestellrevision, machen aber einen weiterhin identischen kommerziellen Versandnachweis nicht ungültig. Eine tatsächlich geänderte Bestellung verlangt dagegen einen passenden neuen Versandnachweis.
- Nach erfolgreicher Übernahme bietet der Dialog keine zweite Buchung an. Ein fehlgeschlagenes Neuladen der Übersicht wird von einem fehlgeschlagenen Schreibvorgang unterschieden. Die Bestätigungscheckbox wird nicht als Formularentwurf wiederhergestellt.

## Datenbankupdate und Betriebsgrenzen

Erforderlich ist die zusätzliche Migration `20261004010000_supplier_order_document_evidence`. Sie wurde nur auf frisch angelegten, isolierten Testdatenbanken angewendet. Die vorhandene Firmen-/Produktionsdatenbank wurde nicht migriert.

Der Lesedialog prüft die drei aktiven Nachweistrigger und den gültigen eindeutigen Verknüpfungsindex. Fehlen diese, meldet er das notwendige Update und sperrt die Übernahme. Auch direkte Schreibaufrufe werden mit HTTP 503 abgewiesen. Ein produktiver Rollout verlangt zuerst Sicherung, Migrationsprobe und Freigabe über den bestehenden Betriebsprozess.

Die zentrale Oberfläche wird von Web und Desktop gemeinsam genutzt. Ein neuer Windows-Installer und der neue Ablauf im installierten Programm wurden in diesem Arbeitspaket nicht gebaut oder abgenommen. Offline-Dateien werden nicht automatisch in den zentralen Import übertragen.

Nicht Teil dieses Lieferantendokument-Pakets sind Lieferanten-Rechnungszahlungen, automatische Lieferannahme, automatischer Bestellversand oder ein produktiv verbundenes Mailpostfach. Der bestehende Rechnungsabgleich bleibt separat erhalten. Die anschließend ergänzte [zentrale Einkaufs-Nachkalkulation](PROJECT_PURCHASE_POSTCALCULATION.md) liest freigegebene Rechnungsanteile samt Nebenkosten direkt aus den zentralen Quellen, ohne eine zweite Kostenkopie. Sie ist noch keine vollständige Lohn-/Verbrauchs-/Projektgewinnrechnung.

## Prüfung und Wiederholung

Aus dem Projektverzeichnis:

```powershell
npm run typecheck:beta
npx jest --runInBand src/components/operations/OrderDocumentReviewDialog.test.tsx src/components/operations/SupplierDeliveryOverview.test.tsx src/domain/supplierDeliveryOverview.test.ts
npm run build
```

Aus `backend` mit bereits laufendem, lokalem Supabase-Testdienst auf 127.0.0.1:46321/46322:

```powershell
pnpm --filter procurement-service test
pnpm --filter procurement-service build
pnpm test:supplier-order-documents-gateway
```

Das Gateway-Labor verwendet echte lokale Authentifizierung, Produktionsrouter, echte PDF-Dateien und eine frisch migrierte eigene Testdatenbank. Es prüft Dokumentpreise statt Katalogpreise, Projektzuordnung, Abweichungen, 100/60/40-Teilmengen, Mandanten-/Rollenisolation, Hash-/Revisionskonflikte, Dubletten, konkurrierende Übernahmen, Unveränderlichkeit, fehlende Migrationssicherung und atomaren Rollback bei einer absichtlich verzögerten Datenbankverletzung. Beim Ende werden nur diese synthetischen Benutzer und die neue Testdatenbank entfernt.

`pnpm lab:supplier-order-documents` hält diese Wegwerfumgebung zur manuellen UI-Prüfung auf Port 4191 offen. Sie verwendet keine bestehende Firmen-Datenbank und belegt nicht den Benutzer-Port 4188. Mit `finish` beenden; Zugangsdaten sind ausschließlich temporäre Laboridentitäten.

Vor Marktreife fehlen der repräsentative echte Belegkorpus, zusätzliche Layoutprofile, produktive Firmenmigration, Mail-/Scanner-Betriebsabnahme und Web-/Installer-Endabnahme.

### Ergebnis am 04.10.2026

- Gesamte konfigurierte Frontend-Suite: 123 Suiten / 807 Tests bestanden; die drei neuen Import-/Lieferübersichtssuiten nach dem letzten UI-Schliff erneut mit 21 Tests bestanden.
- Einkaufstest-Suite: 202 Tests bestanden. Typecheck, Einkauf-Service-Build, Web-Produktionsbuild und ESLint der betroffenen Oberfläche bestanden.
- Auth-/PDF-/Datenbanklabor mit vollständigen neuen Migrationen: bestanden, einschließlich gesperrter Übernahme bei fehlenden Nachweistriggern und vollständigem Rollback bei einem absichtlich verzögerten Speicherfehler. Datenbankfehler liefern keine SQL-/Geschäftsdaten im Antworttext.
- Browserprüfung: Lieferübersicht und explizite AB-Übernahme mit echter lokaler Testauthentifizierung; Handybreiten 320/390 und Desktop geprüft. Nach Speicherung erscheint keine widersprüchliche Meldung „nichts übernommen“ und keine erneute Übernahmeaktion.
- Nachweise: `output/supplier-delivery-desktop.png` und `output/supplier-ab-mobile.png`, ausschließlich synthetische Geschäftsdaten. Temporäre Viewport-Einstellungen zurückgesetzt, eigener Testtab geschlossen und Testdatenbank samt drei Testkonten entfernt. Die ursprüngliche Benutzeranmeldung blieb unangetastet.
- Nicht geprüft: Migration einer bestehenden Firma, universelle Layout-/OCR-Qualität und neues installiertes Windows-Programm. Kein Commit, Deployment oder Produktivschreibzugriff.
