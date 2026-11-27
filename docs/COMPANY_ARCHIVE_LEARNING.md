# Firmenarchive als Kalkulationserfahrung

## Ziel

Bauplan Buddy darf aus abgeschlossenen oder laufenden Firmenprojekten nur
nachvollziehbare Kalkulationserfahrung ableiten. Ein ZIP-Import erzeugt deshalb
zunächst eine lokale Lernprüfung und niemals automatisch einen Angebotspreis.

## Quellenrangfolge

1. Unterschriebener Auftrag oder Nachtrag: vertraglich vereinbarter Stand.
2. Freigegebenes Pauschal- oder Einheitspreisangebot: kaufmännischer Stand vor
   Auftrag.
3. Ursprüngliches Angebot: angebotener Stand mit möglichen Alternativen.
4. Vorkalkulation: Kostenansatz und Stundenplanung, kein Ist-Ergebnis.
5. Nachkalkulation: Ist-Kosten nur bei eindeutig abgeschlossenem Projekt und
   geprüfter Zuordnung.
6. Pläne und Stücklisten: Mengen-, Material- und Revisionsbeleg, keine
   eigenständige Preisquelle.

Ein späterer Stand ersetzt einen früheren Stand nicht. Beide bleiben mit Datum,
Quelle und Revisionshinweis erhalten.

## Verbindliche Freigaben

- LV-Ordnungszahl und Kalkulationsposition müssen fachlich zugeordnet sein.
- Einheit und Bezugsmenge müssen übereinstimmen.
- Alternative, Bedarfsposition und Nachtrag müssen als eigener Stand erkennbar
  bleiben.
- Abweichungen zwischen LV, Plan, Stückliste und Auftrag benötigen einen
  dokumentierten Prüfentscheid.
- Ein Erfahrungswert wird erst nach fachlicher und kaufmännischer Freigabe für
  neue Kalkulationen vorgeschlagen.
- Vorschläge werden nie automatisch in ein Angebot geschrieben.

## Lokaler Prüfworkflow

Gespeicherte Lernprüfungen verwenden Schema-Version 2 und eine stabile ID aus
Archivname und Projektpfad. Bestehende V1-Vormerkungen werden beim ersten
Lesen idempotent migriert. Der Arbeitsstand bleibt in drei getrennten Gates
sichtbar:

1. Quellenprüfung
2. Positionszuordnung
3. kaufmännische Freigabe

Erst wenn alle drei Gates abgeschlossen sind, darf eine Lernprüfung den Status
`approved` erhalten. Export und Löschen greifen ausschließlich auf das
gespeicherte Prüfobjekt zu; das Löschen erfordert eine Bestätigung und verändert
keine Quelldateien oder anderen lokalen Geschäftsdaten.

Für eine vorgemerkte Lernprüfung kann das ursprüngliche ZIP erneut ausgewählt
werden. Bauplan Buddy entpackt dabei ausschließlich die klassifizierten
LV-, Kalkulations- und Auftragsquellen des Projekts. GAEB-DA-XML,
tabellarische LV-Dateien und textlesbare PDFs werden über die vorhandenen
LV-Parser ausgewertet. Excel-Kalkulationen liefern Arbeitsblattnamen,
Strukturmerkmale und nur eindeutig beschriftete kaufmännische Prüfwerte.
Textlesbare Auftrags-PDFs liefern Dokumentmerkmale und ebenfalls nur eindeutig
beschriftete Prüfwerte. Volltexte und Quelldateien werden nicht in der
Lernprüfung gespeichert.

Erkannte LV-Positionen beginnen immer mit `pending` und müssen einzeln
bestätigt oder verworfen werden. Eine fehlgeschlagene Quelle oder eine offene
Position blockiert den Abschluss der Quellenprüfung. Auch nach Abschluss
bleiben Positionszuordnung und kaufmännische Freigabe getrennte, offene Gates.
Eine erneute Analyse setzt die Quellenprüfung zurück und erhält Entscheidungen
nur dann, wenn die stabile Positions-ID unverändert geblieben ist.

