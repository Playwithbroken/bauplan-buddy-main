# Kalkulation: Firmenwissen statt unbelegter Preisraten

Grundvertrag: 05.10.2026. Fortschreibung: 01.11.2026.
Entwicklungs- und Prüfplan, keine Markt-/Produktionsfreigabe.

## Firmenkatalog, Lohngruppen, Kunden-LV und Diktieren: Ausbau vom 30.10.2026

Der bestaetigte Produktauftrag ist ein gemeinsamer, firmengetrennter Ablauf:
PDF/X83 oder gesprochene Anweisung -> passende LV-/Firmenposition -> gepruefter
Mengen-/Kostenansatz -> Angebots- oder Rechnungsentwurf. Die installierte
Version, lokaler Entwicklungsstand und angebundene Firmenbestandsdaten sind
getrennt abzunehmen. Aktuelle ausgefuehrte Nachweise stehen in BETA_TEST_GATE.md.

| Baustein | Gepruefter Bestand | Verbleibender Ausbau |
| --- | --- | --- |
| Firmenpositionen | Zentrales CommercialPositionTemplate mit Material, Lohn, Transport, Pauschale, Reparatur; Belegtext, Verkaufspreis und interne Selbstkosten getrennt. Auswahl in Angebot, Rechnung, Arbeitszettel und jetzt auch im zentralen Kalkulationsassistenten. | Ausdrueckliche zeitliche Preisgueltigkeit, freigegebene Preisquellen und zentral gespeicherte Kalkulationsherkunft. |
| Lohngruppen | Mehrere Stundenpositionen und manuelle interne Lohnkosten sind moeglich; zentral jetzt eigener interner Lohnsatz je Position, leer erbt den gemeinsamen Entwurfssatz. | Eigene freigegebene Gruppen/Ansaetze fuer Helfer/Geselle/Meister, Werkstatt/Montage; Kosten-/Verkaufssatz, Lohnnebenkosten, Gueltigkeit, Aenderungshistorie und Rechte. Keine erfundene Tarifdatenbank. |
| Material | Wiederverwendbare Firmenpositionen mit Einheit, Verkaufs-/Selbstkostenpreis. | Materialguete/Abmessungen, Lieferantenartikel, Preisbasis und Umrechnung, Verschnitt, Preisquelle/-datum/-gueltigkeit und kontrollierter Lieferantenpreisimport. |
| Leistungsrezepte | Lokale Material-/Zeit-/Geraete-/NU-Ansaetze und historische Vergleichspreise. | Zentral versionierte Komponentenrezepte, Mengenbezug, getrennte einmalige Ruest-/Frachtkosten und eingefrorener Kalkulationsnachweis. |
| Kunden-LV | Import mit Originaldatei und Prüfsumme, PDF-Seite oder GAEB-OZ, Positionsprüfung, Suche und Originalvorschau. Bildseiten in PDF-LVs können im zentralen Import lokal ausgelesen und am Original geprüft werden. | Mit realen Kunden-LVs und unterschiedlichen Scanqualitäten abnehmen. |
| Diktieren | Alter Sprachbaustein nur im getrennten FieldWorker-Bereich; enthaelt Demoersatz und ist fuer Rechnungen ungeeignet. | Echte Spracherkennung mit klaren Fehlern, strukturierter Vorschau und Rueckfragen; keine erfundenen Ersatztexte und kein automatischer Versand/Buchen. |

### Freiwilliger Einstieg und weniger Stammdateneingabe

Nach der Firmenpruefung kurz fragen: spaeter starten, Kunden, Lieferanten
oder Material/Lohn/Transport vorbereiten. Keine zusaetzliche Pflichtstrecke.
Erst nach bestaetigter Speicherung der eigenen Firma in den gewaehlten
Bereich wechseln; Kunde oder Position dort bewusst anlegen. Meister/Geselle
zunaechst als Stundenposition mit eigenem Verkaufs- und Selbstkostensatz,
Transport als Stunden-/Kilometer-/Pauschalposition nach eigener Preisbasis.
Keine erfundenen Marktpreise, keine vollstaendige Lohngruppenverwaltung behaupten.

Erste Umsetzung: freiwillige Auswahl im letzten zentralen Einrichtungsschritt
mit Erklaerung des jeweiligen Bereichs. Auswahl wird nicht als Firmenstammdatum
gespeichert. Der lokale Modus verspricht keinen zentralen Katalogzugriff.

E-Mail-Starthilfe in der zentralen Kunden-/Lieferantenverwaltung:
zunaechst den bereits geladenen eigenen Bestand inklusive Ansprechpartner
nach gleicher E-Mail durchsuchen. Name, Anschrift, Nummer und Status als
Hinweis anzeigen; mehrere Treffer bleiben mehrdeutig. Bestand filtern statt
ungefragt verbinden, neu anlegen oder aktuelle Eingaben ueberschreiben.
Andere Adressen derselben Domain sind kein Identitaetsnachweis. Fehlender
Treffer bedeutet nur: nicht im geladenen Bestand gefunden.

Erste Umsetzung fuer **neue** Kontakte: eingefuegte Textsignatur lokal in
Vorschlaege fuer Firmenname, E-Mail, Telefon, Webseite und einfache Anschrift
zerlegen. Jeder Vorschlag zeigt Fundstelle und Zeilen. Firmenname nur aus
expliziter Firmenzeile oder erkannter Rechtsform, nicht aus der Mailadresse;
Ansprechpartner als voller Name nur fuer das Lieferantenfeld. Unbekannte
Formate bleiben manuell. Keine HTML-/Datei-/Visitenkarten- oder Postfachanalyse.

Mehrere Treffer bleiben ungewaehlt; eindeutige Angaben werden lediglich in
der Vorschau vorausgewaehlt. Erst nach Pruefung ergaenzt eine bewusste Aktion
leere Formularfelder. Formular-, Quelltext-, Auswahl- und Landaenderungen
heben die Prueffreigabe auf. Bereits gefuellte Angaben bleiben erhalten.
Anschrift nur aus direkt benachbarten Strassen-/fuenfstelligen PLZ-Ortszeilen
als zusammengehoeriger Block; kein Zusammenfuegen getrennter Firmenadressen.
Bei fehlendem Land muss der Ländercode ausdruecklich ergaenzt werden. Eine
bereits teilweise gefuellte Rechnungsanschrift wird insgesamt nicht ersetzt.
Lieferantenanschriften bleiben mehrzeilig. Keine Signatur kann Bank-/Steuer-
oder Identitaetsdaten bestaetigen; diese werden hier nicht uebernommen.

