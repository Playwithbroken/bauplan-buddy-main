# Belegtexte und eigenes Briefpapier

## Gemeinsame Firmenuebernahme (28.10.2026)

**Briefpapier fuer alle Belegarten speichern** verwendet jetzt einen einzigen
serverseitigen Speichervorgang fuer Angebot, Auftragsbestaetigung, Rechnung und
Lieferschein. Alle vier erwarteten Versionen werden unter gemeinsamen Sperren
vor dem ersten Schreiben geprueft. Die Sperren entsprechen den bestehenden
Einzelspeicherungen. Ein Konflikt oder Datenbankfehler hinterlaesst keinen
teilweise uebernommenen Stand.

Uebernommen werden ausschliesslich das eingebettete Briefpapier und die
Millimeterwerte. Jede Belegart behaelt ihre gespeicherten Texte; offene eigene
Textaenderungen bleiben im Editor erhalten. Gespeicherte Kundenprofile und
historische Belegstaende werden nicht ueberschrieben. Die gewollte Textaenderung
kann anschliessend mit **Vorlage zentral speichern** gespeichert werden.

Waehrend der Speicherung sind Eingaben und Auswahl gesperrt. Bei Konflikten
oder fehlender Bestaetigung wird ein erneuter Schreibversuch bis zum bewussten
Neuladen gesperrt. Ein Verbindungsfehler kann auch nach erfolgreichem Commit
auftreten; deshalb behauptet die Oberflaeche dann keine Ruecknahme. Vor einem
Neuladen oder Vorlagenwechsel wird das Verwerfen eigener Eingaben bestaetigt.
Spaete Antworten nach Firmen-, Benutzer- oder Sitzungswechsel werden verworfen.

Die Antwort enthaelt nur die vier neuen Versionen statt vier Bildkopien.
Frontend und Invoice-Service muessen gemeinsam aktualisiert werden; es ist
keine neue Datenbankmigration noetig. Die Laborprobe ist reproduzierbar mit
`pnpm --dir backend exec tsx scripts/rehearse-company-stationery.ts` und nutzt
einen eigenen temporaeren PostgreSQL-15-Container mit rein synthetischen Daten.
Sie deckt echten dritten-Schreibfehler samt Rollback und parallele Bulk-/Einzel-
speicherung ab. Service-Kontextheader ersetzen keine Gateway-/JWT-Abnahme.

Die browserseitige HTTP-Probe laeuft mit `npm run test:e2e:company-stationery`:
echte Vorlagenverwaltung und echter API-Client, synthetische Antworten,
Service Worker bewusst blockiert. Sie ersetzt weder die Anmeldung ueber den
Gateway noch eine Offline-/Installer-Abnahme. Im schmalen Editor umbrechen
die Aktionsbeschriftungen; Kundenauswahlfehler bleiben lesbar und sind durch
Neuladen behebbar.

## Eingebettetes Firmenbriefpapier (27.10.2026)

Pruefnachlauf 27.10.2026: Der eigene Import nutzt einen explizit lokal
gebuendelten PDF-Worker. Leere, defekte und mehrseitige Dateien ersetzen
keine vorhandene Vorlage. A4-Bilder funktionieren hoch und quer; der
Dateieingang bleibt auf 5 MiB begrenzt, das gespeicherte Bild auf
1.400.000 Zeichen. Bei Bedarf wird die JPEG-Kodierung begrenzt verkleinert.

Waehrend des Imports sind Speichern, Neuladen und Bereichswechsel in der
zentralen Vorlagenverwaltung gesperrt. Dateiabschluss nach Firmen-, Benutzer-,
Beleg- oder Kundenwechsel wird verworfen. Auch ein Rueckwechsel A-B-A
uebernimmt keine alte Antwort. Bei Fehlern bleibt die bisherige Vorschau
erhalten und die Meldung bekommt den Tastaturfokus.