## Positionszuordnung

Jede lesbare Excel-Kalkulation erzeugt genau einen stabilen
Kalkulationskandidaten aus Quellenpfad, Dateiname, Arbeitsblattnamen und
erkannten Strukturmerkmalen. Zellwerte und Preise gehören nicht zu diesem
Kandidaten. Nach abgeschlossener Quellenprüfung muss jede bestätigte
LV-Position ausdrücklich einer Kalkulationsquelle zugeordnet werden.

- Nicht bestätigte oder verworfene LV-Positionen können nicht zugeordnet werden.
- Fehlende oder veraltete Quellen-IDs werden beim Laden verworfen.
- Eine Kalkulationsquelle darf bewusst mehrfach gewählt werden; die Oberfläche
  kennzeichnet dies als fachlich zu prüfende Mehrfachzuordnung.
- Eine Änderung der Quellenentscheidung setzt Positionszuordnung und
  kaufmännische Freigabe zurück.
- Eine erneute ZIP-Analyse erhält nur Zuordnungen, deren stabile LV- und
  Kalkulations-IDs weiterhin existieren.
- Der Abschluss der Positionszuordnung ändert weder Angebote noch Preise und
  öffnet ausschließlich das Gate für die spätere kaufmännische Prüfung.

## Kaufmännische Prüfung

Nach vollständiger Positionszuordnung werden erkannte Beträge einzeln bestätigt
oder verworfen. Die Erkennung akzeptiert ausschließlich Beträge mit einer
kontrollierten Beschriftung, zum Beispiel `Einheitspreis`, `Positionssumme`,
`Auftragswert`, `Materialkosten` oder `Lohnkosten`. Eine geänderte Quelle oder
Zuordnung setzt die kaufmännischen Entscheidungen und daraus abgeleitete
Erfahrungswerte zurück.

- Projekt-, Auftrags-, Vertrags- und Gesamtsummen bleiben reine Projektbelege.
- Nur ein ausdrücklich bestätigter `Einheitspreis` kann als Erfahrungswert
  freigegeben werden.
- Die Kalkulationsquelle muss genau einer bestätigten LV-Position zugeordnet
  sein. Eine Mehrfachzuordnung sperrt das Lernen dieses Preises.
- Enthält eine Kalkulationsquelle mehrere nicht verworfene Einheitspreise oder
  mehrere nicht verworfene Positionssummen, bleibt die Zuordnung mehrdeutig und
  es wird kein Erfahrungswert erzeugt.
- Liegen LV-Menge und genau eine Positionssumme vor, prüft Bauplan Buddy
  `Menge × Einheitspreis` gegen die bestätigte Positionssumme. Eine Abweichung
  von mehr als 0,5 Prozent (mindestens 0,02 EUR Toleranz) sperrt das Lernen und
  bleibt als sichtbarer kaufmännischer Konflikt erhalten.
- Fehlen Menge oder Positionssumme, bleibt der Einheitspreis einzeln
  prüfpflichtig; die Oberfläche behauptet dann keine rechnerische Bestätigung.
- Der freigegebene Wert wird in den bestehenden lokalen
  `TenderExperienceRecord`-Bestand geschrieben; es entsteht kein zweiter
  Lernspeicher.
- Jeder Archiv-Erfahrungswert verweist über `sourceProjectId` auf seine
  Lernprüfung. Wird die Prüfung neu analysiert, fachlich zurückgesetzt oder
  gelöscht, werden nicht mehr freigegebene `archive-experience-*`-Datensätze
  aus dem Vorschlagsspeicher entfernt.
- Die Bereinigung betrifft ausschließlich Archiv-Erfahrungswerte. Manuelle
  Kalkulationsvorlagen und Erfahrungen aus regulär angelegten Angeboten oder
  Projekten bleiben unverändert.
