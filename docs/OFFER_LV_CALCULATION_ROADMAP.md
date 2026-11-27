# Angebots- und LV-Kalkulation

Stand: `0.0.2-beta.17`, Produktplanung vom 13.07.2026.

Ziel ist, Bauplan Buddy schrittweise zu einem starken Angebotswerkzeug fuer
Bauunternehmen und Nachunternehmer auszubauen. Besonders wichtig sind grosse
Leistungsverzeichnisse von Generalunternehmern und Projektentwicklern, z. B.
Goldbeck, MBN, LIST, Zech, Bremer oder vergleichbare Grossbaustellen.

Diese Roadmap ist bewusst kein Versprechen fuer eine sofort vollautomatische
KI-Kalkulation. Fuer ein verlaessliches Produkt muss die App zuerst sauber
einlesen, strukturieren, pruefen und nachvollziehbar rechnen. Lernfunktionen
werden nur dort eingesetzt, wo Nutzer sie kontrollieren und korrigieren
koennen.

## Beispiel-LV

Als Referenz wurde `10756_LV_Stahlbauarbeiten_Laar.pdf` betrachtet:

- 65 Seiten,
- Deckblatt mit Projekt-, Vergabe- und Ausfuehrungsdaten,
- Titelstruktur fuer Stahlbau- und Schlosserarbeiten,
- Positionen mit Ordnungszahl, Langtext, Menge, Einheit, Einheitspreis und
  Gesamtbetrag,
- Bedarfspositionen ohne Gesamtbetrag,
- technische Hinweise, DGNB-Anforderungen, Fabrikats-/Ausfuehrungshinweise,
  Einbauorte und Abrechnungsregeln.

Das zeigt: Ein Angebotswerkzeug muss nicht nur Zahlen lesen. Es muss auch
Risiken, Nachweise, Alternativ-/Bedarfspositionen, Fristen und technische
Anforderungen sichtbar machen.

Technischer Gegencheck am 12.07.2026:

- PDF-Textauszug funktioniert lokal fuer dieses textbasierte PDF.
- 65 Seiten wurden erkannt.
- Volltextauszug: ca. 89.778 Zeichen.
- Erkannte Metadaten: Projekt `Laar - Logistikzentrum Borghese`, LV
  `Stahlbauarbeiten - konstruktiv`.
- Erkannte Struktur: 60 Abschnitte und 74 LV-Positionen.
- Erste erkannte Positionen enthalten u. a. `1.1.10 Statischer Nachweis
Ueberladeplatz`, `1.1.20 Ueberladeplatz - BxT ca. 8.500 x 5.000 mm`,
  `1.2.10 Gelaender Winkelstuetzwand` und eine Bedarfsposition `1.2.20`.

Weitere reale Gegenchecks am 14.07.2026:

- `251009_BI2291_Schlosser QB_QB.pdf`: 3-seitige Goldbeck-
  Qualitaetsbeschreibung ohne abrechenbare Mengen. Die Hoehen zweier
  Aufstiegsleitern stehen ausdruecklich nur in den Planunterlagen. Das Dokument
  allein darf daher keine scheinbar vollstaendige Kalkulation erzeugen.
- `250916_BN0180_Schlosserarbeiten _LV.PDF`: 9-seitiges Goldbeck-LV fuer acht
  Mehrfamilienhaeuser mit pruefbaren Mengen, unter anderem 28 m und 221,5 m
  Gelaender, 196 m und 278,5 m Handlauf sowie jeweils 8 Attikauebergaenge und
  Ueberstiegsleitern. Haus E-H wird viermal identisch beschrieben; gerade bei
  solchen Wiederholungen muss die Planpruefung Doppelzaehlungen vermeiden.
- Beide Dateien sind textbasierte A4-Dokumente und enthalten selbst keine
  Lage-, Grundriss- oder Detailplaene. Fuer den Mengenabgleich muessen die
  zugehoerigen Plan-PDFs mit Planstand, Plannummer und Massstab separat
  importiert werden.

## Produktziel

Bauplan Buddy soll fuer Angebote koennen:

- LV-Dateien importieren: PDF, GAEB DA XML X83/X84 sowie CSV/XLS/XLSX,
- Titel und Positionen sauber erkennen,
- Mengen, Einheiten, Langtexte und Bedarfspositionen pruefen,
- vorhandene LV-Einheitspreise und LV-Gesamtbetraege als Referenz erkennen,
- Kalkulationsansaetze je Position speichern,
- Material, Lohn, Geraete, Nachunternehmer, Zuschlaege, Risiko und Marge
  getrennt rechnen,
- direkte Einheitspreise als bewussten Schnellansatz erlauben, ohne Material,
  Lohn oder Nachunternehmerkosten zu verfaelschen,
- Varianten und Nachlaesse kalkulieren,
- Plausibilitaetswarnungen ausgeben,
- Angebotsausgabe mit Briefkopf, Fuss, Logo, Positionen, Summen und Anlagen
  erzeugen,
- aus korrigierten Angeboten lernen, ohne alte Fehler automatisch zu
  wiederholen.

## Definition Von "Selber Lernen"

Lernen bedeutet fuer die erste Produktphase nicht unkontrollierte KI.
Stattdessen:

- Nutzer korrigiert Einheitspreise, Zuschlaege, Kategorien und Risiko.
- Die App speichert daraus lokale Erfahrungswerte pro Gewerk, Positionsart,
  Einheit, Kunde/Auftraggeber und Projektart.
- Neue LVs erhalten Vorschlaege mit Herkunft:
  - aus eigenem Verlauf,
  - aus manueller Vorlage,
  - aus Regel,
  - aus KI-/Textaehnlichkeit spaeter.
- Jeder Vorschlag bleibt bearbeitbar und muss vor Angebotsabgabe bestaetigt
  werden.
- Die App zeigt Konfidenz und Grund, z. B. "aehnliche Position 1.2.10 aus
  Projekt X, 308 m, Gelander Winkelstuetzwand".

## Lokales Firmenarchiv

Der reale Ordner `Kalkulationen 2026` wurde am 30.07.2026 zunaechst nur
lesend inventarisiert:

- 2.003 Dateien mit rund 3,9 GB,
- 1.115 PDF-Dateien,
- 523 XLS/XLSX/XLK-Dateien,
- 39 GAEB-Dateien in X83/D83/P83/D81,
- 127 Projektpakete mit mindestens einem bekannten Fachordner,
- 24 Pakete mit der Kombination Ausschreibung, primaere Kalkulation und
  Plan-PDF.

Diese 24 Pakete sind nur Kandidaten, keine automatisch freigegebenen
Lerndaten. Der erste Domain-Baustein klassifiziert Dateien anhand der
bestehenden Projektstruktur. `Sicherungskopie`, `.xlk`, `- Kopie`, leere
Dateien und die Ordnervorlage werden vom Lernen ausgeschlossen. Original-LV,
primaere Kalkulation, Plan, Auftrag/Nachtrag, Einkauf und Statik bleiben
getrennte Quellen.

Verbindliche Freigaberegeln:

- Archivpfad wird spaeter vom Nutzer als lokaler Ordner ausgewaehlt und nie
  fest im Produktcode hinterlegt.
- Der erste Scan liest nur Metadaten; Dateiinhalte werden erst fuer ein
  sichtbar ausgewaehltes Projektpaket verarbeitet.
- Kein Dokument und kein Preis wird ohne ausdrueckliche Zustimmung in eine
  Cloud oder an einen KI-Dienst uebertragen.
- Eine Kalkulation wird erst nach Zuordnung zur LV-Ordnungszahl und
  Nutzerpruefung zum Erfahrungswert.
- Angebot, Auftrag und Nachtrag werden getrennt, damit ein Angebotsentwurf
  nicht als realisierter Marktpreis gilt.
- Einkaufangebote duerfen Materialansaetze belegen, ersetzen aber nicht die
  fachliche Gesamt- und Montagekalkulation.

## Architektur

### 1. LV-Import-Schicht