Beim Verteilen auf alle Belegarten werden Briefpapier und Abstaende
uebernommen. Die unterschiedlichen Belegtexte anderer Arten bleiben
erhalten. Noch nicht gespeicherte Texte des geoeffneten Editors bleiben
ebenfalls im Editor; sie lassen sich anschliessend mit **Vorlage zentral
speichern** bestaetigen. Die damals noch getrennte Folge wurde am
28.10.2026 durch die oben beschriebene atomare Firmenuebernahme ersetzt.

Die drei bisherigen Zuordnungsluecken sind geschlossen; Importclosure
401 gruen. [Aktueller Pruefstand mit Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#briefpapierintegration-und-sichere-dateiuebernahme-vom-27102026).

Die PDF-Ausgabe bietet das Kontrollkästchen **Mit Briefpapier**: angekreuzt enthält das PDF Logo und Firmenfuß, ohne Häkchen werden diese Bereiche freigehalten. Rechnungsdownload, Rechnungsdialog, Kunden-AB, Lieferscheine und Arbeitszettel bieten diese Auswahl am Beleg; lokale Angebote, Rechnungen, Lieferscheine und Bestellungen übernehmen sie aus den lokalen Druckeinstellungen. Die Auswahl ändert keine gespeicherten Belegdaten. E-Mail-Anhänge bleiben vollständige digitale PDFs.

Die Vorlage **MB Metallbau Höfelmeyer GmbH** ist aus dem bereitgestellten einseitigen Scan als auswählbare Vorlage hinterlegt. Unter **Belegtexte und Briefpapier** lässt sie sich mit **Briefpapier MB Höfelmeyer übernehmen** auswählen; **Briefpapier für alle Belegarten speichern** übernimmt Briefpapier und Abstände in die vier Firmenvorlagen, unter Beibehaltung ihrer unterschiedlichen Belegtexte. Kundenspezifische Vorlagen bleiben eigenständig. Die vier Speichervorgänge verwenden die vorhandenen Versionsprüfungen; bei einem Konflikt zeigt die Oberfläche die Zahl bereits gespeicherter Vorlagen an.

Eigene einseitige PDFs sowie vollständige A4-Bilder (PNG/JPEG, bis 5 MB Eingang) können ebenfalls geladen werden. PDFs werden im Browser unter Berücksichtigung ihrer Seitenrotation gerendert. Gespeichert werden ein begrenztes eingebettetes Bild und die Seitenmaße. Die mitgelieferte Vorlage wird auch offline aus dem Anwendungspaket geladen. Es erfolgen keine externen Bildabrufe.

Digitale PDFs betten Kopf und Fuß in die reservierten Bereiche jeder Seite ein. Der leere Scanbereich wird nicht über den Beleginhalt gelegt. Logos behalten auch im Querformat ihre Proportionen; der Fuß sitzt dann zentriert. Der automatisch erzeugte Firmenkopf/-fuß entfällt bei dieser Vorlage. Die vorhandene Option **Eigenes vorgedrucktes Briefpapier** unterdrückt das eingebettete Bild beim Druck und behält die Freiräume und Seitenzahlen bei. Standard für den Scan: oben 42 mm auf allen Seiten, unten 15 mm Rand plus 15 mm reservierter Briefpapierfuß.

Angebote, Kunden-AB, Rechnungen und Lieferscheine bewahren das eingebettete Briefpapier in ihren vorhandenen Beleg-/Versandsnapshots. Neue Bestellversandsnapshots übernehmen das Firmenbriefpapier der Rechnungsvorlage ohne Rechnungstexte; gespeicherte Bestellversände bleiben eigenständig. Arbeitszetteldruck verwendet aktuell das Firmenbriefpapier der Rechnungsvorlage, ohne kommerzielle Texte zu übernehmen. Für lokale Angebote, Rechnungen, Lieferscheine und Bestellungen gibt es zusätzlich eine gemeinsame Auswahl in den lokalen Druckeinstellungen; sie wird mit diesen gespeichert und gesichert. Explizite gespeicherte Belegvorlagen haben weiterhin Vorrang.

Die PDF-Schnittstellen akzeptieren die Bilddaten innerhalb eines auf 2 MB begrenzten JSON-Requests. Die vorhandenen JSON-Felder und Vorlagenarten werden erweitert, ohne neue Datenbankmigration. Die Ergänzung ist im Quellprojekt umgesetzt und gebaut; eine laufende Firmeninstallation wurde nicht umgestellt.

Prüfung: 31 Frontend-Tests und 33 Backend-Tests erfolgreich, Renderer-Typecheck und Webbuild erfolgreich; betroffene Common-, Invoice-, Quote-, Delivery- und Procurement-Builds erfolgreich. Ein echter Browser hat den Offline-Preset und den Import des gedrehten Original-PDFs geprüft. Native PDF-Prüfung: 40 Varianten / 129 A4-Seiten mit kurzen und langen Belegen, Hoch-/Querformat und beiden Renderern. Eingebettete Bilder pro Seite, vollständige letzte Position, sichere Textbereiche und A4-Seitenmaße maschinell geprüft; sechs Muster und ausgewählte Folgeseiten zusätzlich gerendert und visuell geprüft. Die Muster unter `output/pdf/hoefelmeyer` sind Layoutbeispiele mit synthetischen Beleginhalten.

Reproduktion: `pnpm --dir backend exec tsx --tsconfig ../tsconfig.app.json scripts/generate-company-letterhead-qa.ts`, anschließend `python scripts/verify-company-letterhead-pdfs.py`. Browserprüfung: `node scripts/verify-letterhead-browser.mjs <Pfad-zum-Original-PDF>`.

Ergänzung 08.10.2026: [Gemeinsamer Belegabschluss und Arbeitszettel](PROFESSIONELLER_ARBEITSZETTEL.md)
übernehmen den ruhigen AB-Stil für zentrale Summen/Fußzeilen. Arbeitszettel bieten
nun ebenfalls Hoch-/Querformat und eigenes Briefpapier; eine eigene einstellbare
Arbeitszettel-Text-/Randvorlage bleibt offen. Quellcode/PDFs sind geprüft, der neue
Serverlauf ist mangels laufender Docker-Engine noch nicht abgenommen.

Stand: 01.10.2026. Implementiert und im isolierten Labor geprüft; keine Produktionsfreigabe und keine Migration einer bestehenden Firma.

## Bedienung und Geltungsbereich

In Einstellungen unter **Belegtexte und Briefpapier** können ADMIN/MANAGER getrennte Vorlagen für Angebot, Kunden-Auftragsbestätigung, Rechnung und Lieferschein speichern. Der Geltungsbereich ist entweder der Firmenstandard oder ein vorhandener Kunde der angemeldeten Firma. Web und Desktop verwenden dieselbe zentrale API.

Die Auswahl beim Anlegen eines Belegs lautet: individuelle Beleganpassung vor Kundenvorlage vor Firmenstandard vor Systemstandard. Eine gespeicherte Kundenvorlage ist ein vollständiges eigenes Profil, kein partieller Override. Änderungen am Firmenstandard verändern daher keine bereits gespeicherte Kundenvorlage. Neue Belege ohne eigene Anpassung übernehmen die gültige Vorlage beim Speichern, nicht erst beim späteren Drucken.

Die tatsächlichen Formulare für Angebot, Kunden-AB, Rechnungsentwurf und Lieferschein bieten **Texte und Abstände für diesen Beleg anpassen**. Dort wird die gültige Vorlage geladen und nur für diesen Beleg bearbeitet. **Anpassung verwerfen / zentrale Vorlage verwenden** verwirft die lokale Anpassung; beim Speichern wird wieder die dann gültige zentrale Vorlage ausgewählt. Bereits angelegte unveränderliche AB-/Rechnungsstände werden hierdurch nicht umgeschrieben. Angebots-/Lieferscheinentwürfe dürfen ihre gespeicherte Vorlage explizit ändern. Freigegebene historische Stände werden nicht stillschweigend aktualisiert.

Anpassbar sind zwei Klartextfelder: vor den Positionen und unmittelbar nach der Positionstabelle, vor Summen und kaufmännischen Konditionen. Leere Texte sind zulässig. Pflichtdaten, Steuerhinweise, Beträge und Konditionen bleiben getrennt und werden nicht durch freie Texte ersetzt. Maximal 2.000 Zeichen und 40 Zeilen pro Feld, keine HTML-Auswertung und keine automatische Platzhalterersetzung.

## Millimeterwerte und Druckwege

| Einstellung | Zulässige Werte |
| --- | --- |
| Linker / rechter Rand | Je 10 bis 30 mm |
| Oberer Rand | 10 bis 30 mm |
| Unterer Rand | 10 bis 25 mm |
| Freiraum oben auf Briefpapier: erste Seite / Folgeseiten | Je 10 bis 50 mm |
| Zusätzlich reservierter Briefpapierfuß | 0 bis 25 mm |
| Abstand vor / nach der Tabelle | Je 0 bis 15 mm |

Werte sind numerisch, mit maximal einer Nachkommastelle. Beide A4-Ausrichtungen verwenden dieselben Millimeterwerte, inklusive asymmetrischer Seitenränder. Große Reservierungen und lange Texte können zusätzliche Seiten erforderlich machen; Inhalte werden nicht in vorgedruckte Bereiche gepresst.

**Blankopapier / vollständiges PDF** enthält Firmenkopf und Fuß. **Eigenes vorgedrucktes Briefpapier** unterdrückt diese digitalen Elemente und reserviert die eingestellten Bereiche. Empfänger, Belegtitel, Metadaten, Positionen, Summen und erforderliche Hinweise bleiben vorhanden. Seitenzahlen bleiben innerhalb des sicheren Nutzbereichs. Erste Seite und Folgeseiten haben getrennte obere Reservierungen.

Die zentralen Rechnungs-, AB- und Lieferschein-PDFs bieten beide Ausrichtungen und Papierarten. Der lokale gemeinsame PDF-Renderer übernimmt die gespeicherte Vorlage ebenfalls; der Rechnungsdialog gibt die gewählte Ausrichtung/Papierart auch im lokalen Modus weiter. Rechnungen aus der zentralen API werden aus dem gespeicherten Serverstand gedruckt, nicht aus nachträglich rekonstruierten lokalen Firmenstammdaten.

Rechnungs- und Angebots-E-Mail-Anhänge bleiben vollständige digitale PDFs mit Ausstellerangaben. Eine Briefpapierauswahl beim Download schaltet den Mailanhang nicht um. Es wurde kein echter Versand ausgelöst. Kunden-AB-Mailversand bleibt ein separates offenes Arbeitspaket.

## Speicherung, Schnittstellen und Rechte

Die additive Migration `20261001030000_document_templates` ergänzt `DocumentTemplateProfile` sowie nullable JSON-Felder an Quote, Invoice und DeliveryNote. Die Kunden-AB bewahrt die Vorlage in ihrem vorhandenen unveränderlichen Snapshot. Bei AB zu Rechnung wird die Rechnungsvorlage separat aufgelöst: Angebots-/AB-Einleitung wird nicht blind zur Rechnungseinleitung.

Interne Invoice-Service-Routen (Gateway-Präfix `/invoices`):

- `GET /document-templates/:kind`, optional `customerId`; ADMIN, MANAGER, USER.
- `PUT /document-templates/:kind`, Body `template`, `expectedVersion`, optional `customerId`; ADMIN und MANAGER.
- `PUT /document-templates/company-stationery`, Body ausschliesslich `letterhead`, `layout` und `expectedVersions` fuer alle vier Belegarten; ADMIN und MANAGER. Uebernimmt Firmenbriefpapier und Abstaende gemeinsam in einer Transaktion. Belegtexte und gespeicherte Kundenprofile bleiben erhalten.
- Belegarten: `quote`, `orderConfirmation`, `invoice`, `deliveryNote`.
- `GET /:id/pdf?orientation=portrait|landscape&paper=digital|letterhead`; ADMIN/MANAGER, gespeicherter zentraler Rechnungsstand.

Eine noch nicht vorhandene eigene Vorlage hat `version: 0`; ein PUT erstellt Version 1. Weitere Änderungen erhöhen die Version. Veraltete Versionen werden mit 409 abgewiesen, statt konkurrierende Bearbeitung zu überschreiben. Transaktion und Advisory Lock schützen auch die erstmalige parallele Anlage. GET/PDF-Antworten sind privat und nicht cachebar. Unbekannte Felder, fremde Kunden, falsche Rolle, ungültige Millimeterwerte und unzulässige Papierarten werden abgewiesen.

Die Datenbank schützt die Zugehörigkeit eines Kunden über einen zusammengesetzten Firmen-/Kunden-Fremdschlüssel. Profile haben Bearbeiter, Version und Zeitstempel; dies ist keine vollständige Audit-Historie aller Textänderungen.

Gespeicherte **Texte und Layoutwerte** bleiben von späteren Vorlagenänderungen unabhängig. Dies allein versiegelt nicht sämtliche historischen CI-Daten aller älteren Druckwege: lokaler Angebotsdruck und Lieferscheindruck beziehen Firmenbranding weiterhin aus ihrem bestehenden Profilpfad. Rechnungs-/AB-Snapshots und unveränderliche Mailanhänge haben die jeweils bereits vorhandenen Snapshot-Schutzregeln. Keine pauschale Behauptung revisionssicherer Archivierung.

## Prüfnachweise

- Regulär entdeckte Beta-Testsuite: 105 Suites / 651 Tests grün, inklusive zentraler Vorlagenverwaltung, veralteter Antworten nach Firmen-/Kundenwechsel und rechtsbündiger PDF-Spalten. Der lokale Rechnungsdienst wurde zusätzlich explizit mit 16 erfolgreichen Tests geprüft, einschließlich Hoch-/Querformat und Briefpapier. Renderer-Typecheck und Web-Produktionsbuild erfolgreich; bestehender nicht blockierender Importhinweis zum Terminservice bleibt. Das statische Testinventar zählt 106 konfigurierte Dateien; der Rechnungsdienst wird hier vom normalen Jest-Discovery nicht gefunden, deshalb sein ausdrücklicher Zusatzlauf. Die Discovery-Abweichung ist vor dem Release-Gate zu klären, nicht als vollständig abgedeckte Standardauswahl auszuweisen.
- Backend-Builds: Common, Invoice-, Quote- und Delivery-Service erfolgreich. Invoice-Service 26, Quote-Service 42 und Delivery-Service 10 Tests grün.
- `pnpm --dir backend test:customer-order-chain`: echte HTTP-Router, Prisma und PostgreSQL in einer eigenen temporären Datenbank mit zwei synthetischen Firmen. Firmen-/Kunden-/Belegpriorität, Versionskonflikte, parallele Profilanlage, fremde Kunden, DB-Fremdschlüsselsperre und eingefrorene Vorlagen in allen vier Belegarten geprüft. PDF-Endpunkte mit beiden Ausrichtungen/Papierarten sowie Rollen-/Firmensperren geprüft. Service-Kontextheader, keine vollständige Gateway-/JWT-/Browser-/Installer-Abnahme.
- `pnpm --dir backend test:central-backup`: aktuelles Schema mit 61 Tabellen zweimal unabhängig vollständig rückgesichert. Neue Vorlagenprofile und gespeicherte Belegvorlagen stimmen exakt überein; Schutzregeln und verschlüsselte Archiv-Recovery geprüft. Kein produktiver Cloud-Backupdienst. Nur selbst erzeugte Labor-Datenbanken und Sicherungen entfernt.
- Native PDF-Prüfung: 18 Varianten / 42 Seiten, alle Seiten gerendert und visuell geprüft. Server-AB/Rechnung/Lieferschein jeweils digital/Briefpapier und hoch/quer; Server-Angebots-Mail hoch/quer; lokales Angebot digital/Briefpapier und hoch/quer. Textbestand, A4 auf jeder Folgeseite, Seitenränder, Briefpapierreservierungen und numerische Spaltenpositionen zusätzlich maschinell geprüft. Zwei synthetische Muster bleiben unter `output/pdf`, nicht als gültige Kundenbelege.

Die PDF-Prüfung fand und behob einen Folgeseiten-Formatwechsel sowie falsch angesetzte rechtsbündige Mengen im lokalen Renderer. Kurze Schlusspassagen werden mit dem nachfolgenden Summenblock zusammengehalten, soweit dieser in den verfügbaren Seitenbereich passt.

## Kontrollierte Inbetriebnahme und verbleibende Grenzen

1. Eindeutige Zielinstallation/Firma/Datenbank festlegen, Dienste und Schreibzugriffe für das Wartungsfenster kontrollieren; keine Verbindung anhand eines geratenen Zielnamens ändern.
2. Vollständige Sicherung erstellen und unabhängige Rücksicherung verifizieren. Migration über den bestehenden Preflight-/Deploy-Weg ausführen; kein Entwicklungs-Reset und keine alten Tabellen entfernen.
3. Backend, generierten Prisma-Client und Frontend gemeinsam aktualisieren. Der neue Code benötigt das neue Schema; keine neue Oberfläche mit einer alten Datenbank als betriebsbereit deklarieren.
4. Angemeldeten Ablauf im Browser und installierten Desktop testen: Rollen, Firmenwechsel, Kundenauswahl, konkurrierende Bearbeitung, vier Belegarten, Angebot zu AB zu Rechnung und PDF-Download.
5. Echtes Briefpapier im jeweiligen Drucker kalibrieren: Originalgröße 100 %, keine automatische Seitenskalierung. Erste/Folgeseite prüfen, danach kundenspezifische Vorlagen freigeben.

Nicht in diesem Schritt enthalten: freier Drag-and-drop-Layouteditor, eigene Schrift-/Tabellenspaltenvorlagen, HTML/Richtext, Platzhalter, pixelgenaue Live-Vorschau in der alten Druckvorschau oder das Löschen eines gespeicherten Kundenprofils zur erneuten Firmenvererbung. Eigener PDF-/PNG-/JPG-Briefpapierimport ist inzwischen integriert. Lokale Einstellungen sind keine zentrale Ersatzspeicherung. Arbeitszettel-/Bestellvorlagen und sämtliche Legacy-Druckwege sind nicht Teil dieser vier zentralen Vorlagentypen.

Keine bestehende Firmendatenbank migriert, kein Kunde angeschrieben, nichts veröffentlicht und keine allgemeine Fehlerfreiheits- oder Normkonformitätszusage erteilt.

Die synthetischen PDF-/PNG-Zwischendateien unter `tmp/pdfs/document-template-qa` sind nach der Prüfung noch vorhanden: Die Umgebung hat ihre geprüfte, ausschließlich auf diesen eigenen Ordner begrenzte Bereinigung blockiert. Kein Löschen behauptet und keine Umgehung verwendet. Die beiden Ausgabedateien stimmen per Hash mit den zuletzt geprüften nativen PDFs überein.