Vorschau und Uebernahme legen keine Stammdaten an. Erst die normale Kunden-/
Lieferantenanlage speichert nach bewusster Nummern-/Formularpruefung. Quelltext,
Fundstellen und Pruefflag gelangen nicht in den kommerziellen API-Datensatz;
keine unbelegte Herkunfts-/Verifizierungsbehauptung. Originaltext kann im
bestehenden kontogetrennten Dialog-Zwischenentwurf bleiben, Prueffreigabe nicht.
Keine Uebernahme in vorhandene Partnerbearbeitung, Artikel oder Schreibschutz.
Bestehende Firmen-/Partnerdaten und Beleg-Snapshots behalten ihre Werte.

Externe Firmendatenanreicherung bleibt ein eigener spaeterer Anschluss:
ausdrueckliche Suche, Quellenlink/-datum, Auswahl bei mehreren Rechtstraegern,
Abgleich mit manuell bestaetigten Register-/Firmenangaben. Keine Firma aus
einer privaten E-Mail oder gemeinsam genutzten Domain erraten. Offizielles
Registerportal bleibt der vereinbarte kostenfreie Einstieg; automatische
Anbieter brauchen zuvor Daten-/Kostenvertrag. Postfachzugriff nur nach
bewusster Verbindung, keine versteckte Postfachsuche und keine Kundendaten
an externe Dienste allein beim Tippen. Externe URLs serverseitig nur mit
geprueften Netz-/Weiterleitungsgrenzen abrufen; kein beliebiger URL-Abruf.

Abnahme: keine Kontoueberschneidung, keine stille Dublette/Zusammenfuehrung,
mehrdeutige Treffer sichtbar, private Mail/fehlende Daten/abgebrochene Suche
ohne Ersatzdaten; Web und Windows sowie Fehler vor/nach Firmenspeicherung.
Breitere Signatur-/Adressformate, Visitenkarten-/Dateiimport, Postfachanschluss
und externe Firmensuche bleiben **offen**; die lokale Textvorschau ersetzt
keine Register- oder Identitaetspruefung.

### Kontakthinweise vor Neuanlage: 01.11.2026

Neue Kunden-/Lieferantenentwuerfe werden nach manueller Eingabe und nach
Signaturuebernahme gegen die geladenen eigenen Stammdaten verglichen.
Gleiche vollstaendige E-Mail inklusive Ansprechpartner, gleicher Firmenname
oder gleicher Name mit vollstaendiger Anschrift liefern pruefbare Hinweise.
Keine Schlussfolgerung aus gemeinsamer Maildomain, Telefonnummer oder
Anschrift allein. Kunde, Lieferant und Einkaufs-Lieferant bleiben als
unterschiedliche Rollen/Datensaetze sichtbar; nichts wird zusammengefuehrt.
Gesperrte/archivierte Eintraege nicht ausblenden. Nummer, Name, Rolle, Status,
Anschrift und Treffergrund zeigen. Eintrag pruefen oeffnet eine lesende Ansicht
des geladenen Datensatzes, ohne das aktuelle Formular zu ersetzen. Auch ein
Lieferanten-Partner ohne Kundenrolle kann gelesen werden; daraus entsteht
kein Bearbeitungszugang oder eine automatische Rollenaenderung.

Bei Treffern bleibt die neue Anlage gesperrt, bis die Person die Hinweise
geprueft und eine zusaetzliche Anlage bewusst bestaetigt hat. Formulareingaben
oder geaenderte geladene Trefferrevisionen heben die Bestaetigung auf. Die
normale Nummern-/Feldpruefung bleibt erhalten; auch direktes Formular-Submit
ohne Bestaetigung wird abgefangen. Review ist keine neue Identitaetsbehauptung,
wird nicht im Stammdatensatz gespeichert und nicht als Dialogfreigabe
wiederhergestellt. Vorhandene Partnerbearbeitung, Preis-/Statusaenderungen,
Artikel und Schreibschutz erhalten keine neue Anlagepflicht.

Umfang: lokale Hinweise aus dem vorhandenen geladenen Datenstand, kein
serverweiter Dublettenschluessel. Eine gemeinsam genutzte Mailadresse oder
ein gleicher Name darf nicht als globale Eindeutigkeit erzwungen werden.
Ein anderer Nutzer kann zwischen Laden und Speichern neue Kontakte anlegen.
Aktuelle serverseitige Vorpruefung/Konkurrenzfaelle mit bewusst erlaubten
Ausnahmen bleiben ein eigener Datenvertrag; keine neue Unique-Constraint
auf E-Mail, keine automatische Verknuepfung oder Firmenmigration.

### Gespeicherten Kontakt ansehen und zum Entwurf zurueck: 01.11.2026

Treffer und Bestandseintraege oeffnen dieselbe lesende Detailansicht. Alle
geladenen Anschriften, getrennt nach Rechnungs-/Lieferanschrift/Firmensitz,
und Ansprechpartner bleiben sichtbar. Zurueck stellt keine Daten neu her:
das begonnene Formular samt Signaturvorschau bleibt waehrenddessen in derselben
geoeffneten Maske erhalten. Ansehen ist weder eine Uebernahme noch eine
Dublettenbestaetigung. Bei geaenderten geladenen Daten wird der aktuelle
Datensatz gezeigt; ein verschwundener Eintrag bekommt keine alte Ersatzansicht.

Die Stammdatenmaske ist jetzt auch frei in der Groesse veraenderbar. Die neue
Kontaktansicht ordnet Anschriften/Ansprechpartner nach der tatsaechlichen
Fensterbreite an, auch bei unveraendert grossem App-Fenster.
Im gemeinsamen Dialogbaustein haben Maximieren und Minimieren Vorrang vor
manuell gesetzten Normalmassen; Wiederherstellen nutzt die vorherigen Masse.
Groessen und Positionen wechseln ohne CSS-Zwischenanimation, damit die
Bildschirmbegrenzung keine animierten Zwischenmasse zur neuen Vorgabe macht.

