# Zentrale Einkaufs-Nachkalkulation

## Soll und Ist im Bauvorhaben

**Projekte → Nachkalkulation → Soll / Ist** öffnet die laufende Übersicht
für das gesamte Bauvorhaben. Der Abrechnungsstand vergleicht bestätigte
EUR-Auftragsbestätigungen mit netto fakturierten Rechnungen aus allen Jahren.
Gebuchte Stornos und Anzahlungsverrechnungen gehen wie im Rechnungsnachweis
ein. Die Differenz zeigt den Abrechnungsstand. Die Ermittlung abrechenbarer
Leistungen erfolgt im Auftrag.

Die Summe erfasster Istkosten umfasst freigegebene Einkaufsbelege, freigegebene
interne Arbeitskosten und aktive manuelle Beträge. Bei fehlenden Quellen oder
abweichenden Stichtagen wird keine Kostensumme angezeigt. Offene Bestellwerte
und gelieferte Positionen ohne freigegebene Rechnung erscheinen separat.
Der Einkaufsvergleich nutzt Bestell- und Rechnungswert für dieselbe
abgerechnete Menge. Die Stundenansicht verwendet die aktuelle Aufgabenplanung
und freigegebene Projektzeiten. Ein fehlender Plan bleibt als solcher sichtbar.
Fremdwährungsbelege werden ausgewiesen, die Geldsummen bleiben auf EUR begrenzt.

### Stunden und Kosten je Bauabschnitt

Unter „Nachkalkulation → Bauabschnitte“ sehen Admins und Manager die
Planstunden aus den aktuellen Aufgaben, freigegebene Ist-Stunden, die
Zeitabweichung, Stunden in Prüfung und freigegebene interne Arbeitskosten in
EUR. Fehlt bei mindestens einer aktiven Aufgabe die geplante Zeit, wird die
bekannte Teilplanung ausgewiesen und die Abweichung bleibt offen.

Neue Zeitbuchungen übernehmen den Bauabschnitt der gewählten Aufgabe beim
Speichern. Bei einer späteren Verschiebung der Aufgabe wandern ihre
Planstunden mit. Die vorhandenen Buchungen bleiben beim gespeicherten
Abschnitt. Ältere Buchungen ohne gespeicherten Abschnitt und Einträge ohne
Abschnitt erscheinen unter „Ohne Bauabschnitt“. Stornierte Buchungen fließen
in keine der Abschnittssummen ein.

Unter „Manuelle Kosten“ kann jeder Betrag dem gesamten Bauvorhaben oder
genau einem seiner Bauabschnitte zugewiesen werden. Korrekturen und
Umbuchungen benötigen einen Änderungsgrund. Bestehende Beträge starten
ohne Abschnitt. Die Ansicht zeigt die aktiven manuellen Nettobeträge getrennt
von den freigegebenen Arbeitskosten. Beim Umbuchen ändert sich nur die
Verteilung auf die Abschnitte.

### Einkaufsbelege auf Bauabschnitte verteilen

Im Reiter **Einkauf** führt „Bauabschnitten zuordnen“ bei freigegebenen
EUR-Rechnungen zur Aufteilung. Eine Sammelrechnung stellt nur den geprüften
Nettoanteil des geöffneten Bauvorhabens zur Verfügung. Darin enthalten sind
auch die für dieses Bauvorhaben freigegebenen Nebenkosten. Admins und Manager
können pro Abschnitt einen Betrag erfassen und die Verteilung mit Begründung
speichern. Der Rest bleibt in „Ohne Bauabschnitt“. Die Gesamtsumme des Einkaufs,
die Rechnung und die ursprünglichen Bestellanteile werden durch die Verteilung
nicht geändert.

Die aktuelle Aufteilung wird in **Bauabschnitte** ausgewiesen. Änderungen
zeichnen alten und neuen Stand mit Bearbeiter und Grund auf. Ändert sich
der zugrunde liegende freigegebene Projektanteil, fällt die Aufteilung bis
zur erneuten Bestätigung unter „Ohne Bauabschnitt“. Fremdwährungsbeträge
stehen als eigene Währung im Einkauf.

### Eingangsrechnungen ohne Bestellung