Lokaler Parser fuer:

- PDF-Text-Extraktion,
- Seiten-/Titelstruktur,
- Ordnungszahlen wie `1.1.20`,
- Menge und Einheit,
- Langtext,
- Bedarfspositionen,
- Summenzeilen,
- Projekt- und Fristdaten.

Spaeter:

- weitere und aeltere GAEB-Austauschphasen,
- weitere Tabellen-Spaltenprofile fuer abweichende Auftraggeberformate,
- OCR fuer gescannte PDFs.

### 2. LV-Domain-Modell

Neue lokale Modelle:

- `TenderDocument`,
- `TenderSection`,
- `TenderLineItem`,
- `TenderRequirement`,
- `CalculationRecipe`,
- `CalculationInput`,
- `PriceSuggestion`,
- `OfferVersion`.

Wichtige Felder pro Position:

- Ordnungszahl,
- Kurztext,
- Langtext,
- Menge,
- Einheit,
- Positionsart: Normal, Bedarfsposition, Alternativposition, Hinweis,
- Einbauort,
- Nachweise/DGNB/Brandschutz/Statik,
- Kalkulationsstatus: offen, vorgeschlagen, geprueft, freigegeben,
- Preisquelle und Konfidenz.

### 3. Kalkulationskern

Positionen werden nicht nur mit einem freien Einheitspreis gerechnet.
Stattdessen:

- Materialkosten,
- Lohnstunden und Lohnsatz,
- Geraete/Transport,
- Nachunternehmer,
- Zuschlaege,
- Risiko,
- Baustellengemeinkosten,
- Skonto/Nachlass,
- Marge.

Ausgabe:

- Einheitspreis,
- Positionssumme,
- Titel- und Angebotssumme,
- Deckungsbeitrag,
- Warnungen bei extremen Abweichungen.

### 4. Lernspeicher

Local-first fuer Desktop:

- Preis- und Rezept-Historie lokal,
- Korrekturen nachvollziehbar,
- keine automatische Cloud-Uebertragung,
- Export/Backup der eigenen Erfahrungswerte,
- spaeter synchronisierbarer Cloud-Adapter.

Sicherheitsregel: Kundendaten, LV-Texte und Preise duerfen nicht unbemerkt an
externe KI-Dienste gesendet werden. Wenn KI genutzt wird, braucht es
explizite Zustimmung, klare Datenanzeige und abschaltbare Verarbeitung.

### 5. Planmengen-Abgleich

Der Planmengen-Abgleich ist ein eigener Pruefschritt zwischen LV-Import und
Preisfreigabe. Eine erkannte Planmenge ueberschreibt niemals still die
ausgeschriebene LV-Menge.

Pflichtdaten je Planbeleg:

- zugeordnete LV-Ordnungszahl,
- Planname, Plannummer, Revision und Seite,
- Messart und Einheit,
- ermittelte Menge,
- Konfidenz und sichtbarer Quellenhinweis,
- Status `vorgeschlagen`, `bestaetigt` oder `verworfen`.

Unterstuetzte Mengentypen werden kontrolliert aufgebaut:

- `St`: Symbole oder Bauteile zaehlen,
- `m`: kalibrierte Linien und Polylinien messen,
- `m2`: kalibrierte Polygone messen,
- `m3`: nur bei ausreichender Geometrie und Hoeheninformation,
- `kg`/`to`: aus Profil-/Materiallisten oder nachvollziehbarer
  Massenermittlung, nicht allein aus einer 2D-Linie.

Die Vergleichsausgabe zeigt LV-Menge, bestaetigte Planmenge, absolute und
prozentuale Abweichung, Toleranz, Planquelle und Pruefstatus. Unbekannte oder
veraltete Revisionen, abweichende Einheiten und unbestaetigte automatische
Erkennungen blockieren die Mengenfreigabe. Ein neuer Planstand macht Belege
aus alten Revisionen sichtbar ungueltig.

Technischer Start am 14.07.2026:

- `src/domain/tenderPlanQuantity.ts` definiert den ersten lokalen,
  revisionsfesten Datenvertrag fuer Planmessungen.
- Der Vergleichskern summiert nur bestaetigte Belege der aktuellen Revision.
- Automatisch per Vektor/OCR vorgeschlagene Werte bleiben bis zur manuellen
  Bestaetigung im Status `Pruefung erforderlich`.
- Einheitenkonflikte, doppelte Beleg-IDs, falsche Ordnungszahlen, ungueltige
  Seiten und veraltete Revisionen werden nicht eingerechnet und als Problem
  ausgegeben.
- Die LV-Menge bleibt unveraendert; die Planmenge wird als zweite Quelle mit
  Differenz und konfigurierbarer absoluter/prozentualer Toleranz gefuehrt.

Naechste kontrollierte Schritte:

1. Erst danach Vektor-PDF-Erkennung und OCR als Vorschlagsquellen ergaenzen.
2. Regressionstests mit anonymisierten Plan-/LV-Paaren fuer Wiederholungen,
   Massstabwechsel und neue Revisionen aufbauen.

Messkern am 14.07.2026:

- `src/domain/tenderPlanGeometry.ts` erzeugt aus einer vom Nutzer markierten,
  bekannten Referenzstrecke eine zoomunabhaengige Seitenkalibrierung.
- Kalibrierte Polylinien liefern Laengen in Metern; geschlossene Polygone
  liefern Flaechen in Quadratmetern.
- Doppelt markierte Objekt-IDs werden bei Stueckzahlen nur einmal gezaehlt.
- Nullstrecken, ungueltige Koordinaten, Flaechen ohne Inhalt und sich selbst
  schneidende Polygone werden abgewiesen, statt eine scheinbar genaue Menge zu
  erzeugen.
- Der Messkern arbeitet bewusst ohne PDF-Renderer und Dateizugriff. Die
  folgende Planansicht kann ihn deshalb verwenden, ohne eine zweite
  Rechenlogik fuer Web und Desktop einzufuehren.

Sichtbare Planansicht am 14.07.2026:

- In der LV-Position oeffnet `Im Plan-PDF messen` einen eigenen lokalen
  Messdialog fuer die aktuelle Pruefung.
- PDF-Seiten werden begrenzt gerendert, koennen vor/zurueck gewechselt und mit
  einer separaten Vektorueberlagerung markiert werden. Die PDF-Datei selbst
  wird nicht veraendert oder hochgeladen.
- Fuer `m` und `m2` markiert der Nutzer zuerst zwei Punkte einer bekannten
  Referenzstrecke. Erst nach gueltiger Kalibrierung werden Laengen- bzw.
  Flaechenwerkzeuge freigeschaltet. Fuer `St` werden Bauteile einzeln markiert.
- Planname, Plannummer, Revision, Seite, Messart und Dateiname werden als
  sichtbarer Beleg an die LV-Position uebergeben. Eine Revision bleibt Pflicht
  fuer die anschliessende Bestaetigung.
- Der Dialog ist ein eigener Lazy-Chunk. Der normale LV-Arbeitsplatz bleibt
  kompakt; PDF-Rendering und Dialogsystem werden erst beim Oeffnen geladen.
- Ein E2E-Smoke erzeugt ein lokales Plan-PDF, kalibriert eine Strecke, misst
  10 m, prueft die Abweichung gegen eine LV-Menge von 20 m und kontrolliert
  die Wiederherstellung nach Reload.
- Bestaetigte Messungen werden mit LV-Schluessel, Dokument-ID, Revision,
  Kalibrierung und Messpunkten im gemeinsamen lokalen Workspace gespeichert.
  Derselbe LV-Schluessel fuehrt nach erneutem Import zur vorhandenen Messung,
  statt einen zweiten Datensatz zu erzeugen.
- In Electron wird das ausgewaehlte PDF unter einer inhaltsbasierten stabilen
  Dokument-ID in den app-kontrollierten Dokumentordner kopiert. Der bestehende
  Dokument-Backup-Pfad nimmt diese importierte Datei zusammen mit Metadaten
  und Messgeometrie auf. Im Browser bleiben Dateiinhalt und lokaler Dateipfad
  bewusst unverfuegbar; dort wird nur der Pruefdatensatz gespeichert.
