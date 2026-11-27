# GoBD, Rechnungspflichten und Bankabgleich

> **Datierter Fach- und Entwicklungsplan.** Die unten genannten Rechtsquellen,
> Produktangaben und Pruefnachweise haben ihren jeweils angegebenen Stand;
> diese Datei ist keine fortlaufend aktualisierte Normauskunft.
> Aktuelle Implementierungsgrenzen und Pruefstaende ueber die [Dokumentation](README.md) nachsehen.

Stand: `0.0.2-beta.17`, Produktstand vom 29.07.2026.

Diese Datei beschreibt den Produktpfad fuer GoBD-nahe Datenfuehrung,
Rechnungspflichtangaben und automatischen Bankabgleich. Sie ist keine
Rechts- oder Steuerberatung. Vor einer produktiven Freigabe muss der Stand mit
Steuerberatung und gegebenenfalls einem Rechtsberater geprueft werden.

## Quellenstand

- BMF, GoBD-Aenderung vom 14.07.2025:
  https://www.bundesfinanzministerium.de/Content/DE/Downloads/BMF_Schreiben/Weitere_Steuerthemen/Abgabenordnung/2025-07-14-GoBD-2-aenderung.pdf
- IHK Berlin, Pflichtangaben in Rechnungen:
  https://www.ihk.de/berlin/service-und-beratung/recht-und-steuern/steuern-und-finanzen/pflichtangaben-in-rechnungen-4400732
- Deutsche Bundesbank, PSD2:
  https://www.bundesbank.de/de/aufgaben/unbarer-zahlungsverkehr/psd2/psd2-775434
- Berlin Group, NextGenPSD2/XS2A-Implementierungsrahmen:
  https://www.berlin-group.org/psd2-access-to-bank-accounts
- KoSIT, Validator:
  https://github.com/itplr-kosit/validator
- KoSIT, veroeffentlichte XRechnung-Validatorkonfigurationen:
  https://github.com/itplr-kosit/validator-configuration-xrechnung/releases
- BMF, Einfuehrung der obligatorischen E-Rechnung vom 15.10.2025:
  https://www.bundesfinanzministerium.de/Content/DE/Downloads/BMF_Schreiben/Steuerarten/Umsatzsteuer/Umsatzsteuer-Anwendungserlass/2025-10-15-einfuehrung-obligatorische-e-rechnung.pdf

## Aktueller Produktstand

Die Desktop-Beta ist local-first und nutzbar fuer lokale Projekte, Kunden,
Angebote, Rechnungen, Kalender, Dokumente und Einstellungen. Sie ist aber noch
nicht als GoBD-konforme Buchfuehrungs- oder Rechnungsloesung freigegeben.
Rechnungen koennen lokal mit Pflichtfeldstatus, Positionsdaten, Nummernkreis,
Finalisierung, Gutschrift, Audit-Journal, CSV-/CAMT.053-Bankimport und manueller
Bankumsatz-Zuordnung gearbeitet werden. Automatischer Bankabruf, PSD2/FinTS
und produktive E-Rechnung bleiben getrennte spaetere Sicherheits- und
Compliance-Phasen.

Die Anwendung pinnt fuer die naechste kontrollierte Validator-Anbindung den
zuletzt veroeffentlichten, geprueften Stand: XRechnung 3.0.2, KoSIT Validator
1.6.3, Konfigurationsrelease 2026-08-31 und CEN-Regeln 1.3.16. Ein blosses
`Validator vorhanden` reicht nicht aus. Fehlende Versionsdaten, abweichende
Regeln und unveroeffentlichte Snapshot-Konfigurationen sperren die technische
Readiness. Bis Engine, Regelpaket, XML-Erzeugung und Ergebnisverarbeitung
gemeinsam integriert und getestet sind, erzeugt die App bewusst keine
strukturierte E-Rechnung.

