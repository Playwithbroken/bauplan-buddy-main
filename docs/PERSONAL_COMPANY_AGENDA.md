# Persönliche Firmenagenda und neutraler Login

Stand: 04.10.2026. Zentraler Modus implementiert und im isolierten Labor geprüft. Keine Produktionsmigration, Veröffentlichung oder neue Installer-Abnahme.

## Was sich geändert hat

Vor der Anmeldung zeigt der Login nur Produktinformationen. Die festen Beispieltermine wurden entfernt; im zentralen Modus gibt es keine vorausgefüllten lokalen Demo-Zugangsdaten. Die getrennt gekennzeichnete lokale Desktop-Beta behält ihren bisherigen Login, erhält dadurch aber noch keine persönliche zentrale Agenda.

Nach erfolgreicher zentraler Anmeldung steht „Heute auf Ihrer Agenda“ auf dem Dashboard. Es sind ausschließlich offene, zentral gespeicherte Termine, die dem aktiven Konto zugeordnet sind oder von ihm erstellt wurden. Maximal fünf Einträge als Vorschau; weitere Termine über „Termine öffnen“. ADMIN/MANAGER starten ebenfalls mit der persönlichen Ansicht, nicht automatisch mit der Firmenagenda. Der Bereich enthält keine Kosten, Verkaufspreise oder BWA-Daten.

Unter **Termine** können aktive ADMIN/MANAGER/USER einen Tag wählen, einen Termin mit Titel, Datum, Uhrzeit oder ganztägig, Ort, Notiz und optionalem Projektbezug erfassen. Mindestens ein aktives Firmenkonto ist zuzuordnen. USER können nur sich selbst zuordnen. ADMIN/MANAGER können weitere aktive Firmenkonten auswählen und ausdrücklich auf „Firmenagenda“ umschalten. Eigene Termine lassen sich erledigen oder absagen; für USER gilt dies nicht für bloß zugeordnete, von der Leitung erstellte Termine. Die Leitung kann Firmen-Termine bearbeiten, indem sie den Status mit Vermerk ändert. Fachlich falsche Termine werden zunächst abgesagt und neu erfasst, nicht überschrieben oder physisch gelöscht.

Projekte → „Termin planen“ öffnet die zentrale Erfassung mit Projektvorauswahl. Der Termine-Reiter zeigt die persönliche heutige Agenda mit Projektbezug, **keine vollständige projektgefilterte Terminliste**. Die alten lokalen Terminabfragen und der lokale Erfassungsdialog bleiben im zentralen Projekteinstieg deaktiviert. Es wird kein erfundener Null-Zähler für zentrale Projekttermine angezeigt.

## Datenquelle und Schutz

Eigene Tabellen `CompanyAppointment` und `CompanyAppointmentAssignee` im bestehenden Projekt-Service. Keine Nutzung der alten, teilweise lokal ausweichenden Kalender-Schnittstelle. Bestehende lokale Termine werden weder automatisch importiert noch als Ersatz angezeigt.

- `GET /api/projects/agenda?date=YYYY-MM-DD&scope=self|company`
- `GET /api/projects/agenda/options`
- `POST /api/projects/agenda`
- `POST /api/projects/agenda/:entryId/status`

Der authentifizierte Gateway bestimmt Firma, Provider-ID und Rolle. Der Projekt-Service prüft zusätzlich das aktive zentrale Firmenkonto mit passender Provider-ID und Rolle. Keine frei wählbaren Benutzer- oder Firmenfilter aus dem Browser. Firmenübergreifende Projekt-/Mitarbeiterzuordnung wird serverseitig und durch zusammengesetzte Datenbank-Fremdschlüssel verhindert. GUEST haben keinen Zugriff. Projektoptionen enthalten nur ID, Name und Nummer, keine Finanzwerte.

Alle Antworten sind `private, no-store`. Der Client prüft Antwort-Firma, Konto, Datum, Sichtbereich, Quellkennung, Status, Zeiten, Eintrags- und Zuordnungsduplikate. Konten-/Firmen-/Rollenwechsel setzen die Komponente einschließlich Formularen neu auf und brechen alte Leseanfragen ab. Eine verspätete Antwort des alten Kontos wird verworfen. API-Ausfälle und eine fehlende Migration sind sichtbare Fehler, keine erfolgreiche leere Agenda, keine Demo und kein lokaler Fallback. Die Auswahl hat ebenfalls einen sichtbaren Fehler mit expliziter Wiederholung statt eines endlosen Ladezustands.

Terminerfassung verwendet einen stabilen, inhaltsgebundenen Wiederholungsschlüssel je Firma und Ersteller. Gleiche Wiederholung liefert den bestehenden Eintrag; geänderter Inhalt mit demselben Schlüssel ist ein Konflikt. PostgreSQL-Sperre und eindeutiger Schlüssel sichern gleichzeitige Übermittlungen. Statuswechsel prüfen die geladene Version und einen erforderlichen Vermerk. Erfassung/Statuswechsel und Audit-Nachweis erfolgen atomar. Keine automatische Schreibwiederholung im Client.

## Zeit und Umfang

„Heute“ wird in `Europe/Berlin` berechnet, auch an UTC-Mitternachtsgrenzen und bei Sommerzeit. Der Tageswechsel wird bei Fokus, Sichtbarkeitswechsel und alle 30 Sekunden geprüft. Gewählte andere Tage bleiben erhalten; „Heute“ stellt den laufenden Tag wieder her. Neue oder geänderte Daten werden beim Öffnen, manuellen Aktualisieren und nach einer bestätigten Änderung geladen, nicht durch einen Live-/Push-Abgleich.