- Eine gespeicherte Electron-PDF kann aus der LV-Position erneut geoeffnet
  werden. Revision, Seite, Kalibrierstrecke und Messpunkte werden
  wiederhergestellt und lassen sich weiterbearbeiten. Eine manuell erneut
  ausgewaehlte Datei erhaelt die gespeicherte Geometrie nur bei exakt gleicher
  Inhalts-ID; eine andere PDF startet ohne alte Punkte.
- Persistierte Messmengen werden auf drei Nachkommastellen normalisiert, damit
  Gleitkomma-Rauschen keine scheinbaren Mengenabweichungen erzeugt.
- Die Planansicht hat jetzt Zoom, Fit und ein separates Verschieben-Werkzeug.
  Der Zoom reicht von 25 bis 300 Prozent und skaliert nur die sichtbare
  Darstellung. Messpunkte bleiben in stabilen PDF-Seitenkoordinaten gespeichert;
  Zoom, Fit und Pan veraendern deshalb keine Laengen-, Flaechen- oder
  Stueckwerte.
- Kalibrierungen werden nun zusaetzlich als eigener Seitenbeleg fuer
  Dokument-ID, Revision und Seite gespeichert. Weitere LV-Positionen auf
  derselben Planseite uebernehmen diese Referenzstrecke automatisch, behalten
  aber eigene Messpunkte und eigene Pruefbelege.
- Neue Planrevisionen derselben LV-Position und Planidentitaet ersetzen alte
  Belege nicht mehr still. Aeltere Belege bleiben als Historie gespeichert und
  werden mit `superseded` von der aktuellen Mengenfreigabe ausgeschlossen.
- Aus den gesetzten Messpunkten wird nun ein begrenzter Arbeitsbereich auf der
  PDF-Seite gespeichert. Beim Wiederoeffnen erscheint dieser Bereich als
  sichtbare Markierung; er hilft bei grossen Planstaenden, veraendert aber
  keine Mengenberechnung.
- Bei bestaetigten Abweichungen erzeugt die LV-Prueftabelle jetzt einen
  kontrollierten Mengen-Vorschlag. Die Planmenge wird nicht automatisch in die
  LV-Position geschrieben; Nutzer koennen sie nur per sichtbarem Button
  bewusst uebernehmen. Unbestaetigte oder automatisch vorgeschlagene
  Planmengen bleiben gesperrt, bis Planstand und Messung freigegeben wurden.
- Fuer spaetere Vektor-/OCR-Erkennung existiert jetzt ein sicherer
  Vorschlagsvertrag: automatische Mengen werden mit stabiler ID, Quelle,
  Konfidenz und Planstand erzeugt, bleiben aber immer `proposed` und werden
  vom Vergleichskern nicht als bestaetigte Planmenge verwendet.
- Als erster lokaler Auto-Analysebaustein erkennt der Domain-Kern explizite
  Mengennotizen aus textbasierten Planunterlagen, z. B. `Anzahl: 8 St`,
  `Gesamtlaenge: 278,5 m` oder `Flaeche: 12,25 m2`. Passende Werte werden
  nur als OCR-/Textvorschlaege erzeugt und muessen weiterhin manuell geprueft
  werden. Materialstaerken, Massketten und unklare Planwerte werden nicht
  geraten.
- Mehrere Planbelege derselben LV-Position unterscheiden jetzt explizit
  zwischen Gesamtmenge und Teilmenge. Nur bestaetigte Teilmengen werden
  addiert. Mehrere Gesamtmengen oder gemischte Gesamt-/Teilmengen blockieren
  den Abgleich, damit Wiederholungen wie Haus A-D und Haus E-H sowie parallele
  OCR-/Manuell-Belege nicht doppelt gezaehlt werden.
- Teilmengen koennen jetzt einem eindeutigen Planbereich zugeordnet und gegen
  eine erwartete Bereichsliste geprueft werden. Erwartete, bestaetigte und
  fehlende Bereiche werden getrennt ausgewiesen. Unbenannte, doppelte,
  unerwartete oder noch fehlende Bereiche blockieren die Mengenfreigabe.
- Fuer mehrere Teilbereiche auf derselben Planseite existiert ein eigener
  Hinzufuegen-Flow. Er verwendet dieselbe PDF und Seitenkalibrierung, beginnt
  mit leerer Messgeometrie und speichert jeden Bereich unter einer stabilen,
  bereichsbezogenen Beleg-ID, ohne den vorherigen Bereich zu ueberschreiben.
- Einzelne aktive Planbelege lassen sich nach einer Sicherheitsabfrage
  verwerfen. Der Status wechselt revisionssicher auf `rejected`; Beleg und
  Messdaten bleiben fuer die Historie sichtbar, werden aber nicht mehr in die
  Planmenge eingerechnet. Andere Belege derselben LV-Position bleiben erhalten.

UI-Anbindung am 14.07.2026:

- Der Plan-PDF-Messdialog liest den Textlayer der aktuell geoeffneten
  Planseite lokal aus.
- Passende Mengen zur LV-Einheit erscheinen als `Textvorschlaege aus PDF`.
- Ueber `Bildtext erkennen` kann die gerenderte aktuelle Planseite zusaetzlich
  mit lokalem Tesseract, deutschem Sprachmodell und lokalem WASM-Core gelesen
  werden. Worker, Core und Sprachdaten werden mit der App ausgeliefert; fuer
  den OCR-Lauf ist kein CDN-Zugriff erforderlich.
- Fuer kleinere Planbeschriftungen verwendet die OCR ein separates, auf
  3000 x 2200 Pixel begrenztes hochaufgeloestes Rendering. `OCR abbrechen`
  beendet einen laufenden Worker; danach eintreffende Ergebnisse werden
  verworfen und ein neuer Lauf kann sauber gestartet werden.
- Fuer grosse oder gedrehte Plaene kann vor dem OCR-Lauf ein rechteckiger
  `OCR-Bereich` direkt in der Planansicht markiert und die Ausrichtung auf
  0, 90, 180 oder 270 Grad gesetzt werden. Nur der markierte Ausschnitt wird
  erkannt; Auswahl und Ausrichtung stehen im gespeicherten Nachweis.
- Passende Bildtextwerte erscheinen getrennt als
  `OCR-Vorschlaege aus Planbild`. Leerergebnis, Fortschritt und Fehler werden
  sichtbar gemeldet; jeder Treffer zeigt seine Sicherheit und die Erkennung
  startet niemals automatisch.
- Der lokale Plantext-Extraktor normalisiert echte OCR-Zeichen wie `Länge`,
  `Fläche`, `Stück`, `m²` und `m³` auf die intern verwendeten LV-Einheiten.
  Dadurch funktionieren gescannte und textbasierte Planbelege konsistenter mit
  deutschen Originalbeschriftungen.
- PDF-Text- und OCR-Treffer werden anhand technischer Begriffe aus Titel und
  Langtext der aktuellen LV-Position sortiert. Starke, teilweise und fehlende
  Positionsbezuege sind sichtbar. Zusammengesetzte Begriffe werden erkannt;
  allgemeine Woerter wie `liefern` oder `montieren` erzeugen keinen Treffer.
- Ein erster kontrollierter Metallbau-Wortschatz verbindet eindeutige
  Gleichbegriffe, unter anderem `Gelaender`/`Absturzsicherung`/`Umwehrung`,
  `Gitterrost`/`Rostbelag` und `Brandschutztuer`/`Feuerabschluss`. Mehrere
  Begriffe derselben Gruppe zaehlen bei der Bewertung nur einmal.
- Die Zuordnung unterscheidet einen eindeutigen starken Treffer, mehrere
  starke Treffer, reine Teiltreffer und fehlenden Positionsbezug. Bei mehreren
  starken Mengen warnt die UI ausdruecklich vor einer mehrdeutigen Zuordnung.
  Der gewaehlte Positionsbezug wird im lokalen Planbeleg mitgespeichert.
