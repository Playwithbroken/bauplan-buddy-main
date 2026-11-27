# Bauplan Buddy – geprüfter Ist-Stand vor Marktreife

> **Historische Bestandsaufnahme mit Fortschreibungen.** Fehlstellen und
> Bewertungen beschreiben ihren damaligen Stand. Aktueller Einstieg:
> [Dokumentation](README.md), [Produktumfang](BETA_PRODUCT_SCOPE.md) und
> [Pruefstand](BETA_TEST_GATE.md).

Stand: 10. September 2026

Fortschreibung 05.10.2026: [Cloudflare-Hosting-Labor](../infra/cloudflare/README.md) lokal geprüft: eigener Frontend-Build, jetzt 108 Schutz-/Konfigurationstests, unverändertes Buildartefakt, Wrangler-Dry-Run ohne Upload und lokale Loginseiten-Startprüfung bei 1440×900 und 390×844. Zusätzliche Staging-Sperre vergleicht Frontend-/Backend-Ursprünge, Auth-Schlüssel, CORS, erfasste Produktionsziele, DB/Broker/Dienste und erklärte Test-Mailziele; keine Stripe-Konfiguration. Änderungen an Wrangler-/geprüfter Zielkonfiguration erzwingen Neubuild. CSP/404/Suchmaschinen-/Cache-Header geprüft; Windows-Zeilenumbrüche bei Inline-Script-Hashes mit Regressionstest abgesichert. Neue isolierte Wrangler-Abhängigkeiten ohne Audit-Funde. Das Labor enthält keine echte Anmeldung oder Geschäftsdaten; Konfigurationsprüfung beweist keine Provider-/DNS-/DB-Isolation. Öffentliches Staging, eigene zentrale API/DB/Auth, Zugangs-/Rollenabnahme und Cloud-Deployment fehlen. Desktop-Build, vorhandene Migrationen/Firmenbestände und AWS-Produktionsziel wurden nicht verändert.

Fortschreibung 04.10.2026: [Lokale Pilot-Kopierprobe](LOCAL_PILOT_COPY_REHEARSAL.md) bestanden. Quelle ausschließlich lesend, eigenes Upgradeziel mit 49 Migrationen, unabhängige alte Recoverykopie und vollständiger Vergleich; beide Kopien entfernt. Der geprüfte zentrale Pilotbestand enthält keine Firmen-/Kunden-/Projekt-/Belegzeilen. Das ist keine Aussage über lokale Desktop-/Browserdaten oder andere Supabase-Projekte und kein Nachweis mit echten Firmenbelegen. Originalbestand unverändert, 13 Migrationen weiterhin ausstehend.

Absicherung 04.10.2026: [SQL-Upgrade und Wiederherstellung](CENTRAL_BACKUP_RECOVERY.md) im isolierten Labor bestanden: 36 → 49 Migrationen ohne Verlust alter Tabellen/Spalten/Zeilen, unverändertes Wiederholungs-Deploy, zweimaliger vollständiger Restore von 70 Tabellen einschließlich befüllter Agenda und Arbeitszeit-Kosten. Firmen-/Zeit-Constraints und Lohnbuchungs-Trigger bleiben aktiv. Die bestehende lokale Firma wurde nicht aktualisiert (13 Migrationen weiterhin ausstehend). Produktiver Backupdienst, Provider-/Anwendungs-Recovery und Windows-Abnahme bleiben offen.

Neu 04.10.2026: [Zentrale Arbeitszeit-Kosten](PROJECT_LABOR_POSTCALCULATION.md) sind nun als getrennte Projektquelle implementiert: explizite Freigabe, interner Satz-Snapshot, offene Zeiten ohne Bewertung und begründeter Storno. Die ältere Aussage „zentrale Löhne fehlen“ gilt weiter für vollständige Personalkosten/BWA und Personal-Satzstamm, nicht mehr für diese begrenzte projektbezogene Erfassung. Noch keine Produktivmigration oder Installerfreigabe.