Datum ist ein echter Kalendertag von 2000–2099; zukünftige Planung ist erlaubt. Uhrzeiten sind lokale Berliner Wandzeiten, nicht UTC-Zeitstempel: gleiche Tagesgrenze, Beginn vor Ende, maximal 23:59. Ganztägig hat beide Zeiten `null`. Native Datum-/Uhrzeit-Input-Ereignisse werden übernommen; eine weitere Texteingabe setzt geänderte Zeiten nicht zurück. Kein Nacht-/Mehrtagetermin und keine Auflösung nicht existierender oder doppeldeutiger Uhrzeiten am Sommerzeit-Wechseltag. Maximal 500 Termine pro Tag, 50 zugeordnete Personen pro Termin, 1.000 Personen beziehungsweise Projekte in der Auswahl. Überschreitungen sind Fehler, keine stillen Teilberichte.

Noch nicht enthalten: Wochen-/Monatsraster, Wiederholungen, Erinnerungsversand, Überschneidungs-/Ressourcenprüfung, automatische Gantt-/Liefertermin-Verknüpfung, Outlook-/Google-Synchronisierung, persönliche Offline-Agenda oder Übernahme vorhandener lokaler Termine. Kein Firmenkalender-Zugriff vor Anmeldung.

## Einführung

Additive Migration `backend/prisma/migrations/20261004030000_personal_company_agenda/migration.sql`, Prisma-Client und Projekt-Service-Build sind erforderlich. Frischer Schemaaufbau und inzwischen auch das gemeinsame Upgrade von 36 auf 49 Migrationen sind in eigenen Wegwerfdatenbanken geprüft. Die [SQL-Wiederherstellungsprobe](CENTRAL_BACKUP_RECOVERY.md) erhält acht befüllte Termine, zehn Zuordnungen sowie Benutzer-/Audit-Nachweise exakt und prüft ihre Firmen-/Zeit-Schutzregeln nach beiden Restores. Dies ist keine Rücksicherung des Anmeldeproviders und keine installierte Anwendungsabnahme. Bestehende Firmeninstanzen brauchen weiterhin ihre eigene gesicherte Migration mit Wiederherstellungsprobe und aktualisiertem Backend. Bei einer noch nicht aktualisierten Instanz zeigt das Frontend einen Verfügbarkeitsfehler. Kein direktes SQL gegen die bestehende Firma in diesem Paket.

Web und Desktop im zentralen Modus nutzen dieselben Route und Schnittstellen. Die Browserprüfung ist keine installierte Windows-Abnahme. Kein Commit, Deployment oder Upgrade bestehender Firmendaten durch dieses Paket.

## Nachweise

Domänentests prüfen Berliner Datum, echte/future Kalenderdaten, Zeitbereiche, Zuordnungen und nicht-finanzielle Projektion. Frontendtests prüfen persönliche Vorschau, Fehler/Leerzustand, explizite Firmenansicht, Rollen, alte Antworten nach Kontowechsel, Tageswechsel, native Zeit-/Datumseingabe, Erfassungswiederholung und versionierten Statuswechsel; Login und Projekteinstieg werden separat geprüft.

Echtes Gateway-Labor mit lokaler Supabase-Anmeldung und frisch migrierter Datenbank: fehlende Anmeldung, manipulierte Firmen-/Rollenheader, USER-Selbstsicht, ausdrückliche MANAGER-Firmensicht, fremde Firma/Person/Projekt, ungültige Eingaben, Dubletten mit gleichzeitiger Erstellung, Versionsrennen, atomare Audit-Nachweise, keine Schreibwirkung beim Lesen und sichtbarer Fehler bei fehlender Tabelle bestanden. Laborlauf nach Typ-Härtung erneut bestanden.

Browser: neutraler Login, echte persönliche Agenda, ausdrücklich gewählte Firmenansicht, Mitarbeiter-/Projektzuordnung und Speichern geprüft. Uhrzeit 18:00–18:30 blieb nach weiterer Texteingabe sowie Speichern/Neuladen erhalten. Mobile Agenda bei 390 Pixel und Erfassung bei 320 Pixel ohne seitlichen Dokumentüberlauf. Nachweise in `output/personal-agenda-dashboard.png`, `output/personal-agenda-mobile.png`, `output/personal-agenda-calendar.png`, ausschließlich synthetische Laborfirma. Testtab geschlossen, Viewport zurückgesetzt, Labor mit `finish` beendet. Nur die drei zugehörigen Testkonten und die frische Testdatenbank wurden entfernt; sie sind Wegwerfdaten und nicht wiederherstellbar, bestehende Firmendaten blieben unverändert.

Automatisiertes Labor: `cd backend; pnpm test:personal-agenda-gateway`. Sichtlabor: `pnpm lab:personal-agenda`, Port 4191, mit `finish` beenden. Weitere Checks: Frontend-Jest, `npm run typecheck:beta`, Web-Build, scoped ESLint, Testinventar und Projekt-Service-Build/-Tests.

Abschließende konfigurierte Frontendregression: 131 Suiten / 903 Tests bestanden. Projekt-Service: 12 Domänentests bestanden, davon 5 Agenda-Tests. Typecheck, Projekt-Service-Build, Web-Build und Testinventar bestanden. Neue Agenda-/Login-Dateien ohne ESLint-Befund. Der Web-Build enthält weiterhin den bestehenden Hinweis auf den gemischt statisch/dynamisch importierten Legacy-AppointmentService; dies ist keine Build- oder Datenquellenfreigabe für die alte Kalender-Anbindung. Bestehende Legacy-Tests außerhalb der konfigurierten Frontend-Suite und das vollständige Release-/Installer-Gate wurden nicht ausgeführt.