- Ein Vorschlag kann als Messwert uebernommen werden, bleibt aber
  pruefpflichtig: Erst die normale LV-Zeile mit Revision und Bestaetigung
  macht daraus einen nutzbaren Beleg.
- Manuelle Messpunkte und Textvorschlag schliessen sich gegenseitig aus, damit
  keine gemischten Mengen entstehen.
- Uebernommene Textvorschlaege werden im lokalen Workspace als eigener
  Planbeleg mit `method: ocr`, Konfidenz und `review: proposed` gespeichert.
  Dadurch sind PDF-Textlayer, lokale Bild-OCR und Vektorquellen
  nachvollziehbar, ohne als bestaetigte Menge zu gelten.

Als erster Vektorbaustein werden gerade, gestrichene PDF-Pfade lokal aus der
PDF.js-Operatorliste gelesen, in stabile Seitenkoordinaten transformiert,
dedupliziert und begrenzt. Nach Kalibrierung erscheinen sie als bewusst
auswaehlbare Laengenvorschlaege. Kalibrier- und Laengenmesspunkte koennen an
nahe Vektorendpunkte einrasten. Uebernommene Pfade bleiben `method: vector`,
mittlere Konfidenz und pruefpflichtig. Fuer Laengen werden Kurven,
geschlossene Pfade, Fuellungen und uebergrosse Operatorlisten konservativ
verworfen.

Fuer `m2` verarbeitet derselbe Baustein geschlossene, gerade Vektorkonturen als
kalibrierte Flaechenvorschlaege. Nur geometrisch gueltige Konturen werden
angeboten; offene Linien, Kurven und selbstschneidende Polygone bleiben
ausgeschlossen. Auswahl, Overlay, Persistenz und Freigabe verwenden denselben
Pruefpfad wie die Vektorlaenge.

Fuer `St` werden mindestens zwei geometrisch identische geschlossene Konturen
ueber eine verschiebungsunabhaengige, laufrichtungsstabile Formsignatur
gruppiert. Die Anzahl bleibt ein sichtbarer Vorschlag; erst die bewusste Auswahl
setzt Mittelpunktmarken und erzeugt einen pruefpflichtigen Vektorbeleg.
Einfache identische Konturen werden unabhaengig von ihrem Drehwinkel als dieselbe
Form erkannt. Einzelne, gespiegelte, skalierte oder anderweitig abweichende
Konturen werden nicht mitgezaehlt.

Vor der Uebernahme kann jedes erkannte Vorkommen einzeln an- oder abgewaehlt
werden. Gespeichert werden nur die geprueften Markierungen; der Nachweis nennt
zusaetzlich die ausgewaehlte Anzahl im Verhaeltnis zur erkannten Symbolgruppe.

Noch offen bleiben die automatische fachliche Zuordnung von Vektorpfaden zu
LV-Positionen, der Ausbau des kontrollierten Wortschatzes zu einem
versionierten Bauteilkatalog mit projektspezifischen Begriffen, komplexe
mehrteilige Symbolvarianten, Kurvenerkennung sowie eine OCR-Nachbearbeitung
fuer verrauschte oder sehr niedrig aufgeloeste Scans.

## Umsetzung In Phasen

### Phase A: LV-Leser Fuer Desktop-Beta

- Technischer Start ist umgesetzt: `src/domain/tenderLv.ts` parst aus
  extrahiertem LV-Text Projekt-/LV-Metadaten, Titel, Ordnungszahlen,
  Positionen, Mengen, Einheiten und Bedarfspositionen. Die Funktion arbeitet
  bewusst ohne Dateizugriff; PDF-/GAEB-/Excel-Import bleiben separate
  Adapter.
- LV-Datei auswaehlen: Text-/CSV-Dateien direkt in den Pruefflow uebernehmen.
- Textbasierte PDF-Dateien lokal auslesen und den extrahierten Text in den
  Pruefflow uebernehmen.
- GAEB DA XML aus `.x83`, `.x84` und `.xml` strukturiert lesen und in denselben
  Pruefflow uebernehmen. Nicht lesbare binaere Altformate werden klar gemeldet.
- CSV-, XLS- und XLSX-Dateien ueber deutsche LV-Spalten wie OZ, Kurztext,
  Langtext, Menge, ME, EP, GB und Positionsart in denselben Pruefflow uebernehmen.
- Gescannte oder geschuetzte PDFs verstaendlich melden, statt leere oder
  falsche Positionen zu erzeugen.
- Titelstruktur, Ordnungszahlen, Mengen und Einheiten extrahieren.
- Positionen in einer pruefbaren Tabelle anzeigen.
- Vorhandene LV-Einheitspreise und LV-Gesamtbetraege anzeigen, aber nicht
  automatisch als eigene Kalkulation freigeben.
- Nicht sicher erkannte Positionen markieren.
- Manuelle Korrektur von Menge, Einheit, Kurztext und Positionsart.
- Export als strukturierte JSON-/CSV-Pruefdatei.

Stand 13.07.2026: Der Export ist umgesetzt. Nach einer abgeschlossenen
LV-Pruefung koennen die korrigierten Positionen, Quellenpreise,
Kalkulationsrezepte, berechneten Summen und Pruefhinweise als versionierte
JSON-Datei oder Excel-kompatible CSV-Datei lokal ausgegeben werden. Ungepruefte
Positionsaenderungen sperren den Export. CSV-Zellen werden gegen die Ausfuehrung
eingeschleuster Tabellenformeln abgesichert.

Akzeptanz:

- Das Beispiel-LV wird mit Seitenanzahl, Projektname, Titelstruktur und
  mindestens den sichtbaren Positionen ab Seite 23 erkannt.
- Bedarfspositionen werden nicht versehentlich in die Angebotssumme gerechnet.
- Preisplatzhalter wie `.........................` werden nicht als Preise
  interpretiert.

### Phase B: Kalkulationsmaske

- Technischer Start ist umgesetzt: `src/domain/tenderCalculation.ts` berechnet
  aus Material, Lohnstunden, Lohnsatz, Geraet, Nachunternehmer, Gemeinkosten,
  Risiko und Marge reproduzierbare Einheitspreise und Positionssummen.
  Bedarfspositionen werden getrennt von der Hauptsumme ausgewiesen.
- Pro Position Material/Lohn/Geraet/Nachunternehmer/Zuschlaege eingeben.
- Pro Position optional einen direkten Einheitspreis erfassen oder bewusst aus
  einem erkannten LV-EP uebernehmen.
- Einheitspreis automatisch berechnen.
- Titel- und Angebotssummen live berechnen.
- Nachlass/Skonto und Zahlungsziel aus dem Angebotsmodul verwenden.
- Plausibilitaet: fehlende Preise, Nullpreise, negative Werte,
  ungewoehnliche Mengen, Bedarfspositionen.

Akzeptanz:

- Angebotssumme ist reproduzierbar aus Positionen und Kalkulationsansaetzen.
- Jede Position zeigt, warum ihr Einheitspreis entsteht.
- Direkte Einheitspreise sind als solche erkennbar und werden nicht als
  automatisch berechnete Kostenbestandteile ausgegeben.

Technischer Anschluss am 12.07.2026:

- `src/domain/tenderQuoteDraft.ts` ueberfuehrt berechnete LV-Positionen in das
  bestehende Angebotspositionsformat `CommercialLineItem`.
- Bedarfspositionen bleiben standardmaessig ausserhalb des Angebotsentwurfs und
  koennen bewusst einbezogen werden.
- Angebotsentwuerfe behalten LV-/Projektkontext und Import-/Kalkulationswarnungen.
- `src/domain/tenderImportSession.ts` verbindet Parser, Kalkulationsansaetze,
  Erfahrungswert-Vorschlaege und Angebotsentwurf zu einem pruefbaren
  Import-Zwischenstand. Erfahrungswerte werden dabei nicht automatisch
  angewendet, ausser der Nutzer fordert das spaeter sichtbar an.