Im zentralen Belegeingang öffnen Admin und Projektleitung die erkannten
Rechnungsdaten und wählen **Ohne Bestellung zuordnen**. Lieferant,
Bauvorhaben und Rechnungsdaten werden mit dem Original geprüft und mit
Begründung übernommen. Ausgelesene Angaben wie „BV-Nr.“ oder „Projekt-Nr.“
werden mit den Firmenprojekten abgeglichen. Der Belegtext steht beim
Vorschlag. Ein eindeutiges, verfügbares Bauvorhaben lässt sich per Klick
auswählen und im Formular ändern. Bei mehrdeutigen Angaben bleibt die
Auswahl offen und wird am Original geprüft.
Für ein strukturiertes Original gilt weiterhin die gespeicherte Normprüfung.

Die Übernahme speichert Original und Projektzuordnung zusammen und legt
den Beleg zur Prüfung vor. Im Einkauf öffnet **Rechnung prüfen** die direkte
Freigabe mit Bauvorhaben, Nettobetrag und Original. Solange die Rechnung in
Prüfung ist, können Admins und Manager über **Bauvorhaben ändern** ein
anderes verfügbares Bauvorhaben wählen. Die Historie zeigt den bisherigen
und den neuen Bezug, die Begründung und die Belegversion. Bei einem
zwischenzeitlich geänderten Beleg muss zuerst der neue Prüfstand geladen
werden. Nach dem Wechsel ist eine neue Freigabebestätigung erforderlich.
Nach der Freigabe geht der Betrag einmal in die Nachkalkulation und den Belegnachweis
des Monats- oder Jahresdownloads ein. EUR-Beträge lassen sich danach auf
Bauabschnitte verteilen. Der Bestellpreisvergleich entfällt für diese
Rechnungen.

### Kostenbudget und Prognose

Admin und Projektleitung können unter **Soll / Ist** ein EUR-Nettokostenbudget
bestätigen und die erwarteten Restkosten zum Bauvorhaben hinterlegen. Beide
Bestätigungen werden als eigene Version mit Zeitpunkt, Bearbeiter und
Begründung gespeichert. Das bestehende allgemeine Projektbudget wird separat geführt.

Die Prognose addiert erfasste Istkosten und bestätigte Restkosten. Offene
Bestellungen und noch nicht freigegeben berechnete Lieferungen können als
Orientierung für die Restkosten übernommen werden. Der Restbetrag umfasst
alle noch erwarteten Kosten einschließlich dieser Bestellwerte, soweit sie
anfallen. Die Bestellwerte werden dadurch genau einmal berücksichtigt.

Ändert sich einer der erfassten Istbeträge oder offenen Bestellwerte, ist eine
erneute Bestätigung der Restkosten nötig. Auch eine bestätigte Schätzung von
0 EUR ist möglich. Der Budgetvergleich bleibt als laufender EUR-Soll-Ist-Stand
sichtbar, sofern alle drei Istquellen vorliegen.

## Manuelle Kosten im Bauvorhaben

In **Projekte → Nachkalkulation → Manuelle Kosten** erfassen Admin und
Projektleitung zusätzliche EUR-Nettokosten oder Abzüge mit Datum, Kostenart,
Beschreibung und optionaler Belegreferenz. Bei einer Abweichung zu einem
bereits berücksichtigten Beleg wird nur der Differenzbetrag eingetragen.
Die Ansicht zeigt die freigegebenen Einkaufsbelege, den Saldo aktiver manueller
Einträge und die Summe dieser beiden Beträge. Freigegebene Arbeitszeiten
bleiben im eigenen Reiter.

Änderungen und Stornos erfordern eine Begründung. Der Verlauf protokolliert
Bearbeiter, Zeitpunkt und vorherige sowie neue Werte. Stornierte Einträge
lassen sich einblenden und fallen aus der Summe. Archivierte und stornierte
Bauvorhaben sind in diesem Bereich schreibgeschützt. Manuelle Einträge wirken
ausschließlich in der Projekt-Nachkalkulation. Für die Firmeninstallation
gehören Serverupdate und Datenbankmigration zur Freigabe.

Stand: 04.10.2026. Implementiert und isoliert geprüft; keine Produktions- oder Installerfreigabe.

## Zugang und Datenquelle

Im zentralen Modus: Projekte → gewünschtes Projekt → Nachkalkulation. Nur ADMIN und MANAGER dürfen den Bericht lesen. USER/GUEST erhalten keinen Einstieg; die Schnittstelle verweigert den Zugriff unabhängig von der Oberfläche. Der authentifizierte Gateway bestimmt Firma, Benutzer und Rolle; vom Browser gesetzte Ersatzheader erweitern keine Berechtigung. Ein fremdes Projekt wird nicht offengelegt.

