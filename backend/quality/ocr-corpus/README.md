# OCR-Abnahmekorpus

Dieser Ordner ist nur die Strukturvorlage. Echte Rechnungen und Sollwerte gehören wegen Datenschutz und Geschäftsgeheimnissen **nicht in Git**.

1. Mindestens 200 anonymisierte PDF-/PNG-/JPEG-/TIFF-Belege in einen geschützten lokalen Ordner kopieren.
2. `manifest.example.json` als `manifest.json` kopieren und je Beleg eine pseudonyme Fall-ID sowie freigegebene Sollwerte eintragen.
3. Aus `backend` starten: `pnpm quality:ocr -- <absoluter-oder-relativer-Pfad-zur-manifest.json> <Ausgabeordner>`.
4. Nur die erzeugten, wertfreien Berichte freigeben. Belege und Manifest verbleiben im geschützten Prüfbereich.

Der Prozess beendet sich mit Code `0`, wenn alle Marktfreigabegrenzen erfüllt sind, mit `2` bei fachlich nicht bestandener Abnahme und mit `1` bei einem ungültigen Korpus oder technischen Aufruffehler.