Login-/Agenda-Punkt umgesetzt 04.10.2026: Die [persönliche Firmenagenda](PERSONAL_COMPANY_AGENDA.md) ersetzt die festen Beispieltermine. Login vor Anmeldung neutral und im zentralen Modus korrekt beschriftet; echte Termine erst nach Anmeldung aus einer eigenen zentralen Quelle mit serverseitiger Firmen-/Benutzer-/Rollenprüfung. Erfassung mit Mitarbeiter-/Projektzuordnung, persönlicher Standardsicht und ausdrücklich gewählter Firmenansicht für die Leitung. Kein lokaler Fallback. Isoliertes Gateway-Labor und Desktop-/Handy-Browserprüfung bestanden. Bestehende Firmenmigration und neue Windows-Installer-Abnahme bleiben offen; noch keine Wiederholungen, externe Kalender-Synchronisierung oder persönliche Offline-Agenda.

Weitere Ergänzung 04.10.2026: Die [zentrale Einkaufs-Nachkalkulation](PROJECT_PURCHASE_POSTCALCULATION.md) schließt inzwischen die unten als offen bezeichnete Lücke für freigegebene Eingangsrechnungsanteile: zentral aus den Quellen abgeleitet, einschließlich gespeicherter Nebenkostenverteilung, ohne zweite Kostenbuchung. Rollen-/Firmenisolation, Quellenkonsistenz und Projekt-/Vollbelegnachweis sind im isolierten Labor geprüft. Noch nicht abgedeckt sind die vollständigen Projektkosten mit Löhnen, sonstigen direkten Kosten, Verbrauch und Gutschriften; produktive Migration und Installer-Abnahme bleiben offen.

Ergänzung 04.10.2026: [Lieferantendokumente](SUPPLIER_DOCUMENT_INTAKE.md) dokumentiert den neuen, isoliert geprüften Import von Bestelldateien und Lieferanten-ABs für explizite PDF-/OCR-Layouts sowie die zentrale Lieferübersicht mit bestätigten Terminen und echten Restmengen. Unbekannte Layouts bleiben prüfpflichtig beziehungsweise gesperrt. Produktionsmigration, neuer Installer, echter Belegkorpus und automatische Übernahme der Rechnungs-Istkosten in die Projekt-Nachkalkulation bleiben offen.

## Entscheidung

Die App ist eine umfangreiche und ernst zu nehmende Beta, aber noch nicht bereit für den produktiven Einsatz mit rechts- und zahlungsrelevanten Firmendaten. Sie darf derzeit nicht als „vollständig“, „automatisch geprüft“ oder „rechtssicher versendet“ veröffentlicht werden.

Der wichtigste Grund ist nicht ein fehlender Bildschirm, sondern die noch vorhandene Trennung zwischen lokalen Desktop-Daten und zentralen Web-Daten. Einige der stärksten Funktionen existieren bereits lokal, stehen im zentralen Web-Betrieb aber nicht mit derselben Datenbasis zur Verfügung.

## Bewertungsmaßstab

- **Vorhanden:** Ablauf ist umgesetzt, zentral gespeichert und gegen wesentliche Fehler abgesichert.
- **Teilweise:** Funktion ist sichtbar oder lokal nutzbar, aber nicht durchgängig zentral, nicht vollständig automatisiert oder noch nicht freigabefähig.
- **Fehlt:** Für den beschriebenen Unternehmensablauf ist noch keine belastbare Lösung vorhanden.

## Funktionsbestand