Die freigegebene Policy und die offiziellen Downloadartefakte liegen seit dem
14.08.2026 in einem gemeinsamen, mit der Desktop-App paketierbaren Manifest.
Der Beta-Preflight validiert Schema, ausschliesslich erlaubte HTTPS-Quellen,
Dateinamen, Sollgroessen und die von GitHub veroeffentlichten SHA-256-Werte.
Ein leerer Bestand ist als `nicht installiert` zulaessig und haelt die Ausgabe
gesperrt. Sobald ein Paket lokal bereitgestellt wurde, muessen alle drei Pakete
vollstaendig und hashgleich vorhanden sein; Teilbestaende oder manipulierte
Dateien blockieren. Eine Java-Runtime ist auf dem aktuellen Zielsystem nicht
vorhanden und wird nicht als versteckte Kundenvoraussetzung vorausgesetzt.
Die kontrollierte Paketierung der festgelegten Runtime bleibt vor der echten
KoSIT-Ausfuehrung ein eigener Release-Sicherheitsblock.

Als Windows-x64-Laufzeit ist seit dem 14.08.2026 Eclipse Temurin JRE
21.0.12+8 festgelegt. Der Stand stammt aus der offiziellen Adoptium-API und
wird wie die KoSIT-Pakete ueber Dateigroesse und SHA-256 gepinnt. Die Runtime
ist unter GPLv2 mit Classpath Exception nutzbar; Lizenztext und
Drittanbieterhinweise muessen vor dem Installer-Release zusammen mit der
Runtime ausgeliefert werden. Eine andere oder aeltere Java-21-Version erfuellt
die technische Freigabepolicy nicht automatisch.

`npm run prepare:einvoice-validator` ist der einzige bewusste,
netzwerkaktive Bereitstellungsweg. Er laedt ausschliesslich die drei im
Manifest festgeschriebenen HTTPS-Quellen, schreibt zuerst atomare
`.part`-Dateien im ignorierten `.cache/einvoice-validator` und uebernimmt ein
Paket erst nach exakter Groessen- und SHA-256-Pruefung. Der Cache liegt bewusst
ausserhalb von `electron/**`, damit ZIP-Quellen nie versehentlich in
`app.asar` landen. Das normale Gate nutzt nur
`npm run test:einvoice-validator-download-plan`; diese netzwerkfreie
Planpruefung verhindert stille Drittsoftware-Downloads waehrend Build oder QA.
Nach der verifizierten Bereitstellung entpackt derselbe Befehl die drei Archive
mit Schutz gegen absolute Pfade und Directory Traversal in einen getrennten
Runtime-Cache. Java, KoSIT-Standalone-JAR und `scenarios.xml` werden vor der
Freigabe gestartet beziehungsweise geprueft; `runtime-state.json` wird als
Freigabemarker zuletzt geschrieben. `npm run
preflight:einvoice-validator-runtime:release` verlangt diesen exakten Zustand
fuer einen spaeteren Compliance-Release.
Der Runtime-Smoke validiert zusaetzlich ein syntaktisch gueltiges, bewusst
unvollstaendiges UBL-Dokument. Akzeptiert wird nur ein sauber beendeter
KoSIT-Prozess, der sowohl einen XML- als auch einen HTML-Pruefbericht mit
Dokumentbezug erzeugt; das Temp-Verzeichnis wird immer entfernt.
Windows-Builds verlangen den strikten Runtime-Preflight und paketieren den
vorbereiteten Bestand als `resources/einvoice-validator` ausserhalb von
`app.asar`. Dadurch kann Electron die gebuendelte Java-Binaerdatei ausfuehren,
ohne System-Java vorauszusetzen. Der Release-Verifier vergleicht Paket-Policy
und App-Manifest und startet Java sowie KoSIT direkt aus `win-unpacked`.
Der Electron-Main-Prozess stellt dafuer eine eng begrenzte IPC-Schnittstelle
bereit. Sie akzeptiert nur vom Desktop-Sicherheitslayer erlaubte absolute
`.xml`-Dateien bis 10 MiB, verwendet feste Java-/KoSIT-Argumente, begrenzt
Prozesszeit und Ausgabe und laesst nur eine Validierung gleichzeitig laufen.
Quellkopie und beide Berichte liegen pro Lauf in einem eigenen Verzeichnis im
App-Datenbereich; technische Fehler geben keine beliebige Shell-Ausgabe an den
Renderer weiter.
Readiness trennt dabei bewusst Laufzeitverfuegbarkeit und Dokumentnachweis:
Eine installierte, versionsgleiche Runtime reicht nicht aus. Erst ein fuer die
konkrete erzeugte Rechnungs-XML erfolgreich abgeschlossener Lauf darf den
Punkt `document_not_validated` entfernen.

