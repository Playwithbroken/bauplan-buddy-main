# Bauplan Buddy: Produktions- und Markteinfuehrungsplan

Stand: 15.09.2026

## Ergänzung Cloudflare-Webtest – 05.10.2026

Der [tatsächliche Bestandscheck](CLOUDFLARE_STAGING_BESTAND.md) bestätigt nun
Lesezugriff auf ein Konto, aber keine dort sichtbaren Zonen/Worker/Worker-Domains.
Die bisherigen Domainnamen sind Planungswerte, keine Eigentumsnachweise.
Aktuelle Nutzerentscheidung: [Beta ohne Domainkauf](BETA_OHNE_EIGENE_DOMAIN.md)
über geschützte `workers.dev`-Adresse. Domainbesitz ist dafür keine Voraussetzung.
Zero-Trust-Free-Onboarding vom Nutzer bestätigt; Organisation und Konto-Subdomain
anschließend per API nachgewiesen. Konkreter App-Schutz, Beta-Adresse, separate
Testdienste und Tester-/Backend-Kostenfreigaben bleiben erforderlich.
Keine DNS-/Account-/Dienständerungen durch den Agenten vorgenommen.

[Eigenes lokales Hosting-Paket](../infra/cloudflare/README.md) für das vorhandene
Webfrontend vorbereitet und lokal geprüft. Kein Cloudflare-Upload, keine Route,
öffentliche Worker-/Preview-Adressen deaktiviert, keine Cloud-Datenbank/Bindings.
Der reine Frontend-Test ersetzt nicht die zentrale Node-API/PostgreSQL oder den
hier geplanten AWS-Frankfurt-Produktionsbetrieb. Eine Cloudflare-Staging-Domain
mit Zugangsschutz, eigene API/DB/Auth und spätere Hosting-Entscheidung benötigen
getrennte Freigabe; Web-/Desktop-Datenparität ist damit noch nicht abgenommen.

Der Staging-Vorabcheck verlangt jetzt einen expliziten Staging-Backend-Export
und ein nichtleeres Produktionsziel-Inventar. API/Auth/CORS werden mit dem
Frontend abgeglichen; DB/Broker/Dienstziele und erklärte Test-Mailserver dürfen
keine erfassten Produktionshosts verwenden. Stripe bleibt unkonfiguriert.
Wrangler-/Zielkonfiguration werden an die Artefaktprüfsumme gebunden. 108 lokale
Schutztests bestanden; es werden keine Dienste kontaktiert oder gestartet.
Der Export muss vor Online-Freigabe mit allen tatsächlich laufenden Diensten
verglichen werden; keine automatische Infrastruktur-, DNS- oder Provider-Abnahme.

## Ergänzung Backup-Speicher – 01.10.2026

Die AWS-Frankfurt-Zielarchitektur bleibt bestehen. Neu vorbereitet, aber nicht
eingerichtet: `infra/aws/backup-storage.cloudformation.json` mit privatem
versioniertem S3-Bucket, expliziter GOVERNANCE-Schutzdauer, rotierendem
KMS-Speicherschlüssel und getrennten Betreiberrollen. Neun lokale Strukturtests
und gezielter Typecheck bestanden; keine AWS-Schema-/IAM-/Live-Abnahme.
Keine Ressourcen angelegt, keine Kosten ausgelöst. Konto/Budget, Rollen,
Bucketname, Aufbewahrung und Deployment müssen separat freigegeben werden.

Der Firmen-Admin einer App darf keine zentrale Mehrfirmen-Sicherung herunterladen
oder wiederherstellen. Die Betreiberrollen gehören nicht in den Gateway oder
Renderer. S3-KMS ersetzt nicht den Schlüssel des BPCB-Anwendungsarchivs; dessen
getrennte Verwaltung ist offen. Uploader, Zeitplan/Alarmierung, RDS/PITR,
Auth-Provider, Zweitkonto und echte Cloud-Restore-Probe sind nicht implementiert.
Details und aktuelle Grenzen: `infra/aws/README.md` und
`docs/CENTRAL_BACKUP_RECOVERY.md`. Historische Aussagen unten nicht als aktuelle
Produktionsfreigabe verstehen.