| Bereich | Stand | Was bereits funktioniert | Was bis zur Marktreife fehlt |
|---|---|---|---|
| Web und Desktop | Teilweise | Beide Oberflächen verwenden denselben React-Anwendungskern. | Im zentralen Modus werden nur Angebote, Projekte und Ausgangsrechnungen auf eigene zentrale Seiten umgeschaltet. Andere Bereiche bleiben lokal oder hybrid. Eine Änderung muss überall denselben Datenstand ergeben. |
| Anmeldung und Mandantentrennung | Vorhanden mit Restarbeit | Zentrale Anmeldung, Organisationsbezug und serverseitige Rollenprüfung sind vorhanden. | Durchgängige Berechtigungstests für jede Aktion, Sitzungsverwaltung, Einladungen und produktiver Betriebsnachweis. |
| Firmen, Kunden und Lieferanten | Teilweise | Eine zentrale Geschäftspartner- und Lieferantenbasis ist im Einkaufsbereich vorhanden und wird von zentralen Kernabläufen verwendet. | Die normale Kundenseite arbeitet im lokalen Modus noch mit einer zweiten Datenquelle. Dublettenprüfung, Import, Historie und zentrale Pflege müssen vereinheitlicht werden. |
| Angebote und Angebotspipeline | Weit fortgeschritten | Zentrale Angebote, Pipeline, Prognose, Kapazitätsbedarf und Angebot-zu-Projekt-Umwandlung sind vorhanden. | Verbindliche Dokumentversion, Freigabe, Versandnachweis, lückenlose Änderungshistorie und einheitliche Kalkulations-Snapshots. |
| Kalkulation | Teilweise, fachlich stark | Interne Verrechnungssätze, direkte Kosten, Excel-, Ausschreibungs- und GAEB-nahe Werkzeuge, Soll/Ist-Betrachtung sowie Nachkalkulation sind vorhanden. | Eine einzige zentrale Kalkulationslogik für Angebot, Projekt und Nachkalkulation; versionierte Preisstände; Zuschläge, Rüstkosten, Fremdleistung, Verschnitt, Risiko und Deckungsbeitrag müssen in allen Belegen identisch gerechnet werden. |
| Projekte | Teilweise | Zentrale Projekt-Grunddaten sind vorhanden. Lokal bestehen Phasenplanung, Ist-Stunden, direkte Kosten, Kapazität und Risiken. | Die zentrale Projektseite zeigt für Timeline und Gantt noch Überarbeitungs-Platzhalter. Die fortgeschrittene lokale Planung muss auf die zentrale Datenbank umgestellt werden. |
| Gantt, Puffer und Risiken | Teilweise | Eine echte lokale Gantt-Ansicht mit Abhängigkeiten, Ist-Zeitraum, Liefertermin und Puffern ist implementiert. Getrennte Phasen-, Liefer-, Projekt-, Kapazitäts- und Managementpuffer existieren. | Zentrale Speicherung, Mehrbenutzer-Konflikte, Baseline, kritischer Pfad, Freigaben und gleiche Darstellung in Web und Desktop. |
| Firmenbestellungen und Projektbestellungen | Weit fortgeschritten | Bestellung, Freigabe, Storno, PDF, Wareneingang, reale Einkaufspreise und Zuordnung zu Firma/Projekt sind vorhanden. Der zentrale Server führt Revisionen, Versandnachweise und Prüfungen. Explizite Bestelldateien und Lieferanten-ABs können nach Prüfung importiert werden; bestätigte Positionstermine, Abweichungen und bestellt/bestätigt/angekommen/offen werden angezeigt. | Weitere Lieferantenlayouts, Kalenderwochen, Teil-/Sammelbestätigungen, Alternativartikel und produktive Abnahme des neuen Imports. |
| Eigene Lieferscheine | Weit fortgeschritten | Zentrale Lieferscheine, Positionen, Status, Annahme mit Vorbehalt, Mengenprüfung, PDF und Historie sind vorhanden. | Vollständiger Firmenbriefkopf, Unterschrift/Foto optional, Korrekturbeleg, Versand und Langzeitarchiv. |
| Eingangsrechnungen | Teilweise, zentraler Kern weit fortgeschritten | Originaldatei kann zu einer Lieferantenrechnung gespeichert werden. UBL/CII, ZUGFeRD-/Factur-X-PDF mit eingebettetem CII-XML, digitale PDFs, gescannte PDFs und PNG/JPEG/TIFF werden beim zentralen Upload oder per IMAP serverseitig gelesen. Bei ZUGFeRD wird die eingebettete strukturierte Rechnung vor sichtbarem PDF-Text beziehungsweise OCR verarbeitet; Standard-Dateinamen, Dateianzahl und Größe sind begrenzt, widersprüchliche Rechnungsanhänge oder unsichere XML-Deklarationen werden gesperrt. Dateiname, Größe und SHA-256 des eingebetteten XML werden auditiert. Die lokale deutsche OCR läuft asynchron mit begrenzter Seitengröße und Seitenzahl; Kopfdaten, Bestellbezüge, Beträge, Steuer und rechnerisch plausible Positionen werden mit Prüfsicherheit und fehlenden Pflichtfeldern gespeichert. Jeder unstrukturierte Beleg bleibt prüfpflichtig. Nicht lesbare oder falsch klassifizierte PDF-/Bildbelege können von Admin oder Projektleitung mit Begründung, Bestätigung und optimistischer Revisionsprüfung erneut eingereiht werden; Originaldatei und Prüfsumme bleiben unverändert und der Vorgang wird auditiert. Ein lokales, datenschutzbewusstes Abnahmewerkzeug misst Klassifikation, Kopfwerte, Geldbeträge, Positionen, Fehler und Laufzeit gegen feste Marktfreigabegrenzen; Berichte enthalten keine Dateinamen oder Geschäftswerte. Eindeutige Sammelrechnungen werden positionsgenau mehreren Bestellungen und deren Lieferscheinen zugeordnet. Erkannte Fracht-, Rüst-, Beschichtungs- und Materialzuschläge können bewusst direkt, gleichmäßig je Bestellung oder nach Nettowert verteilt werden. Der Server berechnet Cent-Beträge neu; Schlüssel, Bestell-/Projektbezug, Prüfer und Zeitpunkt werden unveränderbar gespeichert und vor Freigabe gegen Rechnungssumme und Bestellanteile geprüft. Mengen, Preisabweichung, Freigabe, Ablehnung, Zahlung und Historie werden geprüft. Alle zentralen Beleg- und STEP-Uploads durchlaufen bei konfiguriertem Scanner ClamAV-INSTREAM; Produktion startet ohne erreichbaren Pflichtscanner nicht und infizierte Dateien werden nicht gespeichert. | Offizielle EN-16931-/Profilvalidierung des eingebetteten XML, produktiv betriebener Scanner-/Quarantäneprozess, bestandener OCR-Qualitätslauf mit repräsentativem echtem Belegkorpus, weitere Verteilungsgrundlagen wie Gewicht/Fläche/Menge und vollständige Steuerfallmatrix. |
| Ausgangsrechnungen | Weit fortgeschritten | Zentrale Anlage, serverseitige Betragsberechnung, fortlaufende Nummer unter Sperre, Projekt-/Kundenprüfung und § 13b mit ausdrücklicher Bestätigung und Nachweis sind vorhanden. Aussteller und Kunde werden als Beleg-Snapshot festgehalten; Versand-PDF, Hoch-/Querformat, idempotente SMTP-Warteschlange, Wiederholung und echte Versandhistorie laufen serverseitig. | Festschreibung, Storno/Korrektur, Abschlags-/Schlussrechnung, Mahnlauf, Zahlungsausgleich, zentrale EN-16931-Ausgabe und Produktivtest mit freigegebener Absenderdomain. |
| Arbeitszettel und Positionsvorlagen | Teilweise | Firmenweite Positionsvorlagen sowie zentrale Arbeitszettel für Stunden, Material, Fahrt, Pauschalen und Reparaturen sind vorhanden. Gezeichnete Kundenunterschrift, versionierte PDF-Ausgabe und einmalige Übernahme in einen Rechnungsentwurf werden serverseitig gesichert. | Nachträgliche Korrektur über Folgebeleg, mobile Offline-Erfassung, mehrere Arbeitszettel in einer Sammelrechnung und differenzierte Rollenfreigaben. |
| E-Rechnung | Teilweise | XRechnung-/UBL-nahe Erzeugung, Prüfwerkzeuge und Validator-Vorbereitung sind im lokalen Funktionsbestand vorhanden. | Verbindliche zentrale Erzeugung aus dem gespeicherten Rechnungsstand, EN-16931-Validierung als Freigabesperre, ZUGFeRD-PDF/A-3, Empfangskanäle und revisionssicheres Archiv. |
| E-Mail-Versand | Technisch vorbereitet | Bestellungen, Angebote und Ausgangsrechnungen besitzen serverseitige Warteschlangen, PDF-Anhänge, Idempotenz, Wiederholung, Fehlerprotokoll und bestätigten SMTP-Status. Produktion verlangt erreichbare SMTP-Dienste. | Reale Absenderdomain mit SPF, DKIM und DMARC konfigurieren, Zustell-/Bounce-Prozess festlegen und Ende-zu-Ende mit echten Testpostfächern abnehmen. |
| Dokumenteneingang per E-Mail | Technisch vorbereitet | Ein serverseitiger IMAP-Arbeiter liest ungelesene Nachrichten mandantengebunden ein, bewahrt die unveränderte E-Mail mit Nachrichten-ID und SHA-256 auf, dedupliziert Nachricht und Anlagen, prüft Schadsoftware und Dateisignatur und übergibt XML, PDF und Bilder an die bestehende Prüfwarteschlange. PDF-Text, Scan-OCR und eine konservative Rechnungs-/Dokumentklassifikation laufen danach im Hintergrund. Erst nach erfolgreicher Speicherung wird die Nachricht als gelesen markiert; abgewiesene Nachrichten werden ohne gefährlichen Rohinhalt protokolliert und im Postfach markiert. | Echtes Firmenpostfach und ClamAV anbinden, OAuth-Lebenszyklus insbesondere für Microsoft 365 produktiv lösen und Ende-zu-Ende mit repräsentativen echten E-Mails abnehmen. |
| Geschäftsführung-Dashboard | Teilweise | Lokale Monats-/Jahreskennzahlen, Projektsteuerung, Deckungsbeiträge, Risiken und Kapazität sind in mehreren Ansichten vorhanden. | Eine zentrale, periodengerechte Zahlenbasis mit Drill-down bis zum Beleg, Forderungen, Liquidität, Auftragseingang, Forecast und Datenqualitätsanzeige. |
| Rollen und Profile | Teilweise | Lokale, anpassbare Rollenprofile und grobe serverseitige Rollen ADMIN/MANAGER/USER sind vorhanden. | Ein zentrales Rechtekonzept bis auf Aktion und Datenbereich, eigene Profile, Vier-Augen-Freigaben, Vertretungen und serverseitige Erzwingung derselben Regeln in Web und Desktop. |
| Suche | Teilweise | Seitensuche funktioniert wieder stabil. | Zentrale Suche über Kunden, Lieferanten, Projekte, Belege, Beträge und Dokumentinhalte mit Berechtigungsfilter. |
| Betrieb, Sicherheit und Wiederherstellung | Fehlt als Nachweis | Mandantentrennung und mehrere fachliche Sicherheitsprüfungen existieren. | Produktive Infrastruktur, verschlüsselte Sicherungen, Wiederherstellungstest, Überwachung, Alarmierung, Datenschutzkonzept, Aufbewahrung/Löschung, Penetrationstest und belastbarer Supportprozess. |