Die lokale Finalisierung ist technisch gehaertet: Fehlende Pflichtangaben oder
ungueltige Rechnungswerte blockieren den Wechsel auf `Finalisiert`.
`Bezahlt` ist erst nach der Finalisierung moeglich. Schlaegt das Speichern des
Workspace oder des Audit-Journals fehl, bleiben Status und Audit-Journal
unveraendert. Steuerrelevante lokale Rechnungsaktionen verwenden dafuer einen
gemeinsamen Commit-Helfer mit Ruecksetzung bei einem Workspace-Fehler. Diese
Schutzregeln ersetzen weiterhin kein revisionssicheres Datenbank- und
Archivsystem.

Vor jeder steuerrelevanten Aktion wird ausserdem die Struktur und lokale
Hash-Kette des Journals geprueft. Ungueltiges JSON, ungueltige Eintraege oder
eine gebrochene Kette blockieren Rechnungs- und Bankabgleichsaenderungen.
Backup-Exporte werden bei einem defekten lokalen Journal blockiert;
Backup-Importe mit defektem Journal werden vor dem ersten Restore-
Schreibvorgang abgewiesen. Der Supportbericht bleibt fuer die Diagnose
verfuegbar und gibt nur Integritaetszaehler aus.

Der lokale Bankumsatzspeicher wird nach derselben Fail-closed-Regel gelesen.
Ungueltiges JSON, ungueltige oder doppelte Umsaetze, Fremdwaehrung und mehr als
500 gespeicherte Eintraege blockieren Import, Zahlungsbestaetigung und Backup-
Export. Restore validiert die komplette Umsatzliste vor der Bestaetigung.
Umsatzfingerabdruecke werden immer aus Datum, Gegenpartei, Verwendungszweck
und Betrag neu berechnet und nicht aus einer Backup-Datei vertraut uebernommen.

Vorhandene Altansaetze wie `src/lib/gobdCompliance.ts`, DATEV-Services,
Invoice-Services und Banking-/Finanzkomponenten sind nicht automatisch Teil der
sichtbaren Desktop-Beta. Sie gelten bis zur gezielten Modulmigration als
Legacy-/Quarantaene-Code.

## GoBD-Zielbild

Fuer eine belastbare GoBD-nahe Produktbasis brauchen wir mindestens:

- unveraenderbare Belegversionen fuer steuerrelevante Dokumente,
- nachvollziehbare Aenderungs- und Zugriffshistorie,
- revisionssichere Nummernkreise fuer Rechnungen und Gutschriften,
- maschinell auswertbare Exporte fuer Pruefungen,
- klare Aufbewahrungslogik und Loeschsperren,
- dokumentierten Backup-/Restore-Prozess,
- Verfahrensdokumentation fuer lokale Desktop-Daten,
- Integritaetspruefung ueber Hashes fuer gespeicherte Belege,
- getrennte Rollen fuer normale Bearbeitung und administrative Korrekturen.

Wichtig: `localStorage` allein reicht fuer diese Anforderungen nicht als
belastbare Produktbasis. Fuer die naechste Stufe muss die Desktop-App eine
lokale, versionierte Datenbank mit Append-only-Journal fuer steuerrelevante
Vorgaenge nutzen.

## Rechnungspflichtangaben

Fuer Rechnungen ueber der Kleinbetragsgrenze muss die App die Pflichtfelder vor
finaler Ausgabe pruefen. Dazu gehoeren im Produktmodell mindestens:

- vollstaendiger Name und Anschrift des leistenden Unternehmens,
- vollstaendiger Name und Anschrift des Leistungsempfaengers,
- Steuernummer oder Umsatzsteuer-Identifikationsnummer,
- Ausstellungsdatum,
- fortlaufende eindeutige Rechnungsnummer,
- Menge und handelsuebliche Bezeichnung der Lieferung oder Art und Umfang der
  Leistung,