- Die Angebotsseite bietet als erste UI-Stufe einen LV-Textimport mit
  Pruefansicht. Text-/CSV-Dateien und textbasierte PDF-Dateien koennen lokal
  ausgewaehlt und direkt in diese Pruefansicht uebernommen werden. Gescannte
  oder geschuetzte PDFs werden klar gemeldet, weil dafuer spaeter OCR noetig
  ist. Erst nach Vorschau von LV-/Projektkontext, Positionen,
  Bedarfspositionen und Warnungen wird ein lokaler Angebotsentwurf erzeugt. Die
  Pruefansicht erlaubt bereits einfache Kalkulationswerte pro Position fuer
  Material, Lohn, Geraet, Nachunternehmer, Gemeinkosten, Risiko und Marge.
  Bestaetigte Positionen mit echten Kostenansaetzen werden als lokale
  Erfahrungswerte gespeichert; Nullpreispositionen werden nicht gelernt.
  Vorhandene LV-Einheitspreise und LV-Gesamtbetraege werden als Referenz in
  der Prueftabelle angezeigt, aber nicht automatisch als eigener
  Kalkulationsansatz uebernommen. Menge, Einheit, Kurztext und Positionsart
  koennen vor der Kalkulation korrigiert werden. Ungepruefte Aenderungen
  sperren das Anlegen des Angebotsentwurfs, bis die Summe erneut berechnet
  wurde. Aehnliche spaetere LV-Positionen zeigen diese
  Erfahrungswerte mit Quelle, Konfidenz und Score an und erlauben eine
  bewusste Uebernahme in die Kalkulationsfelder. Der lokale Abgleich
  normalisiert deutsche Umlaute und ae/oe/ue/ss-Schreibweisen, damit echte
  LV-Texte wie `Gelaender` und `Geländer` dieselben technischen
  Erfahrungswerte finden. GAEB DA XML aus `.x83`, `.x84`
  und `.xml` wird lokal in denselben Zwischenstand ueberfuehrt; Ordnungszahlen,
  Kurztext, Menge, Einheit und vorhandene Preise bleiben damit vor der
  Kalkulation pruefbar. Binaere Altformate werden nicht geraten. OCR, weitere
  GAEB-Austauschphasen und weitere kundenspezifische Tabellenprofile bleiben
  separate Folgeschritte. CSV, XLS und XLSX werden bereits lokal ueber ein
  kontrolliertes deutsches LV-Spaltenmapping eingelesen; Dateien ohne passende
  Kopfzeile werden abgewiesen, statt Spaltenwerte zu raten.
- Seit 13.07.2026 stehen fuer Tabellen-LVs die kontrollierten Profile
  `Standard-LV`, `Goldbeck-Tabellen-LV` und `MBN-Tabellen-LV` zur Auswahl.
  `Automatisch erkennen` waehlt nur ein Profil, wenn OZ sowie Kurztext oder
  Menge sicher zugeordnet sind. Ein bewusst ausgewaehltes, aber nicht passendes
  Profil blockiert den Import und leert den vorherigen Import-Zwischenstand.
- Die Goldbeck-/MBN-Profile bilden typische deutschsprachige
  Spaltenbezeichnungen ab. Sie sind keine pauschale Garantie fuer alle
  kundenspezifischen Exportversionen. Reale Beispieldateien werden spaeter als
  versionierte Profil-Fixtures ergaenzt, ohne bestehende Profile still zu
  veraendern.
- Seit 13.07.2026 koennen Nutzer eigene Tabellenprofile lokal anlegen,
  bearbeiten und loeschen. Erfasst werden Profilname, optionaler Auftraggeber
  und kontrollierte Kopfzeilen-Aliasse fuer OZ, Kurztext, Langtext, Menge,
  Einheit, EP, GB und Positionsart.
- Eigene Profile liegen im gemeinsamen `LocalWorkspace` und werden dadurch mit
  dem normalen Backup/Restore gesichert. Sie speichern keine LV-Inhalte oder
  Preise und fuehren keine zweite Angebots- oder Kalkulationsdatenhaltung ein.
- OZ sowie Kurztext oder Menge bleiben Pflicht. Aliasse werden normalisiert,
  begrenzt und dedupliziert; eingebaute Profile koennen nicht ueberschrieben
  oder geloescht werden.
- Grosse gepruefte LVs lassen sich nach OZ, Kurztext, Langtext und Einheit
  durchsuchen. Arbeitsfilter trennen Positionen ohne Kalkulation, mit
  Pruefhinweis, Bedarfspositionen und bereits kalkulierte Positionen. Der
  Status bezieht sich bewusst auf den zuletzt geprueften Stand.

### Phase C: Vorlagen Und Erfahrungswerte

- Wiederverwendbare Kalkulationsrezepte pro Gewerk.
- Eigene Preisbibliothek fuer z. B. Gelaender, Rammschutz, Treppen,
  Stahlleichtbau.
- Vorschlaege aus aehnlichen alten Positionen.
- Nutzer bestaetigt oder korrigiert Vorschlaege.

Technischer Start am 12.07.2026:

- `src/domain/tenderLearning.ts` speichert angenommene Kalkulationsansaetze als
  lokale Erfahrungswerte.
- Vorschlaege entstehen deterministisch aus Textaehnlichkeit, Einheit und
  Positionsart.
- Einheit und Positionsart sind harte Ausschlusskriterien. Zusaetzlich muss
  mindestens ein technischer Begriff uebereinstimmen; allgemeine Arbeitswoerter
  wie `liefern`, `montieren` oder `herstellen` erhoehen den Score nicht.
- Jeder Vorschlag nennt seinen Preisstand. Bis 180 Tage gilt er als aktuell,
  bis 365 Tage als pruefbeduerftig und danach als veraltet. Alternde Werte
  koennen hoechstens mittlere, veraltete nur niedrige Konfidenz erhalten; Quelle
  und urspruengliches Datum bleiben erhalten.
- Ab drei vergleichbaren Quellen berechnet derselbe Kalkulationskern den Median
  der Einheitspreise. Abweichungen ueber 35 Prozent werden als Preisausreisser
  markiert und auf niedrige Konfidenz gesetzt. Bei weniger als drei Quellen
  meldet die UI, dass noch keine belastbare Preisbandbreite vorliegt.
- Jeder Vorschlag enthaelt Quelle, Konfidenz, Score und ein bearbeitbares
  Kalkulationsrezept fuer die neue Zielposition.
- `LocalWorkspace.tenderExperiences` haelt diese Werte im gemeinsamen lokalen
  Desktop-Datenvertrag, damit Backup/Restore und spaetere Web-/Cloud-Adapter
  keine zweite Datenhaltung brauchen.
- Es findet kein automatischer Upload und keine automatische Preisfreigabe
  statt.

Erweiterung am 13.07.2026:

- Ein gepruefter Kalkulationsansatz kann direkt an der LV-Position als lokale
  Kalkulationsvorlage gespeichert werden.
- Vorlagen verwenden denselben `tenderExperiences`-Datenvertrag wie bestaetigte
  Erfahrungswerte. Es gibt keine parallele Preisbibliothek und Backup/Restore
  bleibt kompatibel.
- Eine stabile Vorlagen-ID aktualisiert eine bereits vorhandene Vorlage fuer
  dieselbe Leistungsart, Einheit und Positionsart, statt Duplikate anzulegen.
- Bei einem aehnlichen spaeteren LV erscheint die Vorlage mit Quelle,
  Konfidenz und Score. Die Werte werden erst nach `Vorschlag uebernehmen`
  angewendet.
- Die Angebotsseite bietet eine kompakte Vorlagenverwaltung. Vorlagen koennen
  nach Name, Gewerk, Leistung oder Einheit gesucht, per Tastatur bearbeitet,
  einem Gewerk zugeordnet und nach Bestaetigung geloescht werden. Alle neun
  Werte des bestehenden Kalkulationsrezepts bleiben editierbar.