- Desktop-Backups ab Schema 10 enthalten die normalisierten Lernprüfungen
  gemeinsam mit den freigegebenen Erfahrungswerten. Beim Restore werden alle
  Prüfungen vor dem Schreiben validiert; Archivpreise ohne enthaltene aktive
  Freigabe werden verworfen.
- Ältere Backups bleiben importierbar. Da sie keine Lernprüfungen enthalten,
  werden darin vorhandene Archivpreise nicht als vermeintlich freigegebene
  Erfahrung übernommen.
- Ein Erfahrungswert erscheint bei passenden späteren Positionen nur als
  prüfbarer Vorschlag. Er wird niemals automatisch in eine Kalkulation oder ein
  Angebot übernommen.
- Der Vorschlag kennzeichnet Firmenarchiv, Projektpfad, fachliches
  Freigabedatum, Preisalter, Vergleichsquellen und mögliche Preisausreißer.
- Bei bewusster Übernahme wird am Angebotsentwurf eine normalisierte
  Kalkulationsherkunft mit OZ, Quellen-ID, Preisstand, übernommenem Einheitspreis
  und Übernahmezeitpunkt gespeichert. Manuelle Änderungen an Position oder
  Kalkulationsansatz verwerfen den noch nicht gespeicherten Nachweis.
- Wird ein Lernwert später widerrufen, verschwindet er aus zukünftigen
  Vorschlägen. Der bereits am Angebot gespeicherte Herkunftssnapshot bleibt zur
  Nachvollziehbarkeit der damaligen Kalkulationsentscheidung erhalten.

Gespeicherte Gate-Flags werden beim Laden gegen den tatsächlichen Inhalt
validiert. Manipulierte oder veraltete lokale Daten können dadurch keine
Quellenprüfung, Positionszuordnung oder kaufmännische Freigabe überspringen.

## Datenschutz und Vertraulichkeit

Ergänzung 05.10.2026: Archivfreigabe und Originalpreisdatum sind nicht dasselbe.
Da der bisherige Archiv-Datensatz kein belegtes Originalpreisdatum enthält,
wird die Aktualität als unbekannt angezeigt; ein heute geprüftes altes Angebot
wird nicht als heutiger Preis behandelt. Bekannte Referenzmengen werden künftig
in den bestehenden Erfahrungsdatensätzen erhalten. Alte Einträge ohne Menge
bleiben manuell prüfpflichtig und fließen nicht in automatische Kostenentwürfe
oder eine vermeintlich vergleichbare Preisbandbreite ein.

Der [Kalkulationsassistent](KALKULATION_ASSISTENT_PLAN.md) übergeht keine der
Archiv-Prüfgates. Archiv-Verkaufspreise bleiben Referenzen, nicht automatisch
vollständige Material-/Lohnkostenrezepte.

- Originalarchive und Dateiinhalte bleiben lokal.
- Projektdateien werden nicht als Testdaten oder Quellcode eingecheckt.
- Lernprüfungen speichern nur erforderliche Quellenverweise und freigegebene
  Kalkulationswerte.
- Exporte müssen vor Weitergabe auf Kunden-, Personen- und Vertragsdaten
  geprüft werden.

## ZIP-Sicherheitsgrenzen

- maximal 1 GB Archivgröße
- maximal 20.000 Dateien
- maximal 2 GB je Datei
- maximal 10 GB entpackte Gesamtgröße
- Schutz gegen Pfad-Traversal, doppelte Pfade und auffällige Kompressionsraten
- Metadatenprüfung über das ZIP-Zentralverzeichnis ohne Entpacken der Inhalte
- Inhaltsanalyse von höchstens 100 ausgewählten Quellen und 500 MB
- höchstens 100 MB je analysierter Einzeldatei
- PDF-Textanalyse auf höchstens 200 Seiten je Quelle begrenzt
- höchstens 2.000 Positionsvorschläge je Analyse
- Excel-Strukturprüfung auf höchstens 20 Arbeitsblätter und 20.000 Zellen