- Zeitpunkt der Lieferung oder sonstigen Leistung,
- Nettoentgelte nach Steuersaetzen oder Steuerbefreiungen getrennt,
- vereinbarte Minderungen wie Skonto oder Rabatt, sofern relevant,
- Steuersatz und Steuerbetrag oder Hinweis auf Steuerbefreiung,
- Hinweis `Gutschrift`, wenn es sich um eine Gutschrift handelt,
- Reverse-Charge-Hinweis, wenn der Fall zutrifft.

Fuer B2B muss ausserdem die E-Rechnungspflicht beruecksichtigt werden. Der
Produktpfad sollte deshalb nicht nur PDF erzeugen, sondern strukturierte
E-Rechnungsdaten nach EN16931 planen, z. B. XRechnung oder ZUGFeRD.

Stand Juli 2026: Das BMF nennt weiterhin EN16931-basierte XML-Formate und
insbesondere XRechnung sowie geeignete ZUGFeRD-Profile als regulaere
E-Rechnungswege. EN16931-1:2026 wurde im Mai 2026 veroeffentlicht; der
europaeische und nationale Migrationspfad von der Fassung 2017 wird noch
abgestimmt. Bauplan Buddy erzeugt deshalb noch kein als konform bezeichnetes
XML. Eine zentrale Readiness-Pruefung trennt bereits Rechnungsdaten,
profilspezifische Anforderungen und technische Voraussetzungen. Sie weist
unter anderem strukturierte Anschriften, ISO-/UNECE-Codes, Steuerkategorien,
Zahlungsart, Profilwahl und Validator-Anbindung als offene Punkte aus.
Die lokale Rechnungsprofil-Konfiguration fuehrt fuer Ueberweisungen bereits
den EN16931 Business Term BT-81 als Code `58` (SEPA-Ueberweisung) oder `30`
(Ueberweisung). Code `58` wird nur mit checksum-gueltiger IBAN als
vorbereitet bewertet; Code `30` benoetigt mindestens eine Kontokennung.
Verkaeufer-, Kaeufer- und Kundenanschriften verwenden ab dem zweiten
Vorbereitungsblock ein gemeinsames strukturiertes Modell mit Strasse,
Postleitzahl, Ort und ISO-3166-1-Alpha-2-Laendercode. Neue Rechnungen speichern
diese Parteienanschriften als Snapshot. Alte Freitextanschriften bleiben fuer
die Druckdarstellung lesbar, werden aber bewusst nicht automatisch zerlegt
oder als strukturierte E-Rechnungsdaten anerkannt.
Das Zielprofil kann nun als EN16931 Core oder als XRechnung-Vorbereitung
gespeichert werden. Gebraeuchliche eindeutig zuordenbare Mengeneinheiten
werden zentral auf UNECE-Codes abgebildet; unbekannte Einheiten und
Steuerkategorien bei Steuersatz `0` bleiben zur manuellen Klaerung offen.
Profilwahl und Datenvorbereitung ersetzen weiterhin weder XML-Erzeugung noch
die Anbindung eines geprueften Profil-Validators.
Verkaeufer- und Empfaenger-Snapshots koennen jetzt ausserdem elektronische
Adressen mit Scheme-ID sowie eine rechnungsspezifische Kaeuferreferenz oder
Leitweg-ID speichern. Das Rechnungsprofil liefert die Verkaeuferkennung fuer
neue Rechnungen; Empfaengerkennung und Referenz werden an der einzelnen
Rechnung gepflegt. Die zentrale Readiness-Pruefung verwendet exakt diese
Snapshots, und Backup/Restore erhaelt sie ohne nachtraegliche Ableitung.

## Automatischer Bankabgleich

Automatischer Bankabgleich darf nicht als einfacher Scraper gebaut werden. Fuer
Deutschland/EU sind die regulaeren Wege:

- PSD2/XS2A ueber einen zugelassenen Kontoinformationsdienst oder eine eigene
  regulierte Anbindung,
