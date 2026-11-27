# Zugeordneter Produktumfang der Beta

Stand: 05.11.2026. Diese Datei ist der Einstieg zur Quellzuordnung und ihren
Aussagegrenzen. Sie ist keine Installations- oder Veroeffentlichungsfreigabe.
Fruehere Inventarzahlen und Detailfortschreibungen stehen darunter als Verlauf.
Einstieg: [Dokumentation](README.md).

## Geltender Umfang

| Frage | Massgebliche Quelle |
| --- | --- |
| Welche geaenderten Produktquellen gehoeren zusammen? | [Maschinenlesbare Produktzuordnung](../scripts/beta-product-scope.cjs) mit Quellen, Testbelegen und verbleibenden Grenzen je Bereich. |
| Welche Basis- und Backend-Dateien gehoeren zum Kandidaten? | [Changeset-Pruefung](../scripts/check-beta-changeset.cjs) und ihre exakte [dokumentierte Dateiliste](COMMIT_GROUPING_v0.0.1.md). |
| Welche Tests muss der Beta-Befehl wirklich ausfuehren? | [Testkonfiguration](../jest.config.cjs), [Inventarpruefung](../scripts/check-test-inventory.cjs) und [vollstaendiger Teststarter](../scripts/run-beta-tests.cjs). |
| Welcher Lauf wurde tatsaechlich ausgefuehrt? | [Letzter dokumentierter Gesamtlauf](BETA_TEST_GATE.md#letzter-dokumentierter-gesamtlauf) mit Nachweisen und Grenzen. Zahlen werden hier nicht nochmals als aktueller Stand kopiert. |
| Welche Abnahme folgt als Naechstes? | [Aktuelle Abnahmereihenfolge](MARKTREIFE_MASTERPLAN.md#naechste-abnahmeschritte). |

Die maschinenlesbaren Listen werden mit `npm run changeset:beta:imports`
gegen die erreichbaren geaenderten Dateien geprueft. Nur konkrete Dateien
und zugeordnete Pflichtsuiten werden akzeptiert; ein Listeneintrag entsperrt
keine Route und erteilt keine Firmen- oder Versandfreigabe. Gemeinsame Tests
werden nicht als unabhaengige neue Tests mehrfach gezaehlt.

## Aussagegrenzen

Die zentrale Auswahlfeld-Korrektur betrifft index.css und die vorhandenen
mobilen/Accessibility-Stildienste. Native Auswahlzeichen und Radix-Auswahl-
Buttons erhalten keine allgemeinen grossen Button-/Textfeldabstaende mehr;
ihre Beschriftungen bieten Platz zum Antippen. Die Darstellungsprobe nutzt
echte Komponenten und injizierte Laufzeitstile in schmalen/breiten Chromium-
Ansichten. Kein geaenderter Speichervorgang und keine neue Produktquelle.

Ein eigener erster Anwesenheitsbaustein ist jetzt in zentraler Rechnungs-
pruefung und Grunddatenfenster angebunden: echte Profilnamen und Ansehen/
Grunddatenbearbeitung mit gemeinsamer SQL-Sitzung, Ablauf und sichtbarer
Ungewissheit bei Verbindungsabbruch. Nur gepruefte Firmenanmeldung und
ADMIN/MANAGER. Die alte PresenceIndicator-/TeamPresence-Demo und das globale
showPresence bleiben deaktiviert. Fuenf Grunddatenbereiche zeigen bei fremdem
Eingabefokus einen Rahmen mit Profilname; nur feste Bereichskennungen und
eigener Ablauf, keine Werte. Der gemeinsame Anzeigenkern ist auch im zentralen
Angebotsentwurfs-Editor fuer Angebotsbezug, Eingabefelder gespeicherter
Positionen und Konditionen angebunden. Neue Positionen im lokalen Entwurf
verwenden den gemeinsamen Positionsbereich. Die Angebotsrechte gelten fuer
ADMIN/MANAGER/USER. In der zentralen
Aufgabenplanung gilt derselbe Anzeigenkern beim Umplanen einer vorhandenen
Aufgabe fuer ADMIN und MANAGER. Feste Kennungen beschreiben den Eingabebereich.
Vorhandene Versionspruefungen sichern das Speichern. Uebersichtsanwesenheit
und gleichzeitiges Schreiben sind weitere Stufen.
[Team-Vertrag und naechste Stufen](MARKTREIFE_MASTERPLAN.md#gemeinsames-arbeiten-anwesenheit-und-feldmarkierungen).

Ein eigener XML-Speichervorgang kann nun nach erneutem KoSIT-Erfolg eine
unveraenderbare versionierte Pruefkopie des Entwurfs mit XML und Berichten
anlegen und deren exakte Bytes herunterladen. Er speichert keine finale
Rechnungsfreigabe und aendert keine Finanzwerte. Firmen-/Rollen-/Quellgrenzen,
Idempotenz, Wiederfinden nach Antwortverlust und Hashpruefung gelten auch
fuer diese neue Aktion. Eine additive Datenbankmigration und der passende
Dienst-/Clientstand sind erforderlich; die installierte Beta und normale
Firmendatenbank werden dadurch nicht umgestellt.
[Speichervertrag](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#ergaenzung-gespeicherte-xml-pruefkopien-04112026).

Der zentrale XML-Entwurfsprueflauf unterstuetzt jetzt auch gespeicherte feste/
prozentuale Nachlaesse und Zuschlaege aus genau einer geprueften Format-1-
Auftragsbestaetigung mit einem Steuersatz. Der nur lesende Adapter prueft den
vollstaendigen eingefrorenen Konditionssatz und alle Positionsmetadaten; er
aendert weder Preise noch Belegsummen oder Rechensnapshot. Diese Erweiterung
betrifft nur Backend und Laborproben; der damalige Client blieb bytegleich.
Die nachfolgende Speicherung oben erweitert auch die Bedienoberflaeche.
Die installierte Beta ist nicht aktualisiert. Keine endgueltige XML-Ausgabe oder
Versandfreigabe. [Vertrag](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#ergaenzung-dokumentweiter-nachlass-und-zuschlag-im-xml-entwurf-04112026)
und aktueller gezielter Nachlauf stehen getrennt vom letzten Frontend-Gesamtlauf.

Die Entwicklungs-Startvorbereitung betrifft nur main.tsx und index.css;
Produktions-Renderer und Laufzeitcode bleiben bytegleich. Lokale kalte
Vergleichslaeufe sind keine Feld-Core-Web-Vitals oder Garantie. Die Labor-
Navigation speichert nun vor Zugangseingabe begrenzte Zeit-/Dateipfad-
Diagnosen und behaelt die urspruenglichen Fristen/Fehler bei. Eine gepruefte
Test-Uhrenrace ist von der weiterhin unbekannten Ursache des historischen
Navigationsabbruchs getrennt. Aktueller gezielter Nachlauf und letzter
vollstaendiger Frontendlauf stehen getrennt im Testprotokoll.

Eine TOKEN_REFRESHED-Meldung des Providers aktualisiert nun auch den
API-Zugangsschluessel des bereits angemeldeten Arbeitsplatzes. Benutzer,
Firma und vertrauenswuerdige Rolle muessen passen; Sitzungsrevision muss
unveraendert sein. Abmeldung, neue Anmeldung und bereits entfernte Listener
sperren alte Meldungen. Der Callback arbeitet synchron ohne weiteren SDK-
Aufruf; Formular und Query-Arbeitsplatz bleiben bei passender Erneuerung
erhalten. Abweichende Konten werden dadurch nicht angemeldet. Dies ersetzt
keinen serverweiten Widerrufs- oder Rechteabgleich; laufende Anfragen mit
vorigem Token bleiben nach dem bisherigen Identitaetsvertrag verworfen,
ohne automatische Wiederholung fachlicher Schreibvorgaenge.

Die automatische Sitzungspruefung beim Start wird nach ihrem bestehenden
2,5-Sekunden-Budget verworfen. Ein Hinweis bittet um erneute Anmeldung;
spaete Anbieter-/API-Ergebnisse koennen diese alte Pruefung nicht mehr als
Firmenkonto veroeffentlichen. Ihr Abschluss beendet auch keine inzwischen
gestartete ausdrueckliche Anmeldung. Die Provider-Erneuerung selbst wird
dadurch nicht global abgebrochen; keine neue dauerhafte Abmeldesperre und
keine Loeschung von Entwuerfen. Die lokale Ablaufprobe aendert ausschliesslich
den Ablaufzeitpunkt ihrer eigenen gespeicherten echten Sitzung und haelt
echte Erneuerungsantworten zurueck. Sie ersetzt keine breite Providerabnahme.

Der Anbietertransport fuer Auth-Anfragen hat nun eine Grenze von zehn Sekunden
bis zur vollstaendig lesbaren Antwort. Eine geklonte Antwort wird voll gelesen,
bevor das Sitzungs-SDK die unveraenderte Originalantwort erhaelt. Spaete oder
unvollstaendige Antworten werden ihm nicht uebergeben. Caller-Abbruch bleibt
wirksam; andere Urspruenge und Nicht-Auth-Pfade bleiben unveraendert. Dies ist
keine gemeinsame Zeitgarantie fuer SDK-Locks, Initialisierung und alle Retries.
Ein erfolgloser Versuch erhaelt nun das noch abgemeldete Anmeldeformular;
erst bestaetigte Anmeldung erzeugt die neue Sitzungsgeneration. Das sofortige
Trennen bereits angemeldeter Arbeitsbereiche bei Abmeldung bleibt erhalten.
Neue Verhaltensfaelle nutzen die bestehende Sitzungsgrenz-Suite; keine neue
Produktquelle, Testdatei oder Berechtigung. Echtantworten werden in der lokalen
Probe nur unterbrochen/zurueckgehalten, nicht durch erfundene Auth-Daten ersetzt.

Die Entwicklungsvorbereitung durchsucht durch den expliziten index.html-Einstieg
keine archivierten HTML-Dateien mehr. Eine kontrollierte fehlerhafte Archivdatei
reproduzierte zuvor einen abgebrochenen Abhaengigkeitsscan und die 20-Sekunden-
Navigationsgrenze. Die lokale Gegenprobe prueft den tatsaechlichen Scan und
leeren Cache, nicht nur den Konfigurationstext. Das beweist den Stoerpfad,
nicht die Ursache jedes historischen Startabbruchs. Keine neue Laufzeitfunktion
oder Aenderung installierter Firmenversionen; letzte vollstaendige Frontend-
Pruefung und aktueller gezielter Nachlauf sind im Testprotokoll getrennt.

Der Web-Starteinstieg in index.html zeigt bei fehlgeschlagener Programmdatei
eine Fehlermeldung mit bewusstem Neuladen; bei verzoegertem Start bleiben
Weiterwarten und Neuladen moeglich. Er ersetzt keine laufenden Formulare und
loescht keinen Speicher. Desktop-Wiederherstellung bleibt beim nativen Ablauf.
Die bestehende Smoke-Suite prueft den Lebenszyklus; lokale Browserproben
unterscheiden leeren Entwicklungscache und gebauten Renderer. Damit ist die
Ursache der zwei alten Entwicklungs-Startabbrueche noch nicht belegt. Kein
neuer Produktquellpfad, Testdateipfad oder dauerhafter Sicherungsvertrag.

Die lesende Kontaktansicht erweitert nur den bestehenden Stammdatendialog
und seine Suite. Ansichtswechsel erhaelt laufende Formulareingaben und
Signaturzustand, mit aktuellen geladenen Daten statt einem eingefrorenen
Ersatzkontakt. Verwerfende Wechsel brauchen eine Bestaetigung; Ansehen und
Zurueck speichern nichts. Die Maske ist frei skalierbar; im gemeinsamen
Dialogbaustein uebersteuern Normalmasse nicht mehr Maximieren/Minimieren.
Wiederherstellen behaelt die Normalmasse. Kein neuer Backup-/
Syncvertrag, keine Bearbeitungsberechtigung fuer fremde Rollen, Verknuepfung
oder Servermutation. Native Dialogknoepfe bleiben physisch separat abzunehmen.
Keine neue Produktquelle, Pflichtsuite, MD-Datei oder Migration.

Kontakthinweise vor neuen Kunden-/Lieferanten erweitern den bestehenden
Signaturparser und den Stammdatendialog samt ihren Suiten. Geladene eigene
Eintraege mit gleicher E-Mail oder gleichem Namen werden mit Rolle/Status
vorgelegt; bewusste Neuanlage erst nach Pruefung, erneut erforderlich nach
Formular-/Trefferaenderung. Keine automatische Verknuepfung, E-Mail-Unique-
Constraint oder serverweite Konkurrenzgarantie. Bestehende Quelle/Suiten
und Inventarzahlen bleiben erhalten; keine neue MD-Datei oder Migration.

Die Textsignatur-Vorschau ergaenzt eine eigene begrenzte Parserquelle und eine
direkte Pflichtsuite; beide sind exakt zugeordnet. Die bestehende Stammdaten-
Dialogsuite prueft bewusste Auswahl, Formularerhalt, Landbestaetigung und
normale Anlage. Nur lokale Vorschlaege mit Fundstellen, keine Identitaets-
oder Registerverifikation. Keine automatische Stammdatenanlage, Postfach-/
Internet-/Visitenkartenanalyse, Bank-/Steuerdatenuebernahme oder Ueberschreibung.
Quelltext und Pruefflag werden nicht in den Kunden-/Lieferantendatensatz
geschrieben. Aktuelle Inventar- und Laufzahlen stehen im Testprotokoll.

Die freiwillige Starthilfe und E-Mail-Kontakthinweise erweitern die bestehenden
FirstLoginSetup- und ServerMasterDataDialog-Quellen und deren Pflichtsuiten.
Die Starthilfe wechselt erst nach bestaetigter zentraler Firmenspeicherung in
den ausgewaehlten Bereich. Kontaktvorschlaege stammen ausschliesslich aus
dem bereits geladenen eigenen Kunden-/Lieferantenbestand, inklusive Partner-
Ansprechpartner. Keine externe Firmenanreicherung, Signatur-/Postfachsuche,
automatische Verbindung oder neue Stammdatenanlage. Vorhandene Eingaben
bleiben erhalten. Keine neue Produktdatei, Pflichtsuite oder Migration;
Einordnung und weiterer Ausbau im bestehenden Kalkulationsplan.

Der Katalog-/Lohnsatz-Nachlauf erweitert vorhandene Kalkulations-, Recovery-
und Kataloghelfer sowie ihre bestehenden Suiten. Auswahl ergaenzt Belegtext
und Verkaufspreis; interne Kosten werden nicht kopiert. Ein manueller
Lohnkostensatz je Position bleibt im kontogetrennten Sitzungsentwurf, nicht
im gespeicherten Kundenbeleg. Keine neue Produktdatei, Pflichtsuite oder
Migration. Volle Lohngruppenverwaltung, Preisgueltigkeit, zentrale Rezepte,
PDF/X83-Verknuepfung und Diktat stehen im bestehenden
[Kalkulationsplan](KALKULATION_ASSISTENT_PLAN.md). Aktuelle ausgefuehrte
Nachweise und Zahlen stehen ausschliesslich im verlinkten Testprotokoll.

Der Grunddaten-Nachlauf ergaenzt die vorhandene Beleggruppe um den Editor,
seinen strengen API-Vertrag und den gemeinsamen Parser sowie zwei Pflichtsuiten.
Der anschliessende Kontakt-Nachlauf erweitert dieselben Quellen und Suiten
um ausdrueckliche elektronische E-Mail-Adressen und die eigene Kontaktstelle
im Datenformat 2; Datenformat 1 bleibt erhalten. Keine weitere parallele Liste.
Der PDF-Nachlauf verwendet dieselben Quellen/Suiten und eine ausdrueckliche
Druckversion fuer neue Ausgaben; bisherige Versand-Snapshots behalten ihren
Aufbau. Die eigenstaendige synthetische PDF-Probe ist exakt im Backend-
Kandidaten zugeordnet. [Nachweis](BETA_TEST_GATE.md#echte-lokale-pdf-grunddatenabnahme).
Der XML-Entwurfsnachlauf ergaenzt einen API-Vertrag und eine sichtbare
Pruefkomponente samt zwei direkten Pflichtsuiten. Generator, Validatoradapter,
Route und eigenstaendige echte KoSIT-Probe sind exakt dem Backend-Kandidaten
zugeordnet. Der bewusste Prueflauf ist temporaer: keine gespeicherte Freigabe,
kein XML-Download und kein Versand. Er unterstuetzt nur den ausdruecklichen
engen Datenvertrag; Aenderungen waehrend des Laufs verwerfen das Ergebnis.
Der §-13b-Nachlauf erweitert bestehende Backend-Quellen und die vorhandene
Suite um ausdruecklich bestaetigte Reverse-Charge-Belege. Keine neue
Inventardatei oder Migration. Nachweis/Bestaetiger/Zeitpunkt sind an den
Fingerprint gebunden; gewoehnliche Nullsteuer wird nicht automatisch zugeordnet.
Der folgende AB-Nachlauf ergaenzt einen eigenen nur lesenden Backend-Adapter.
Er prueft die gespeicherte Format-1-AB, jede gebundene Rechnungsposition und
die Originalbetraege, bevor XML erzeugt wird. Eigene AB-Steuer-Rundung bleibt
erhalten; kein Wechsel zur generischen V1-Policy oder Backfill. Die bestehende
Backend-Suite und explizite neue Laborvarianten decken diesen Weg ab.
[Pruefvertrag](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#externer-xml-prueflauf-fuer-entwuerfe)
und [Abnahme](BETA_TEST_GATE.md#echte-lokale-xml-entwurfspruefung) begrenzen die Aussage.
Der zentrale Service und die additive Migration sind im Backend-Kandidaten
exakt zugeordnet. [Feldvertrag](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md#e-rechnungs-grunddaten-29102026)
und [ausgefuehrter Nachweis](BETA_TEST_GATE.md#echte-lokale-e-rechnungs-grunddatenabnahme)
begrenzen die Aussage; aktuelle Inventarzahlen werden hier nicht dupliziert.

- Quellcode, ausgefuehrter Test, fachliche Abnahme und ausgeliefertes Paket
  sind getrennte Staende. Das vorhandene Installer-Artefakt beschreibt seinen
  eigenen Stand, siehe [Release-Ablauf](DESKTOP_RELEASE_PIPELINE.md).
- Lokale Beta und zentrale Firmenablaeufe haben unterschiedliche Datenquellen.
  Ein bestaetigter lokaler Weg belegt weder eine Serververbindung noch eine
  erfolgreiche Uebernahme vorhandener Firmendaten.
- Rollen-/Firmen-/Kontotrennung, Offline-Ablagen, parallele Fenster und
  Wiederholungen brauchen die in den jeweiligen Fachvertraegen genannten
  Nachweise. Eine Importpruefung ist kein Nachweis dieser Laufzeiteigenschaften.
- Gemockte HTTP-, Datenbank-, Mail-, PDF- oder OCR-Pruefungen werden nicht zu
  echten Provider-, Geraete-, Zustellungs- oder Belegabnahmen umgedeutet.
- Belegsaldo, Kalkulationsvorschlag und formal gueltiger Export haben jeweils
  eigene fachliche Grenzen. Eine steuerlich abgenommene BWA oder ein
  wirtschaftlich richtiges Angebot folgt nicht allein aus gruenen Softwaretests.

## Datierte Zuordnungen und fruehere Inventare

Die folgenden Berichte und Tabellen bleiben fuer ihre damaligen Revisionen
nachvollziehbar. Aussagen wie "aktuell", alte Suitenmengen und spaeter
korrigierte Luecken sind innerhalb dieses Verlaufs historisch.

<details>
<summary>Fruehere Inventare und Zuordnungsnachweise anzeigen</summary>

## Was zugeordnet wurde

Abmelde-Nachlauf 28.10.2026: eine neue Quelle und Pflichtsuite fuer die
gespeicherte Auth-Sitzungsgrenze. Die bestehende AuthProvider-Suite und
zentrale Browserprobe wurden erweitert; Login-Information und Fehleranzeige
sind gezielt verbunden. Aktuell 143 Quellen, 107 unterschiedliche
Testbelege, 190 Pflicht- und 80 separate Legacy-Suiten, Importclosure 405.
59 gezielte Faelle und acht Browserfaelle gruen. Lokale Sperre und begrenzte
eigene API-Aufrufe sind keine serverweite Sitzungswiderrufs- oder allgemeine
Provider-SDK-Abbruchgarantie. Keine Backend- oder Datenbankaenderung.
[Nachweise und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#abmeldung-bei-verbindungsproblemen-vom-28102026).

Finaler Gesamtlauf: 190 Suiten / 2.845 Tests gruen (406,940 s, zwei Worker),
nichts ausgelassen und keine Zeitlimits geaendert. Browser 6 + 2 bestanden;
Typecheck, Lint, Scope und Importclosure 405 gruen.
Finaler isolierter API-Web-Build bestanden (15,43 s), passender Worker
enthalten; vier vorhandene Release-/Dist-Artefakte hashgleich.

Vorheriger Ansichten-/Fenster-Nachlauf 28.10.2026: eigener Workspace mit Query-Client
und Fenstermanager pro Anmeldung, Firma, Mitarbeiter und bekannter
Berechtigung. Eine neue Quelle und eine neue Pflichtsuite sind zugeordnet;
die bestehende Auth-Suite wurde erweitert. Die Startdatei und eigene
Browserprobe sind exakt im Kandidaten erfasst. Aktuell 142 Quellen,
106 verschiedene Testbelege, 189 Pflicht- und 80 separate Legacy-Suiten,
Importclosure 404. 55 gezielte Faelle und drei Chromium-Faelle bestanden.
Keine Backend- oder Datenbankaenderung, keine Installerfreigabe.
[Nachweise und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#ansichten-und-fenster-je-anmeldung-vom-28102026).

Finaler Gesamtlauf nach der Routerkorrektur: 189 Suiten / 2.819 Tests
vollstaendig gruen, keine ausgelassenen Faelle, unveraenderte Zeitlimits
(276,988 s, zwei Worker).
Inventar, regulaeres/gezieltes Lint, Typecheck, Scope und Importclosure gruen.
Zusaetzlich zwei echte App-Startfaelle bestanden (9,8 s). Die Navigation
bleibt ausserhalb des neu aufgebauten Workspace. Der finale isolierte
API-Web-Build besteht (14,21 s); bestehende Release-/Dist-Artefakte hashgleich.

Vorheriger Cache-/Sitzungs-Nachlauf 28.10.2026: Die gemeinsame Anmeldelogik und zwei
neue Sitzungs-Pflichtsuiten sind exakt zugeordnet. Der Worker-Nachweis umfasst
nun alle API-Pfade und Kontokennungen; sechs neue echte Chromium-Faelle
verwenden den produktiven Worker an einem eigenen synthetischen HTTP-Server.
Aktueller Umfang: 141 Quellen, 105 unterschiedliche Testdateien als
Gruppennachweis, 188 Pflicht- und 80 separate Legacy-Suiten; Importclosure
403. Keine neue Backendquelle oder Migration. Kontoabhaengige Antworten
werden verworfen, API-Daten nicht gemeinsam offline vorgehalten. Eine
kontobezogene Uebernahme alter Offline-Auftraege und echte Provider-/
Desktopabnahme sind weiterhin offen. Worker-Aktivierung gehoert zum Update.
[Nachweise und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#servercache-und-sitzungsgrenzen-vom-28102026).

Finaler Gesamtlauf: 188 Suiten / 2.803 Tests vollstaendig gruen, unveraenderte
Zeitlimits, zwei Worker (559,734 s). Sechs echte Worker-Browserfaelle gruen;
Typecheck, regulaeres/gezieltes Lint, Scope und Importclosure bestanden.
Isolierter API-Web-Build bestanden (24,95 s), Worker source-/buildgleich;
vorhandener Installer und weitere Release-/Dist-Artefakte hashgleich.

Vorheriger Stammdaten-Nachlauf 28.10.2026: Zwei neue Quellen fuer den Firmenprofil-Dialog
und die kontrollierten Formular-/Logowerte, drei neue Pflichtsuiten inklusive
des gezielten Worker-Cacheausschlusses. Aktuell 140 gruppierte Quellen,
103 unterschiedliche Testdateien als Gruppennachweis, 186 Pflicht- und 80
Legacy-Suiten. Die beiden Backendmodule sind separat erfasst; der vorhandene
Invoice-Router und die eigene Datenbankprobe wurden erweitert.
[Nachweise und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#firmenstammdaten-und-logo-nach-der-einrichtung-vom-28102026).

Finaler Gesamtlauf mit zwei Workern: 186 Suiten / 2.768 Tests vollstaendig
gruen, unveraenderte Zeitlimits. Typecheck, gezieltes ESLint, Desktop-Scope,
Importclosure 403, Common-/Invoice-Build und isolierter Web-Build erfolgreich.
Keine Aktualisierung des vorhandenen Installers.

Vorheriger CI-Nachlauf 28.10.2026: sichere Firmenfarben-Karte mit zentralem Profilabruf,
einem ausschliesslichen Drei-Farben-PATCH, bestaetigter Darstellungsuebernahme
und bewusstem Neuladen bei unbekanntem Ergebnis. Die neue Karten-Suite und
Browserprobe sind exakt erfasst. Aktueller Umfang: 138 gruppierte Quellen,
100 unterschiedliche Testdateien als Gruppennachweis, 183 Pflicht- und 80
separate Legacy-Suiten. [Nachweise und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#firmenauftritt-nach-der-einrichtung-vom-28102026).

Abschliessend 183 Pflichtsuiten / 2.743 Tests vollstaendig gruen, dazu
12 gemeinsame Browserfaelle. Typecheck, Lint, Desktop-Scope, Importclosure
401 und der isolierte Produktionsbuild erfolgreich. Keine Installerfreigabe.

Vorheriger Nachlauf 28.10.2026: gemeinsame Firmenbriefpapier-Uebernahme mit einem PUT,
Versionspruefung und einer Datenbanktransaktion. Texte/Kundenprofile bleiben
erhalten; unbestaetigte Schreibvorgaenge verlangen bewusstes Neuladen.
138 gruppierte Quellen, 99 unterschiedliche Testdateien als Beleg,
182 Pflicht- und 80 separate Legacy-Suiten. Die neue API-Suite und die
Browserprobe sind exakt erfasst, die Backendpfade separat zugeordnet.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#atomare-firmenbriefpapier-uebernahme-vom-28102026).

Finale Pruefung: 182 Pflichtsuiten / 2.725 Tests vollstaendig gruen;
sechs neue Browser-Fixtures gruen. Typecheck, Lint, Desktop-Scope,
Importclosure 401 und isolierter Produktionsbuild erfolgreich. Keine
Aktualisierung des vorhandenen Installers oder einer Firmeninstallation.

Vorherige Briefpapierintegration 27.10.2026: Eigene PDF-/PNG-/JPG-Vorlagen,
Papierwahl und Firmen-/Belegwechsel sind direkt geprueft. Alte Import-
und Speicherantworten koennen nach A-B-A oder Schliessen keine andere
Vorlage mehr veraendern. Speichern wartet in der Vorlagenverwaltung auf
den Import; ungespeicherte Belegtexte bleiben beim Verteilen von
Briefpapier und Abstaenden erhalten. Drei Quellen und drei Testsuiten
wurden exakt zugeordnet: 138 gruppierte Quellen, 98 Testbelege,
181 Pflicht- und 80 separate Legacy-Suiten. Importclosure 401 gruen;
die bisherigen drei Briefpapier-Zuordnungsluecken sind geschlossen.
Normaler Gesamtlauf 181 / 2.702 gruen (333,942 s), abschliessend alle
71 gezielten Faelle (3,825 s), 15 Backendfaelle und 256 gemeinsame
Chromium-Faelle (301,412 s) gruen. Isolierter Produktionsbuild samt
realem PDF-Worker-Import geprueft, zwoelf finale neue Bilder kontrolliert.
Die kleine abschliessende Textschutz-Korrektur ist gezielt, nicht durch
einen weiteren kompletten Jest-Lauf abgesichert. Echte zentrale Firmen-/
JWT-/Mehrgeraete-/Druckabnahme und Installerfreigabe bleiben offen.
[Umfang und Pruefgrenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#briefpapierintegration-und-sichere-dateiuebernahme-vom-27102026).

Vorheriger Firmen-Onboarding-Nachlauf 27.10.2026: eigene Firmendaten, Logo/CI und
Belegvorgaben in vier Schritten mit Abschlusspruefung. Der ausgewaehlte
kostenfreie Weg oeffnet das offizielle Registerportal; die Angaben werden
bewusst selbst eingetragen. Kein automatischer Registerabruf.
Kontobezogener Abschluss und geschuetzte Profiluebernahme, einschliesslich
A-B-A und Spaetantworten. Ein Fehler in der serverseitigen Logo-Laengengrenze
ist behoben. Neue automatisch gebildete Briefkoepfe verwenden die eigene
Firma und Anschrift; ihre Fortschreibung wurde nach dem Gesamtlauf nochmals
gezielt abgesichert. Manuell abweichende Koepfe bleiben erhalten.
30 direkte Profil-/Onboardingfaelle und vier Parserfaelle bestanden.
Normaler Gesamtlauf: 178 Pflichtsuiten / 2.662 Tests gruen (390,056 s);
nach dem kleinen Briefkopf-Folgenachlauf erneut alle 30 gezielten Faelle
gruen. Final alle 248 gemeinsamen Chromium-Faelle gruen (311,815 s),
14 finale Einstiegsbilder kontrolliert.
Normales und gezieltes Lint, Typecheck und 41 Guard-Regressionen gruen.
Die Importzuordnung bleibt wegen drei separat entstandener Briefpapierdateien
offen. Echte zentrale Firmen-/JWT-/Mehrgeraete-/Belegabnahme weiterhin offen;
kein neuer Installer und keine Veroeffentlichung.
[Umfang, Verlauf und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#firmen-onboarding-und-eigenes-logo-vom-27102026).

Vorheriger UI-Nachlauf Bestellablehnung und Storno 27.10.2026: beide
bestehenden Formulare nutzen den gemeinsamen Fensterrahmen, feste
destruktive Aktionen, mehrzeilige Begruendung und klare Folgenhinweise.
Kompakte Startbreite ueber eine optionale DocumentDialog-Breite; bisherige
Standardbreiten bleiben erhalten. Schliessschutz, Fehlerfokus,
Erfolgsrueckmeldung und synchrone Feld-/Abgabe-/Schliesssperren. 24 neue
direkte Faelle, alle 88 gezielten und final alle 240 gemeinsamen Chromium-
Faelle gruen. Ein im ersten Browserlauf erkannter Platzmangel bei grosser
Schrift durch kurze Kopfhinweise behoben; keine Pruefung abgeschwaecht.
Alle 24 finalen neuen Aufnahmen kontrolliert. Letzter zugeordneter Stand
vor parallelen Briefpapierarbeiten: 135 gruppierte Quellen / 93
Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-Suiten.
Dieser Fensternachlauf fuegt keine Datei, Route, Abhaengigkeit oder
Kandidatenausnahme hinzu. Die abschliessende Importpruefung des inzwischen
erweiterten Gesamtbestands ist wegen LetterheadPicker.tsx und
letterheadImport.ts blockiert; ihre Zuordnung ist noch offen.
Quellrevision, Begruendungsgrenze/-normalisierung, Bestaetigungen und
Schreibvertraege unveraendert; keine neue Ablage, API-Schreibart oder
Preis-/Mengen-/Steuerregel. Final alle 176 Pflichtsuiten / 2.630 Tests im
normalen Gesamtlauf bestanden, keine ausgelassen; darin alle 134
Arbeitsbereich-UI-Faelle. Echte zentrale API-/Mandanten-/Beleg-/Geraete-/
Screenreaderabnahme offen; kein Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellungen-ablehnen-und-stornieren-nachlauf-vom-27102026).

Die Briefpapierarbeiten laufen im separaten aktiven Chat
„Briefpapier-Layout ansehen“ im gleichen Arbeitsordner. Die genannten
Testzahlen geben die ausgefuehrten Pruefungen wieder; eine Freigabe des
parallel weiter veraenderten Gesamtbestands folgt daraus nicht.

Vorheriger UI-Nachlauf verknuepfte Nachbestellung 27.10.2026: bestehendes
Formular mit gemeinsamem Fensterrahmen und festen Aktionen. Vollstaendige
Artikelangaben neben der nativen Auswahl, mehrzeilige Begruendung/Notiz,
klarer Wunschliefertermin und Nettovorschau mit zwei Stellen. Schliessschutz,
Fehlerfokus und synchrone Feld-/Struktur-/Abgabe-/Schliesssperren. Hinweise
auf erhaltene Mengen/Preise und aktualisierte Quellrevision praezisiert.
Vierzehn neue direkte Faelle; alle 63 gezielten sowie final alle 224
gemeinsamen Chromium-Faelle gruen, zwoelf finale neue Aufnahmen kontrolliert.
Vorzeitige Lesevergleiche beider bestehenden Historienproben warten jetzt
auf dieselben exakten Aufrufe; beide vorherigen Fehlerlaeufe dokumentiert.
Keine Produkt-/API-Aenderung durch diese Browserkorrekturen. Weiter 135
gruppierte Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80
separate Legacy-Suiten. Keine neue Datei, Route, Abhaengigkeit oder
Kandidatenausnahme. Artikel-/Dezimal-/Datums-/Summengrenzen, Normalisierung
und Schreibnutzlast unveraendert; keine neue Ablage oder fachliche
Preis-/Mengen-/Steuerregel. Final alle 176 Pflichtsuiten / 2.606 Tests im
normalen Gesamtlauf bestanden, keine ausgelassen; darin alle 134
Arbeitsbereich-UI-Faelle. Echte zentrale API-/Mandanten-/Beleg-/Geraete-/
Screenreaderabnahme offen; kein Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#verknuepfte-nachbestellung-nachlauf-vom-27102026).

Vorheriger UI-Nachlauf Bestellnachtrag 27.10.2026: bestehendes Formular auf
gemeinsamen Fensterrahmen mit festen Aktionen umgestellt. Positionsgruppen
zeigen die alten Angaben und exakt bearbeitbare Mengen/Nettopreise;
Begruendung mehrzeilig, neue Nettosumme als Vorschau mit zwei Stellen.
Fehlende/ungueltige Waehrung ohne Absturz, ungueltiger Wert und leere
Bestellung ohne falsche Geldvorschau. Schliessschutz, Fehlerfokus und
synchrone Feld-/Abgabe-/Schliesssperren; keine Wiederholung nach unklarem
Ergebnis. Vierzehn neue direkte Faelle, alle 63 gezielten und final alle
216 gemeinsamen Chromium-Faelle gruen; zwoelf finale Bildanhaenge
identisch zu den kontrollierten gezielten Aufnahmen. Weiter 135 gruppierte
Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-
Suiten. Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme.
Dezimalgrenzen, Summenrechnung, Revision und vollstaendige Positionsnutzlast
unveraendert; keine neue Preis-/Mengen-/Steuerregel, API-Schreibart oder
Entwurfsablage. Final alle 176 Pflichtsuiten / 2.592 Tests im normalen
Gesamtlauf bestanden, keine ausgelassen; darin alle 134 Arbeitsbereich-
UI-Faelle. Vollstaendiger Abschlussnachweis vom 27.10.; unterbrochener Lauf
vom Vortag ohne Abschlussergebnis. Echte zentrale API-/Mandanten-/Beleg-/
Geraete-/Screenreaderabnahme offen; kein Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellnachtrag-erfassen-nachlauf-vom-27102026).

Vorheriger UI-Nachlauf Bestell-E-Mail 26.10.2026: vorhandenes Formular auf
gemeinsamen Fensterrahmen mit festen Aktionen umgestellt. Begleitnotiz
mehrzeilig, Empfaenger/Betreff vollstaendig pruefbar und Auftragsannahme
von Zustellung unterschieden. Fehlerfokus, bestehender Schliessschutz,
synchrone Feld-/Abgabe-/Schliesssperren und einmalige Schluesselerzeugung.
Zwoelf neue direkte Faelle, alle 74 gezielten und final alle 208 gemeinsamen
Chromium-Faelle gruen, zwoelf finale Bildanhaenge kontrolliert. Erster
Browserlauf mit einem Ladefehler, isolierter Export und kompletter
Wiederholungslauf ohne Quellaenderung gruen. Weiter 135 gruppierte Quellen /
93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-Suiten.
Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme. Bestehende
Eingabe-/Normalisierungsregeln, Druckvoreinstellung, Auftragsschluesselformat,
Bestellrevision und API-Nutzlast unveraendert. Keine neue API-Schreibart,
Entwurfsablage, Preis-/Mengen-/Steuerregel oder SMTP-Zustellgarantie.
Final alle 176 Pflichtsuiten / 2.578 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Echte zentrale
API-/Mandanten-/Beleg-/Mail-/Geraete-/Screenreaderabnahme offen; kein Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellung-per-e-mail-beauftragen-nachlauf-vom-26102026).

Vorheriger UI-Nachlauf manuelles Versandprotokoll 26.10.2026: vorhandenes
Formular auf gemeinsamen Fensterrahmen mit festen Aktionen umgestellt.
Notizen mehrzeilig, voller Empfaenger umbrechend und manueller Vorgang
ausdruecklich benannt. Schliessschutz, Fehlerfokus, Erfolgshinweis und
synchrone Feld-/Abgabe-/Schliesssperren. Zwoelf neue direkte Faelle, alle
74 gezielten und 200 gemeinsamen Chromium-Faelle gruen, zwoelf finale
neue Bildanhaenge kontrolliert. Weiter 135 gruppierte Quellen / 93
Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-Suiten.
Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme. Vorhandene
vier Versandwege, freie Empfaengerangabe, Druckvoreinstellung, zwei PDF-
Ausrichtungen und API-Nutzlast mit Bestellrevision unveraendert. Keine
neue API-Schreibart, Entwurfsablage, Preis-/Mengen-/Steuerregel oder
Mailzustellung. Final alle 176 Pflichtsuiten / 2.566 Tests im normalen
Gesamtlauf bestanden, keine ausgelassen; darin alle 134 Arbeitsbereich-
UI-Faelle. Echte zentrale API-/Mandanten-/Beleg-/Geraete-/Screenreader-
abnahme offen; kein Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellversand-protokollieren-nachlauf-vom-26102026).

Vorheriger UI-Nachlauf Lieferterminaenderung 26.10.2026: vorhandenes
Formular auf gemeinsamen Fensterrahmen mit festen Aktionen umgestellt.
Bisheriges/geplantes Datum, fehlender Termin und bewusste Entfernung
lesbar unterschieden; Begruendung mehrzeilig. Schliessschutz, Fehlerfokus,
Erfolgshinweis und synchrone Feld-/Schreib-/Schliesssperren. Zwoelf neue
direkte Faelle, alle 61 gezielten und 192 gemeinsamen Chromium-Faelle
gruen, zwoelf finale neue Bildanhaenge kontrolliert. Weiter 135 gruppierte
Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-
Suiten. Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme.
Datums-/Begruendungsregeln, Bestellrevision, Rollen und API-Nutzlast
unveraendert. Keine neue API-Schreibart, Entwurfsablage, Preis-/Mengen-/
Steuerregel oder Terminberechnung; keine Lieferantennachricht versendet.
Final alle 176 Pflichtsuiten / 2.554 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Echte zentrale
API-/Mandanten-/Beleg-/Geraete-/Screenreaderabnahme offen; kein Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#liefertermin-aendern-nachlauf-vom-26102026).

Vorheriger UI-Nachlauf Lieferantenbestaetigung 26.10.2026: vorhandenes
manuelles Kopfformular auf den gemeinsamen Fensterrahmen mit festem Footer
umgestellt. Lesbarer Versandbezug, mehrzeilige Hinweise, Schliessschutz,
Fehlerfokus und bestaetigter Erfolg. Synchrone Feld-/Abgabe-/Schliesssperren
ergaenzen die vorhandene Einmalerfassung; der Schreibvertrag bleibt gleich.
13 neue direkte Faelle, alle 15 Bestaetigungsfaelle und 184 gemeinsamen
Chromium-Faelle gruen, zwoelf finale neue Bildanhaenge kontrolliert.
Weiter 135 gruppierte Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht-
/ 80 separate Legacy-Suiten. Keine neue Datei, Route, Abhaengigkeit oder
Kandidatenausnahme. Keine neue Mengen-/Preis-/Steuerregel, Rollenbedingung,
API-Schreibart oder Ablage. Bestaetigte Positionsmengen werden in diesem
Formular weiterhin nicht erfasst; kein Warenempfang gebucht. Final alle
176 Pflichtsuiten / 2.542 Tests im normalen Gesamtlauf bestanden, keine
ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Echte zentrale
API-/Mandanten-/Beleg-/Geraete-/Screenreaderabnahme offen; kein Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#lieferantenbestaetigung-erfassen-nachlauf-vom-26102026).

Vorheriger UI-Nachlauf responsive Lieferuebersicht 26.10.2026: vorhandene
Komponente mit Karten nach verfuegbarer Inhaltsbreite und benanntem
Tastatur-Scrollbereich fuer die breite Tabelle. Mengen klar beschriftet,
lange Texte umbrechend, Wunsch- und bestaetigte Termine unterschieden.
Such-/Statusfilter mit Reset und getrennten Leerzustaenden; neue Lesedaten
erhalten die Filter. Neun neue direkte Faelle; alle 126 gezielten und 176
gemeinsamen Chromium-Faelle gruen, 14 neue finale Bildanhaenge kontrolliert.
Weiter 135 gruppierte Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht-
/ 80 separate Legacy-Suiten. Keine neue Datei, Route, Abhaengigkeit oder
Kandidatenausnahme. Keine neue Mengen-/Datums-/AB-Zuordnung, API-Abfrage,
Schreibregel oder Ablage. Final alle 176 Pflichtsuiten / 2.529 Tests im
normalen Gesamtlauf bestanden, keine ausgelassen; darin alle 134
Arbeitsbereich-UI-Faelle. Echte zentrale API-/Mandanten-/Beleg-/Geraete-
/Screenreaderabnahme offen; kein Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#responsive-lieferuebersicht-nachlauf-vom-26102026).

Vorheriger UI-Nachlauf zentrale Einkaufsanzeige 25.10.2026: vorhandene
ServerProcurementView mit deutschen Statusnamen, explizit gespeichertem
Abgleich und Nettoanzeige in der jeweiligen API-Belegwaehrung. Gemeinsamer
Betrag nur bei vollstaendigen Angaben derselben Waehrung; keine Scheinsumme,
pauschale EUR-Annahme oder neue Umrechnung. Benannte Belegartikel, lange
Aktionen mit Umbruch und lesbare Dunkelmodusfarben; Rollen/Schreibdaten
unveraendert. 15 neue direkte Faelle; alle 107 gezielten und 168 gemeinsamen
Chromium-Faelle gruen, 14 neue finale Bildanhaenge kontrolliert. Weiter 135
gruppierte Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate
Legacy-Suiten. Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme;
keine geaenderte serverseitige Preis-/Mengen-/Steuerregel oder Ablage.
Final alle 176 Pflichtsuiten / 2.520 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Echte zentrale
API-/Mandanten-/Beleg-/Geraete-/Screenreaderabnahme offen; kein Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#zentrale-einkaufsanzeige-nachlauf-vom-25102026).

Vorheriger UI-Nachlauf Bestellhistorie 25.10.2026: vorhandenen lesenden Dialog
auf den gemeinsamen Fensterrahmen mit festen Aktionen und kompaktem Kopf
umgestellt. Bestell-ID bestimmt den Inhaltsbesitzer; spaete Antworten und
doppelte Seitenanforderungen abgesichert. Fehlerfokus vor erhaltenem Verlauf,
Mehrzeilentexte, umbrechende Nachweise und unbekannte Zeitangaben.
Zwoelf neue direkte Faelle; alle 19 gezielten und 160 gemeinsamen Chromium-
Faelle gruen, 14 neue Bildanhaenge kontrolliert. Weiter 135 gruppierte
Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-
Suiten. Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme;
keine neue API-Abfrageart, Schreib-/Preis-/Mengen-/Steuerregel oder Ablage.
Historische Mengen-, Preis-, Termin- und Revisionswerte unveraendert.
Final alle 176 Pflichtsuiten / 2.505 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Echte zentrale
API-/Auditdaten-/Geraete-/Screenreaderabnahme offen; kein Installer/Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellhistorie-nachlauf-vom-25102026).

Vorheriger UI-Nachlauf Rechnungshistorie 25.10.2026: vorhandenen lesenden
Dialog auf den gemeinsamen Fensterrahmen mit festen Leseaktionen und
kompaktem Kopf umgestellt. Rechnungs-ID bestimmt den Inhaltsbesitzer;
spaete Antworten und doppelte Seitenanforderungen sind abgesichert.
Fehler vor dem erhaltenen Verlauf mit Fokus, mehrzeilige Begruendungen,
vollstaendig umbrechende Dateinamen/IDs und unbekannte Zeitangaben.
Zwoelf neue direkte Faelle; alle 17 gezielten und 152 gemeinsamen Chromium-
Faelle gruen, 14 neue Bildanhaenge kontrolliert. Weiter 135 gruppierte
Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-
Suiten. Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme;
keine neue API-Abfrageart, Schreib-/Preis-/Mengen-/Steuerregel oder Ablage.
Final alle 176 Pflichtsuiten / 2.493 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Echte zentrale
API-/Auditdaten-/Geraete-/Screenreaderabnahme offen; kein Installer/Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungshistorie-nachlauf-vom-25102026).

Vorheriger UI-Nachlauf bewusste Rechnungsauswertung 25.10.2026: vorhandenes
Lieferantenrechnungsfenster auf den gemeinsamen DocumentDialog umgestellt.
Fester Formular-Footer, vollstaendiger Originaldateiname, Fehlerfokus und
Erfolgshinweis. Auswahl startet keine Auswertung; Ersetzen bearbeiteter
Felder erfordert Bestaetigung. Lesefehler und Dateiwechsel behalten Werte,
synchrone Sperren und Lebenszyklusschutz ergaenzen den bestehenden Ablauf.
21 neue direkte Faelle; alle 47 gezielten und 144 gemeinsamen Chromium-
Faelle gruen, 14 neue Bildanhaenge kontrolliert. Weiter 135 gruppierte
Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-
Suiten. Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme;
keine neue Mengen-/Preis-/Steuer-/Serverregel oder Ablage. Bestehende
Positionsvorschlaege bleiben nach Reihenfolge, keine neue Zuordnungslogik.
Final alle 176 Pflichtsuiten / 2.481 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Keine echte
OCR-/Norm-/Beleg-/zentrale API-/Geraete-/Screenreaderabnahme; kein Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#lieferantenrechnung-bewusst-auslesen-nachlauf-vom-25102026).

Vorheriger UI-Nachlauf manueller Wareneingang 25.10.2026: vorhandenes Fenster
auf den gemeinsamen DocumentDialog umgestellt. Fixer Footer mit nativem
Formularbezug, mehrzeilige Notiz, fokussierter Fehler und Erfolgshinweis.
Bestehende Mengen-/Datumsregeln, Bestellrevision und Schreibvertrag bleiben
unveraendert. 15 neue direkte Faelle; alle 45 gezielten und 136 gemeinsamen
Chromium-Faelle gruen, 14 neue Bildanhaenge kontrolliert. Weiter 135
gruppierte Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80
separate Legacy-Suiten. Keine neue Datei, Route, Abhaengigkeit oder
Kandidatenausnahme; keine neue Mengen-/Preis-/Steuer-/Serverregel oder Ablage.
Final alle 176 Pflichtsuiten / 2.460 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Keine reale
Geraete-/Screenreader-/zentrale API-Abnahme; kein neuer Installer oder Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#manueller-wareneingang-nachlauf-vom-25102026).

Vorheriger UI-Nachlauf vollstaendige Zuordnungsauswahl 23.10.2026: zwei
bestehende Pruefkomponenten erhalten abgeleitete lesende Auswahlbloecke.
Projektname/-Lieferadresse und gewaehlte Bestellposition samt Menge aus
dem Auswahlstand bleiben vollstaendig lesbar und zugaenglich verknuepft.
Keine neue Eingabe, Abfrage oder Ablage; keine neue Mengen-/Preis-/Steuer-/
Zuordnungs-/Serverregel. 15 neue direkte Faelle; alle 80 gezielten und
128 gemeinsamen Chromium-Faelle gruen, 14 neue Bildanhaenge kontrolliert.
Weiter 135 gruppierte Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht-
/ 80 separate Legacy-Suiten. Keine neue Datei, Route, Abhaengigkeit oder
Kandidatenausnahme. Alle 176 Pflichtsuiten / 2.445 Tests im normalen
Gesamtlauf bestanden, keine ausgelassen; darin alle 134 Arbeitsbereich-UI-
Faelle. Keine reale Geraete-/Screenreader-/zentrale API-Abnahme; kein Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#vollstaendige-zuordnungsauswahl-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf kompakte Prueffensterkoepfe 23.10.2026: bestehender
DocumentDialog mit optionaler kurzer Kopfzeile; unveraenderte vollstaendige
Beschreibung bleibt sichtbar im Inhalt und zugaenglich verknuepft. Vier
bestehende Pruefbesitzer verwenden die Kurzfassung, andere behalten ihren
bisherigen Aufbau. Elf neue direkte Faelle; alle 186 gezielten und 120
gemeinsamen Chromium-Faelle gruen. 18 neue Bildanhaenge sowie sechs
bisherige Fehleransichten kontrolliert. Weiter 135 gruppierte Quellen /
93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-Suiten.
Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme; keine neue
Speicher-/Schreib-/Preis-/Steuerregel. Alle 176 Pflichtsuiten / 2.430 Tests
im normalen Gesamtlauf bestanden, keine ausgelassen; darin alle 134
Arbeitsbereich-UI-Faelle. Keine reale Screenreader-/Geraete-/zentrale API-
Abnahme, kein neuer Installer oder Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#kompakte-prueffensterkoepfe-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf Wareneingangspruefung 23.10.2026: vorhandenen
Einzel-/Sammel-Wareneingang gegen unbemerktes Verwerfen nach Buchungsfehler
geschuetzt. Gesperrter Pruefhaken und Zuordnung bleiben sichtbar, spaete
Feldereignisse werden abgewehrt. Buchungsausgang bleibt klar unbestaetigt;
alte Restmengen sind keine bestaetigte Bestandsaussage.
15 neue direkte Faelle; alle 52 Wareneingangs- und 111 gemeinsamen Chromium-
Faelle gruen, 14 neue finale Ansichten kontrolliert. Weiter 135 gruppierte
Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-
Suiten. Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme;
keine neue Mengen-/Preis-/Steuer-/Zuordnungs-/Serverregel oder Ablage.
Alle 176 Pflichtsuiten / 2.419 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI- und 52 Wareneingangsfaelle.
Keine echte Beleg-/zentrale API-Abnahme, kein neuer Installer oder Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#wareneingang-nach-buchungsfehler-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf Bestellbelegpruefung 23.10.2026: vorhandenen
Bestell-/Lieferanten-AB-Dialog nach Uebernahmefehler gegen unbemerktes
Verwerfen lokaler Projekt-/Pruefangaben geschuetzt. Gesperrte Auswahl und
Pruefhaken bleiben sichtbar; kein blinder zweiter Aufruf oder neue Ablage.
Zwoelf neue direkte Faelle; alle 49 Bestellbeleg- und 103 gemeinsamen
Chromium-Faelle gruen, 14 neue finale Ansichten kontrolliert. Weiter
135 gruppierte Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- /
80 separate Legacy-Suiten. Keine neue Datei, Route, Abhaengigkeit oder
Kandidatenausnahme; keine geaenderte Preis-/Termin-/Steuer- oder Serverregel.
Alle 176 Pflichtsuiten / 2.404 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI- und 49 Bestellbelegfaelle.
Keine echte OCR-/zentrale API-Abnahme, kein neuer Installer oder Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellbelege-nach-uebernahmefehler-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf Eingangspruefangaben 23.10.2026: vorhandenen
Eingangsrechnungsdialog auch nach Uebernahmefehler gegen unbeabsichtigtes
Verwerfen lokaler Pruefangaben geschuetzt. Nachweis bleibt schreibgeschuetzt
markierbar; keine neue Ablage und kein wiederholter Uebernahmeaufruf.
14 neue direkte Faelle; alle 52 Eingangspruef- und 95 gemeinsamen Chromium-
Faelle gruen, 14 neue finale Ansichten kontrolliert. Weiter 135 gruppierte
Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-
Suiten. Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme;
keine geaenderte Belegzuordnung, Preis-/Steuerregel oder Serverregel.
Alle 176 Pflichtsuiten / 2.392 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI- und 52 Eingangsprueffaelle.
Keine echte OCR-/Norm-/zentrale API-Abnahme, kein neuer Installer oder Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#pruefangaben-nach-uebernahmefehler-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf Revisionswiederaufnahme 23.10.2026: vorhandenen
Revisionsdialog gegen unbeabsichtigten Austausch einer Sicherung samt
Anfrageschluessel geschuetzt; Lesekontrolle nach Wiederaufnahme sichtbar und
Abschlussbaseline gegen erneute Sicherung korrigiert. 24 neue direkte Faelle;
alle 33 Revisions- und 87 gemeinsamen Chromium-Faelle gruen, 14 neue finale
Ansichten kontrolliert. Weiter 135 gruppierte Quellen / 93 Evidenzsuiten,
Closure 398, 176 Pflicht- / 80 separate Legacy-Suiten. Keine neue Datei,
Route, Abhaengigkeit oder Kandidatenausnahme; keine geaenderte Serverregel,
Preisberechnung oder neue Ablage. Kein neuer Installer oder Release.
Alle 176 Pflichtsuiten / 2.378 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI- und 33 Revisionsfaelle.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#revisionswiederaufnahme-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf Angebots-Zwischenentwurf 23.10.2026: vorhandenen
Editor und gemeinsame Entwurfsanzeige gegen unbeabsichtigtes Ersetzen einer
angebotenen Sicherung geschuetzt. Bewusste Auswahl vor Eingabe/Speichern,
lesbar umbrechende Aktionsknoepfe und getrennte Auswahl-Fusszeile.
Zehn neue direkte Faelle; alle 42 Editor- und 79 gemeinsamen Chromium-
Faelle gruen. 13 neue finale Ansichten kontrolliert. Weiter 135 gruppierte
Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-
Suiten. Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme;
kein neuer Speicherhook oder geaenderter Preis-/API-Vertrag. Kein Release.
Alle 176 Pflichtsuiten / 2.354 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI- und 42 Editorfaelle.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#angebots-zwischenentwurf-nachlauf-vom-23102026).

Vorheriger UI-Nachlauf Auftragsbestaetigung 22.10.2026: bestehendes zentrales
Erstellfenster auf den vorhandenen DocumentDialog mit einheitlichem
Schliessschutz und intrinsischem Feldraster umgestellt. 20 neue direkte
Faelle; alle 66 Auftragsbestaetigungsfaelle und 72 gemeinsamen Chromium-
Faelle gruen, elf neue finale Ansichten kontrolliert. Weiter 135 gruppierte
Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-
Suiten. Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme.
Abschluss am 23.10.2026: alle 176 Pflichtsuiten / 2.344 Tests im normalen
Gesamtlauf bestanden, keine ausgelassen; darin alle 134 Arbeitsbereich-UI-
und alle 66 Auftragsbestaetigungsfaelle.
Keine neue Autosave-Ablage, Belegregel oder zentrale API-Abnahme;
keine automatische Rechnung/Freigabe/E-Mail, kein neuer Installer/Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#auftragsbestaetigung-erstellen-und-schliessschutz-nachlauf-vom-22102026).

Vorheriger UI-Nachlauf Geldanzeige 22.10.2026: gemeinsame zweistellige
Euroanzeige in vorhandenen Basismodulen, getrennte Cent-/Stundenrundung
in der Monatssteuerung und lesbar umbrechende Dashboard-Karten/Aktionen.
28 neue direkte Faelle; alle 51 gezielten Domain-/Smoke- und drei gezielte
UI-Faelle gruen. Weiter 135 gruppierte Quellen / 93 Evidenzsuiten, Closure
398, 176 Pflicht- / 80 separate Legacy-Suiten. Keine neue Datei, Route,
Abhaengigkeit oder Kandidatenausnahme. Bestehende Einheitspreis-Praezision
und Rohdaten nicht zur Anzeige umgeschrieben.
Alle 176 Pflichtsuiten / 2.324 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle. Alle 66
gemeinsamen Chromium-Faelle gruen; zehn neue finale Ansichten visuell
geprueft. Kein neuer Installer oder Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#geldanzeige-und-monatswerte-nachlauf-vom-22102026).

Vorheriger UI-Nachlauf Eintragseditor 22.10.2026: bestehende Basiskomponente
und WebApp-Wrapper mit sichtbaren Labels, intrinsischen Breiten und
getrennten Speicheraktionen ueberarbeitet. Bestehende Betraege werden ohne
versehentliche Ganzzahlrundung geoeffnet; keine neue Kalkulationsregel.
13 direkte neue Faelle und alle 61 gemeinsamen Browserfaelle bestanden;
16 neue finale Ansichten visuell geprueft. Weiter 135 gruppierte Quellen /
93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-Suiten.
Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme.
Alle 176 Pflichtsuiten / 2.296 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 131 Arbeitsbereich-UI-Faelle.
Kein neuer Installer oder Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#eintragseditor-und-centbetraege-nachlauf-vom-22102026).

Vorheriger UI-Nachlauf Kundendaten 21.10.2026: eine bereits exakt zugeordnete
Basiskomponente mit sechs unveraenderten Feldvertraegen, sichtbaren Labels
und getrennten Kontakt-/Adressgruppen ueberarbeitet. Keine neuen Control-
IDs, Autosave-Schluessel, Pflichtfelder oder Formatregeln. Zehn neue direkte
Faelle und alle 54 gemeinsamen Browserfaelle bestanden; 14 neue finale
Ansichten visuell geprueft. Weiter 135 gruppierte Quellen / 93 Evidenzsuiten,
Closure 398, 176 Pflicht- / 80 separate Legacy-Suiten. Keine neue Datei,
Route, Abhaengigkeit oder Kandidatenausnahme.
Alle 176 Pflichtsuiten / 2.283 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 118 Arbeitsbereich-UI-Faelle.
Kein neuer Installer, Backend-/Schemaausbau oder Veroeffentlichungsnachweis.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#kundendaten-und-anschrift-nachlauf-vom-21102026).

Vorheriger UI-Nachlauf Kalkulationseingaben 21.10.2026: die bestehende
zugeordnete Assistentenkomponente mit lesbaren Feldgruppen, intrinsischen
Spalten und getrennten Ergebnissen ueberarbeitet. Alle 13 Eingabevertraege
unveraendert; keine neue Preislogik, Route, Abhaengigkeit oder Kandidaten-
ausnahme. Weiter 135 gruppierte Produktquellen / 93 Evidenzsuiten, Closure
398, 176 Pflicht- / 80 separate Legacy-Suiten. Alle 44 direkten Assistenten-
und 47 gemeinsamen Browserfaelle bestanden, 14 neue Ansichten visuell
geprueft. Die Browserproben verwenden explizite Testdaten statt einer echten
API und erweitern keine Sicherheitsrichtlinie.
Alle 176 Pflichtsuiten / 2.273 Tests im normalen Gesamtlauf bestanden,
keine ausgelassen; darin alle 44 Assistentenfaelle.
Normale Release-Dateien unveraendert, kein neuer Windows-Paketlauf/Release.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#kalkulationseingaben-und-positionskosten-nachlauf-vom-21102026).

Vorheriger UI-Nachlauf Rechnungsangaben 20.10.2026: eine bereits exakt
zugeordnete Basiskomponente mit 29 unveraenderten Feldvertraegen in vier
lesbar beschriftete Gruppen gegliedert. Intrinsisches Raster, zugeordnete
sichtbare Labels und lokale Hinweis-/Fehlerbeziehungen, ohne neue Control-
IDs oder Autosave-Identitaeten. Weiter 135 gruppierte Produktquellen / 93
Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-Suiten.
Keine neue Datei, Route, Abhaengigkeit oder Kandidatenausnahme. Alle 176
Pflichtsuiten / 2.257 Tests bestanden, darin 108 Arbeitsbereich-UI-Faelle;
41 gemeinsame Chromium-Faelle gruen und 14 neue finale Ansichten visuell
geprueft. Nur die Vorbereitung des bestehenden lokalen Exporttests an
Ersteinrichtung und Pflicht-Kundenauswahl angepasst. Keine neue Windows-
Paketpruefung, fachliche/API-Freigabe oder Veroeffentlichung.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsangaben-und-feldgruppen-nachlauf-vom-20102026).

Vorheriger UI-Nachlauf native Belegeingaben 20.10.2026: Input und Textarea
als zwei gepruefte exakte Basisdateien ergaenzt, vorhandene Konditions-/Index-
Quellen gezielt angepasst. Weiter 135 gruppierte Produktquellen / 93 Evidenz-
suiten, Closure 398, 176 Pflicht- / 80 separate Legacy-Suiten. Keine neue
Datei, Route, Abhaengigkeit oder breite UI-Ausnahme. Zwoelf neue direkte
Faelle und 34 gemeinsame Browserfaelle gruen, zehn neue finale Screenshots
visuell geprueft. Alle 176 Pflichtsuiten / 2.224 Tests im abschliessenden
normalen Gesamtlauf bestanden, keine ausgelassen; darin alle 75
Arbeitsbereich-UI-Faelle.
Normale Release-Dateien SHA256-identisch; keine neue Windows-Paketpruefung
oder Veroeffentlichung.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#native-belegeingaben-nachlauf-vom-20102026).

Vorheriger UI-Nachlauf kompakte Popups 20.10.2026: gemeinsame Popover-Quelle
als exakte gepruefte Basisdatei ergaenzt. Weiter 135 gruppierte Produktquellen /
93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80 separate Legacy-Suiten.
Keine neue Datei, Route, Abhaengigkeit oder breite UI-Ausnahme. 63 direkte
Arbeitsbereich-UI-Faelle und 29 gemeinsame Browserfaelle bestanden, zehn neue
finale Screenshots visuell geprueft. Auch alle 176 Pflichtsuiten / 2.212
Tests im normalen Gesamtlauf bestanden, keine ausgelassen. Normale
Release-Dateien SHA256-identisch; keine neue Windows-
Paketpruefung oder Veroeffentlichung.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#kompakte-popups-nachlauf-vom-20102026).

Vorheriger UI-Nachlauf Auswahlfelder 19.10.2026: gemeinsame Select-Quelle
bewusst als exakte Basisdatei aufgenommen, nicht per breiter UI-Ausnahme.
Weiter 135 gruppierte Produktquellen / 93 Evidenzsuiten, Closure 398,
176 Pflicht- / 80 separate Legacy-Suiten. Keine neue Datei, Route oder
Abhaengigkeit. Alle 176 Pflichtsuiten / 2.206 Tests und 24 gemeinsame
Browserfaelle gruen; zehn gezielte Wiederholungen ebenfalls bestanden.
Fensterebene und Escape nur fuer die eigene Auswahl, lange Texte lesbar.
Zehn neue finale Screenshots visuell geprueft. Normale Release-Dateien
SHA256-identisch; kein neuer Windows-Paketlauf oder Freigabenachweis.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#auswahlfelder-und-fensterebenen-nachlauf-vom-19102026).

Vorheriger UI-Nachlauf Seitenkoepfe 19.10.2026: flexible Kopfaktionen und
Textbreiten in bestehenden Quellen, benannte Kopf-/Aktionsregionen.
Weiter 135 Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- / 80
separate Legacy-Suiten. Keine neue Datei, Route oder breitere Ausnahme;
die zentrale page-patterns-Grenze bleibt bestehen. Alle 176 Pflichtsuiten /
2.198 Tests und 19 gezielte Browserfaelle gruen, zehn neue finale
Screenshots visuell geprueft. Normale Release-Dateien SHA256-identisch;
kein neuer Windows-Paketlauf und keine Freigabe.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#seitenkoepfe-und-lange-aktionen-nachlauf-vom-19102026).

Vorheriger UI-Nachlauf Listenleiste 19.10.2026: vorhandene lokale Toolbar
mit benannten Anlage-/Filtergruppen, sichtbaren Feldlabels, intrinsischem
Umbruch und sicherer Enter-Anlage. Weiter 135 Quellen / 93 Evidenzsuiten,
Closure 398, 176 Pflicht- / 80 separate Legacy-Suiten. Keine neue Datei,
kein Ausnahmezuwachs. Alle 176 Pflichtsuiten / 2.192 Tests und 15 gezielte
Browserfaelle gruen; neun neue finale Screenshots visuell kontrolliert.
Zentraler API-Funktionsumfang unveraendert, normale Release-Dateien
SHA256-identisch. Kein neuer Windows-Paketlauf und keine Freigabe.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#gemeinsame-listenleiste-nachlauf-vom-19102026).

Vorheriger UI-Nachlauf Navigation 19.10.2026: Link-Stile, benannte aktuelle
Abteilung, sichere Standard-Sidebar-Tasten und mobile Deckflaeche/Startfokus
in bestehenden Quellen/Suiten. Weiter 135 Quellen / 93 Evidenzsuiten,
Closure 398, 176 Pflicht- / 80 separate Legacy-Suiten. Keine neue Datei,
kein Ausnahmezuwachs. Alle 176 Pflichtsuiten / 2.177 Tests bestanden,
keine ausgelassen; 51 direkte und zehn gezielte Browserfaelle gruen.
Finale acht Navigations-Screenshots visuell geprueft, normale Release-
Dateien SHA256-identisch. Kein neuer Windows-Paketlauf und keine Freigabe.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#navigation-link-stile-und-mobile-lesbarkeit-nachlauf-vom-19102026).

Vorheriger weiterer UI-Nachlauf 19.10.2026: native Tastatur-Fokusanzeige
und sichere Dialog-/Menuegrenzen in denselben Quellen/Suiten. Kein neuer
Pfad und keine breitere Ausnahme: 135 Quellen / 93 Evidenzsuiten,
Closure 398, 176 Pflicht- / 80 separate Legacy-Suiten unveraendert.
Alle 176 Pflichtsuiten / 2.152 Tests bestanden, keine ausgelassen;
sechs gezielte Chromium-Faelle und Gate-Pruefungen separat gruen.
Kein neuer gepackter Windows-Lauf, normale Release-Dateien unveraendert.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#tastaturfokus-und-dialoggrenzen-nachlauf-vom-19102026).

Vorherige UI-Fortschreibung 19.10.2026: Hauptinhalt-Link in gemeinsamer
Web-/Desktop-Oberflaeche nur bei Tastaturfokus, deutsch und mit sicheren
Sprungzielen ohne Hash-Routenwechsel. Eine bestehende Service-Quelle und
ihre neue direkte Pflichtsuite explizit zugeordnet: 135 Quellen / 93
Evidenzsuiten, 176 deklarierte Pflichtsuiten / 80 getrennte Legacy-Suiten;
Closure unveraendert 398. Elf direkte Service-/Login-Faelle und drei
Browserfaelle bestanden. Kein neuer gepackter Windows-Lauf, kein Release.
Finaler normaler Gesamtlauf: alle 176 Suiten / 2.139 Tests bestanden,
keine ausgelassen (661,658 s). Typecheck, Lint und Inventar-/Scope-Pruefungen
gruen; normale Releaseartefakte unveraendert.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#hauptinhalt-link-nur-bei-tastaturfokus-nachlauf-vom-19102026).

Vorherige Fortschreibung 19.10.2026: Lesende zentrale E-Rechnungs-Vorpruefung
in bestehender Rechnungsseite und API-Suite, keine neue Frontend-Datei/Suite.
134 Quellen / 92 Evidenzsuiten, Closure 398 und 175 / 80 unveraendert;
alle 175 Pflichtsuiten / 2.131 Tests bestanden. 45 direkte Frontend-Faelle,
101 Invoice-Service-Faelle; zwei neue Backend-Dateien einzeln zugeordnet.
Kein XML-Export/Normnachweis aus einer blossen Datenpruefung abgeleitet.
Ganze finale Web-/frisch gebaute isolierte Windows-Probe bestanden;
beide Headerregeln und Footer-Erreichbarkeit nach Scrollen geprueft.
Normale Release-Dateien unveraendert, Labor mit Backup-Volumes gestoppt.

Vorherige Fortschreibung 19.10.2026: Versionierte Rundung fuer neue direkte
zentrale EUR-Rechnungen; gemeinsame pure Rechenquelle im Backend-Common-
Paket, von der bestehenden Frontend-Domaene explizit importiert. Vier neue
Backend-Dateien sind einzeln in Changeset und Commit-Gruppierung erfasst,
keine breite Pfadfreigabe. Frontend-Inventar unveraendert: 134 Quellen /
92 Evidenzsuiten, Closure 398, 175 Pflichtsuiten und 80 separat gehaltene
Legacy-Suiten. Alle 2.118 Tests ausgefuehrt und bestanden; 70 Dialog-,
6 API- und 32 Rundungsfaelle darin enthalten. 95 Invoice-Service-Faelle
und reale Migration/Backup-/API-Proben separat bestanden. Kein Rechnen
historischer Rechnungen nach neuer Politik, keine zentrale XML-Freigabe.
Finale gesamte Web-/frisch gebaute isolierte Windows-Probe bestanden, mit
gleichem Rechenkern und realem PDF-Download. Kein normaler Installerwechsel;
eigene Laborressourcen bereinigt, normale Release-Dateien SHA256-identisch.

Aktuelle Fortschreibung 18.10.2026: Lesende Rechnungs-Wiederaufnahme nach
unklarer Anlage, ohne zweiten POST. Keine neue Quelle/Suite oder Ausnahme:
175 Pflichtsuiten / 2.101 Tests vollstaendig bestanden. Die vorhandenen
Dialog-/API-Suiten enthalten nun 63/6 Faelle, auch nach abschliessender
Textklarstellung erneut gruen. Inventar weiter 134 Quellen / 92 Evidenz-
Suiten, Closure 398 und 80 separat gehaltene Legacy-Suiten. 89 Invoice-
Service-Faelle und neuer realer GET-/In-flight-POST-Probelauf separat gruen.
[Details und Freigabegrenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsanlage-wiederaufnehmen-nachlauf-vom-18102026).

Vorherige Fortschreibung 18.10.2026: Server-Haertung der generischen
Rechnungsanlage mit verpflichtender Vorgangskennung, unveraenderlichem
Mandanten-Unique-Index und additiver Migration. Die vorhandenen zwei
Frontend-Suiten wachsen um drei Faelle; Inventar unveraendert bei 175
Beta-Suiten / 80 separaten Legacy-Suiten, 134 Quellen / 92 Evidenz-Suiten,
Importclosure 398. Gesamtlauf: 2.069/2.069 Tests bestanden (304,545 s),
nichts ausgelassen. Backend-Evidenz separat: 88 Invoice-Service-Faelle,
echter Parallelitaets-/Antwortverlust-/Neustart-/Altbeleg-Upgrade-Probelauf
und zwei verschluesselte SQL-Restores. Keine generische Backend-/Frontend-
Pfadfreigabe. [Details und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsanlage-idempotenz-nachlauf-vom-18102026).

Der bisherige Changeset-Plan stammte aus der engeren lokalen Desktop-Beta.
Der heutige Einstieg bindet auch gemeinsame Web-/Desktop-Funktionen sowie
zentrale Arbeitsbereiche ein. Deshalb fehlten zuletzt 113 bereits erreichbare,
geaenderte Quelldateien im Plan. Sie sind nun einzeln elf Bereichen zugeordnet.
Es wurden keine Dateien anhand des Git-Status automatisch freigeschaltet und
keine neuen Fachfunktionen oder Routen aktiviert.

Anschliessende Projekt-Haertung: Ein weiterer bestehender Quellpfad fuer
Projekt-Abfragen ist explizit aufgenommen, insgesamt jetzt 114 Quellen.
Der bereits vorhandene Hook-Test wurde erweitert und aus der Legacy-Auswahl
in die Beta uebernommen; drei direkte Service-/API-/Anlage-Suiten kommen hinzu.
Das verbindliche Gesamtinventar umfasst nun 152 Suiten, 80 bleiben separat.

Nachfolgende zentrale Teamzuordnung vom 14.10.2026: eine weitere konkrete
Quelle und eine direkte Oberflaechensuite sind aufgenommen. Der aktuelle
Umfang betraegt 115 Quellen, 71 unterschiedliche zugehoerige Suiten und
153 verbindliche Beta-Suiten; 80 Legacy-Suiten bleiben separat.

Anschliessende Aufgabenplanung vom 14.10.2026: zwei weitere Quellen und
zwei direkte Suiten sind aufgenommen. Aktueller Umfang: 117 Quellen,
73 unterschiedliche Evidenz-Suiten und 155 verbindliche Beta-Suiten.

Nachfolgende Vorgängerpruefung erweitert diese vorhandenen Quellen/Suiten,
nicht die Auswahl. Aufgabenlisten-Vertrag jetzt Version 2; Terminplan und
Puffer werden auf ausdrueckliche Ende-zu-Anfang-Verknuepfungen geprueft.

Danach Arbeitskalender vom 14.10.2026: eine neue konkrete Kalenderoberflaeche
ist zugeordnet und in den vorhandenen Aufgaben-/API-Suiten direkt geprueft.
Aktueller Umfang: 118 Quellen, 73 unterschiedliche Evidenz-Suiten und weiterhin
155 verbindliche Beta-Suiten. Aufgabenlisten-Vertrag jetzt Version 3.

Anschliessende Planstunden-/Kapazitaets-Haertung: zwei konkrete Quellen und
zwei direkte Suiten sind aufgenommen. Aktueller Umfang: 120 Quellen,
75 unterschiedliche Evidenz-Suiten und 157 verbindliche Beta-Suiten.
Aufgabenlisten-Vertrag jetzt Version 4; eigener Kapazitaetsvertrag Version 1.

Am 15.10.2026 zentraler Projekt-Stundenvergleich: zwei konkrete Quellen und
zwei direkte Suiten kommen hinzu. Aktueller Umfang: 122 Quellen,
77 unterschiedliche Evidenz-Suiten und 159 verbindliche Beta-Suiten.
Eigener nur lesender Stundenvertrag Version 1; bestehende Vertraege bleiben.

Danach ausdruecklicher Aufgabenbezug neuer Arbeitszeiten: zwei weitere
Produktquellen und direkte Suiten, jetzt 124 Quellen / 79 unterschiedliche
Evidenz-Suiten und 161 verbindliche Beta-Suiten. Ein angepasstes Arbeitszeit-
Testfixture ist separat in der Basisliste zugeordnet. Finanzielle Arbeits-
zeitliste Version 2; eigener Aufgabenstundenvertrag Version 1.

Am 16.10.2026 eigene Mitarbeiter-Erfassung: zwei weitere konkrete Quellen
und zwei direkte Suiten, jetzt 126 Quellen / 81 unterschiedliche Evidenz-
Suiten und 163 verbindliche Beta-Suiten. Eigener kostenfreier SELF-Lesevertrag
Version 1; Anlage/Storno verwenden weiterhin die vorhandene zentrale Zeitquelle.

Die verbindlichen Einzelpfade und zugehoerigen Pruefgrenzen stehen in
`scripts/beta-product-scope.cjs`. Der gesamte Kandidatenumfang bleibt in der
exakten Liste in `COMMIT_GROUPING_v0.0.1.md` gegengeprueft. Der separate
Backend-Sicherheitsblock wird nicht mit dem Frontend-Kandidaten vermischt.

| Bereich | Quelldateien | Zugehoerige Beta-Suiten | Noch erforderliche Abnahme |
| --- | ---: | ---: | --- |
| Firmenkonto und Oberflaechenrahmen | 13 | 6 | Hauptinhalt-Link und Kunden-/Dokumentenrouten direkt getestet; Teamverwaltung, Branding und Ersteinrichtung sowie reale Firmenkonten/Provider weiter offen |
| Fenster und Zwischenentwuerfe | 9 | 4 | Windows-Mehrfenster, Touch, Unterbrechung und Kontowechsel |
| Vorlagen, Adressen, PDF, Unterschrift | 14 | 7 | Sichtpruefung Hoch-/Querformat, Druck und Telefon; fachliche Dokumentpruefung |
| Angebote, Positionskatalog, Kalkulation | 20 | 18 | Angebotskarte direkt getestet, Popup-Layout separat real pruefen; echte Firmendaten/kaufmaennische Gegenrechnung und alte Hilfsmodule separat |
| Kunden-Auftragsbestaetigungen | 5 | 2 | Transaktionen, Nummerierung und Berechtigungen am echten Backend |
| Rechnungen, Arbeitszettel, Zahlungen | 11 | 9 | Erzeugungsdialog/API/Vorschaurechnung direkt getestet; Rundungspolitik, serverseitige Anlage-Idempotenz und kaufmaennische Abnahme bleiben offen |
| Bankimport und Zahlungszuordnung | 7 | 9 | Kontentrennung, Wiederholung, Buchung und Abstimmung im Backend |
| Beschaffung und Belegeingang | 11 | 12 | Suche/Paging und lesender Beleg-/Projektbezug direkt getestet; echte Lieferantenbelege/OCR und kaufmaennische Abnahme separat |
| Geschaeftsfuehrung und Tagesagenda | 10 | 4 | Reale Rollen-/Mandantentrennung und buchhalterische Abstimmung |
| Zentrale Projekte, Kosten und Zeiten | 24 | 22 | Projektkarte, Suche/Filter und Rollen direkt getestet; Eigenerfassung/Storno sowie Projekt-/Aufgabennachweise geprueft; reale Handy-/Firmen-Upgrade-Abnahme und Planbasis/Restprognose offen |
| Kompatibilitaets-Abhaengigkeiten | 11 | 4 | Direkte Tests bzw. Ablosung der alten Implementierungen |
| **Summe** | **135** | **93 unterschiedliche Suiten** | **Keine pauschale Produktabnahme** |

Aktueller Nachlauf 18.10.2026 Rechnungsanlage: ein genau benannter neuer
Produktpfad `src/domain/invoiceCreationTotals.ts` und drei direkte Suiten
(Editor, API-Vertrag, Vorschaurechnung). 175 verbindliche Beta-Suiten,
80 Legacy-Suiten weiterhin separat, Importclosure 398, zwei unveraenderte
Kompatibilitaetsseiten. 82 direkte Faelle und final alle 175 Suiten /
2.066 Tests im normalen Gesamtlauf bestanden, keine Auslassung; finale Probe
im frisch gebauten isolierten Windows-Paket ebenfalls gruen, samt Neustart/
Sitzung. Finale vollstaendige Browserprobe mit genau einem
expliziten synthetischen Rechnungsentwurf vor der bisherigen lesenden Tour
und 200 deterministischen Decimal-Paritaetsfaellen bestanden.
Auch Windows prueft genau eine bewusste Laboranlage, 200 Paritaetsfaelle,
beide Druckvarianten, echten Download und unveraenderte vorherige Rechnungen.
Kein zusaetzlicher Serverendpunkt, keine Backend-Migration oder neue Steuerregel.
Sitzungsgebundene Unsicherheitsmarker ersetzen keine Server-Idempotenz;
raw-Serverparitaet ersetzt keine kaufmaennische Rundungs-/PDF-Abnahme.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsanlage-nachlauf-vom-18102026).

Nachlauf 17.10.2026 Projektuebersicht: genau `ProjectOverviewCard.tsx` und die
direkte Suite dazu aufgenommen. Die Karte importiert keine quarantinierte
Projektseiten-Normalisierung; neutraler Anzeigevertrag und bestehende
Callback-/Rechtegrenzen bleiben getrennt. Import-Closure 397 Quellen, keine
zusaetzlichen Kompatibilitaetskanten. Direkte Karten-/Seitenpruefung mit
58 Tests gruen; vereinfachtes Unit-Popup belegt keine reale Portalgeometrie.

Weiterer Nachlauf Projekt-Detailfenster/Kostenansicht: bestehende direkte
Suiten ergaenzt, keine weitere Quelle/Suite aufgenommen. 172 Suiten /
1.887 Tests gruen; derselbe neutrale Anzeigevertrag, unveraenderte
Finanzberechtigungen, modale Semantik und gezielte Abgrenzung lesender
Kostenfilter von echten Dirty-Formularen. Reale Fenster-/Browserprobe siehe
[Fensterplan](DIALOG_FENSTER_UND_ENTWUERFE.md#projekt-detailfenster-und-kostenansicht-nachlauf-vom-17102026).

Weiterer Nachlauf Rechnungsliste/Belegaktionen: nur bestehende Seiten-/PDF-
Quellen und direkte Suiten erweitert. 172 Suiten / 1.908 Tests gruen;
133 Produktquellen, 89 unterschiedliche Evidenz-Suiten, Import-Closure 397
und genau zwei Kompatibilitaetsseiten unveraendert. Suche/Darstellungswerte
sind keine Fachmutation oder Berechtigungsquelle. Vereinfachte Unit-Menues
und echte Radix-/Tastatur-/Geometrieprobe im lokalen Browserlabor klar getrennt.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsliste-und-gemeinsame-belegaktionen-nachlauf-vom-17102026).
Final auch vollstaendig im separaten Windows-Paket inklusive nativer PDF-
Downloads und Neustart/Sitzung gruen. Browser nach der Testadapter-Korrektur
nochmals vollstaendig gruen; beide Szenarien nacheinander mit regulaerer
Datenbank-Codegenerierung. Keine Produktquelle fuer Testinstrumentierung geaendert.

Nachlauf 18.10.2026 Arbeitszettel-/AB-Uebersichten: nur die beiden bestehenden
Produktquellen und direkten Suiten erweitert, keine neue Datei, Suite oder
Kompatibilitaetsausnahme. 172 Suiten / 1.950 Tests und 59 direkte Faelle gruen.
133 Produktquellen, 89 Evidenz-Suiten, Closure 397 und zwei
Kompatibilitaetsseiten unveraendert. Preisfreie Arbeitszettel, lesende
Metadatenfilter, statusabhaengige Aktionen und Schutz offener Formulare;
keine neue Rechenregel oder Fachmutation durch die Inspektion. Vereinfachtes
Unit-Menue und reale Radix-/Tastatur-/Geometrie-/PDF-/Schliessprobe getrennt.
Reales Browserlabor und finale separate Windows-Probe gruen, einschliesslich
nativer PDF-Downloads, JS-Schliessrueckfragen und Neustart/Sitzung. Normale
Releaseartefakte unveraendert, keine Veroeffentlichung.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#arbeitszettel-und-auftragsbestaetigungen-nachlauf-vom-18102026).

Weiterer Nachlauf 18.10.2026 Firmenkatalog: vorhandenes Panel und seine
direkte Suite erweitert; drei Katalog-/Picker-/Form-Suiten mit 45 Faellen
gruen, keine neue Quelle, Suite oder Ausnahme. 133/89/397 und zwei
Kompatibilitaetsseiten unveraendert. Karten/Filter, gemeinsame modale
Bearbeitung und Versions-/Entwurfs-/Antwortschutz; reale Browsergeometrie,
Radix-Tastatur und Dirty-Schliessen gesondert vom Unit-Menue-Doppel geprueft.
Vollstaendiger sequenzieller Beta-Lauf: 172 Suiten / 1.968 Tests gruen,
keine Auslassung. Finale Windows-Probe gruen, einschliesslich Katalog,
Editor, PDFs und Neustart/Sitzung. Zusaetzlicher normaler Gesamtlauf ohne
Paketbau: alle 172 Suiten / 1.968 Tests gruen, keine Auslassung. Normale
Releaseartefakte unveraendert; eigenes Labor mit Backup-Volumes gestoppt.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#firmenkatalog-und-bearbeitungsfenster-nachlauf-vom-18102026).

Weiterer Nachlauf 18.10.2026 AB-Detailfenster: bestehende Board-/Vorlagen-
Quellen und zwei vorhandene Suiten erweitert. 50 direkte Faelle und alle
172 Suiten / 1.985 Tests gruen; keine neue Datei/Suite/Ausnahme. Der bisherige
Unit-Dialog-Doppel ist durch echte Dialog-/Safety-Komponenten ersetzt,
keine Geometriebehauptung aus jsdom. Reales Browserlabor vollstaendig gruen;
finale separate Windows-Probe ebenfalls gruen, einschliesslich neuem
AB-/Vorlagenfenster, nativen PDFs und Neustart/Sitzung. Normale Release-
artefakte unveraendert; eigenes Labor mit Backup-Volumes gestoppt.
133/89/397 und zwei Kompatibilitaetsseiten unveraendert. API-Payloads,
Serverregeln und gespeicherte Summen nicht veraendert; bestehender
Vorlagenparser jetzt auch als UI-Sperre fuer ungueltige Rechnungsanpassung.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#auftragsbestaetigungs-detailfenster-nachlauf-vom-18102026).

Weiterer Nachlauf 18.10.2026 Angebotsentwurf: vorhandene Editor-/Fenster-/
Zahlungsquellen und drei direkte Suiten erweitert, Rechensuite unveraendert.
79 direkte Faelle gruen; finaler normaler Gesamtlauf: alle 172 Suiten /
2.009 Tests ausgefuehrt und bestanden, keine Auslassung.
133/89/397 und zwei Kompatibilitaetsseiten unveraendert. Zwei bereits
erreichbare Ebenenquellen im Basis-Changeset/Commit-Plan einzeln dokumentiert
(dropdown-menu.tsx und DialogManagerContext.tsx); keine neue Datei, Suite,
breite Ausnahme, Route oder Rechenregel. Menue-Doppel, native Kontexttests
und wirkliche UI-Geometrie/Pointerpruefung getrennt. Ganze Browserprobe
gruen, finale Probe im frisch gebauten isolierten Windows-Paket ebenfalls
gruen, einschliesslich Neustart/Sitzung. Originale Entwurfs-/Versions-/Rechtegrenzen
behalten, bekannte Zentralabweichung zusaetzlich als UI-Sperre. Reale Probe
fand verdecktes Dialogmenue und falsche Zahlungs-Schliesswarnung; beide
behoben, keine Fachmutation durch die neue Angebotsinspektion.
Normale Releaseartefakte SHA256-identisch, eigene Labordaten/Profile bereinigt,
Supabase mit Backup-Volumes gestoppt. Keine Veroeffentlichung/Firmenfreigabe.
[Details](DIALOG_FENSTER_UND_ENTWUERFE.md#angebotsentwurf-bearbeiten-nachlauf-vom-18102026).

Nachlauf 17.10.2026 Angebotsuebersicht: genau `QuoteOverviewCard.tsx` und die
direkte Suite dazu aufgenommen, keine weiteren Quarantaene-Kanten. Der
UI-Vertrag verwendet keinen isolierten Seiten-Hook. 171 verbindliche Suiten /
1.834 Tests und reale Browserprobe belegt; Unit-Popup vereinfacht, echtes
Radix-/Tastatur-/Geometrieverhalten separat ohne UI-Mocks geprueft.

Einige Suiten werden von mehreren Bereichen gemeinsam referenziert. Die
Spaltensummen der Suiten sind daher nicht die Anzahl unterschiedlicher Tests.
Bei der ersten Zuordnung fehlten 57 von damals 66 bereits ausgefuehrten
Suiten ebenfalls im alten Changeset-Plan. Die jetzigen vier Projekt-Suiten
sind eine nachfolgende gezielte Erweiterung, nicht nachtraeglich behauptete
Abdeckung des damaligen Laufs.

## Wie die Zuordnung geprueft wird

`npm.cmd run changeset:beta:imports` fuehrt zuerst die Schutztests fuer das
Produktinventar aus und danach den echten Import-/Changeset-Abgleich.

- Nur konkrete, existierende Quelldateien und Tests sind erlaubt: keine
  Verzeichnisfreigaben, Platzhalter, relativen Ausbrueche oder Pfad-Aliasse.
- Jede neue Quelldatei hat genau einen Bereich. Doppelte Zuordnung sowie
  Ueberschneidung mit Basis- oder Backend-Quellen werden abgewiesen.
- Testbelege muessen im verbindlichen Beta-Testinventar stehen. Ihre blosse
  Zuordnung behauptet weder vollstaendige Zeilenabdeckung noch Fehlerfreiheit.
- Jede der 163 verbindlichen Beta-Suiten muss zugleich in der Basis- oder
  Produkt-Dateiliste des Kandidaten enthalten sein. Beim Abgleich wurden
  auch die bisher vergessenen Anmelde- und Angebots-API-Tests aufgenommen;
  die neue Pruefung verhindert einen kuenftig unvollstaendigen Test-Changeset.
- Jeder Bereich muss seine verbleibenden Pruefgrenzen nennen. Unbekannte
  Metadatenfelder wie eine selbst gesetzte Freigabe werden abgewiesen.
- Der echte CLI-Negativtest legt ein isoliertes temporaeres Git-/Quellfixture
  an: Ein neuer, nicht zugeordneter Import muss scheitern. Nach Entfernen
  dieses Imports muss dasselbe Fixture bestehen. Firmendaten bleiben unberuehrt.
- Die dokumentierte Kandidatenliste wird weiterhin in beide Richtungen gegen
  die exakte Allowlist geprueft. Unabhaengige Arbeitsbaum-Aenderungen werden
  nicht automatisch aufgenommen, gestaged, geloescht oder committet.

Der Importgraph startet weiterhin bei `src/main.tsx` und ist konservativ:
Er folgt lokalen, zentralen und Recovery-Abhaengigkeiten, auch Typimporten.
Das ist kein Beweis, dass jede Datei in jedem Betriebsmodus ausgefuehrt oder
ins fertige Paket uebernommen wird. Die Pruefung betrifft erreichbare
**geaenderte** Dateien; sie ist keine vollstaendige Software-Stueckliste.

Die separate [Betriebsmodus-Grenze](DESKTOP_BETA_IMPORT_GRAPH.md) bleibt
erhalten. Ein Eintrag im Inventar entsperrt keine quarantinierten Routen und
ersetzt keine serverseitige Autorisierung.

## Gefundene Grenzen, die nicht als erledigt gelten

Die Formularsuiten mocken teilweise Vorlagen-/Revisionshilfen; der
Projektseitentest ersetzt weiterhin mehrere Unterkomponenten. Service,
Projekt-Hooks und das echte Anlageformular mit seinem State-Hook haben nun
zusaetzliche direkte Tests. API, lokaler Speicher und Kundenauswahl sind
dabei synthetische Fixtures; das ist keine durchgaengige Backend-Abnahme.
IndexedDB-/Dexie-/Offline-Helfer brauchen insbesondere eine gesonderte
Mandanten- und Kontowechselpruefung. Vor Freigabe fuer mehrere Firmen muessen
diese Pfade entweder nachweislich isoliert oder im zentralen Betrieb gesperrt
bzw. ersetzt sein.

Die Geschaeftsfuehrungsansicht weist ihren Belegsaldo bereits als **kein
Gewinn** aus. Das bleibt eine Belegauswertung, keine steuerlich abgenommene
BWA. Kalkulationsvorschlaege sind keine Garantie fuer wirtschaftlich richtige
Angebote. PDF-/Mail-/OCR-Tests mit Mocks ersetzen keine Sichtpruefung,
Zustellung oder erfolgreiche Erkennung echter Belege.

Vor der nachfolgenden Projekt-Haertung bestand der vollstaendige Beta-Lauf
vom 12.10.2026 mit 148 Suiten / 1.103 Tests. Diese Evidenz wird nicht auf
ungedeckte Pfade ausgedehnt. Echte DB-/JWT-, Windows-, Versand- und
Praxistests sowie ein anschliessendes neues isoliertes Paket bleiben offen.
Das vorhandene Installer-Artefakt wurde dadurch nicht erneuert oder freigegeben.

## Projektanlage und Kontowechsel: nachfolgende Haertung

Im zentralen/Produktionsmodus liest und schreibt `ProjectService` jetzt
ausschliesslich ueber die API. Ein Verbindungs- oder Serverfehler wird
weitergegeben, nicht durch alte gemeinsame Dexie-Daten oder erfundene
Statistikwerte ersetzt. Zentrale Anlage/Aenderung/Loeschung schreibt weder
in den alten lokalen Projektspeicher noch in dessen Sync-Queue. Die beiden
Legacy-Module werden von diesem Service erst im expliziten lokalen Betrieb
geladen; zentrale Aufrufe initialisieren deren Migration/Timer nicht.
Andere Altmodule sind damit nicht automatisch mandantensicher.

Projekt-Abfragen haben Cache-Schluessel mit Firmen-ID, Benutzer-ID und Rolle.
Ohne aktive, fertig geladene Firmenanmeldung werden weder Liste, Detail noch
Statistik abgefragt oder aus einem frueheren Account-Schluessel angezeigt.
Mutationen pruefen das aktive Firmenkonto und die vorhandenen kommerziellen
Rollen; Erfolgsmeldungen/Invalidierungen nach Kontowechsel oder Unmount
werden verworfen. Das ist eine Frontend-Grenze, keine neue serverseitige
Rechteverwaltung und noch keine frei konfigurierbare Profilberechtigung.

Die Anlage prueft Name, Kundenbezug, nicht negatives endliches Budget mit
hoechstens zwei Nachkommastellen sowie gueltige und geordnete Datumswerte.
Ein synchroner Request-Lock verhindert schnelle doppelte Submits. Das echte
Formular unterstuetzt Submit/Enter, trennt Abbrechen von Speichern und sperrt
alle Eingabefelder waehrend des Speicherns. Nach unbestaetigter Speicherung
bleiben Eingaben im Formular erhalten; bei bereits bestaetigter Anlage und
fehlgeschlagenem Listenrefresh erscheint ein gezielter Nachladehinweis statt
einer falschen Meldung, dass das Projekt nicht angelegt sei.

Schreibaufrufe des Projekt-API-Adapters verwenden `retries: 0`; Timeouts und
5xx werden nicht automatisch als zweiter Schreibversuch wiederholt.
Eine bereits abgesendete Anfrage kann trotzdem serverseitig erfolgreich
gewesen sein. Der Hinweis, vor manuellem Wiederholen die Projektliste zu
pruefen, bleibt erforderlich. Serverseitige Idempotenz ist damit nicht ersetzt.

Bei dieser Client-Haertung festgestellte Backend-Vertraege (die nachfolgende
Korrektur ist im [Projekt-Vertragsstand](PROJECT_DETAILS_CONTRACT.md) dokumentiert):

- `backend/services/project-service/src/routes/projects.ts` uebernimmt bei
  Anlage noch kein `endDate`, `description` oder eingegebenes `address`.
  Das Prisma-Modell besitzt `endDate`, aber keine eigenen Standort-/
  Beschreibungsfelder. Formularvalidierung beweist keine Speicherung dieser
  Angaben. Hier sind API-/Datenmodell- und Datenbank-Vertragstests noetig.
- Statuswerte, Null-/Nullbudget-Aenderungen und Statistik-Endpunkt muessen
  ebenfalls mit dem realen Projekt-Backend abgeglichen werden; die neuen
  synthetischen Tests behaupten keine bestehende Serverunterstuetzung.
- Der Server besitzt keinen Projekt-Archivstatus. Zentrale Archivierung wird
  deshalb explizit abgewiesen und in der Oberflaeche als nicht bestaetigt
  angezeigt. Kein lokales Scheinarchiv und keine Umdeutung zu "storniert".
- Echte JWT-/Mandanten-/Rollen-, Mehrfachklick-/Timeout-Transaktionen,
  Windows-/Telefon- und Wiederanmelde-Tests bleiben vor Release erforderlich.

Gezielter Lint (`npm.cmd run lint:project-safety`) ist Teil des bestehenden
Scope-Gates. Vier Projekt-Suiten und der aktualisierte Projektseitentest
pruefen die beschriebenen Grenzen direkt mit synthetischen Fixtures. Die
alte lokale Kompatibilitaet bleibt getestet, ist aber keine Mehrfirmenfreigabe.

Der anschliessende vollstaendige Beta-Lauf am 12.10.2026 mit
`npm.cmd run test -- --runInBand` hat alle 152 Suiten / 1.178 Tests bestanden,
ohne Auslassungen. Drei neue Projekt-Suiten und die jetzt explizit aufgenommene
bisherige Projekt-Hook-Suite erweitern den Plan; keine bisherige Beta-Suite
wurde entfernt. 80 Legacy-Suiten bleiben separat. Typecheck, normaler Lint,
gezielter Projekt-Lint und Scope-Gate einschliesslich fuenf AST-Schutztests
bestanden. Die oben genannten Backend-Vertraege bleiben trotz gruener
synthetischer Tests offen; kein gesamtes Build-/Installer-Gate daraus abgeleitet.

Abschliessend bestehen auch die 14 Produktzuordnungs-, zwoelf Testinventar-
und zehn Artefakt-Schutztests, der Import-Abgleich mit 380 Quellen,
Changeset-Diff, Artefakt-Hygiene und nur lesender Release-Dokumentabgleich.
Keine Dateien vorgemerkt oder committed. Installer, Metadaten, normaler
Renderer und normale App-Paketdatei sind anhand identischer SHA256-Werte
unveraendert kontrolliert; die neuen Quellen sind noch kein ausgeliefertes Paket.

## Nachfolgender Projekt-Backend-Vertrag

Die zuvor fehlende Speicherung von Enddatum, Standort und Beschreibung sowie
Status-/Nullbudget-Verarbeitung sind im Backend-Quellcode korrigiert. Neue
Produktionshandler-HTTP-Tests pruefen die echten Routen mit synthetischer
Datenbank, einschliesslich Rollen-/Firmenbindung und Trennung der Adressen.
Die additive Migration ist nicht auf einer bestehenden Firma ausgefuehrt.
Siehe [Vertrag, Tests und noch offene Abnahme](PROJECT_DETAILS_CONTRACT.md).
Archivierung, Aufgabenstatistik, JWT-/Gateway- und Windows-/Telefon-Abnahme
bleiben offen; dies ist keine komplette Mehrfirmenfreigabe.

Nachgewiesen am 12.10.2026: 152 Suiten / 1.187 Frontend-Tests ohne Auslassung,
35 Projektservice-Tests sowie zwei echte isolierte native PostgreSQL-Laeufe
mit Migration, Altdatenerhalt, Prisma-/HTTP-Speichern/Neuladen und unveraendertem
Wiederholungs-Deploy. Die dafuer neu erzeugten Testcluster sind entfernt.
Kein vorhandener Firmenbestand oder normales Installer-Paket wurde migriert
oder erneuert. Backend-Dateien bleiben getrennt vom Frontend-Changeset.

## Nachfolgender Archiv- und Projektnachweisvertrag

Zentrale Archivierung und Wiederherstellung sind jetzt separat vom
kaufmaennischen Status angebunden. Die Standardliste blendet das Archiv aus;
der explizite Archivfilter erlaubt Berechtigten das Wiederherstellen.
Status, Belege, Kosten und Arbeitszeiten bleiben erhalten. Archivaktionen
sind gegen Doppelklick und spaete Rueckmeldungen nach Kontowechsel gesichert.
USER/GUEST bekommen keine Archiv-Schreibaktion.

Die Statistik zaehlt echte Termin-/Arbeitszeitstatus nach Projekt oder,
fuer USER, nur persoenliche/zugewiesene Eintraege. Fehlende zentrale
Aufgaben-/Team-/Baufortschrittswerte sind `null`, nicht 0. Fehler werden
nicht als leere erfolgreiche Statistik angezeigt. Die voruebergehende lokale
Team-Bearbeitung ist zentral gesperrt. [Details und Abnahmegrenzen](PROJECT_DETAILS_CONTRACT.md#nachfolgender-archiv--und-nachweisvertrag-vom-12102026).

Die additive Archivmigration und echten Prisma-/HTTP-Rundlaeufe wurden nur
auf einem selbst angelegten PostgreSQL-Testcluster geprueft. Kein vorhandener
Firmenbestand wurde migriert. Aufgabenplanung, konfigurierbare Profilrechte,
JWT-/Gateway- und Web-/Desktop-/Telefon-Gesamtabnahme bleiben offen.

Der abschliessende Nachlauf besteht mit allen 152 Suiten / 1.223 Tests ohne
Auslassung; davon 126 gezielte Projektfaelle. Dazu 41 Projektservice-Tests
und zwei isolierte native PostgreSQL-Laeufe fuer den neuen Archiv-/Nachweis-
Vertrag. Import-/Inventar-/Scope-, Lint-/Typecheck- und Artefakt-Pruefungen
bleiben gruen. Die Quellenzuordnung bleibt unveraendert bei 114 Quellen und
70 unterschiedlichen Evidenz-Suiten; keine Testdatei wurde entfernt.

## Zentrale Projektteams vom 14.10.2026

Der zentrale Team-Reiter ersetzt die nur fluechtige Bearbeitung im Fenster.
Zuordnen, Entfernen und Wiederaufnehmen verwenden einen gespeicherten Stand
und ein unveraenderliches Aenderungsjournal. ADMIN/MANAGER verwalten alle
Zuordnungen eines Projekts; USER sehen nur sich selbst. Die Mitgliedschaft
vergibt keine weiteren Profil-/Finanzrechte. Statistikversion 2 zaehlt aktive
Zuordnungen, ohne daraus Kapazitaeten oder Baufortschritt abzuleiten.
Siehe [Vertrag und Einfuehrungsgrenzen](PROJECT_DETAILS_CONTRACT.md#zentrale-projektteams-vom-14102026).

Nachgewiesen: alle 153 Beta-Suiten / 1.253 Tests, 51 Projektservice-Tests,
zwei isolierte native PostgreSQL-Laeufe. Produktumfang: 115 Quellen und
71 unterschiedliche Evidenz-Suiten. Lint-/Typecheck-/Scope-, Import-/Inventar-
und Artefakt-Pruefungen bestehen; kein vorhandener Firmenbestand migriert
oder Installer erneuert. Zentrale Aufgaben-/Gantt-/Kapazitaetsplanung und
JWT-/Web-/Windows-/Telefon-Gesamtabnahme bleiben offen.

## Zentrale Aufgaben und Puffer vom 14.10.2026

Gespeicherte Projektaufgaben haben echte Termine, Kalendertagspuffer, aktive
Projektteam-Zustaendigkeiten und versionierte Status-/Planaenderungen mit
unveraenderlicher Historie. ADMIN/MANAGER planen; USER sehen und bearbeiten
nur den offenen Status eigener Aufgaben. Eigene wiederholungssichere
Anlageschluessel, typisierte Sitzungsentwuerfe, Schliessen-Rueckfrage und
Kontowechselschutz verhindern stille Eingabeverluste und doppelte Anlage.
Die bisherigen Aufgaben-/Gantt-Einstiege fuehren in diese zentrale Ansicht.

Plan und Puffer erscheinen getrennt im einfachen Zeitstrahl. Noch keine
Vorgaengerbeziehungen, Arbeitskalender, automatische Terminverschiebung,
Kapazitaetspruefung oder vollstaendiges Gantt. Statistikversion 3 liefert
Aufgabenanzahlen und einen gleichgewichteten Erledigungsanteil; gemessener
Baufortschritt bleibt ohne Quelle `null`.
[Vertraege und Grenzen](PROJECT_DETAILS_CONTRACT.md#zentrale-aufgaben-und-puffer-vom-14102026).

Alle 155 Beta-Suiten / 1.295 Tests bestehen ohne Auslassungen, darunter acht
gezielte Projektsuiten / 198 Tests. Dazu 61 Projektservice-Tests und zwei
eigene native PostgreSQL-Laeufe; Testcluster und synthetische Daten entfernt.
Produktzuordnung: 117 Quellen / 73 unterschiedliche Evidenz-Suiten;
80 Legacy-Suiten bleiben separat. Kein vorhandener Firmenbestand migriert,
kein normaler Build oder Installer erneuert. JWT-/Gateway-, reale Web-/
Windows-/Telefon- und Firmen-Upgrade-/Restore-Abnahme bleiben erforderlich.

## Aufgaben-Vorgaenger und Terminkonflikte vom 14.10.2026

Vorhandene Aufgaben-API/-Oberflaeche sind um ausdrueckliche Ende-zu-Anfang-
Vorgaenger erweitert. Die Planpruefung nutzt den Folgetag nach Vorgaengerende
inklusive Puffer; Termine werden nicht automatisch verschoben. Offene oder
stornierte Voraussetzungen sperren In Arbeit/Erledigt. Selbst-/Kreisverweise,
fremde Firmen/Projekte und unberechtigte Aenderungen werden abgewiesen.
Mitarbeiter erhalten nur die aggregierten Voraussetzungen eigener Aufgaben,
keine fremden Aufgabendetails. Verknuepfungen sind versionierte Planpflege
mit Grund; Entwuerfe sichern die Auswahl und pruefen den aktuellen Graph.
[Vertrag und Abnahmegrenzen](PROJECT_DETAILS_CONTRACT.md#aufgaben-vorgaenger-und-terminkonflikte-vom-14102026).

Alle 155 Beta-Suiten / 1.315 Tests bestehen ohne Auslassungen. 20 neue Faelle
erweitern vorhandene Suiten; keine Auswahl wurde ersetzt oder entfernt.
Dazu 68 Projektservice-Tests und zwei abschliessende eigene native
PostgreSQL-Laeufe, deren Testcluster entfernt sind. Produktumfang unveraendert
117 Quellen / 73 unterschiedliche Evidenz-Suiten, 80 Legacy-Suiten separat.
Aufgabenlisten-Vertrag Version 2, Statistikversion 3. Keine vorhandene Firma
migriert oder normales Build-/Installer-Paket erneuert. Arbeitskalender,
automatische Planung, kritischer Pfad, Kapazitaeten und reale Mehrgeraete-/
JWT-/Firmen-Upgrade-/Restore-Abnahme bleiben offen.

## Projekt-Arbeitskalender vom 14.10.2026

Zentraler Wochenkalender mit ausdruecklich arbeitsfreien/zusaetzlichen
Arbeitstagen, eigener Versionspruefung und unveraenderlicher Historie ist
angebunden. Aufgaben waehlen Kalender-/Arbeitstage bewusst; alte Aufgaben
bleiben Kalendertagsplaene. Arbeitstagspuffer und naechster Vorgaengerstart
werden berechnet, freie Start-/Endtage markiert, Termine nicht verschoben.
SELF sieht nur den gemeinsamen Kalender ohne Management-Aenderungsgruende.
Sitzungsentwuerfe, Schliessen-Rueckfrage und sichere Behandlung von
Aktualisierungsfehlern sind direkt in der Aufgaben-Suite geprueft.
[Vertrag und Grenzen](PROJECT_DETAILS_CONTRACT.md#projekt-arbeitskalender-vom-14102026).

Alle 155 Beta-Suiten / 1.339 Tests bestehen ohne Auslassungen. 24 neue Faelle
erweitern vorhandene Suiten, darunter Kalenderoberflaeche mit echten scoped
Hooks. Drei gezielte Suiten / 102 Tests, 77 Projektservice-Tests und drei
eigene native PostgreSQL-Laeufe bestehen. Testcluster wurden entfernt.
Produktumfang: 118 Quellen / 73 unterschiedliche Evidenz-Suiten, Import-
Closure 384 Quellen, weiterhin 80 separate Legacy-Suiten. Aufgabenlisten-
Version 3, Statistikversion 3 unveraendert. Keine vorhandene Firma migriert
oder normales Build-/Installer-Paket erneuert.

Offen: automatischer gesetzlicher Feiertagsimport, Schichten, persoenliche
Abwesenheiten, geplante Stunden/Kapazitaet, automatische Planung/kritischer
Pfad und gemessene Bauleistung. Echte JWT-/Web-/Windows-/Telefon-, fachliche
Planungs- sowie Firmen-Upgrade-/Restore-Abnahme sind nicht durch die
synthetischen Pruefungen ersetzt.

## Planstunden und firmenweite Kapazitaeten vom 14.10.2026

Zentrale Aufgaben haben nullable minutengenaue Planstunden. Die neue
Team-Kapazitaetsansicht vergleicht die bekannte Last aus allen offenen
Firmenprojekten mit ausdruecklichen firmenweiten Tagesbudgets je Mitarbeiter.
Datumsausnahmen ersetzen das Wochenbudget; fehlende Budgets/Planstunden
bleiben sichtbar unbekannt. Die Rechnung verteilt Minuten gleichmaessig
auf den gesamten Aufgabenzeitraum, beachtet dessen Kalender und addiert
Puffer nicht als Arbeit. Tagesueberlastung wird nicht mit anderen freien
Tagen verrechnet. SELF bleibt auf eigene aggregierte Zahlen beschraenkt.
[Vertrag und Grenzen](PROJECT_DETAILS_CONTRACT.md#planstunden-und-firmenweite-kapazitaeten-vom-14102026).

Die zwei neuen Quellen und zwei direkten Suiten sind einzeln zugeordnet:
120 Quellen / 75 unterschiedliche Evidenz-Suiten, Import-Closure 386 Quellen,
157 verbindliche und unveraendert 80 separate Legacy-Suiten. Alle 157 Suiten /
1.384 Tests bestehen ohne Auslassungen, davon 45 neue Faelle. Sechs gezielte
Frontend-Suiten / 167 Tests, 91 Projektservice-Tests samt erweitertem Typecheck
und vier eigene native PostgreSQL-Laeufe bestehen. Der letzte Native-Lauf
enthaelt optimierte Minutenverteilung und gebuendeltes Kalender-Laden.
Eigene Cluster und synthetische Daten wurden entfernt. Keine bestehende
Firma migriert oder normales Build-/Installer-Paket erneuert.

Aufgabenlisten-Vertrag jetzt Version 4, Kapazitaetsvertrag Version 1 und
Statistikversion 3 unveraendert. Offen bleiben genaue Schichten/Stundenbloecke,
Maschinen, historische Personalverfuegbarkeit, Plan-Ist-Abgleich, automatische
Terminplanung/kritischer Pfad, gemessene Bauleistung sowie fachliche und
reale JWT-/Web-/Windows-/Telefon-/Firmen-Upgrade-/Restore-Abnahme. Explizite
Produktzuordnung und synthetische Tests sind keine Release-Freigabe.

## Projekt-Stundenbudget und Ist-Zeit vom 15.10.2026

Gemeinsamer nur lesender Web-/Desktop-Baustein fuer aktuelles gesamtes
Aufgabenbudget gegen freigegebene zentrale Projektzeit. Fehlende Schaetzungen
bleiben unbekannt, offene Zeiten separat und Stornos ausgeschlossen. Monats-
nachweise werden nach Leistungsdatum mit den Gesamtsummen abgestimmt. Kein
Soll bis heute, Baufortschritt, automatisches Aufgaben-Matching, Angebots-
baseline, historischer Monatsabschluss oder verbleibender Arbeitsaufwand.
[Vertrag und Grenzen](PROJECT_DETAILS_CONTRACT.md#projekt-stundenbudget-und-freigegebene-ist-zeit-vom-15102026).

Zwei neue Quellen und direkte Suiten sind einzeln zugeordnet: 122 Quellen /
77 unterschiedliche Evidenz-Suiten, Import-Closure 388 Quellen, 159 Beta-Suiten
und unveraendert 80 separate Legacy-Suiten. Sechs gezielte Frontend-Suiten /
142 Tests, 101 Projektservice-Tests samt erweitertem Typecheck und ein eigener
nativer PostgreSQL-Lauf bestehen. Cluster und synthetische Daten entfernt.
Rollen-/Firmen-/Benutzer-/Projektbindung, Cache-Erneuerung nach bestaetigten
Task-/Zeit-Aenderungen und alte Callback-/Kontokontexte werden direkt geprueft.

Eigener Stundenvertrag Version 1; Aufgabenlisten-Version 4, Kapazitaetsvertrag
Version 1 und Statistikversion 3 unveraendert. Kein neues Datenbankschema,
keine vorhandene Firma migriert, kein normales Build-/Installer-Paket erneuert.
Offen: ausdrueckliche Aufgaben-Ist-Verknuepfung, eingefrorene Planbasis,
Restprognose, echte JWT-/Web-/Windows-/Telefon-, fachliche Stunden-/Kosten-
und Firmen-Upgrade-/Restore-Abnahme. Kein Marktreifeversprechen.

Abschliessender Gesamtlauf: alle 159 verbindlichen Beta-Suiten / 1.433 Tests
ohne Auslassungen bestanden. 49 neue Faelle gegen den vorherigen Stand.
Lint-/Typecheck-/Scope-, Produkt-/Import-/Inventar- und Artefaktpruefungen
bestehen; keine reale Mehrgeraete- oder Firmen-Upgrade-Abnahme daraus ableiten.

## Ausdrueckliche Aufgaben-Zeitzuordnung vom 15.10.2026

Neue Arbeitszeiten koennen bewusst einer Aufgabe desselben Firmenprojekts
zugeordnet werden. Quelle bleibt unveraenderlich, Korrektur ueber Storno und
Neuerfassung. Historische Zeiten bleiben unzugeordnet. Aufgabenstunden stimmen
sichtbare, unzugeordnete und nach Neuzuordnung undurchsichtig ausserhalb der
aktuellen SELF-Sicht liegende eigene Zeiten genau ab. Kein automatisches
Matching, Baufortschritt, historische Planbasis oder Restaufwandsprognose.
[Vertrag und Grenzen](PROJECT_DETAILS_CONTRACT.md#ausdrueckliche-aufgaben-zeitzuordnung-vom-15102026).

124 Produktquellen / 79 unterschiedliche Evidenz-Suiten, Import-Closure
390 Quellen; zusaetzlich angepasstes Arbeitszeit-Testfixture in der Basisliste.
Alle 161 Beta-Suiten / 1.481 Tests bestehen ohne Auslassung, 48 neue Faelle;
80 Legacy-Suiten bleiben separat. Sieben gezielte Suiten / 161 Tests,
111 Projektservice-Tests samt erweitertem Typecheck und zwei eigene native
PostgreSQL-Laeufe bestehen. Letzter Native-Lauf enthaelt gleichzeitiges
Replay mit genau einem Datensatz. Cluster und synthetische Daten entfernt.

Erfassungs-UI mit expliziter Aufgabenwahl, typisiertem scoped Draft und
erhaltenem Anlageschluessel bei unbestaetigter Anlage ist ADMIN/MANAGER
vorbehalten. Mitarbeiter-Handy-Selbstbedienung bleibt eigener naechster Schritt.
Finanzielle Arbeitszeitliste Version 2, SELF-Liste unveraendert Version 1
ohne Aufgaben-ID/Kosten; eigener Aufgabenstundenvertrag Version 1.
Additive Migration ist keine bestehende Firmenfreigabe. Backend/Client
koordiniert einfuehren. Keine vorhandene Firma migriert, kein normales
Build-/Installer-Paket erneuert; reale JWT-/Web-/Windows-/Telefon- und
Firmen-Upgrade-/Restore-Abnahmen bleiben offen.

## Eigene Mitarbeiter-Zeiterfassung vom 16.10.2026

Zwei konkrete Produktquellen und zwei direkte Suiten kommen hinzu; keine
Legacy-Suite entfernt. Aktuell 126 Produktquellen / 81 unterschiedliche
Evidenz-Suiten, Import-Closure 392 Quellen, 163 verbindliche Beta-Suiten und
unveraendert 80 separate Legacy-Suiten. Backend-Pfad ist einzeln im separaten
Changeset zugeordnet. [Vertrag und Grenzen](PROJECT_DETAILS_CONTRACT.md#eigene-mitarbeiter-zeiterfassung-vom-16102026).

Aktive USER erhalten eigene Projektzeiterfassung und begruendetes Storno nur
offener eigener Nachweise. Kostenfreie strikte SELF-Projektion, aktuell eigene
Aufgabenwahl, aktive Mitgliedschaft fuer jede neue USER-Buchung. Historie und
identischer Replay bleiben nach Entfernung/Archiv erhalten. Unklare Anlage
bewahrt unveraenderlichen Inhalt/Schluessel, Storno Grund/Version; Sitzungs-
entwuerfe sind weder dauerhafte Sicherung noch Offline-Synchronisation.
Responsive Karten/Bedienelemente sind Quellcode, keine echte Telefonabnahme.
Reale JWT-/Web-/Windows-/Telefon- und Firmen-Upgrade-/Restore-Abnahme, Planbasis
und Restaufwandsprognose bleiben offen. Kein normales Build-/Installer-Paket
erneuert, keine bestehende Firma migriert oder externe Beta veroeffentlicht.

Alle 163 Beta-Suiten / 1.540 Tests ohne Auslassung bestehen (59 neue Faelle),
vier gezielte Suiten / 127 Tests, 116 Projektservice-Tests und erweiterter
Typecheck. Ein erfolgreicher eigener nativer PostgreSQL-Lauf mit synthetischen
Daten prueft persoenliche Rechte/Projektion/Replay/Storno und bestehende
Upgrade-/Quellschutz-/Planungssicherungen; Testcluster entfernt. Produkt-/
Import-/Inventar-, Scope-/Lint-, beide Changeset-Diff- und Artefaktchecks sowie
lesender Release-Dokumentabgleich mit zehn Schutztests bestehen. Installer,
Metadaten, Renderer und normale app.asar bleiben SHA256-unveraendert. Keine
Dateien vorgemerkt/committet; daraus folgt keine echte Benutzerabnahme.

## Praxispruefung vom 16.10.2026

Inventar unveraendert 126 Quellen / 81 Evidenz-Suiten, Import-Closure 392,
163 Beta-Suiten und 80 separate Legacy-Suiten. Alle 1.543 Beta-Tests sowie
117 Projektservice-Tests bestehen. Allgemeine USER-Projektantworten entfernen
Budgets/Finanzrelationen per Feldliste; UI zeigt keine Finanzkarten oder
Rechnungserzeugung. Automatische Fenster und Projektreiter passen nach
Handy->Desktop-Wechsel wieder zur verfuegbaren Breite.

Echte lokale JWT-/Gateway-/Browser- und separate Windows-Electron-Laborpruefung
mit Wegwerfdaten bestanden: eigene Erfassung/Storno, Leitungsfreigabe, A/B-
Kontowechsel, scoped Entwurf, Antwortverlust nach Commit ohne zweite Buchung,
Viewportwechsel, Neustart/Sitzung. [Pruefumfang und verbleibende Grenzen](PROJECT_DETAILS_CONTRACT.md#praxispruefung-und-projekt-finanzschutz-vom-16102026).
Testkonten/-datenbanken/-profile entfernt. Nur getrenntes lokales Testpaket
erneuert; normaler Installer und Veroeffentlichung unangetastet. Physisches
Telefon/Touch, reale Firmenkopie/Upgrade/Restore und kaufmaennische Abnahme,
historische Planbasis und Restaufwandsprognose bleiben offen.

## Zentrale Kunden-/Dokumentenansichten vom 16.10.2026

Eine genaue neue Quelle CentralCompanyData und eine direkte Suite: jetzt 127
Produktquellen / 82 unterschiedliche Evidenz-Suiten, 165 verbindliche Beta-Suiten
mit 1.587 bestandenen Tests; 80 Legacy-Suiten unveraendert separat. Importclosure
391. API-Routen lesen echte zentrale Kunden/Belege statt lokaler Entity-Listen,
aktive AuthContext-Rolle und Firma bestimmen den Zugang. Fokussierter bestehender
Admin-Kundeneditor mit unveraenderter Server-Schreibfreigabe und Revision;
reiner geteilter Dokumenteneingang ohne Einkaufsaktions-Duplikate.
Offline/Altdaten bleiben erhalten, keine automatische Firmenmigration.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#zentrale-kunden-und-dokumente-nachlauf-vom-16102026).

## Belegeingang-Suche und Aktionsgruppen vom 16.10.2026

Gemeinsames darstellendes DocumentInboxPanel plus direkte Suite neu exakt
zugeordnet: 128 Quellen / 83 unterschiedliche Evidenz-Suiten, 166 verbindliche
Beta-Suiten / 1.617 bestandene Tests. 80 Legacy-Suiten weiter separat. Import-
Closure 392. 30 neue Faelle fuer Suche/Filter/Treffer/Fehler/Aktionsgruppen/
Schreibsperren/Quarantaene und explizit vom Workspace kontrollierte Filter.
Keine API-/Buchungs-/Normregel in das Panel verlagert. Metadaten-Laborfixtures
sind nur in streng benannter Wegwerfdatenbank erlaubt, kein neuer OCR-Nachweis.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#belegeingang-mit-suche-und-klaren-aktionen-nachlauf-vom-16102026).

## Serverweite Eingangssuche und Paging vom 16.10.2026

Ein genauer Suchhook und zwei direkte Suiten ergaenzen den Kandidaten auf
129 Quellen / 85 unterschiedliche Evidenz-Suiten; 168 Beta-Suiten mit 1.640
bestandenen Tests, 80 Legacy-Suiten separat. Importclosure 393 Quellen.
Vier neue Backend-Domaenentests und Procurement-Build bestanden. Such-Grenzen,
Cursor-/Seitenvalidierung, Abbruch/veraltete Antworten/alte Callbacks, bewusste
Nachlade-Wiederholung und korrekte Trefferstaende direkt geprueft. Neuer GET-
Endpunkt bleibt beim bestehenden Recht/Firmenkontext und ist kein DMS-/OCR-
Volltext oder kompletter Mailarchiv-Ausbau. Backend-Domaene und -Suite sind
separat zugeordnet. [Reales Labor und verbleibende Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#serverweite-belegsuche-und-nachladen-nachlauf-vom-16102026).

## Lesender Beleg- und Projektbezug vom 17.10.2026

Eine genaue Dialogquelle, eine Metadaten-API und zwei direkte Suiten ergaenzen
den Kandidaten auf 131 Quellen / 87 unterschiedliche Evidenz-Suiten und 170
verbindliche Beta-Suiten. Backend-Domaene, Router und fuenf direkte Tests sind
separat zugeordnet; Importclosure jetzt 395 Quellen. Kein neues Schema oder
Buchungsrecht. Der Eingang zeigt gespeicherte Einzel-/Sammelbeleg-Zuordnungen,
Firmenbestellungen ohne Projekt und fehlende Quellen nachvollziehbar. Nur
Admin/Projektleitung oeffnen die bereits vorhandene Einkaufs-Nachkalkulation.
[Umfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#beleg-und-projektbezug-nachlauf-vom-17102026).

Abschliessender Stand: 170 Suiten / 1.672 Tests gruen, fuenf Backendtests und
Procurement-Build bestanden. Echte Browser-/frisch gebaute separate Windows-
Probe mit Mehrprojekt-/Firmenanteilen und 1440/390-Pixel-Dialog bestanden;
Metadaten nur lesend, keine neue fachliche Freigabe. Normale Releaseartefakte
unveraendert; reale Firmen-/Lieferanten-/Telefonabnahme bleibt erforderlich.

## Lieferscheintyp und Aktionsstatus vom 17.10.2026

Vorhandene Quellen/Suiten erweitert, kein neuer Inventarpfad: 131 Quellen /
87 Evidenz-Suiten, 170 Beta-Suiten / 1.688 bestandene Tests; 80 Legacy-Suiten
weiter separat, Importclosure 395. 16 neue UI-Faelle und ein neuer Backend-
Suchtest fuer offene/uebernommene Lieferscheintypen, passende Aktionen und
erhaltene XML-Readonly-Pruefung. Bestehender GET-Filter deckt beide gespeicherten
Typen ab; keine Datenmigration und keine neuen Schreibrechte.
[Befund und reales Labor](DIALOG_FENSTER_UND_ENTWUERFE.md#lieferscheintyp-und-passende-belegaktionen-nachlauf-vom-17102026).

Reale Browser- und frisch gebaute separate Windows-Probe bestanden, einschliesslich
Neustart und 390-Pixel-Filteransicht; keine Geschaefts-API-Mutation im Tourteil.
Typen-/Aktionskorrektur ist keine fachliche OCR-, Norm- oder Firmenabnahme.
Regulaere Releaseartefakte bleiben unveraendert, keine Veroeffentlichung.

## Wareneingangsfenster und Restmengen vom 17.10.2026

Bestehende zwei Dialog-/Zuordnungsquellen und ihre zwei Suiten erweitert;
keine neue Inventardatei. 170 Suiten / 1.712 Tests gruen, 24 neue Faelle,
37 gezielte Tests; Produktinventar weiterhin 131 Quellen / 87 Evidenz-Suiten.
Reale Browser-Einzel-/Sammelbelegprobe mit lokaler deutscher Scan-OCR,
Fenster-Reflow, Schliessschutz, bewusster Buchung und atomarem Rollback bestanden.
Keine Migration, Preisaufnahme oder Norm-/Firmenfreigabe. Backendrechte,
Hash-/Versions-/Duplikatspruefungen bleiben bestehen.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#wareneingangsfenster-und-restmengen-nachlauf-vom-17102026).

Finaler Quellstand erneut 170 Suiten / 1.712 Tests gruen; Browser und frisch
gebautes separates Windows-Paket bestehen je beide OCR-/Wareneingangsszenarien
mit Buchungs-/Schliessschutz und Fenster-Reflow. Normale Releaseartefakte
unveraendert; keine Veroeffentlichung oder pauschale Firmen-/OCR-Freigabe.

## Eingangsrechnungsfenster vom 17.10.2026

Bestehende Dialogquelle/Evidenzsuite und vorhandenes Labor erweitert, kein
neuer Inventarpfad. Weiterhin 131 Quellen / 87 Evidenz-Suiten, 170 Beta-Suiten,
80 separate Legacy-Suiten, Importclosure 395. 38 direkte Dialogfaelle (30 neu),
erster kompletter Lauf mit 1.742 Tests bestanden. Fenster-Reflow, klare Trennung
von Erkennung/Abgleich/Uebernahme, keine automatische Freigabe/Zahlung,
Schliess-/Unsicherheits-/Belegwechselschutz und vollstaendige ausgewaehlte
Bestellrevisionen fuer Nebenkosten. Kein Schema-/Serverrechte-/Steuerfallwechsel.
[Nachweis und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#eingangsrechnungsfenster-nachlauf-vom-17102026).

Finaler Stand erneut 170 Suiten / 1.742 Tests ohne Auslassung bestanden;
Browser und final gebautes separates Windows-Paket bestehen OCR und XML
mit Fensterpruefung/Busy-Schutz, Windows auch mit Neustart/Sitzungsrestore.
Normale Releaseartefakte unveraendert, Labordaten bereinigt, kein Release.

## Rechnungsabgleich nach Uebernahme vom 17.10.2026

Bestehende Ansicht, Clienttyp, Evidenzsuite und Labor erweitert; kein neuer
Inventarpfad. Weiter 131 Quellen / 87 Evidenz-Suiten, 170 Beta-/80 Legacy-Suiten,
Importclosure 395. 1.763 Tests bestanden, 33 Dialogfaelle mit 21 neuen Tests.
Read-only-Fenster mit Mengen-/Preiskarten und bislang ungenutzter bestehender
Serversummenpruefung. Kein Browser-Neuberechnen, keine neue Servermutation,
keine automatische Freigabe/Zahlung. Summenwiderspruch bleibt auch bei passendem
Mengen-/Preisstatus klar erkennbar. Waehrungs-/Datenluecken nicht erfunden.
[Nachweis und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#rechnungsabgleich-nach-uebernahme-nachlauf-vom-17102026).

Abschliessend Browser- und frisch gebaute separate Windows-Scan-/XML-Proben
mit rein lesendem Abgleichteil und echtem Summenwiderspruch bestanden,
Windows inklusive Neustart. Normaler Installer/Metadaten/Renderer/asar bleiben
SHA256-identisch. Labor bereinigt, Supabase mit Backup gestoppt; kein Release.

## Bestellbelege und Lieferanten-AB vom 17.10.2026

Bestehende Dialog-/Test-/Laborquellen erweitert, kein neuer Inventarpfad.
Weiter 131 Quellen / 87 Evidenz-Suiten, 170 Beta-/80 separate Legacy-Suiten,
Importclosure 395. 1.789 Tests bestanden, 37 Dialogfaelle (26 neu).
Gemeinsames Fenster, positionsgenaue Vergleiche, Abweichungen ohne automatische
Bestellaenderung, Schliess-/Ungewissheits-/Belegwechselschutz. Firmen-/Projekt-
bestellungen aus Datei bleiben bewusst zu bestaetigen; keine neue Servermutation.
Neue UI-Laborprobe mit explizitem Opt-in, nicht in fremde Kernlaeufe eingeschoben.
[Pruefumfang und Grenzen](DIALOG_FENSTER_UND_ENTWUERFE.md#bestellbelege-und-lieferanten-ab-nachlauf-vom-17102026).

Browser und final gebautes separates Windows-Paket bestehen die explizite
PDF-UI-Probe inklusive vorhandener API-Schutzproben. Windows-Neustart und
Sitzungsrestore gruen; normale Releaseartefakte unveraendert. Labor bereinigt,
Supabase mit Backup-Volumes gestoppt. Keine Veroeffentlichung/Firmenfreigabe.

</details>