Ersetzt ein Wechsel die begonnenen Neuanlagewerte, muss er bewusst bestaetigt
werden: andere Stammdatenart oder bestehende Partnerbearbeitung. Auch eine
bisher nur eingefuegte Signatur zaehlt als Eingabe. Vor einer gueltigen Preis-/
Statusspeicherung mit noch offenen Neuanlagewerten wird auf deren Verwerfen
hingewiesen; Ablehnen schreibt nichts. Abbrechen einer solchen Aktion erhaelt
Formular und Signatur. Die Detailansicht selbst braucht keine Rueckfrage.
Browser-Dismiss und Modelllogik geprueft; physische native Dialogschaltflaechen
bleiben eine gesonderte Windows-Abnahme.

Umfang ist der Ansichtswechsel in derselben laufenden Maske, kein neuer
dauerhafter Backup-/Synchronisationsvertrag. Keine Kontaktverknuepfung,
automatische Uebernahme, Datenaenderung oder neue Serverberechtigung.

### 1. Erster nutzbarer Anschluss an den bestehenden Katalog

Kalkulationsassistent: ausgewaehlte aktive Firmenpositionen als neue Position
vorbereiten, vorhandene Eingaben erhalten und Belegtexte/Verkaufspreis von
internen Kosten trennen. Eigener interner Lohnkostensatz je Position;
leer bedeutet weiterhin den gemeinsamen Entwurfssatz verwenden. Alte
Zwischenentwuerfe bleiben lesbar. Noch keine vollstaendige Lohngruppen-
Stammdatenverwaltung oder automatische Uebernahme interner Katalogkosten.

Im Entwicklungsstand umgesetzt: **Angebote -> Kalkulation -> Firmenkatalog
oeffnen**. ADMIN/MANAGER koennen aktive Firmenpositionen bewusst ergaenzen;
bestehende Eingaben werden nicht ersetzt. Der aktuelle Angebotsweg akzeptiert
hier nur Vorlagen mit 19 %; andere Belegwege und § 13b bleiben getrennt.
Uebernommen werden nur Belegtext, Einheit und Verkaufspreis. Fehlende
Positionsueberschriften muessen ergaenzt werden; interne Katalognamen dienen
nicht als verdeckter Ersatz. Ein spaeter geaenderter Katalogpreis aendert
den bereits kopierten Entwurf nicht.