- FinTS/HBCI dort, wo Banken es fuer den Zielumfang weiter stabil anbieten,
- EBICS eher fuer Firmenkunden-/Steuerberater-/Buchhaltungsprozesse,
- CSV-/MT940-/CAMT-Import als sicherer lokaler Beta-Zwischenschritt.

Fuer die Desktop-Beta ist der sichere erste Schritt ein manueller Import von
Bankumsatzdateien mit lokalem Abgleich. CSV und CAMT.053 werden lokal
importiert und dedupliziert. Positive Zahlungseingaenge werden bei
Cent-genauem Bruttobetrag zuerst ueber eine exakte Rechnungsreferenz
zugeordnet. Ohne Referenz ist eine automatische Zuordnung nur bei exakt einem
offenen Kandidaten mit identischem Kundennamen und plausiblem Buchungsdatum
zulaessig. Ausgaenge, Gutschriften, bezahlte Rechnungen, Teilreferenzen und
mehrdeutige Treffer bleiben unzugeordnet. Die Zuordnungsquelle und Matchingregel
werden gespeichert, damit Export und Supportauswertung nachvollziehbar bleiben.
Manuelle und automatische Zuordnungen verwenden einen gemeinsamen lokalen
Commit-Pfad fuer Bankumsatz und Audit-Journal. Schlaegt einer der beiden
Schreibvorgaenge fehl, wird die Zuordnung nicht sichtbar uebernommen oder das
vorbereitete Journal auf den vorherigen Stand zurueckgesetzt.
Ein echter automatischer Bankabruf kommt erst nach
Anbieterentscheidung, Consent-Flow, Token-Speicherung, Datenschutzkonzept und
Security-Review.

## Umsetzungsreihenfolge

1. Rechnungspflichtfelder und Validierung in der lokalen Rechnungserfassung
   ergaenzen: fuer die lokale Beta umgesetzt; Speichern und Finalisieren
   blockieren fehlende Pflichtangaben.
2. Finale Rechnung von Entwurf trennen: fuer die lokale Beta umgesetzt.
   Entwuerfe sind bearbeitbar, finalisierte Rechnungen gesperrt und Korrekturen
   nur ueber Gutschriften moeglich. Zahlung darf erst danach bestaetigt werden.
3. Nummernkreis-Service fuer Rechnungen und Gutschriften einfuehren: fuer die
   lokale Beta umgesetzt.
4. Append-only-Audit-Journal fuer steuerrelevante Aktionen einfuehren: fuer
   die lokale Beta als verkettetes, fail-closed geprueftes Journal umgesetzt.
5. PDF-Ausgabe und strukturierte Rechnungsdaten aus derselben finalisierten
   Quelle erzeugen: Rechnungs-PDFs sind nur fuer finalisierte, vollstaendig
   validierte Datensaetze verfuegbar. Die Druckansicht bleibt fuer Entwuerfe
   als klar gekennzeichneter Pruefweg erhalten. Finalisierte Rechnungen koennen
   nun deterministisch als UBL-XML fuer EN 16931 beziehungsweise XRechnung
   3.0.2 erzeugt werden. Die gebuendelte KoSIT-Runtime prueft das konkrete
   Dokument; XML und beide Pruefberichte erhalten SHA-256-Nachweise und werden
   an Rechnungs-ID, Rechnungsnummer und Profil gebunden. Ein installierter
   Validator allein schaltet die Bereitschaft ausdruecklich nicht frei.
6. GoBD-/Pruefexport fuer Belege, Journal, Stammdaten und Strukturinformationen
   bereitstellen: fuer die lokale Beta als maschinenlesbarer Rechnungs-/Audit-
   Pruefexport umgesetzt. Der Export enthaelt Integritaetsstatus, Nummernkreis,
   Beleg-Snapshots, Stammdaten, Journal und Bankzuordnungen, ist aber keine
   steuerliche oder GoBD-Freigabe.
7. Bankumsatz-Import lokal starten: CSV und CAMT.053 sind fuer die Beta
   umgesetzt; MT940 bleibt ein spaeteres Importformat.