## In dieser Stabilitätsrunde bereits umgesetzt

1. Der vollständige Frontend-Typcheck ist wieder fehlerfrei.
2. Web-Produktionsbuild und alle Backend-Dienste bauen erfolgreich.
3. Fehler in Terminserien, Konfliktanzeige, Suche, Projektnavigation, Dateisystemzugriff, mobiler Bedienung, Einkaufs-Vorschlägen und Funktionsschaltern wurden behoben.
4. Eine Rechnung wird nicht mehr still mit erfundenen Muster-Firmendaten erzeugt. Im Webbetrieb werden die zentralen Organisationsdaten geladen, lokal die Onboarding-Firmendaten; unvollständige Pflichtangaben stoppen bereits vor dem zentralen Rechnungsentwurf und der PDF-Erzeugung sichtbar.
5. Der simulierte Rechnungsversand meldet nicht mehr fälschlich Erfolg und setzt eine Rechnung nicht mehr irrtümlich auf „versendet“.
6. § 13b ist als eigene Steuerbehandlung mit 0 Prozent, Pflichttext, Nachweis und ausdrücklicher Bestätigung umgesetzt; es ist nicht bloß ein frei wählbarer Steuersatz.
7. Neue zentrale Rechnungen speichern den rechtlichen Firmen- und Kundenstand als unveränderlichen Snapshot. Eine spätere Stammdatenänderung verändert damit den ursprünglichen Beleg nicht. Fehlende Firmen- oder Kundenanschrift wird auch serverseitig abgewiesen.
8. Der zentrale Dokumenteneingang nimmt PDF-, XML-, PNG-, JPEG-, TIFF- und klassische STEP/STP-Dateien bis 20 MB an. Dateisignatur, Mandant und SHA-256-Prüfsumme werden serverseitig geprüft, Dubletten abgewiesen und der unveränderliche Originalinhalt mit Auditereignis gesichert. UBL- und CII-E-Rechnungen werden strukturiert ausgelesen und grundsätzlich auf `Prüfung erforderlich` gesetzt; Prüfquote und fehlende Pflichtfelder bleiben mit dem Ergebnis gespeichert. STEP wird als CAD-Datei gekennzeichnet. Im zentralen Einkauf sind sowohl die Dokumentliste als auch das E-Mail-Eingangsprotokoll mit Absender, Betreff, Empfangszeit, Anlagenzahl, Status und Originalmail-Download sichtbar; quarantänisierte Originale werden nicht ausgeliefert.
9. Für gelesene E-Rechnungen steht ein mandantensicherer Abgleichsvorschlag bereit. Er bewertet Bestell-/Auftragsbestätigungsreferenz, Lieferant, Währung und Betrag, zeigt mehrere Kandidaten und alle gebuchten Lieferanten-Lieferscheinnummern. Positionen werden gegen bestellte, gelieferte und bereits berechnete Mengen sowie den Bestellpreis geprüft. Explizit erkannte Rüst-, Fracht-, Beschichtungs- oder Materialzuschläge bleiben zunächst unzugeordnet und verlangen pro Position eine bewusste Auswahl des Verteilungsschlüssels. 0 Prozent Steuer löst ausdrücklich eine Prüfung des Steuerfalls und gegebenenfalls § 13b UStG aus. Der Vorschlag bucht und genehmigt nichts.
10. Vollständig und eindeutig passende E-Rechnungen können nach ausdrücklicher Benutzeraktion atomar als zentrale Eingangsrechnung übernommen werden. Bestätigte Nebenkosten werden centgenau auf Bestellung und Projekt verteilt; Browserbeträge werden nicht vertraut, sondern serverseitig neu berechnet. Auswahl, Prüfer und Zeitpunkt sind revisionssicher und nach Speicherung unveränderbar. Bestellung und Beleg werden revisionssicher reserviert, das Original unverändert an die Rechnung gebunden und der Eingang als verknüpft markiert. Eine zweite Übernahme wird verhindert. Bei § 13b werden Bestätigung, Nachweis, Zeitpunkt und Bearbeiter gespeichert und zusätzlich durch eine Datenbankbedingung abgesichert.
11. Eine strukturierte Sammelrechnung kann mehrere referenzierte Bestellungen desselben Lieferanten umfassen. Jede Position wird eindeutig einer freien Bestellposition zugeordnet, jede beteiligte Bestellrevision gemeinsam reserviert und der Nettobetrag je Bestellung dauerhaft gespeichert. Prüfung, Freigabe, Stornosperre und Anzeige berücksichtigen auch sekundär zugeordnete Bestellungen. Alt- und manuell erfasste Einzelrechnungen erhalten weiterhin genau eine nachvollziehbare Zuordnung.
12. Positionsvorlagen werden nicht mehr nur lokal je Browser geführt: Eine zentrale, mandantenfähige Firmenbibliothek speichert Art, Einheit, Standardtext, Nettoverkaufspreis und Steuersatz mit Versionsprüfung. Arbeitszettel übernehmen diese Werte als historischen Stand und können zusätzlich freie Arbeitszeit-, Reparatur-, Material-, Fahrt- und Pauschalpositionen enthalten. Namentliche Bestätigung und gezeichnete Kundenunterschrift werden mit Prüfsumme gespeichert; bestätigte Positionen, Unterschrift und Firmen-/Kundenstand sind auf Datenbankebene unveränderlich. Die versionierte A4-PDF-Ausgabe stammt aus genau diesem zentralen Stand. Ein bestätigter Arbeitszettel kann genau einmal in einen zentralen Rechnungsentwurf übernommen werden; der Belegbezug bleibt an jeder Rechnungsposition erhalten. § 13b erfordert dabei weiterhin ausdrückliche Bestätigung und Nachweis.