## Festgelegte Marke und Adressen

- Hauptdomain: `bauplanbuddy.de`
- Web-Anwendung: `app.bauplanbuddy.de`
- Zentrale API: `api.bauplanbuddy.de`
- Betriebsstatus: `status.bauplanbuddy.de`

Die offizielle DENIC-RDAP-Abfrage lieferte am 08.09.2026 fuer
`bauplanbuddy.de` keinen registrierten Domain-Datensatz. Das ist eine
Momentaufnahme und keine Reservierung. Vor der kommerziellen Nutzung sind die
Domain verbindlich zu registrieren und eine professionelle Markenrecherche
durchzufuehren. Die Registrierung begruendet selbst keine Rechte an Namen oder
Marken.

## Zielarchitektur

Produktionsregion ist AWS Europa (Frankfurt, `eu-central-1`). Die Web-Dateien
liegen in einem privaten Objektspeicher hinter CloudFront mit erzwungenem HTTPS
und WAF. Das API-Gateway und die fuenf Kerndienste laufen als getrennte ECS-
Fargate-Dienste hinter einem Application Load Balancer. PostgreSQL wird als
RDS PostgreSQL Multi-AZ mit Verschluesselung, automatischen Backups und Point-
in-Time-Wiederherstellung betrieben. RabbitMQ laeuft verwaltet ueber Amazon MQ.
Zugangsdaten liegen ausschliesslich im Secrets Manager und werden nicht in
Images, Quellcode oder CI-Protokolle geschrieben.

Die Desktop-App und die Web-App verwenden beide
`https://api.bauplanbuddy.de/api`. Lokale Daten bleiben nur Cache oder
expliziter Offline-Entwurf; freigegebene Geschaeftsdokumente entstehen zentral.

## Umsetzungsphasen

### Phase 0 – isolierter lokaler Pilot: technisch betriebsbereit

