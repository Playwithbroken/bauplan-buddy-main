# Angebotsrevisionen auf Kunden-PDFs und im Versand

Stand 09.10.2026. Im Quellcode umgesetzt und mit synthetischen Daten geprüft.
Nicht in der normalen Installation aktiviert; keine Veröffentlichung.

Anschließende Absicherung: Der [verbindliche Beta-Prüfbefehl](BETA_TEST_GATE.md)
führt nun auch die zuvor übersehene Rechnungs-Suite im gemeinsamen Lauf aus und
kontrolliert die vollständige Ergebnismenge. Die unten genannten getrennten
Testläufe dokumentieren den ursprünglichen PDF-Schritt.

## Sichtbarer Belegstand

Überarbeitete Angebote nennen die unmittelbare Originalnummer und den gespeicherten
Revisionszeitpunkt als deutsches Datum in der Zeitzone Europe/Berlin. Der Hinweis
steht vor den Positionen; Fortsetzungsseiten sind als Angebotsrevision erkennbar.
Es gibt keine erfundene Revisionszählung. Entwürfe sind beim lokalen Download auch
auf Fortsetzungsseiten ausdrücklich als Entwurf gekennzeichnet.

Ein frisch heruntergeladenes, inzwischen ersetztes Original ist eine
Dokumentationskopie: „ERSETZTES ORIGINAL“, Nachfolgernummer, Status „Ersetzt“ und
ein erneuter Hinweis am Belegabschluss. Die frühere Bindefrist wird nur noch als
ursprüngliche Frist wiedergegeben, nicht als aktuelle Zusage. Zwischenstände
dürfen sowohl Vorgänger als auch Nachfolger nennen. Beträge, Positionen und
gespeicherte Konditionen werden durch diese Kennzeichnung nicht geändert.

Interne Änderungsgründe, Akteur, Datenbank-IDs und Positionszuordnungen sind nicht
Teil des Kundenhinweises. Die gemeinsame Funktion übernimmt ausschließlich
Originalnummer und Zeitstempel. Beschädigte, mehrzeilige oder selbstbezogene
Referenzen brechen die Ausgabe ab; ein fehlender historischer Bezug bleibt fehlend.
Bereits heruntergeladene oder verschickte Dateien werden nicht nachträglich geändert.

## Frischer Download und unveränderlicher Versandstand

Der zentrale Angebotsdownload liest den gespeicherten Beleg vor der Erstellung
erneut vom Server. Die Listenansicht ist kein Ersatz bei Ladefehlern. Rückgaben
mit falscher Beleg-ID werden verworfen. Vor dem Speichern der Datei wird der
Firmen-/Benutzerkontext nochmals geprüft; Antworten nach Kontowechsel oder
Verlassen der Seite lösen keinen Download aus. Firmen-CI und Druckeinstellungen
werden weiterhin aus dem vorhandenen Einstellungsweg gelesen; dessen vollständige
kontogetrennte Live-Abnahme ist hiermit nicht bewiesen.

Neue E-Mail-Versand-Snapshots erhalten den geprüften Bezug aus der unveränderlichen
serverseitigen Revisionsverknüpfung, nicht aus dem Client. Er ist Bestandteil des
Snapshot-Hashs. Der Bezug erscheint im Anschreiben und im zentral gerenderten
PDF-Anhang. Eigene Belegnummer, Dateiname und Betreff bleiben unverändert.
Bestehende Snapshots und Wiederholungen werden nicht nachträglich ergänzt oder
umgeschrieben; die optionale Erweiterung bleibt bei schemaVersion 1.

Ein ausdrücklich freigegebener Versand-Snapshot kann vor dem Versand noch den
Status DRAFT tragen. Sein Mail-Anhang erhält deshalb nicht automatisch den
Entwurfsdruck des manuellen Downloads. Versandfreigabe und das bereits vorhandene
Verbot, ersetzte Originale neu zu versenden, bleiben eigene serverseitige Prüfungen.
Es wurde keine echte SMTP-E-Mail versendet.

## Layout und native PDF-Prüfung