`GET /api/procurement/projects/:id/costs` liest bestehende zentrale Bestellungen, Rechnungspositionen, Zu-/Abschläge und bestätigte Kostenverteilungen. Kein zweites Kostenbuch, kein lokaler Ersatzwert, keine automatische Freigabe und keine Kostenkopie beim Aktualisieren. `Cache-Control: private, no-store`; konsistenter Datenbank-Lesestand über RepeatableRead.

Der Bericht ist ein aktueller Belegstand bis einschließlich heute in Europe/Berlin, keine historische Abschlussversion. Für die Abschnittszuordnung gehört die Datenbankmigration zur Freigabe.

## Was gezählt wird

| Wert | Grundlage | Als Einkaufs-Istkosten gezählt? |
| --- | --- | --- |
| Freigegebene Rechnungsposition | APPROVED/PAID, Freigabenachweis, reale Bestellposition | Genau einmal |
| Fracht, Rüstkosten, Beschichtung, Materialzuschlag | Gespeicherter, bestätigter Projekt-/Bestellanteil | Genau einmal, bereits im Gesamtbetrag enthalten |
| Rechnungsanteil in Prüfung | PENDING_REVIEW | Nein; eigener Prüfwert |
| Abgelehnte Rechnung | REJECTED | Nein |
| Zukünftiges Rechnungsdatum | Belegdatum nach heute | Nein; gesonderter Hinweis |
| Bestellwert, Lieferanten-AB, Wareneingang | Beschaffungs-/Mengennachweis | Nein; kein zusätzlicher Kostenabzug |

Jede Rechnung wird vollständig gegengeprüft, auch wenn der Bericht nur einen Projektanteil anzeigt: Positionsrechnung einschließlich expliziter Zu-/Abschläge, Rechnungssumme, vollständige Nebenkostenverteilung, Bestellanteile, Lieferant, Firma und Projektzuordnung. Eine gespeicherte Bestellverteilung ist Kontrollsumme, nicht eine weitere Kostenposition.

Die Bestellpreis-Basis gilt nur für dieselbe tatsächlich berechnete Positionsmenge. Preisabweichung = Rechnungspositionsbetrag minus diese Bestellbasis. Nebenkosten erhalten keinen erfundenen Planpreis. Alle Beträge netto, Währungen getrennt und ohne erfundene Umrechnung. Geldsummen/Abweichungen werden mit exakten Cent-Ganzzahlen gerechnet; Mengen × Preis mit Decimal und kaufmännischer Rundung auf Cent. Anzeige mit zwei Nachkommastellen.

## Sammelrechnung und Nachweis

Im Labor: Einzelrechnung 600 € für Projekt 1; Sammelrechnung 400 € mit Positionen 200 €/100 € für Projekte 1/2 und 100 € gemeinsamen Rüstkosten, je 50 € verteilt. Ergebnis: Projekt 1 = 850 € Istkosten, Projekt 2 = 150 €. Die Geschäftsführungsübersicht zählt insgesamt 1.000 €, nicht 1.400 €. Weitere 200 € in Prüfung werden getrennt ausgewiesen.

Der Belegnachweis zeigt Lieferant, Lieferanten-Rechnungsnummer, Bestellung,
Datum, Menge, gespeicherte Lieferscheinnummern, Kostenart, Verteilungsart,
Bestellbasis und Abweichung. **Beleg ansehen** prüft die aktuelle Zuordnung
und zeigt Projektanteil und vollständigen Rechnungsnettobetrag getrennt.
Bei mehreren Kostenarten sind die Anteile einzeln sichtbar.
Die Originaldatei bleibt direkt im Beleg abrufbar. **Rechnungsprüfung
ansehen** öffnet den Abgleich lesend und führt zurück zum Beleg.
Nach einer zwischenzeitlichen Umzuordnung fordert die App im bisherigen
Bauvorhaben zum Aktualisieren der Kostenliste auf.

## Schätzwerte und Grenzen

- Noch nicht geliefert: offene bestellte Menge × Bestellpreis.
- Angenommen, noch nicht freigegeben berechnet: angenommene Menge minus freigegeben berechnete Menge, bewertet zum Bestellpreis.
- Beide Werte stehen getrennt von Istkosten. Noch ungeprüfte Rechnungen können sich mit dem zweiten Schätzwert überschneiden; nicht blind addieren.
- Eindeutige alte Einzelbestellungsrechnungen ohne zusätzliche Verteilung bleiben lesbar, werden aber als Altbelege gekennzeichnet. Fehlende Originale werden offengelegt; fehlende Freigabenachweise sperren freigegebene Istkosten.
- Kein vollständiger Projektgewinn: zentrale Arbeitszeiten/interne Lohnkosten, weitere direkte Kosten, Materialverbrauch/Bestandsbewertung und Gutschriften/Rücklieferungen fehlen in dieser Auswertung. Das allgemeine Projektbudget ist kein freigegebenes Einkaufsbudget und wird nicht als solches ausgegeben.