### Nachweisstand E-Rechnungsvalidierung, 22.09.2026

Direkte UBL-/CII-Rechnungen aus Upload und E-Mail verwenden den KoSIT-Prüfpfad. Hybridrechnungen werden zusätzlich nicht nur anhand des eingebetteten XML geprüft: Mustang 2.26.0 validiert die vollständige ZUGFeRD-/Factur-X-PDF und bindet den Nachweis an den SHA-256-Hash des Originalcontainers. Ergebnis, Exit-Code, Hash des geprüften Originals, Hashes und Inhalte des XML- und HTML-Prüfberichts, Regelstand, Prüfer und Zeitpunkt werden mandantenbezogen und fortlaufend in einer append-only Tabelle gespeichert. Ein Datenbank-Trigger verhindert Änderungen und Löschungen. Die Prüfansicht zeigt bestanden oder abgewiesen und stellt beide Berichte zum Download bereit. Die Übernahme prüft serverseitig erneut, ob der jüngste Nachweis bestanden wurde und sein Dokumenthash exakt zum übernommenen XML beziehungsweise zur Original-PDF gehört.

Migration `20260922010000_document_einvoice_validation` ist im lokalen Pilot angewendet. Die Laufzeit wurde auf KoSIT Validator 1.6.3, XRechnung-Konfiguration 2026-08-31 und CEN-Regeln 1.3.16 aktualisiert. Der reproduzierbare Referenzkorpus ist auf unveränderliche Commits, Bytezahl und SHA-256 der Apache-2.0-lizenzierten offiziellen KoSIT-Testsuite und des öffentlichen ZUGFeRD-Korpus festgelegt. Der Lauf über je zehn UBL-, CII- und ZUGFeRD-/Factur-X-Fälle, darunter elf erwartete Ablehnungen, wurde bestanden: 100 Prozent richtige Entscheidungen, 100 Prozent gültige Hash-Nachweise, null technische Fehler und 8.098 ms P95-Laufzeit. Offen bleiben die zusätzliche Pilotabnahme mit anonymisierten realen Firmenbelegen und der produktive Rollout. Ältere Tabellenzeilen in diesem Dokument, die die technische Validator-Integration oder den Referenzkorpus noch als offen bezeichnen, sind durch diesen Nachweisstand überholt.