- Fuer grosse LVs koennen sichtbare oder einzeln markierte Positionen gesammelt
  mit einer vorhandenen Kalkulationsvorlage belegt werden. Vor dem
  Ueberschreiben ist eine Bestaetigung erforderlich. Die App uebernimmt nur
  Positionen mit gleicher Einheit und Positionsart; Hinweise und inkompatible
  Positionen werden mit sichtbarer Anzahl uebersprungen.
- Excel-gestuetzte Schnellkalkulationsvorlagen erkennen deutsche
  Anfragebegriffe jetzt auch mit echten Umlauten, z. B. `Geländer`, `Länge`,
  `Höhe` oder `Außentreppe`. Intern werden diese Schreibweisen auf die
  bestehenden ASCII-Keywords normalisiert, damit keine zweite Vorlagenlogik
  entsteht.
- Bauuebliche Massangaben in Anfragen werden fuer diese Vorlagen kontrolliert
  normalisiert: `mm` und `cm` werden in Meter umgerechnet, `B x T` wird als
  Breite und Laenge/Ausladung verstanden und Stueckzahlen wie `1 St` werden
  fuer passende Vorlagen uebernommen.
- Nullwerte, unlesbare Werte oder unvollstaendige `B x T`-Paare werden nicht
  still als Kalkulationsbasis verwendet. Die betroffenen Pflichtfelder bleiben
  offen, damit vor einer Excel-Ausgabe bewusst nachgearbeitet wird.
- Unscharfe Anfragewerte wie `ca.`, `circa`, `etwa` oder `~` bleiben
  uebernehmbar, erzeugen aber einen sichtbaren Pruefhinweis. Verweise wie
  `gem. Plan` oder `Planunterlagen` erzeugen ebenfalls einen Hinweis und lassen
  fehlende Masse als Pflichtfeld offen.
- Die Freigabe unterscheidet jetzt harte und pruefpflichtige Zwischenstaende:
  vollstaendige harte Werte koennen normal vorbereitet werden, Circa-Werte
  laufen als `mit Pruefung`, und die LV-Position bleibt bei Warnungen bis zur
  fachlichen Klaerung gesperrt.
- Die angezeigte Erkennungssicherheit wird dabei konservativ gekappt:
  offene Pflichtfelder koennen hoechstens 45 Prozent, pruefpflichtige
  Warnfaelle hoechstens 65 Prozent erreichen.
- Manuelle Korrekturen durch Nutzer laufen durch dieselbe Validierung wie
  automatisch erkannte Werte. Leere, negative oder Nullwerte koennen
  Pflichtfelder nicht scheinbar erfuellen.
- Materialgueten und Oberflaechen werden auf die Werte der jeweiligen
  Kalkulationsvorlage normalisiert. Dazu gehoeren unter anderem `S235JR`,
  `S355JR`, `feuerverzinkt`, `FVZ`, `Pulverbeschichtung` und `walzblank`.
  Damit bleiben die automatisch erkannten Werte direkt in den sichtbaren
  Auswahlfeldern bearbeitbar.
- Der Montageumfang wird nur bei eindeutigen Aussagen automatisch gesetzt.
  `inkl. Montage`, `ohne Montage`, `nur Lieferung` und `Montage bauseits`
  werden unterschieden. Angaben wie `Montage nach Aufwand` bleiben offen,
  erzeugen einen Pruefhinweis und blockieren die Excel-Vorbereitung bis zur
  manuellen Entscheidung.
- Baustellenorte werden zuerst aus klaren Feldern wie `Ort`, `Standort` oder
  `Baustelle` gelesen. `Montage in ...` dient als begrenzter Fallback. Umlaute
  und Bindestriche bleiben erhalten, nachfolgende Anfragefelder werden nicht
  versehentlich Teil des Ortsnamens.
- Jeder Excel-Eingabewert traegt eine sichtbare Herkunft: automatisch aus der
  Anfrage erkannt, manuell geaendert oder fehlend. Dieselbe Quelle steht am
  Eingabefeld und in der Excel-Zellzuordnung; sie wird nicht in einer zweiten
  UI-Logik berechnet.
- Die Schnellkalkulationsstation ist lazy-loaded direkt in den sichtbaren
  lokalen Angebotsarbeitsplatz eingebunden. Die alte Web-Angebotsseite ist
  dafuer nicht zusaetzlich als zweite Desktop-Route aktiviert.
- Alle sichtbaren Texte der Kalkulationsstation und ihrer Vorlagen verwenden
  korrektes Deutsch mit Umlauten. Interne Template-IDs, Erkennungskeywords und
  bestehende Workbook-Dateinamen bleiben fuer Kompatibilitaet unveraendert.
- Die sichtbaren Aktionen sind nicht mehr tot: Eine versionierte lokale
  `.xlsx`-Uebergabearbeitsmappe schreibt typisierte Eingaben in die definierten
  Zielzellen, legt erwartete Rueckgabe-Zellen an und fuehrt Herkunft,
  Pruefhinweise sowie LV-Text auf einem Uebersichtsblatt. Ein zweiter Download
  gibt den freigegebenen LV-Text als lokale Textdatei aus.
- Die erzeugte Uebergabearbeitsmappe enthaelt ein versioniertes Grundmodell mit
  derselben Rechenreihenfolge wie `src/domain/tenderCalculation.ts`. Material,
  Lohnstunden, Lohnsatz, Geraet, Nachunternehmer, Gemeinkosten, Risiko und Marge
  bleiben leer, bis der Nutzer sie eintraegt; es werden keine Preise oder
  Zuschlaege erfunden. Excel berechnet daraus direkte Kosten, Zuschlagsbetraege,
  Einheitspreis und Gesamtpreis. Firmenspezifische Preislisten oder andere
  Kalkulationsregeln muessen weiterhin bewusst freigegeben und getestet werden.
- Firmeneigene Grundwerte fuer Lohnsatz, Gemeinkosten, Risiko und Marge werden
  lokal in den Einstellungen gepflegt und mit Backup-Schema 3 gesichert. Neue
  Excel-Uebergaben verwenden sie nur als sichtbare, bearbeitbare Vorschlaege.
  Material, Geraet und Nachunternehmer bleiben je Position offen; der Wert 0
  bedeutet immer `nicht vorbelegen`.
- Berechnete `.xlsx`-Dateien koennen lokal in dieselbe Station zurueckgelesen
  werden. Der Import liest EK, VK, Einheitspreis und Gesamtpreis nur aus den
  definierten Rueckgabe-Zellen des Blatts `Kalkulation`, zeigt fehlende Werte
  und warnt, wenn `Menge x Einheitspreis` nicht zum Gesamtpreis passt.
- Der Rueckimport akzeptiert nur `.xlsx` bis 10 MB und prueft die in der
  Arbeitsmappe gespeicherte Vorlagenkennung. Preise aus einer anderen
  Bauteilvorlage werden nicht uebernommen. Aenderungen an Anfrage oder
  Parametern verwerfen eingelesene Ergebnisse sichtbar, damit keine alten
  Preise am falschen Bauteil verbleiben.
- Eine vollstaendige Rueckgabe ohne fachliche Warnung kann ueber eine bewusste
  Aktion in das bestehende Angebotsmodell uebernommen werden. Die erzeugte
  Position verwendet `CommercialLineItem`; es gibt weder einen zweiten
  Angebotsstore noch eine parallele Preisposition. Inkonsistente Summen bleiben
  gesperrt, und eine bereits uebernommene Rueckgabe kann nicht doppelt angelegt
  werden.
- Jede Einzel- oder Massenveraenderung an Kalkulationswerten setzt den
  LV-Zwischenstand auf ungeprueft. Export und Angebotsanlage bleiben gesperrt,
  bis `Aenderungen pruefen` Preise und Summen neu berechnet hat.
