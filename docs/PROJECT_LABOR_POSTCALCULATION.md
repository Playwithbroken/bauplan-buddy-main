# Zentrale Projekt-Arbeitszeiten und interne Kosten

Stand: 04.10.2026. Implementiert und isoliert geprüft; keine Produktions- oder Installerfreigabe.

Fortschreibung 16.10.2026: [Eigene Mitarbeiter-Zeiterfassung](PROJECT_DETAILS_CONTRACT.md#eigene-mitarbeiter-zeiterfassung-vom-16102026)
ist jetzt im zentralen Projektdetail unter Aufgaben angebunden: eigene Dauer,
Datum und Taetigkeit, optionale eigene Aufgabe, eigene offene Zeiten stornieren.
Keine Kosteneinsicht; jede neue USER-Erfassung braucht aktive Projektteam-
Mitgliedschaft. Identische Wiederholung bestehender Buchungen bleibt moeglich.
Ungeklaerte Anlage-/Storno-Entwuerfe werden in der Sitzung geschuetzt. Reale
Handy-/Windows-/JWT- und Firmen-Upgrade-/Restore-Abnahme bleiben offen.
Die folgenden Abschnitte beschreiben den historischen Stand vom 04.10.2026.

Im zentralen Modus: Projekte → Nachkalkulation → Arbeitszeiten. ADMIN und MANAGER erfassen für aktive Firmenkonten Zeiten, bestätigen interne Stundensätze und stornieren mit Grund. Die Erfassung ist zunächst eingeklappt, damit Kennzahlen und Buchungen im Vordergrund stehen. Desktop und mobile Browseransicht nutzen dieselbe Schnittstelle.

## Kostenlogik

- Erfassung in ganzen Minuten mit Leistungsdatum, Mitarbeiter und Tätigkeit. Keine zukünftigen Ist-Zeiten; echte Kalenderdaten werden geprüft.
- Neue Zeiten sind PENDING, ohne Kostensatz oder Kostenbetrag. Unbewertet bedeutet nicht kostenlos.
- Nur die Freigabe mit ausdrücklich bestätigtem internem EUR-Stundensatz erzeugt einen APPROVED-Kostensnapshot. Verkaufspreise aus Arbeitszetteln oder dem Leistungskatalog werden nicht übernommen.
- Satz × Minuten / 60 wird mit Decimal pro Eintrag kaufmännisch auf Cent gerundet. Summiert werden die gespeicherten freigegebenen Beträge, nicht erneut gerundete Gesamtstunden.
- Satz und Quellbuchung bleiben unverändert. Korrektur erfolgt durch begründeten Storno und eine neue Buchung, nicht durch Überschreiben oder Löschen.
- CANCELLED-Einträge behalten einen vorhandenen Kostensnapshot als Nachweis, zählen aber nicht zu aktuellen Ist-Kosten.
- Zentrale Buchungen werden nicht zusätzlich aus lokalen Planungsstunden oder Arbeitszetteln kopiert. Kein automatischer Import oder Doppelzählungsversprechen zwischen diesen bislang getrennten Quellen.

Projektbezogene interne Kostenerfassung, keine Lohnabrechnung und kein vollständiger gesetzlicher Arbeitszeitnachweis. Pausen, Beginn/Ende, Überlappungen, Zuschläge und arbeitsrechtliche Prüfungen sind nicht implementiert. 24 Stunden pro Mitarbeiter und Tag über alle Projekte sind eine technische Plausibilitätsgrenze, keine Aussage zur zulässigen Arbeitszeit. Die Satzeingabe ist zunächst manuell; ein zentraler Personal-/Satzstamm mit Gültigkeitszeiträumen fehlt noch.

## Rollen und Sicherheit

`/api/projects/:id/labor` liest und schreibt ausschließlich im vom authentifizierten Gateway bestimmten Firmenkontext. Die Provider-ID wird auf das aktive zentrale Firmenkonto abgebildet; manipulierte Benutzer-/Firmen-/Rollenheader erweitern keine Rechte. USER dürfen über die API eigene Zeiten erfassen und lesen sowie eigene noch offene Buchungen stornieren; sie erhalten weder Kostensätze noch Kostenbeträge oder Kosten-Gesamtsummen. Der neue sichtbare Projekteinstieg ist zunächst für ADMIN/MANAGER; ein eigener mobiler Mitarbeitereinstieg folgt noch. Fremde Projekte und Buchungen werden nicht offengelegt. Die Mitarbeiter-Auswahl ist nur für die Leitung verfügbar.

Alle Antworten `private, no-store`. Keine lokalen Ersatzwerte bei Ausfällen. Der Frontend-Vertrag prüft Firmen-/Projektidentität, Status, Centbeträge, Kostenrechnung, Datum, Eintragsduplikate und Summen. Projekt-/Firmenwechsel brechen alte Leseanfragen ab. Bericht maximal 10.000 Einträge, Personenauswahl maximal 1.000 Konten; überschrittene Grenzen sind Fehler, keine Teilberichte. Kein historischer Monatsabschluss; der Bericht ist aktueller Buchungsstand.

Idempotenter Erfassungs-Schlüssel je Firma/Ersteller verhindert Wiederholung derselben Übermittlung. Abweichender Inhalt mit demselben Schlüssel führt zu Konflikt. Keine automatischen Schreibwiederholungen im Client. Transaktionale PostgreSQL-Sperren verhindern eine Überschreitung der täglichen Summe bei gleichzeitigem Buchen in verschiedenen Projekten. Versionsprüfung schützt Freigabe und Storno; die Schreibbedingung verhindert auch eine Freigabe-/Mitarbeiter-Storno-Rennbedingung. Erfassung/Freigabe/Storno und Audit-Eintrag sind atomar.

## Datenbank und Einführung

Neue additive Migration: `20261004020000_project_labor_costs`. Eigene Tabelle mit Firmen-/Projekt-/Mitarbeiter-Fremdschlüsseln, eindeutiger Erfassungskennung, Status- und Kostenprüfungen. Datenbank-Trigger verbieten Quelländerungen, Neubewertung freigegebener Sätze, erneute Änderung stornierter Einträge und physisches Löschen. Projekte/Mitarbeiter mit Buchungen können nicht stillschweigend mitsamt Kostennachweisen gelöscht werden.

Frischer Schemaaufbau und das gemeinsame Upgrade von 36 auf 49 Migrationen sind in eigenen Testdatenbanken geprüft, nicht in einer bestehenden Firmendatenbank. Die [verschlüsselte SQL-Restore-Probe](CENTRAL_BACKUP_RECOVERY.md) erhält jetzt acht befüllte Arbeitszeiteinträge einschließlich Freigabe-/Storno-Nachweisen und eingefrorenen Kostensätzen exakt. Quell-/Neubewertungs-/Löschschutz, Statusübergänge und Firmen-Fremdschlüssel sind nach beiden Restores weiterhin aktiv. Vor Produktiveinführung: gesicherte Migration einer realen Firmenkopie, Anwendungs-Recovery einschließlich Anmeldung/Rechten, aktive Benutzerzuordnung, Lastprüfung und installierte Windows-Abnahme. Kein automatischer Abgleich mit lokalem Workforce-Stamm.

## Prüfung und offene Grenzen

7 Backend-Domänentests; 29 neue Frontend-Tests plus erweiterten Projekteinstieg. Gesamte konfigurierte Frontend-Suite im Lauf vor abschließender UI-Kompaktierung: 128 Suiten / 865 Tests bestanden; die kompaktierte Ansicht anschließend nochmals gezielt mit allen 6 Komponententests geprüft. Einkaufssuite: 233 bestanden. Typecheck, Projekt-Service-Build, Web-Build, Testinventar und scoped ESLint bestanden. Nach den letzten Backend-Härtungen bestanden auch der erneute Projekt-Service-Build und das echte Gateway-Labor einschließlich der Freigabe-/Mitarbeiter-Storno-Rennbedingung. Ein weiterer kompletter Frontend-/Build-Lauf wurde durch den Themenwechsel unterbrochen und wird nicht als zusätzlich bestandener Lauf gewertet.

Labor mit echter lokaler Supabase-Anmeldung, Produktions-Gateway/Projekt-Router und frisch migrierter Wegwerfdatenbank: Firma/Rolle, eigene Daten ohne Kosten, Dubletten, gleichzeitiges Tageslimit, Freigabe, unveränderliche Sätze, Storno, fehlende Tabelle, ungültige/future Daten und Fremdschlüssel geprüft. Browser: Desktop sowie 390/320 Pixel; Freigabe einer offenen Stunde mit 35,50 €/h und mobile Erfassung von 30 Minuten funktionierten. Kosten bleiben 315,50 €, bis die neue offene Zeit freigegeben wird. Testtab geschlossen; nur die exakt identifizierte Wegwerfdatenbank und drei zugehörige lokale Testkonten wurden entfernt, bestehende Firmendaten unverändert.

Prüfen im Backend: `pnpm --filter project-service test`, `pnpm --filter project-service build`, `pnpm test:project-labor-gateway`. Sichtlabor: `pnpm lab:project-labor`, ausschließlich Port 4191 und frische Wegwerffirma; mit `finish` beenden.

Arbeitszeiten ergänzen die Einkaufs-Nachkalkulation als getrennte Kostenquelle. Noch kein gemeinsamer Gesamtbericht, keine Übernahme in die Monats-/Jahres-BWA, kein vollständiger Projektgewinn. Weitere direkte Kosten, Lagerverbrauch/Bestandsbewertung, Gutschriften und die verlässliche Zusammenführung der Quellen bleiben offen. Kein Commit oder Deployment durch dieses Paket.