Inkonsistente Quellen, fehlende Tabellen oder überschrittene Sicherheitsgrenzen liefern 503 `project_cost_report_unavailable`, keinen Teilbericht und keine Nullkosten. Pro Bericht maximal 2.000 relevante Rechnungen/Bestellungen und jeweils 20.000 Detailzeilen je Quelldetailtyp; größere Bestände brauchen eine gesonderte skalierte Auswertung. Zusätzliche Query-Parameter werden abgewiesen. Die Oberfläche prüft Firma, Projekt, Beträge, Summen, Belegkonsistenz und Schema nochmals und verwirft verspätete Antworten nach Projekt-/Firmenwechsel.

## Regression und Abnahme

- 31 neue Einkaufstests einschließlich Rollen: Einzel-/Sammelrechnung, Nebenkosten, Preisabweichung, Zu-/Abschläge, Prüfstatus, PAID ohne Doppelzählung, Fremdwährung, Berliner Datum, Centpräzision und widersprüchliche Quellen.
- 29 neue Frontend-Tests: Antwortvalidierung, Summen und ganze Rechnung versus Projektanteil, Such-/Statusfilter, Quellenöffnung, fehlgeschlagene Aktualisierung, Abbruch/Firmenwechsel, Rollen und zentraler Projekteinstieg ohne OfflineProvider.
- Gesamte konfigurierte Frontend-Suite: 126 Suiten / 836 Tests bestanden. Einkauf: 233 Tests bestanden. Typecheck, Einkauf-Service-Build, Web-Produktionsbuild und betroffene ESLint-Prüfung bestanden.
- Echtes lokales Auth-/Gateway-/PDF-Labor: Rechnungsanlage → Original → Freigabe → Projektbericht; Prüfbelege und Ablehnung; Sammelrechnung als ausdrücklich synthetische Datenbank-Grenzfixture → produktive Freigabe-/Leserouter. Wiederholte GETs ändern weder Belege, Bestellrevisionen noch Auditdaten. Rollen-/Firmenisolation, manipulierte Beträge und fehlende Tabellen geprüft.
- Browserprüfung auf Desktop sowie 390/320 Pixeln: zentrale Projekte ohne Provider-Absturz, lesbare Kostengruppen, gekapseltes horizontales Scrollen der Belegtabelle, voller Sammelbelegbetrag und separater Prüfstatus. Nachweise: `output/project-costs-desktop.png`, `output/project-costs-mobile.png`.
- Nach Abschluss: temporäre Viewport-Vorgaben zurückgesetzt, nur eigener Prüftab geschlossen, synthetische Testkonten und ausschließlich die frisch angelegte Testdatenbank entfernt. Bestehende Firmen-Datenbank und Benutzer-Login auf Port 4188 unangetastet. Testdaten können über das Wegwerflabor neu erzeugt werden.
- Die Sichtprüfung hat die automatische lokale Beispieldateninitialisierung und die unpassende Offline-/Synchronisationsanzeige aus dieser zentralen Seite entfernt. Alte fehlende `spent`-Werte werden nicht mehr als „0 € ausgegeben“ dargestellt; fehlgeschlagene Projektabfragen ergeben keine scheinbar erfolgreiche Nullübersicht.

Prüfkommandos im Projektstamm: `npx jest --runInBand`, `npm run typecheck:beta`, `npm run test:inventory`, `npm run build`. Im Backend: `pnpm --filter procurement-service test`, `pnpm --filter procurement-service build`, `pnpm test:project-costs-gateway`. `pnpm lab:project-costs` startet ausschließlich eine frisch migrierte Wegwerffirma auf Port 4191 mit lokaler Supabase-Authentifizierung; mit `finish` beenden.

Offen bleiben Migration einer bestehenden Firma, echtes Lieferantenbelegkorpus, Last-/Betriebsabnahme, installierte Windows-Endabnahme und die vollständige zentrale Projekt-Nachkalkulation mit den oben fehlenden Quellen. Kein Commit, Deployment oder Produktivschreibzugriff durch dieses Paket.