Beide tatsächlichen Renderer wurden verwendet: jsPDF für den lokalen Download
und PDFKit für den zentralen Mail-Anhang. Referenzfelder umbrechen innerhalb des
Druckbereichs. Hoch-/Querformat, kurze und lange Positionstabellen, 128 Zeichen
lange Bezugsnummern, Entwurf, ersetztes Original, mehrstufige Kette sowie reservierte
Absender-/Fußbereiche für eigenes Briefpapier sind in der Prüfmatrix enthalten.
Mail-Anhänge bleiben vollständige digitale Belege.

Die Sichtprüfung fand einen alleinstehenden Tabellenkopf im lokalen Querformat.
Der gemeinsame lokale Renderer hält nun Tabellenüberschrift, Spaltenkopf und
erste Position beziehungsweise deren ersten druckbaren Textabschnitt zusammen.
Einzelpreise und Mengen werden auf Textfortsetzungen nicht wiederholt.

Reproduzierbare Erzeugung und Prüfung:

```powershell
pnpm --dir backend/common build
pnpm exec tsx --tsconfig tsconfig.app.json scripts/generate-quote-revision-qa.ts
& 'C:/Users/menke/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe' scripts/verify-quote-revision-pdfs.py
```

14 native Test-PDFs mit insgesamt 40 Seiten wurden mit Poppler gerendert und
anschließend visuell geprüft. Automatische Prüfungen kontrollieren Papiermaße,
Textgrenzen, Belegkennung/Fortsetzung, interne Daten, vollständige Positionen und
exakte Netto-/Steuer-/Bruttosummen einschließlich genau einmaliger Belegkondition.
Die zwei Versand-Muster in `output/pdf/Angebot-Revision-Muster-portrait.pdf` und
`output/pdf/Angebot-Revision-Muster-landscape.pdf` sind bytegleiche Kopien der
geprüften zentralen Kurzbeispiele: eine beziehungsweise zwei Seiten. Das ist kein
Nachweis, dass jedes beliebige Kundendokument auf eine Seite passt, und keine
zusätzliche Prüfung der gesamten bestehenden Belegbibliothek.

## Tests und offene Abnahme

- Normaler Frontend-Lauf: 145 Suiten / 1.070 Tests bestanden.
- Die schon zuvor im normalen Jest-Lauf nicht entdeckte Rechnungs-Suite wurde
  separat mit `--runTestsByPath` ausgeführt: eine Suite / 16 Tests bestanden.
  Damit 146 unterschiedliche Suiten / 1.086 Tests geprüft. Die normale
  Testentdeckung bleibt zu klären; der Inventarcheck allein ersetzt sie nicht.
- Backend: 94 Angebots-, 82 Rechnungs- und 12 Lieferschein-Tests bestanden.
  Neue Tests prüfen Referenz-Whitelist, Snapshot-Hash, Nichtveränderung historischer
  Snapshots sowie Ablehnung beschädigter Referenzen. Die Referenzübernahme im
  Versand-Endpunkt ist ein statischer Quellcode-Vertragstest, kein echter
  HTTP-/JWT-/Datenbank- oder SMTP-Nachweis.
- Frontend-Typprüfung, Common-Build und Quote-Service-Typprüfung bestanden.
  Der lokale Kontoguard ist zusätzlich vor dem Dateispeichern unitgetestet;
  tatsächliche Login-/Kontowechsel- und Windows-Download-Abnahme bleibt erforderlich.
- Docker-Linux-Engine mit `docker version` nur lesend geprüft: Pipe weiterhin
  nicht erreichbar. Keine Datenbank erstellt, migriert oder verändert.
- Normale `dist/index.html` und `release/win-unpacked/resources/app.asar` sind
  per SHA256 unverändert. Keine Installation, Veröffentlichung, Domain,
  SMTP-Nachricht oder zusätzlichen Hostingkosten.

Dieser Schritt benötigt keine weitere Migration. Die zuvor vorbereiteten
Revisions- und Positionszuordnungs-Migrationen müssen dennoch zuerst isoliert
gegen echtes PostgreSQL abgenommen und danach zusammen mit kompatiblen Services,
Prisma-Client und Frontend ausgeliefert werden. Keine Einzeldateien in die laufende
Installation kopieren. Echte DB-/Gateway-/Windows-/Versand-Abnahme, Nachträge für
angenommene Aufträge und kontrollierte Revisionsrücknahme bleiben offen.
Marktreife oder vollständige Fehlerfreiheit ist nicht bewiesen.