## Kritischer Belegfluss für Eingangsrechnungen

Der Zielablauf muss wie folgt zentral umgesetzt werden:

1. E-Mail, Upload oder E-Rechnung trifft im Dokumenteneingang ein.
2. Datei wird auf Schadsoftware, Doppelimport und Lesbarkeit geprüft.
3. Dokumenttyp, Lieferant, Rechnungsnummer, Datum, Beträge, Steuer und Positionen werden extrahiert.
4. Die Zuordnungslogik sucht nicht nur eine Bestellung, sondern beliebig viele passende Bestellungen, Auftragsbestätigungen und Lieferscheine.
5. Jede Rechnungsposition erhält nachvollziehbare Teilzuordnungen zu bestellter und gelieferter Menge.
6. Rüstkosten werden als eigene Kostenart erkannt und nach einer gespeicherten Regel verteilt, zum Beispiel je Bestellung, Charge, Oberfläche, Gewicht, Fläche oder Menge.
7. Preis-, Mengen-, Steuer-, Liefer- und Stammdatenabweichungen werden getrennt erklärt.
8. Sichere Treffer innerhalb der Firmen-Toleranzen werden zur Freigabe vorgeschlagen; Unsicherheit oder Abweichung landet bei einem Menschen.
9. Freigabe folgt Betrag, Projekt, Kostenstelle und Vier-Augen-Regel.
10. Übergabe an Zahlung/Buchhaltung erfolgt erst nach Freigabe und mit vollständigem Auditprotokoll.