- Die umfangreiche LV-Prueftabelle wird als eigener Lazy-Chunk geladen. Damit
  belastet der professionelle Kalkulationsarbeitsplatz nicht den normalen
  Desktop-Start und weitere LV-Funktionen vergroessern nicht erneut den
  Hauptchunk.
- Der lokale PDF-Generator fuer Angebote und Rechnungen wird ebenfalls erst bei
  der bewussten Exportaktion geladen. Dadurch bleibt der normale Desktop-Start
  frei vom PDF-Ausgabecode; das verbindliche 512.000-Byte-Bundle-Gate bleibt
  unveraendert aktiv.
- Beim Anlegen eines LV-Angebots wird die verwendete interne Kalkulation als
  normalisierter Snapshot am bestehenden Angebotsdatensatz gespeichert. Die App
  berechnet Kosten- und Verkaufssummen beim Laden erneut aus den Einzelansätzen,
  statt gespeicherten Summen blind zu vertrauen. Ein Deckungsbeitrag erscheint
  nur bei vollständiger Kostenbasis; reine Direktpreise bleiben als nicht
  belastbar gekennzeichnet. Ändert der Nutzer später die Angebotspositionen,
  werden Snapshot und zugehörige Kalkulationsherkunft verworfen.

Akzeptanz:

- Neue LV-Positionen erhalten Vorschlaege nur mit sichtbarer Quelle und
  Konfidenz.
- Korrekturen verbessern spaetere Vorschlaege lokal.

### Phase D: KI-Unterstuetzung

Nur nach stabiler lokaler Basis:

- Langtexte klassifizieren,
- Risiken und Nachweise hervorheben,
- aehnliche Positionen finden,
- Kalkulationsrezept vorschlagen,
- technische Rueckfragen erzeugen.

Nicht erlaubt fuer Phase D:

- automatisch verbindliche Preise ohne Nutzerfreigabe,
- unbemerkter Upload von LV-Texten oder Preisen,
- "perfekte" Kalkulation ohne Pruefprotokoll.

### Phase E: Profi-Ausgabe

- Angebotsdokument mit Deckblatt, Anschreiben, Positionsliste, Summen,
  optionalen Anlagen und Ausschluss-/Hinweistexten.
- Varianten/Nachlaesse.
- GAEB-/Excel-Rueckgabe spaeter.
- Angebotsvergleich: Kalkulation vs. abgegebenes Angebot vs. Auftrag.

## UI/UX-Ziel

Die Oberflaeche muss fuer Kalkulatoren schnell sein:

- linke Seite LV-Struktur,
- Mitte Positionstabelle,
- rechts Kalkulationsdetails,
- Tastaturbedienung fuer schnelle Preiseingabe,
- Filter: offen, ungeprueft, Bedarfsposition, Risiko, Nachweis,
- farbige Warnungen statt langer Fliesstexte,
- jederzeit sichtbare Angebots- und Deckungsbeitragssumme.

## Tests

- Parser-Unit-Tests mit anonymisierten LV-Auschnitten.
- E2E: PDF importieren, Positionen erkennen, Position korrigieren,
  Kalkulationswerte eingeben, Angebotssumme pruefen, Export erzeugen.
- Regression: Bedarfspositionen nicht in Gesamtsumme.
- Backup/Restore: importierte LV-Daten und Lernwerte bleiben erhalten.
- Datenschutztest: keine externe Uebertragung ohne ausdrueckliche Zustimmung.

## Nicht-Ziele Fuer Die Aktuelle Desktop-Beta

- Keine vollautomatische KI-Preisfindung.
- Kein verdeckter Cloud-Lernspeicher.
- Keine produktive GAEB-Abgabe ohne eigene Pruefphase.
- Keine rechtlich verbindliche Angebotsfreigabe ohne manuelle Kontrolle.

## REA und Wettbewerbsvergleich: Nachlauf vom 17.10.2026

### Entscheidung und Quellen

REA ist als Entwicklerwerkzeug interessant, nicht als Lernmodell fuer unsere
Kunden. Uebernommen wird das Vorgehen **Quelle → Beobachtung → Grenze → eigene
Umsetzung → Gegenprobe**. Fuer die hier benoetigte oeffentliche Produktrecherche
reichen die vorhandenen Recherche- und Testwerkzeuge; keine REA-Installation,
MCP-/Agent-Konfigurationsaenderung, neue Laufzeitabhaengigkeit oder Kopie von
REA-/Wettbewerbercode. Kundenbelege und interne Kalkulationen werden nicht an
Wettbewerber oder neue externe Analysedienste uebertragen.

Gepruefte Primaerquellen (Abruf 17.10.2026):