- Eigene PostgreSQL-Datenbank auf Port 55432 und eigenes persistentes Volume
- RabbitMQ, API-Gateway und fuenf Kerndienste betriebsbereit
- 33 gesperrte Datenbankmigrationen erfolgreich angewendet; Migration 32 aktiviert den revisionssicheren Rechnungsversand und Migration 33 den nachvollziehbaren E-Mail-Dokumenteneingang
- Web und Desktop auf dieselbe zentrale API ausgerichtet
- Mandanten- und Rollenidentitaet wird am Gateway abgeleitet und intern weitergegeben
- Automatische Readiness-Pruefung fuer Authentifizierung und alle Datenbanken
- Das Gateway meldet erst dann `ready`, wenn auch die erwartete neueste Prisma-Migration erfolgreich abgeschlossen ist
- Im Produktionsmodus prueft der laufende Gateway-Status zusaetzlich Datenbank, Messaging, privaten Supabase-Schluessel, HTTPS-Adressen, CORS und vertrauenswuerdige Proxy-Hops; diese Sperre wirkt auch dann, wenn ein manueller Preflight versehentlich ausgelassen wurde
- Die Messaging-Pruefung validiert nicht nur `RABBITMQ_URL`, sondern oeffnet mit Zeitlimit eine echte Broker-Verbindung und schliesst sie sofort wieder; Adresse und Zugangsdaten erscheinen nicht in der Statusantwort
- Auch Supabase wird nicht nur syntaktisch geprueft: Der Gateway-Status ruft mit Zeitlimit einen geschuetzten Admin-Endpunkt auf und erkennt dadurch falsche, abgelaufene oder unzureichende Schluessel, ohne Schluessel oder Benutzerdaten auszugeben
- Zentrale Beleg-, Bild- und STEP-Uploads werden per ClamAV-INSTREAM geprueft. Infizierte Dateien werden nicht gespeichert; im Produktionsmodus blockieren fehlende Konfiguration oder ein nicht erreichbarer Scanner die Readiness des Einkaufsdienstes und damit des Gateways
- Der IMAP-Arbeiter uebernimmt ungelesene Firmen-E-Mails erst nach vollstaendiger Verarbeitung: rohe Nachricht, Message-ID, Absender, Empfangszeit, Pruefsumme und Anlagenidentitaet bleiben erhalten. Nachricht und Anlagen werden dedupliziert; erst nach erfolgreicher Transaktion wird die Mail als gelesen markiert. Der zentrale Einkauf zeigt das E-Mail-Protokoll und erlaubt den Originalmail-Download nur fuer nicht quarantänisierte Nachrichten. Produktion verlangt ein erreichbares Postfach und eine feste Mandantenzuordnung
- Ein begrenzter Hintergrundarbeiter liest digitale PDF-Texte sowie gescannte PDFs und Bilder mit lokal gebuendeltem deutschem OCR-Modell. Er beansprucht Dokumente atomar, gewinnt alte Verarbeitungssperren nach einem Absturz zurueck und protokolliert Quelle, Seitenzahl, Pruefsicherheit und fehlende Felder. Unstrukturierte Ergebnisse bleiben ausnahmslos in manueller Pruefung. Admin und Projektleitung koennen geeignete Fehlresultate mit Begruendung, Bestaetigung und Revisionsschutz erneut einreihen; Original und Pruefsumme bleiben dabei unveraendert. Produktion verlangt `DOCUMENT_EXTRACTION_ENABLED=true`
- Der lokale Befehl `pnpm quality:ocr -- <manifest.json> <Ausgabeordner>` prueft einen geschuetzten anonymisierten Korpus gegen feste Freigabegrenzen. Mindestens 200 Faelle, 180 Rechnungen, 20 Gegenbeispiele, 80 OCR-Faelle und 30 Mehrseitenfaelle sind Pflicht. JSON- und Markdown-Berichte enthalten keine Dateinamen, Rechnungsnummern, Lieferantennamen oder Betraege. Belege, Sollwertmanifest und Standardausgabe sind per `.gitignore` vom Repository ausgeschlossen
- Der Einkaufsdienst verifiziert in Produktion die SMTP-Verbindung und Anmeldung ohne Testmail. Fehlende oder falsche SMTP-Daten blockieren seine Readiness und damit den gesamten Gateway; Port 587 verwendet verpflichtendes STARTTLS statt einer fehlerhaften direkten TLS-Konfiguration
- Bereits der Produktions-Preflight verlangt SMTP-Host, gueltigen Port, Benutzer, Passwort, syntaktisch gueltigen Absender und `PROCUREMENT_EMAIL_REQUIRED=true`; dadurch wird ein unvollstaendiges Mail-Deployment vor dem Dienststart gestoppt
- Der Angebotsdienst besitzt dasselbe harte SMTP-Gate: In Produktion sind `QUOTE_EMAIL_REQUIRED=true`, echte Authentifizierung und eine erfolgreiche Verbindung Pflicht; es wird keine Testmail versendet und der Status enthaelt keine Zugangsdaten
- Ausgangsrechnungen besitzen eine eigene idempotente Versandwarteschlange. Der Rechnungsstatus wechselt erst nach bestaetigter SMTP-Annahme auf `SENT`; PDF, Empfaenger, Snapshot-Pruefsumme, Versuche, Mailserver-ID und Fehler bleiben nachvollziehbar. Direkte Statusmanipulation auf `SENT` ist gesperrt. Das Firmenprofil liefert das Standardformat; Hoch- und Querformat koennen pro Versand revisionsfest gewaehlt werden