8. Matching-Regeln einfuehren: Exakte Rechnungsreferenz und Bruttobetrag sowie
   der eindeutige Fallback aus Kundennamen, Betrag und plausiblem Datum sind
   fuer CSV und CAMT.053 umgesetzt. Erweiterte Verwendungszweck-Regeln bleiben
   ein spaeterer Ausbau.
9. Manuellen Abgleich mit Bestaetigung, Undo-Protokoll und Audit-Eintrag bauen:
   lokale manuelle Zuordnung bei passendem Bruttobetrag ist umgesetzt; die
   Zahlungsbestaetigung und Stornierung erzeugen Audit-Eintraege. Die Quelle
   der Bankzuordnung wird als `auto` oder `manual` exportiert. Automatische
   und manuelle Zuordnungen sowie das Entfernen einer Zuordnung werden mit
   Umsatzfingerabdruck, Zuordnungsart und Regel im verketteten Audit-Journal
   protokolliert. Fehler beim Schreiben von Bank-Key oder Audit-Key lassen
   Zuordnung und Audit-Kette unveraendert.
10. Danach PSD2/FinTS/EBICS-Anbieter auswaehlen und automatischen Abruf als
    separaten Sicherheitsblock implementieren.

## Akzeptanzkriterien vor produktiver Freigabe

- Die App behauptet nirgends ungeprueft `GoBD-konform`.
- Rechnungsausgabe blockiert, wenn Pflichtangaben fehlen.
- Eine Rechnungs-PDF kann nicht aus einem Entwurf oder einem nach Restore
  unvollstaendigen finalisierten Datensatz erzeugt werden.
- Finalisierte Rechnungen sind unveraenderbar.
- Jede steuerrelevante Aenderung landet im Audit-Journal.
- Ein fehlgeschlagener Rechnungs-Speichervorgang darf keinen erfolgreichen
  Finalisierungs- oder Zahlungseintrag im Audit-Journal erzeugen.
- Ein fehlgeschlagener Audit-Schreibvorgang darf keine steuerrelevante
  Rechnungsstatus- oder Belegaenderung speichern.
- Ein strukturell ungueltiges oder hash-manipuliertes Audit-Journal blockiert
  weitere steuerrelevante Aktionen und darf bei Restore nicht still bereinigt
  oder durch ein leeres Journal ersetzt werden.
- Ein beschaedigter lokaler Bankumsatzspeicher darf nicht als leere Liste
  behandelt oder durch den naechsten Import beziehungsweise Restore still
  ueberschrieben werden.
- Exportierte Pruefdaten sind maschinell lesbar und dokumentiert.
- E-Rechnungs-Readiness wird aus einer zentralen Domain-Pruefung abgeleitet;
  UI und Exporte duerfen keine voneinander abweichende Freigabe anzeigen.
- Ein installierter E-Rechnungsvalidator darf nur bei exakter Uebereinstimmung
  mit der freigegebenen Engine-, Konfigurations-, Profil- und CEN-Regelversion
  als technische Freigabe gelten; unbekannte Stande muessen fail-closed
  blockieren.
- Ein akzeptierter E-Rechnungsstatus muss sich auf das konkrete XML-Dokument
  beziehen. XML-, XML-Bericht- und HTML-Bericht-Hash werden vom Electron-
  Hauptprozess erzeugt und im verketteten Rechnungsjournal protokolliert.
- Backup/Restore erhaelt Belege, Journal, Nummernkreise, Dokumentdateien und
  vollstaendige E-Rechnungs-Pruefsaetze. XML und beide KoSIT-Berichte werden
  beim Restore erneut gegen ihre tatsaechlichen und gespeicherten SHA-256-
  Werte geprueft; unvollstaendige Nachweise werden fail-closed deaktiviert.
- Bankzugangsdaten werden nicht direkt in der App gespeichert, solange kein
  gepruefter PSD2-/Banking-Anbieter integriert ist.
- Jeder automatische Bankabruf braucht explizite Nutzerzustimmung,
  nachvollziehbare Rechte und widerrufbare Verbindung.