Der eigene interne Lohnsatz gilt je Arbeitsstunde dieser Position, nicht je
Stueck oder als Verkaufssatz. Ungueltige bzw. fehlende Saetze bei erfassten
Arbeitsstunden sperren das Speichern. Das Feld gehoert zur bestehenden
kontogetrennten Sitzungssicherung; alte Entwuerfe ohne Feld bleiben lesbar.
Wiederherstellen uebernimmt weder Kunde, Prueffreigabe noch Quellenbehauptung.
Im Angebotsentwurf landen die Verkaufspreise. Für Admins und Manager legt der
Kalkulationsassistent zusätzlich den bei diesem Angebot verwendeten Kostensatz
und Rechenweg geschützt an der Position ab. Die Positionswerte stehen damit
als Grundlage für die Übernahme in die Projekt-Nachkalkulation bereit.
Ausgefuehrte Abnahme: [Testprotokoll](BETA_TEST_GATE.md#katalog-und-lohnsaetze-vom-30102026).

### 2. Verbindliche Firmenansaetze und Leistungsrezepte

Lohngruppen und Materialpreise erhalten eindeutige Firmen-IDs, freigegebene
Versionen, Quelle und gueltig-ab/bis. Historische Belege behalten ihre
eingefrorenen Werte. Arbeitgeberkosten und Verkaufssatz sind verschieden;
eine Marge ist kein Lohnnebenkostenzuschlag. Erst nach diesem Datenvertrag
duerfen zentrale Rezepte auf konkrete freigegebene Versionen verweisen.
Kalkulationen speichern Herkunft, Einheiten-/Mengenbezug und angewandte
Zuschlaege getrennt vom kundenlesbaren Positionstext. Eigene Migrations-,
Wiederholungs-, Firmen-/Rechte- und Restore-Proben vor Bestandsuebernahme.

### 3. Kunden-LV zentral pruefen und zuordnen

X83 zunaechst als GAEB DA XML; alte binaere Austauschformate nicht raten.
OZ und vollstaendige Texte bleiben erhalten. Mengen-/Preispraezision darf
nicht beim Textzwischenschritt verloren gehen. Leere Preise sind unbekannt,
keine Null-Euro-Zusage. Text-PDF und Scan-PDF haben getrennte Extraktionswege;
Originalseite/Zeile und OCR-Unsicherheit bleiben in der Pruefung erreichbar.
Suche/Filter nach OZ, Text, Einheit und Status. Firmenrezepte vorschlagen,
Unterschiede bei Material, Abmessung, Oberflaeche und Montage sichtbar machen.
Bedarfs-/Alternativpositionen nicht automatisch als ausgefuehrte Leistung
abrechnen. Abrechnungsmenge/Leistungsstand ausdruecklich bestaetigen.

### 4. Diktat in denselben pruefbaren Entwurf fuehren

Beispiel: "Projekt Mueller, sechs Monteurstunden und zehn Meter aus
LV-Position 03.02." Erkennen von Kunde/Projekt, Zielbeleg, OZ, Leistung,
Menge/Einheit und Lohngruppe; keine Preise aus freier Sprachvermutung.
Mehrere Treffer oder unklare Menge/Einheit verlangen eine Rueckfrage.
Originaltranskript, erkannte Felder, Quelle und offene Punkte bleiben in
einer Vorschau sichtbar. Unabhaengig vom Eingabeweg sind derselbe Kostenkern,
Rechte, Steuerauswahl, Schliessschutz und bewusste Uebernahme erforderlich.

Vor jedem Anschluss an Rechnungen wird die Demo-Simulation entfernt.
Kein Mikrofon, verweigerte Berechtigung, Abbruch oder Erkennungsfehler liefern
einen klaren Fehler und veraendern keine Position. Browser und Windows-Paket
brauchen eine echte Mikrofon-/Geraeteabnahme. Anbieter, Betriebsart, Datenschutz
und laufende Kosten entscheiden wir vor einer externen Sprach-/KI-Anbindung;
bis dahin keine Firmenaufnahmen oder Kunden-LV an einen Drittanbieter senden.

### 5. Fachlicher Pilot und Freigabekriterien

Repraesentative Firmen-LV in PDF/Text/Scan/X83, mindestens mehrere Lohngruppen,
Materialeinheiten, Ruestkosten und Mengenstaffeln unabhaengig nachrechnen.
Fehlzuordnungen, Preisalter, fehlende Angaben und Rauschen/Abbruch im Diktat
als Negativfaelle. Rollen-/Firmentrennung auch in API, Export und gespeicherten
Entwuerfen pruefen. Web/Windows, Neustart, Mehrbenutzer, Wiederholung nach
Netzverlust und Wiederherstellung getrennt abnehmen. Gruene synthetische
Tests sind keine Markt-/Tarif-/Firmenfreigabe.

## Ziel und Maßstab

Ein Mitarbeiter beschreibt eine Leistung oder importiert ein LV. Die Software
findet passende frühere Arbeiten derselben Firma, benennt Unterschiede und
fehlende Angaben, rechnet einen nachvollziehbaren Entwurf und führt ihn nach
bewusster Prüfung zum Angebot. Sie lernt später aus belegten Ergebnissen,
nicht aus ihren eigenen ungeprüften Vorschlägen.

„Das beste Modell am Markt“ ist ein Ziel, kein bereits nachgewiesenes Ergebnis.
Als Baseline dienen zentrale Betriebsmittel, transparente Zuschläge,
Wiederverwendung, Varianten und die Verbindung von Angebots- und Nachkalkulation,
wie sie etwa [NEVARIS Build](https://www.nevaris.com/produkte/build/kalkulation/)
beschreibt. Auch [RIB iTWO Baubetrieb](https://www.rib-software.com/de/rib-itwo/baubetrieb-software)
ist eine Referenz für integrierte Baukalkulation. Herstellerangaben ersetzen
keinen unabhängigen Vergleich mit unserer Software.

Unser geplanter Differenzierungspunkt: wenige Eingaben, belegte Vorschläge,
verständliche Rückfragen und eine sichtbare Verbindung zum tatsächlichen
Projektverlauf. Die Überlegenheit muss am gleichen realen Aufgabenbestand
gemessen werden, nicht an einer langen Funktionsliste.

## Bestand und erste umgesetzte Ausbaustufe

Bereits vorhanden: LV-/GAEB-/Excel-/Text-PDF-Import, Material-/Lohn-/Geräte-/NU-
Ansätze, Gemeinkosten/Risiko/Gewinnzuschlag, lokale Kalkulationsvorlagen,
freigegebene Firmenarchivpreise mit drei Prüfgates, Herkunftssnapshots sowie
zentrale Projektkosten und Arbeitszeiten. Diese Bausteine sind noch kein
vollständig zentral lernendes Kostenmodell.

Jetzt ergänzt:

- Zentrale Angebotsseite: Bereich **Kalkulation** mit Vergleichsvorschlägen aus
  angenommenen/konvertierten EUR-Angeboten der angemeldeten Firma, eigene
  Kostenrechnung, Positionsüberschrift/Langtext, Kunde/Bauvorhaben und geprüfter
  Übergabe in genau einen unversendeten Angebotsentwurf. Excel ist separat
  aufklappbar. Keine zusätzliche KI-API und kein Dokumentupload an Drittanbieter.
- Historie über `GET /quotes/calculation-history`, maximal 200 betrachtete
  Positionen pro Seite. Weitere Seiten sind bewusst nachladbar. Keine Entwürfe,
  abgelehnten Angebote oder Fremdwährungen als Preisreferenz. Die Antwort enthält
  keine beliebigen Positionsmetadaten, internen Kosten oder privaten Notizen.
- `ADMIN`, `MANAGER`, `USER` dürfen historische Verkaufspreise lesen; `GUEST`
  und unbekannte Rollen nicht. Firma und Rolle kommen am Gateway aus echter
  Anmeldung und Mitgliedschaft, nicht aus Benutzer-/Formularangaben.
- Historischer Verkaufspreis ist ausdrücklich **keine Ist-Kostenbasis**. Bei
  fehlenden eigenen Kosten werden keine belastbaren Kosten/Gewinne angezeigt.
  Private Kostenansätze werden im zentralen Entwurf derzeit nicht als Lernrezepte
  gespeichert; der übernommene Preisquellen-Snapshot schon.
- Bestehendes lokales LV-Modul: „Passende Ansätze vorbereiten“ erstellt gesammelt
  Kostenansätze mit Herkunft. Bestehende, auch nur teilweise ausgefüllte Eingaben
  werden nicht überschrieben. Änderungen müssen danach erneut geprüft werden.
- Vergleichslogik: Einheiten-Aliasse, bekannte Werkstoff-/Stahlgüten-/RAL-
  Konflikte, exakter versus ähnlicher Leistungswortlaut, Mengenbezug, Datum und
  Ausreißer. Automatische Kostenübernahme nur bei exaktem Wortlaut, gleicher
  bekannter Referenzmenge, aktueller Quelle (höchstens 180 Tage), vollständigem
  Ansatz und mindestens drei unabhängigen aktuellen Projektquellen. Bekannte
  abweichende aktuelle Firmenwerte sperren die Übernahme bis zur Neuberechnung.
- Mehrere Positionen desselben Projekts und doppelte Datensätze zählen nicht
  als mehrere Projektquellen. Gealterte, mengenunklare oder nur ähnliche Quellen
  werden nicht für eine vermeintlich belastbare Preisbandbreite mitgezählt.
- Archivfreigabe ist kein Originalpreisdatum: Solange dieses nicht belegt ist,
  heißt die Aktualität **unbekannt**, nicht „heute aktueller Preis“.
- Gewinnzuschlag bezeichnet den Aufschlag auf Kosten, nicht die Umsatzmarge.
  Leere oder unvollständige Kosten-Snapshots werden auch nach erneutem Laden
  nicht zur vollständigen Gewinnbasis hochgestuft.

Diese Regeln sind konservative Arbeitsgates. Drei Quellen, ein Textmatch oder
180 Tage beweisen weder statistische Sicherheit noch aktuelle Lieferantenpreise.
Maße, Oberflächen, Montagebedingungen, Lieferfähigkeit und Vertragsumfang müssen
weiter geprüft werden. Preise werden nicht eigenständig freigegeben/versendet.

## Priorisierte nächste Schritte

### 1. Zentrales Firmenwissen mit kontrolliertem Lernen

Ein gemeinsamer mandantengetrennter, versionierter Rezeptbestand für Web und
Desktop: Leistung/Technik, Referenzmenge, variable Mengen, einmalige Rüstkosten,
Material-/Zeit-/Geräte-/Fremdleistungsanteile und Originalbelege. Quellenpreisdatum
und fachliche Freigabe getrennt speichern. Zustände: Entwurf, geprüft,
freigegeben, zurückgezogen; Freigebender und Gründe nachvollziehbar festhalten.

Keine parallele unkontrollierte Lern-Datenbank pro Rechner. Bestehende lokale
Rezepte/Archivfreigaben nur per Vorschau, Zuordnungsprüfung und bewusster
Firmenfreigabe übernehmen. Rücknahme entfernt neue Vorschläge, nicht die
historischen Nachweise bereits angelegter Angebote. Migration und Backup-/Restore-
Abnahme zunächst ausschließlich im wegwerfbaren Labor, nicht im Firmenbestand.

Rechte getrennt: Kalkulation lesen, interne Kosten lesen, Rezepte pflegen,
Lernen freigeben, Zuschläge ändern, Angebote freigeben und versenden. Nicht nur
UI verstecken: auch Listen, Dokumentketten, PDF, Export und Backend prüfen.

### 2. Parametrischer Kostenkern und aktuelle Preise

Mengenabhängige Rezepte: kg Stahl, m Profil, m² Beschichtung, Verschnitt,
Zuschnitt/Bohrungen/Schweißen, Werkstatt-/Montagezeit, Transport, Gerät und NU.
Einmalige Rüstkosten getrennt von Stück-/Meterkosten. Gemeinsame Lieferungen
verteilen nur nach bestätigter Regel; keine mehrfachen Pauschalen.

Aktuelle freigegebene Lieferantenpreise, Einheit/Preisbasis, Materialgüte,
Lieferdatum und interne Firmenkostensätze verwenden. Historische Arbeitsmengen
sind Vergleichswerte; alte €/h nicht ungeprüft als heutigen Lohnsatz kopieren.
Zuschläge und Mindestpreisregel separat versionieren. Varianten/Mengenstaffeln
und belastbare Spannen anbieten, ohne aus Durchschnittswerten Mengenrabatte zu
erfinden. Geldarithmetik und Rundung je Position unabhängig referenzprüfen.

### 3. Mitarbeiterführung statt zusätzlicher Formulare

LV oder Anfrage → Leistung/Umfang erkennen → wenige gezielte Rückfragen →
Vorschau → nur offene Abweichungen prüfen → Angebot. Unterlagen/Originalstellen
direkt erreichbar machen. Auftragsgröße, Material, Oberfläche, Montageumfang
und Entfernung als strukturierte Eingaben; sichtbare Standards pro Firma.

KI darf Texte strukturieren und ähnliche Leistungen suchen. Keine freie
Erfindung von Maßen, Materialpreisen, Stunden oder Zuschlägen. Rechenwerte kommen
aus freigegebenen Quellen und dem Kostenkern. Externe KI-Verarbeitung von
Firmenunterlagen braucht vorher eine ausdrückliche Datenschutz-/Kostenfreigabe.

### 4. Lernkreis aus tatsächlicher Nachkalkulation

Bestellung → Lieferanten-AB → Wareneingang → geprüfte Eingangsrechnung,
bestätigte Zusatzkosten und zugeordnete Arbeitszeiten mit Kalkulationspositionen
verknüpfen. Vollständigkeit, Teillieferungen, offene Rechnungen, Nachträge und
Projektabschluss berücksichtigen. Geplante Kosten bleiben von Ist-Kosten und
Prognosen getrennt. Eine Projektgesamtsumme ist noch kein Positionskostensatz.

Nach Abschluss prüft ein Berechtigter Soll/Ist-Abweichungen und entscheidet,
welche Werte ins Firmenwissen dürfen. Keine Übernahme aus ungeprüften Rechnungen,
Sonderfällen oder ausschließlich aus vom Assistenten erzeugten Entwürfen.

Im **Kalkulationsassistenten** können Admins und Manager pro Position
**Einkaufspreise suchen**. Die Suche nutzt freigegebene EUR-Rechnungspositionen
mit Originalnachweis. Der Nettobetrag der Position einschließlich
Positionsrabatten und Zuschlägen wird durch die berechnete Menge geteilt.
Separat erfasste Nebenkosten bleiben außen vor. Artikel, Lieferant,
Belegdatum und Original bleiben in der laufenden Kalkulation sichtbar.
Ein Wert lässt sich bei gleicher Einheit nach ausdrücklicher Prüfung als
Materialkostenansatz übernehmen. Der Entwurf speichert den daraus
berechneten Verkaufspreis. Der Server bestätigt Rechnung, Einheit und
Einzelkosten beim Speichern erneut und legt den internen Nachweis an der
Angebotsposition ab. Admins und Manager derselben Firma können ihn in der
Angebotsübersicht über **Mehr → Kalkulation & Einkaufsbelege** öffnen und das
zugehörige Lieferantenoriginal abrufen. Kundendokumente enthalten nur die
Verkaufswerte. Umsortieren und Änderungen am Angebotskopf erhalten den
Nachweis. Änderungen am kaufmännischen Inhalt der Position oder am
Belegnachlass entfernen ihn. Eine neue Revision beginnt ohne übernommene
Einkaufsnachweise. Die Abnahme in der Firmeninstallation steht aus.

Der gleiche Dialog zeigt die gespeicherte Kalkulation pro Position mit Material,
Arbeitszeit, internem Lohnsatz, Geräten, Fremdleistung und Zuschlägen. Web-Vorschau
und Server verwenden denselben Rechenweg mit Cent-Rundung. Der Server prüft
Einzelpreis, Positionstotal und einen ausgewählten Materialbeleg erneut, bevor
er den Entwurf und seine Nachweise gemeinsam anlegt. Bei einem direkten
Verkaufspreis ohne erfasste Kostenbasis bleiben Sollkosten und geplantes
Ergebnis leer. Altangebote können weiterhin geöffnet werden. Kaufmännische
Positionsänderungen oder ein geänderter Belegnachlass entfernen die betroffenen
Nachweise. Eine neue Revision beginnt ohne automatisch übernommene
Kalkulationsgrundlage.

Unter **Projekte → Nachkalkulation → Soll / Ist** können Admins und Manager die
Sollkosten eines verknüpften, angenommenen EUR-Angebots als erstes Kostenbudget
bestätigen. Der Server prüft jede Position erneut und berechnet die Summe aus
den gespeicherten Kosten einschließlich Gemeinkosten und Risiko. Fehlende
Ansätze werden als Anzahl betroffener Positionen sichtbar. Bei unvollständiger
Kalkulation bleibt der manuelle Budgetweg verfügbar. Ein vorhandenes Budget
bleibt geschützt und kann über die reguläre Budgetbearbeitung geändert werden.
Angebotsquelle und Bestätigung sind in Budgetversion und Protokoll hinterlegt.
Das Projektbudget wird mit den erfassten Istkosten auf Projektebene verglichen.
Verkaufssummen und tatsächliche Buchungen behalten ihre eigene Grundlage.

Unter **Projekte → Nachkalkulation → Arbeitszeiten** ordnen Admins und Manager
freigegebene Arbeitsbuchungen einer Position des verknüpften Angebots zu. Jede
Buchung kann genau einer Position zugeordnet sein. Die getrennt protokollierte
Zuordnung ist korrigierbar, während Stunden, Kosten und Freigabe auf der
Buchung erhalten bleiben. **Arbeitskosten je Angebotsposition** zeigt
Sollstunden, Soll-Lohnkosten vor Zuschlägen, zugeordnete Istwerte und deren
Abweichung. Unzugeordnete Buchungen bleiben für das Bauvorhaben sichtbar.
Offene und stornierte Buchungen zählen nicht zum Vergleich. Fehlende
Kalkulationsgrundlagen bleiben sichtbar.

Unter **Projekte → Nachkalkulation → Einkauf** können Admins und Manager die
freigegebenen EUR-Rechnungsanteile mit Originaldatei auf Positionen des
verknüpften Angebots verteilen. Bei einer Sammelrechnung steht je Beleganteil
höchstens der Nettobetrag für dieses Bauvorhaben zur Verfügung. Die Verteilung
speichert eine Zuordnung mit Begründung und verändert keine Kostenbuchung.
Bauabschnitte und Angebotspositionen bilden zwei Auswertungen derselben Kosten.
Der Vergleich zeigt den erfassten Sollansatz für Material, Geräte und
Fremdleistungen vor Zuschlägen neben den zugeordneten Einkaufs-Istkosten.
Restbeträge bleiben sichtbar. Ein anderer Belegstand oder ein anderes
verknüpftes Angebot erfordert eine neue Zuordnung.

Admins und Manager können bei einem abgeschlossenen Bauvorhaben unter
**Nachkalkulation → Arbeitszeiten → Arbeitskosten je Angebotsposition**
einen Arbeitszeitwert prüfen und mit Begründung freigeben. Die Freigabe
setzt voraus, dass ausgeführte Menge, Einheit, Umfang und vollständige
Zeitbuchungen bestätigt wurden. Unter **Angebote → Kalkulation → Arbeitszeiten
suchen** lassen sich passende Werte nach Prüfung der Leistung und Einheit
als Stunden je Einheit übernehmen. Die Kosten folgen dem aktuellen
Lohnkostensatz. Der Server prüft Freigabe und Quellen erneut beim Speichern.
Nach einem Rückzug, Storno oder einer geänderten Zuordnung fällt der Wert
aus neuen Vorschlägen. Gespeicherte Kalkulationen behalten die damalige
Herkunft.

Unter **Nachkalkulation → Einkauf → Einkaufskosten je Angebotsposition**
können Admins und Manager in abgeschlossenen Projekten einen Materialwert
prüfen und freigeben. Er ergibt sich aus den zugeordneten, freigegebenen
EUR-Einkaufspositionen mit Originalbeleg geteilt durch die bestätigte
ausgeführte Menge der Angebotsposition. Die Freigabe erfordert eine Bestätigung
vollständiger Materialkosten für diese Leistung. Separat berechnete Fracht,
Rüsten, Beschichtung und Direktrechnungen bleiben eigene Kostenquellen.
Unter **Angebote → Kalkulation → Materialwerte suchen** kann der Wert nach
Prüfung der Einheit und des Leistungsumfangs als Materialansatz übernommen
werden. Beim Speichern prüft der Server Freigabe und Quellen erneut. Die
gespeicherte Kalkulation hält die Rechnungsanteile mit Originalnachweis fest.
Eine geänderte Aufteilung oder zurückgezogene Freigabe sperrt die erneute
Verwendung. Die Abnahme mit echten Musterfällen im Firmenbetrieb steht aus.

Nach der Übernahme einer Position aus dem Kunden-LV oder der Diktatvorschau
führt **Erfahrungswerte prüfen** direkt zu den freigegebenen Arbeitszeit- und
Materialwerten für diese Position. Der Suchtext lässt die LV-Ordnungszahl weg.
Die Beschreibung der Quelle bleibt einsehbar. Das Fenster sperrt die Übernahme
bei abweichender Einheit oder erkanntem Widerspruch bei Werkstoff, Stahlgüte
oder RAL-Farbe. Vorhandene Kosteneingaben bleiben bis zur jeweiligen Bestätigung
erhalten. Der X83-Import hält den erkannten Kurztext und die technische
Beschreibung auseinander. Im Firmenpilot stehen reale LVs und Live-Diktate
zur Prüfung an.

Nach einem Sammelimport öffnet **Erfahrungswerte prüfen** dieselbe Kostenprüfung
für alle LV-Positionen im Entwurf. Die Position lässt sich im Fenster direkt
auswählen oder mit den Pfeilen wechseln. Die Suche folgt der gewählten Leistung.
Aktuelle Menge, Referenzmenge und Leistungsbeschreibungen helfen beim Vergleich.
Eine Mengenabweichung weist auf mögliche Rüst- und Mengeneffekte hin. Jede
Übernahme braucht eine eigene Bestätigung und speichert ihren Nachweis an der
jeweiligen Position. Ein vorhandener Nachweis ist im Prüffenster sichtbar.

Die **Positionsübersicht** zeigt offene Angaben, Positionen nur mit
Verkaufspreis und solche mit Kostenbasis. Sie sucht auch nach der ursprünglichen
LV-Ordnungszahl. Ein Treffer springt zum fehlenden Feld oder zur Position.
Der zuletzt bearbeitete Zwischenentwurf bleibt nach dem Schließen bis zu 30 Tage
im selben Browserprofil oder in derselben Desktop-App und demselben Firmenkonto
verfügbar. Beim Wiederherstellen berechnet die App die offenen Punkte neu.
Kunde und Prüffreigabe werden erneut gewählt. Preis- und Kostennachweise können
neu übernommen und LV-Originaldateien wieder zugeordnet werden.

Für die fertige Kalkulation lässt sich ein Stammordner je Firmenkonto und
Gerät auswählen. Beim bestätigten Speichern schreibt die App dort
`Kalkulationen YYYY / A–Z / Bauvorhaben – Angebotsnummer`. Das Jahr stammt aus
dem gespeicherten Angebotsdatum in der Zeitzone Europe/Berlin. Die Bezeichnung
kann aus dem LV kommen oder aus einem eingefügten E-Mail-Betreff übernommen
und vor dem Speichern korrigiert werden. Die elf Unterordner folgen der
Firmenvorlage. Die interne Excel-Datei landet in **Kalkulationen**, tatsächlich
archivierte LV-Originale unter **Ausschreibung bzw. Anfrage**. Die Ablage kann
unter **Kalkulation und Einkaufsbelege** nachgeholt oder mit derselben Struktur
als ZIP heruntergeladen werden.

**In Projekt umwandeln** verwendet im zentralen Angebotsbereich die
gespeicherte Angebots-ID. Der Server legt ein verknüpftes Bauvorhaben erst nach
der Annahme an. Wiederholung öffnet das vorhandene Bauvorhaben. Aus demselben
Angebot kann anschließend eine zentrale Auftragsbestätigung mit Projektbezug
als Entwurf erstellt werden.

Für verknüpfte Bauvorhaben zeigt der Reiter **Dokumente** die **Projektmappe**
für Admins und die Projektleitung. Der Angebotsbezug wird zentral geprüft.
Die App findet die vorhandene Projektmappe über ihre Angebotsnummer auch bei
einem geänderten Projektnamen wieder. Bei mehreren möglichen Ordnern zeigt die
App einen Hinweis. Im gewählten Unterordner lassen sich vorhandene Dateien
herunterladen und weitere Unterlagen wie E-Mails, PDFs oder STEP-Dateien bis
20 MB ablegen. Ein bereits belegter Dateiname bleibt erhalten. Der erste Import
legt bei Bedarf die Jahres- und Projektstruktur an. Die Dateien liegen im
gewählten Ablageordner.

Die Diktatvorschau kann eine eindeutige Ordnungszahl im geladenen Kunden-LV
auflösen, auch bei einer Eingabe wie „03 Punkt 02“. Der Abgleich zeigt die Datei,
den Originaltext, die LV-Menge und die Menge für den Entwurf. Fehlt im Diktat
eine erkannte Menge, wird die LV-Menge zur Prüfung angeboten. Abweichende Mengen
werden hervorgehoben. Unklare Positionsnummern, widersprüchliche Einheiten und
unsichere Extraktionen muss der Nutzer vor einer Übernahme klären. Der Entwurf
übernimmt die geprüften LV-Texte und rechnet diktierte Gesamtstunden auf die
bestätigte Menge um. Das geladene LV bleibt beim Zuklappen der Importansicht
für den aktuellen Entwurf verfügbar. Beim Dateiwechsel ist die Vorschau neu
zu bestätigen.

Für übernommene Positionen hält **LV-Quelle** in der Kalkulation und im
gespeicherten Angebotsentwurf den Dateinamen oder die Texteingabe, die
Ordnungszahl, den gelesenen Leistungsumfang und die LV-Menge fest. Änderungen
bei Leistungstext, Menge oder Einheit werden neben der Quelle ausgewiesen.
Die Quelle bleibt beim Bearbeiten und bei einer neuen Angebotsrevision erhalten.
Bei der Übernahme werden Dezimalmengen und diktierte Teilstunden mit Komma
ins Kalkulationsfeld geschrieben.

Beim Speichern übernimmt das zentrale Angebot jede verwendete LV-Datei im
Original. Mehrere Positionen und Angebotsrevisionen verweisen auf dieselben
Dateibytes. Die App prüft die SHA-256-Prüfsumme beim Speichern und Abrufen.
Berechtigte Mitarbeiter laden die Datei unter **LV-Quelle** im Entwurf oder
unter **Angebote → Mehr → LV-Originaldateien** auch nach dem Versand herunter.
Pro Angebot sind Originaldateien mit insgesamt bis zu 10 MB möglich. Nach
einem wiederhergestellten Zwischenentwurf kann dieselbe Datei anhand der
Prüfsumme erneut zugeordnet werden.

Bei auslesbaren Text-PDFs stehen die physischen PDF-Seiten im Import, in der
Diktatvorschau und an der gespeicherten Angebotsposition. Leer- und Deckblätter
zählen bei der Seitennummerierung mit. Bei einer Fortsetzung über mehrere
Seiten zeigt die Quelle einen Bereich. **PDF-Seite ansehen** öffnet die
Fundstelle im archivierten Original, auch nach Versand und in Revisionen.
Bei gescannten PDFs lässt sich unter **Texterkennung für Scan-Seiten** die
Seitenauswahl anpassen und die Erkennung lokal starten. Der Import schlägt
Seiten mit wenig eingebettetem Text vor, auch bei einem gemischten PDF.
Bei erkannten Scan-Positionen lässt sich die Originalseite sofort öffnen.
Menge und Einheit sind vor der Übernahme korrigierbar. Der Import verlangt
eine Bestätigung am Original. Preise werden separat in der Kalkulation angesetzt.
Im Angebot bleiben Scan-Herkunft und PDF-Fundstelle erhalten. Die Abnahme mit
realen, unterschiedlich lesbaren Kunden-LVs und Live-Diktat steht aus.

Für längere LVs markiert **Geeignete Treffer auswählen** die direkt
übernehmbaren Positionen im aktuellen Suchfilter. Die Auswahl bleibt beim
Filtern erhalten. **Ausgewählte übernehmen** fügt sie in LV-Reihenfolge in
den Entwurf ein. Scan-Positionen und Bedarfspositionen müssen zuvor einzeln
geprüft beziehungsweise bestätigt werden. Bereits übernommene Positionen
derselben Datei oder desselben eingefügten Textes werden beim erneuten
Import auch nach Wiederherstellung des Entwurfs erkannt und in der Auswahl
sowie im Diktat gekennzeichnet. Die verwendete Originaldatei wird einmal archiviert.

Für ungepreiste LV-Positionen bündelt **LV-Preisvorschläge prüfen** passende
Verkaufspreise aus angenommenen Firmenangeboten der letzten 180 Tage. Die
Prüfliste verlangt gleichen Leistungswortlaut, gleiche Menge und Einheit.
Widersprüchliche Preise aus den geladenen Angeboten bleiben bei der
Einzelprüfung. Vorhandene Kosteneingaben werden von der Sammelübernahme
ausgeschlossen. Die Auswahl startet leer und zeigt je Position die Quelle
und den Netto-Einheitspreis. Übernommene Preise bleiben bis auf vier
Nachkommastellen erhalten. Beim Speichern des Angebotsentwurfs wird die
Preisreferenz an der Position hinterlegt. Arbeitszeit und Materialaufwand
werden weiterhin separat kalkuliert.

### 5. Belegbare Qualität und Pilot vor Veröffentlichung

- Die bestehenden [Finanz-/Kalkulations-Freigabegates](PRE_RELEASE_FINANCE_CALCULATION_GATE.md)
  bleiben bestehen: reale anonymisierte Belege/LVs, unabhängige Referenzrechnungen,
  fachliche Freigaben und vollständige Rücksicherung; synthetische Tests ersetzen
  sie nicht.
- Gemeinsame Aufgaben mit/ohne Assistent und mit Referenzverfahren testen:
  Bearbeitungszeit, Rückfragen/Klicks, korrekt zugeordnete Quellen, erforderliche
  Nacharbeit und kaufmännisch gefährliche Falschübernahmen messen.
- Zielvorschläge für den Pilot, noch keine zugesagten Ergebnisse: mindestens
  50 % weniger Bearbeitungszeit bei wiederkehrenden Leistungen; keine unbemerkte
  Falschübernahme im Abnahmekorpus; alle ausgegebenen Preise erklärbar;
  Referenzrechnungen centgenau und Quellenentzug reproduzierbar.
- Neue Leistungsarten bewusst separat prüfen. Technischer Textgleichlauf ist
  kein Nachweis statischer Eignung. Keine Sicherheits-/Ingenieurfreigaben aus
  einer Preisempfehlung ableiten.

Hosting, Online-Beta, neue kostenpflichtige KI-Dienste und produktive Datenmigration
bleiben bis zur bestätigten Abnahme zurückgestellt.

## Technischer Wiederholungsnachweis

- Frontend: `node node_modules/jest/bin/jest.js --runInBand` und
  `npm run typecheck:beta`.
- Quote-Service: `pnpm --dir backend/services/quote-service run build` und
  `pnpm --dir backend/services/quote-service run test:quote-safety`.
- Echte lokale Anmeldung/API/Browser: `pnpm --dir backend run test:calculation-assistant-gateway`.
- Frisches isoliertes Windows-Paket: `pnpm --dir backend run build:local-beta-desktop`,
  danach `pnpm --dir backend run test:calculation-assistant-desktop`.

Der abschließende vollständige Frontend-Lauf dieser Erweiterung bestand mit
942 Tests in 135 Suiten, einschließlich der Schutztests für geänderte
Firmenwerte und unbekannte Archivpreis-Daten. Typecheck und Testinventar sind
ebenfalls bestanden. Die 47 Quote-Service-Tests und der echte Browserablauf
bestanden. Ein zunächst fehlerhafter Labor-
Teardown wurde durch Abschluss des Quote-Outbox-Workers/Pools korrigiert;
der wiederholte Browserlauf inklusive Aufräumen endete erfolgreich.

Die Paketprüfung zeigte zunächst eine kreisförmige Aufteilung neuer
Kalkulationsmodule und des bestehenden Business-Chunks. Die drei neuen
Domänenmodule wurden danach dem gleichen Business-Chunk zugeordnet. Der frisch
erzeugte isolierte Windows-Testbuild bestand danach den echten Electron-Ablauf
mit Anmeldung, Firmenvorschlägen, Kalkulation, Entwurfsspeicherung und
Sitzungswiederherstellung nach Schließen und Neustart. Der Laborlauf räumte seine
synthetischen Benutzer und die neu angelegte Testdatenbank erfolgreich auf.
Keine normalen Release-Dateien oder bestehenden Firmen-Datenbanken wurden
dafür verändert. Dies ist kein Installer-/Update- oder Produktionsfreigabenachweis.

Beispiel im echten Browser: 2 Einheiten × (100 € Material + 0,5 h × 60 €/h),
10 % GK, 5 % Risiko, 12 % Gewinnzuschlag ergeben 168,17 € EP und 336,34 € netto.
Genau ein DRAFT, kein Mail-Dispatch, keine fremden Firmenangebote. Handybreite
390 px ohne horizontalen Überlauf im neuen Kalkulationsbereich. Screenshots
liegen ausschließlich mit synthetischen Daten unter `tmp/calculation-assistant-2026-10-05/`.

Offen bleiben insbesondere zentrale Kostenrezepte und echte Positions-Istkosten
als Lernquelle. Diese erste Ausbaustufe wird nicht als vollständig selbstständig
lernendes oder nachweislich marktführendes Kalkulationsmodell bezeichnet.

Fortsetzung 06.10.2026: Der kombinierte Browser-/Windows-Lauf für Kalkulation und
den neuen [Fenster-/Entwurfsstandard](DIALOG_FENSTER_UND_ENTWUERFE.md) bestand erneut.
Der vollständige Frontend-Lauf dieses späteren Standes umfasst 966 Tests in 138
Suiten. Dies erweitert die Bedienungsprüfung, nicht die noch offenen fachlichen
Kalkulations- oder Produktionsfreigaben.

Weitere Fortsetzung 06.10.2026: Strukturierte kontogetrennte Sitzungsentwürfe sind
im Assistenten ergänzt. Alle Positionen und Kalkulationssätze können ausdrücklich
wiederhergestellt werden; Kunde, Prüfhäkchen und Quellennachweise nicht. Erfolgreiche
Angebotsanlage löscht den Entwurf ohne versehentliche Neuanlage durch das anschließende
Zurücksetzen. Ungültige Entwürfe und Speicherfehler werden angezeigt. 990 Frontend-
Tests in 138 Suiten, Typecheck, Testinventar und der erweiterte echte Browserablauf
bestanden. Weitere Einzelheiten und Windows-Wiederholungsstand stehen im
[Fenster-/Entwurfsnachweis](DIALOG_FENSTER_UND_ENTWUERFE.md). Sitzungsentwürfe sind
keine dauerhafte Sicherung, Kostenrezept-Datenbank oder Produktionsfreigabe.