Technischer Nachweis, zuletzt am 21.09.2026 aktualisiert: Unmittelbar vor Migration 32 wurde `bauplan-before-20260915010000-invoice-email.dump` erstellt und erfolgreich wiederhergestellt. Vor Migration 33 wurde `bauplan-before-20260915020000-document-email.dump` erstellt (201352 Bytes, SHA-256 `4CD330B39C02F0F946F60DD4A59337A56524BEFF0AF93920370EFEBC7857B808`) und ebenfalls erfolgreich in einer getrennten Pruefdatenbank wiederhergestellt (53 Tabellen, 32 vorherige Migrationen). Danach wurde Migration 33 angewendet; Prisma bestaetigte den aktuellen Schema-Stand. Der laufende Gateway-Check lieferte HTTP 200 fuer Supabase-Adminzugriff, Datenbankmigration, RabbitMQ sowie Quote-, Projekt-, Einkaufs-, Lieferschein- und Rechnungsdienst. Die vollstaendige Oberflaechenpruefung bestand 94 Testsuiten mit 582 Tests; der Einkauf bestand nach IMAP-, Scanner-, OCR-, Wiederverarbeitungs- und Qualitaetsgate-Erweiterung 106 Tests, darunter ein echtes gescanntes PDF mit dem lokal gebuendelten deutschen OCR-Modell, der Ausschluss eingebetteter E-Mail-Signaturbilder, Rollen-/Revisionsregeln fuer erneutes Auslesen sowie Positiv- und Negativpruefungen der OCR-Kennzahlen ohne Ausgabe von Geschaeftswerten. Typecheck, Lint, Produktions-Build und Produktions-Abhaengigkeitsaudit waren erfolgreich; der Audit meldete keine bekannte Schwachstelle. Der echte 200-Beleg-Lauf ist noch ausstehend. Oeffentliche Registrierung, produktiver Mailversand, echter Postfachabruf und Schadsoftware-Scan bleiben bis zur Rechts-, SMTP-, IMAP- und ClamAV-Konfiguration deaktiviert.

### Phase 1 – Rechte und Konten

- `bauplanbuddy.de` auf das Unternehmen registrieren, Auto-Verlaengerung,
  Registrar-MFA, DNSSEC und Registry-Lock soweit verfuegbar aktivieren
- Markenrecherche fuer Deutschland und EU durch qualifizierte Rechtsberatung
- Getrennte AWS-Konten fuer Test und Produktion mit Kostenlimits und MFA
- Auftragsverarbeitung, Datenschutzinformation, Impressum, Loesch- und
  Aufbewahrungskonzept freigeben

Abnahmekriterium: Domaininhaber, Markenrisiko, Verantwortliche und
Produktionsbudget sind schriftlich dokumentiert.

### Phase 2 – reproduzierbare Cloud-Infrastruktur

- Dockerfiles fuer Gateway und alle fuenf Kerndienste erstellen und haerten
- Infrastruktur als Code fuer Netzwerk, ECS, RDS, MQ, CloudFront, WAF, DNS,
  Zertifikate, Secrets und Monitoring erstellen
- Testumgebung zuerst aufbauen; Produktion nie direkt vom Entwicklerrechner
- Datenbankmigration als gesperrten Deployment-Schritt mit Backup-Pruefung
- Unveraenderliche Images mit Versionsnummer und Rueckrollmoeglichkeit

Abnahmekriterium: Eine leere Testumgebung kann automatisiert aufgebaut,
migriert, getestet und ohne manuelle Datenbankeingriffe erneut erzeugt werden.

### Phase 3 – Funktions- und Rollenabnahme

Je Rolle werden eigene Konten verwendet: Admin, Chef/Manager, Buero,
Projektleitung und Mitarbeiter. Sichtbarkeit und Schreibrechte werden sowohl
in der Oberflaeche als auch direkt an der API negativ getestet.

Der verpflichtende Ende-zu-Ende-Ablauf lautet:

1. Kunde und Stammdaten anlegen.
2. Angebot mit Kalkulation, Zuschlaegen und Version erstellen.
3. Angebot freigeben und in ein Projekt uebernehmen.
4. Gantt-Plan mit Abhaengigkeiten, Pufferzeit und Kapazitaet anlegen.
5. Projektbezogene und allgemeine Bestellung erstellen und genehmigen.
6. Bestellung versenden, Wareneingang und Lieferantenrechnung pruefen.
7. Lieferschein mit Teilmengen erstellen, freigeben und abnehmen.
8. Abweichung oder Vorbehalt erfassen und nachvollziehbar aufloesen.
9. Ausgangsrechnung erzeugen und Monats-/Jahreszahlen aktualisieren.
10. Denselben Datensatz abwechselnd in Web und Desktop bearbeiten und pruefen.

Abnahmekriterium: Keine kritischen oder hohen Fehler, keine
Mandantenueberschreitung, keine widerspruechlichen Summen und identische
freigegebene Daten in Web und Desktop.

### Phase 4 – Betriebssicherheit

- Taegliche automatische Backups und Point-in-Time-Recovery aktivieren
- Monatlich eine Wiederherstellung in einer getrennten Umgebung testen
- Zielwerte: RPO maximal 15 Minuten, RTO maximal 4 Stunden
- Zentrale strukturierte Protokolle ohne personenbezogene Inhalte oder Secrets
- Alarmierung fuer `/ready`, Fehlerrate, Antwortzeit, Queue-Rueckstau,
  Datenbankspeicher und fehlgeschlagene E-Mails
- WAF, Rate Limits, Abhaengigkeits-Scans und vierteljaehrlicher Rechte-Review
- SMTP-Dienst mit SPF, DKIM und DMARC fuer Bestellungen konfigurieren

Abnahmekriterium: Wiederherstellung, Alarmierung und Rueckrollen wurden nicht
nur dokumentiert, sondern praktisch erfolgreich getestet.

### Phase 5 – kontrollierter Firmenpilot

- Zuerst 3 bis 5 geschulte Personen und 2 reale, risikoarme Projekte
- Zwei Wochen Parallelkontrolle gegen den bisherigen Prozess
- Taegliches Fehlertriage; keine stillen Datenkorrekturen direkt in PostgreSQL
- Danach stufenweise Freigabe pro Modul und Benutzergruppe

Go-Live erfolgt nur, wenn alle Pflichtfaelle bestanden sind, seit sieben Tagen
kein kritischer Fehler offen ist, Backup-Wiederherstellung funktioniert und
eine verantwortliche Person die Freigabe protokolliert hat.

## Qualitaetsziele

- Verfuegbarkeitsziel nach Pilot: 99,9 Prozent pro Monat
- API-Antwortzeit: 95 Prozent der normalen Lesezugriffe unter 500 ms
- Keine bekannten hohen oder kritischen Produktions-Sicherheitsluecken
- 100 Prozent der schreibenden Geschaeftsvorgaenge mandantenbezogen und serverseitig berechtigt
- Finanzsummen werden serverseitig reproduzierbar berechnet und mit festgeschriebenen Belegen verglichen
- Jede Freigabe, Ablehnung, Stornierung und Aenderung besitzt Akteur, Zeitpunkt, Version und Grund

## Noch benoetigte externe Freigaben

- Kostenpflichtige Registrierung von `bauplanbuddy.de`
- AWS-Unternehmenskonto und freigegebenes Monatsbudget
- Produktions-Supabase-Projekt beziehungsweise bestaetigte Auth-Strategie
- SMTP-Anbieter und Absenderdomain
- Rechtliche Freigabe fuer Marke, Datenschutz, Aufbewahrung und Rechnungen
- Benannte Pilotanwender und zwei geeignete Pilotprojekte

Ohne diese Freigaben bleibt der lokale Pilot aktiv, aber es wird keine
oeffentliche oder kostenpflichtige Infrastruktur angelegt.