## Verbindliche Reihenfolge bis zur Veröffentlichung

### P0 – Veröffentlichung verhindern, solange falsch

- Eine zentrale Datenquelle für Web und Desktop festlegen und alle produktiven Module darauf umstellen.
- Rechnungssteller-Stammdaten zentral pflegen und beim Finalisieren unveränderlich in Angebot, Rechnung, Bestellung und Lieferschein speichern.
- Simulierte Erfolgszustände vollständig entfernen.
- Dokumente nach Finalisierung nicht mehr überschreibbar machen; Korrekturen nur über Folgebeleg.
- Rollen und Mandantentrennung für jede Serveraktion automatisiert prüfen.

### P1 – Kernprozess marktfähig

- E-Mail-Eingang, Malware-Quarantäne, PDF-/Bild-OCR sowie kontrollierte Aufteilung offener Sonderfälle; strukturierte UBL-/CII-Erkennung und die sichere Übernahme eindeutiger Einzelbestellungs-Rechnungen sind vorhanden.
- Viele-zu-viele-Abgleich von Rechnung, Bestellung, Auftragsbestätigung und Lieferung.
- Rüstkosten- und Nebenkostenlogik.
- Zentraler Angebots-, Bestell-, Lieferschein- und Rechnungs-PDF/E-Rechnungsdienst.
- Serverseitiger E-Mail-Versand mit Zustell- und Fehlerprotokoll.
- Zentrale Gantt-, Kapazitäts-, Risiko- und Nachkalkulationsdaten.