- [REA README, fixierter Stand 742b6f5](https://github.com/morluto/rea/blob/742b6f587f3c4ef1b8212e7376d6f3a305b194dc/README.md): CLI/MCP fuer Softwareanalyse mit Belegen und erkennbaren Grenzen, kein fertiger Wettbewerbs-Lerndienst. Die [Browserdokumentation](https://github.com/morluto/rea/blob/742b6f587f3c4ef1b8212e7376d6f3a305b194dc/docs/browser-observation.md) unterscheidet Beobachtung von Aktionen und behandelt unvollstaendige Belege nicht als Gleichheitsnachweis.
- [REA-Lizenz](https://github.com/morluto/rea/blob/742b6f587f3c4ef1b8212e7376d6f3a305b194dc/LICENSE): MIT fuer REA-eigenen Code; daraus folgt keine Nutzungsfreigabe fuer fremde Anwendungen oder deren Inhalte. Version im gelesenen package.json: 6.5.0. Nicht installiert oder funktional getestet.
- [pds: Angebot und Kalkulation](https://pds.de/software/handwerk/angebot-kalkulation): Hersteller beschreibt textbezogene Vorschlaege aus vorhandenen Positionen sowie nachvollziehbare Einkaufspreisquellen beim Lieferantenvergleich.
- [openHandwerk: Tiefenkalkulation](https://openhandwerk.de/oh/angebotsverwaltung/tiefenkalkulation-in-openhandwerk/): Hersteller beschreibt Zusammensetzung von Material und Arbeit sowie anpassbare Mengen und Zuschlaege.
- [openHandwerk: Nachkalkulation](https://openhandwerk.de/handwerksbetrieb/): Hersteller beschreibt Projektzuordnung beziehungsweise Aufteilung von Eingangsrechnungen und Soll-/Ist-Vergleiche von Arbeitskosten.

Die Wettbewerberquellen sind oeffentliche Herstellerbeschreibungen, keine
eigene Funktions-/Qualitaetsabnahme ihrer Produkte. Keine fremden Kundenkonten,
Loginschranken, privaten APIs, Binaerdateien oder proprietaeren Quelltexte wurden
untersucht. Keine Aussage, dass Bauplan Buddy bereits besser als diese Produkte
oder marktbestimmend ist.

### Abgleich mit unserem vorhandenen Code

| Anforderung | Vorhanden und jetzt geprueft | Entscheidung |
| --- | --- | --- |
| Aehnliche fruehere Leistungen finden | `tenderLearning.ts` und `tenderTechnicalMatch.ts`: eigene Historie, Einheiten-/Werkstoffkonflikte, Textscore, Alter und Mengenbezug | Nicht doppelt bauen; die vorhandenen Ergebnisse im zentralen Assistenten verstaendlich darstellen. |
| Preisquelle fachlich nachvollziehen | Quelle/Preis/Menge lagen schon vor; Kurz-/Langtext waren im zentralen Treffer nicht direkt gegenuebergestellt | Jetzt Original und aktuelle Position nebeneinander bzw. mobil untereinander; Uebernahme nur des Verkaufspreises, nicht fremder Texte/Kosten. |
| Vergleich und Ausreisser erklaeren | Median/Abweichung in der bestehenden Domain, bisher in dieser Oberflaeche kaum sichtbar | Jetzt Median ab drei geeigneten Angebotsquellen mit offenem Mengen-/Text-/Altersfilter; Ausreisserwarnung statt stiller Preisuebernahme. |
| Kosten von Verkaufspreis trennen | `calculationAssistantDraft.ts`: Material, Arbeitsstunden/-satz, Geraete, Fremdleistung, GK/Risiko/Gewinnzuschlag; bestehende Entwurfspruefung | Bestehende Rechnung beibehalten. Historische Verkaufspreise sind weder Einkaufspreise noch nachgewiesene Ist-Kosten. |
| Vom echten Projektergebnis lernen | Zentrale Projektkosten und Historie sind verschiedene Datenwege; der Assistent speichert Kostenansaetze noch nicht zentral als Lernrezepte | Folgepaket mit Datenmodell/Freigabe/Nachweis planen, nicht als bereits automatisch lernend bezeichnen. |

### Umgesetzt im zentralen Kalkulationsassistenten

- Lesbare, responsive Quellkarten mit Angebotsnummer, Verkaufspreis,
  Referenzmenge und Datum. Auf kleinen Displays reduzierte verschachtelte
  Innenabstaende; Originalvergleich aufklappbar.
- Textscore als Punkte, ausdruecklich keine technische Freigabe oder
  Erfolgswahrscheinlichkeit. Aehnliche Leistungen zeigen den vorhandenen
  fachlichen Pruefhinweis; Werkstoff-/Einheitenkonflikte bleiben ausgeschlossen.
- Der API-Feldname `acceptedAt` traegt fuer `central-quote` tatsaechlich
  `quote.createdAt`. Deshalb steht sichtbar **Angebot erstellt am**, nicht
  Lieferantenpreisdatum oder Annahme-/Freigabedatum.
- Die zentrale API setzt `sourceProjectId` auf die Angebots-ID, nicht auf eine
  Bauvorhaben-ID. Deshalb **Angebotsquellen**, keine erfundenen unabhaengigen
  Bauvorhaben. Mehrere Positionen desselben Angebots zaehlen nur einmal.
- Median erst ab drei Quellen mit gleichem Wortlaut, gleicher Menge und
  hoechstens 180 Tage altem Referenzdatum. Kein Marktpreis und kein Beleg, dass
  die damaligen Einkaufskonditionen noch gelten. Preisalter ueber 180 Tage
  bzw. ein Jahr und fehlende/abweichende Mengen erhalten eigene Hinweise.
- Nur geladene Historie: weitere Seiten bleiben sichtbar nachladbar; maximal
  drei Vorschlaege pro Position. Keine angeblich vollstaendige Marktanalyse.
- Bewusste Preisuebernahme zeigt aktive Herkunft; manuelle Positionsaenderung
  verwirft diese wie bisher. Kein stilles Umschreiben von Menge, Einheit,
  Leistungsbeschreibung oder internen Kosten; keine automatische Speicherung,
  Freigabe oder Versendung.

### Nachweis und verbleibende Arbeit

Der direkte Komponententest umfasst 21 Faelle, davon zehn neu: Originaltexte,
Median/Ausreisser, Quellenzaehlung, Mengenunterschiede, fehlende Mengen,
Altershinweise, Material-/Einheitenkonflikte, Paging, aktive Herkunft und
woertliche Darstellung fremder Texte statt HTML-Ausfuehrung. Die bisherigen
Kontowechsel-, Entwurfs-, Freigabe- und Speicherfaelle bleiben erhalten.

Die echte lokale Browserprobe verwendet JWT, Mandantenfilter, produktive Router
und eine frisch migrierte, wegwerfbare Testdatenbank ohne Antwort-Mocks. Zwei
zusaetzliche synthetische Angebote werden nur nach Pruefung des Testdatenbank-
Namens angelegt. Mit 130/140/400 EUR bei gleicher Leistung/Menge entsteht
sichtbar Median 140 EUR und 185,7 Prozent absolute Ausreisserabweichung. Das
reine Lesen/Vergleichen laesst die gespeicherten Angebote inklusive Positionen
unveraendert. 1440/390/320 px, mindestens 200 px nutzbare Quellkartenbreite,
Originaltexte, explizite Preisuebernahme und anschliessende manuelle
Kostenkalkulation mit einem unversandten Entwurf ueber 336,34 EUR bestanden.
Screenshots unter `tmp/calculation-reference-comparison/browser/` visuell
geprueft. Der erste Mobilstand war trotz fehlendem horizontalem Ueberlauf zu
schmal; Innenabstaende korrigiert und die echte Probe wiederholt.

Abschliessend besteht auch das frisch gebaute separate Windows-Testprogramm
denselben API-/UI-Vergleich, Entwurf und echten Neustart mit erhaltener Sitzung.
Windows-Screenshots unter `tmp/calculation-reference-comparison/desktop/`
visuell geprueft. Die erste starre 200-px-Pruefung hatte den reservierten
Windows-Scrollbalken nicht beruecksichtigt. Der korrigierte Test misst diesen
Plattformabstand gesondert; Ueberlauf- und Aktionsgrenzen werden unveraendert
geprueft. Die Test-Fehlerbehandlung sichert nun einen Screenshot und verlaesst
nur die synthetische Maske vor dem Beenden, damit ein nativer Dialogfehler
nicht die urspruengliche Assertion und das Aufraeumen verdeckt. Der
Anwendungs-Schliessschutz wurde nicht deaktiviert. Native Beendenabfragen bei
ungespeichertem Inhalt bleiben ein manueller Windows-Abnahmepunkt.
Die exakt zugeordneten Reste des abgebrochenen Laufs (eine Testdatenbank und
vier synthetische Auth-Konten) wurden nach Eigentumspruefung entfernt.
Das temporaere Profil `C:\Users\menke\AppData\Local\Temp\bauplan-central-test-dxRfkd`
bleibt wegen einer verweigerten Loeschung erhalten; kein Umgehungsversuch.
Auch das bereits zuvor geschuetzte Profil `bauplan-central-test-EhcIOI`
wurde nicht angetastet.

170 deklarierte Beta-Suiten / 1.799 Tests bestanden erneut nach dem letzten
Frontendstand. Typecheck, regulaerer Lint, Produktgrenze, Importinventar,
Frontend-/Backend-Diff und Artefakthygiene gruen; gezielter Lint hat den
vorhandenen `epoch.current`-Cleanup-Hinweis, keine Fehler. Der lesende
Release-Dokumentcheck bleibt gruen. Keine neue Serverpreisquelle, Migration
oder Veroeffentlichung; normale Installer-/Metadaten-/Renderer-/ASAR-Dateien
sind SHA256-identisch zum vorherigen Stand.

Nach der Testfehlerbehandlung besteht die Browserprobe erneut. Die eigenen
synthetischen Datenbanken und Auth-Konten sind bereinigt; abschliessende
Lesediagnose findet keine zur Vergleichsprobe gehoerigen Restdatenbanken.
Das lokale Supabase-Labor wird mit erhaltenen Backup-Volumes gestoppt;
Docker und andere zuvor laufende Container bleiben unberuehrt.

Priorisierte Folgepakete, nicht durch diesen Nachlauf bereits implementiert:

1. Firmenbezogene zentrale Lernrezepte mit Revisionsstand, Herkunft,
   verantwortlicher Freigabe und bewusstem Aktualisieren; Verkaufspreis,
   geplante Kosten und tatsaechliche Projektkosten strikt getrennt.
2. Belastbare Lieferanten-Preisspiegel aus bereitgestellten Angeboten bzw.
   erlaubten Schnittstellen: Einheit, Verpackung, Staffel/Mindestmenge,
   Fracht/Ruestkosten, Konditionen und Preisgueltigkeit gemeinsam vergleichen.
   Keine aus Webseiten geratenen Materialpreise automatisch uebernehmen.
3. Durchgaengige Rueckkopplung freigegebener Rechnungs-/Zeitkosten in den
   Kalkulationsarbeitsplatz; dabei Teilmengen, Sammelbelege, Nachtraege und
   fehlende Kosten nachweisbar behandeln. Erst mit anonymisierten fachlichen
   Referenzfaellen die Genauigkeit messen und weitergehende Automatik freigeben.