### P2 – Marktstandard statt nur marktfähig

- Branchenvorlagen für Metallbau, Beschichtung/Lackierung, Montage und allgemeines Bauhandwerk.
- Erklärbare Kalkulationsvorschläge aus eigenen abgeschlossenen Projekten.
- Frühwarnungen für Marge, Termin, Material, Nachunternehmer und Liquidität.
- Geschäftsführungs-Cockpit mit Monats-, Jahres- und Forecast-Zahlen samt Beleg-Drill-down.
- Standardisierte Schnittstellen zu DATEV/Buchhaltung, Microsoft 365, Banken und E-Rechnungs-Netzen.

## Freigabekriterien

Eine Veröffentlichung ist erst vertretbar, wenn alle folgenden Aussagen nachweislich wahr sind:

- Web und Desktop zeigen nach Neuladen denselben verbindlichen Datenstand.
- Kein Demo-, Muster- oder simulierter Erfolg kann in einen echten Beleg gelangen.
- Jede Zahl im Dashboard lässt sich bis zur Quelle zurückverfolgen.
- Eine doppelte Rechnung oder ein doppelter Versand wird technisch verhindert.
- Rechnung, Bestellung und Lieferschein behalten den damals gültigen Firmen-, Kunden-, Preis- und Steuerstand.
- § 13b und normale Umsatzsteuer sind getrennte, geprüfte Geschäftsvorfälle.
- Rollen werden auf dem Server erzwungen, nicht nur durch ausgeblendete Schaltflächen.
- Sicherung und Wiederherstellung wurden mit einem echten Testmandanten erfolgreich geprobt.
- Kritische End-to-End-Tests laufen für Web und installierte Desktop-Version fehlerfrei.
- Ein Pilotbetrieb mit echten, kontrolliert anonymisierten Belegvarianten wurde erfolgreich abgeschlossen.

## Realistische Einordnung

Der vorhandene Funktionsumfang spart mehrere Monate Grundlagenarbeit. Für eine belastbare erste Markteinführung sollte trotzdem in klaren Freigabestufen gearbeitet werden. Der vollständige Umsetzungsplan steht in `docs/MARKTREIFE_MASTERPLAN.md`; dieses Dokument ist der geprüfte Ist-Abgleich dazu.
