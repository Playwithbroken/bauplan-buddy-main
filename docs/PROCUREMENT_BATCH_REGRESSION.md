# Abgleich von Teilrechnungen und gemeinsamer Beschichtung

Stand: 23.09.2026. Automatisierte Fachlogiktests mit synthetischen Daten, kein Ende-zu-Ende-Nachweis mit echten Lieferantenbelegen.

## Geschlossene Lücke

Der zentrale `buildThreeWayMatch` prüfte wiederholte Rechnungszeilen derselben Bestellposition jeweils gegen dieselbe verfügbare Liefermenge. Zwei Zeilen mit je vier Stück konnten bei sechs gelieferten Stück einzeln als passend gelten. Wiederholte Zuordnungen werden jetzt mit `duplicate_invoice_line` abgewiesen. Eine fachlich erforderliche Aufteilung muss ausdrücklich geklärt werden; sie wird nicht stillschweigend zusammengeführt. Leere Rechnungspositionslisten erhalten ebenfalls kein positives Abgleichergebnis mehr.

## Abgesicherte Fälle

- Offene, freigegebene und bezahlte Vorrechnungen verbrauchen die verfügbare Liefermenge; abgelehnte Vorrechnungen nicht.
- Nach einer weiteren Teillieferung darf nur die tatsächlich zusätzlich verfügbare Menge berechnet werden.
- Zwei Projektbestellungen werden zusammen beschichtet: Auftrag A bestellt zehn Stück und erhält sechs, Auftrag B bestellt und erhält acht Stück. Vier Stück bleiben bei A offen.
- Die Materialbeträge sind 120 und 240 Euro. Ein gemeinsamer Rüstkostenbetrag von 100,01 Euro wird nach ausdrücklicher Bestätigung mit 50,01 und 50 Euro auf die beiden Projekte verteilt. Gesamt netto: 460,01 Euro; keine Verdopplung der Rüstkosten.
- Eine weitere Rechnung kann die bereits beanspruchten Liefermengen nicht nochmals als passend abrechnen.

Tests: `threeWayMatch.test.ts` und `procurementBatchScenario.test.ts` im Procurement-Service. Gesamtlauf: 137 Tests erfolgreich; TypeScript-Build erfolgreich.

## Noch erforderlich

### Vollständiger aktueller Prisma-Updatepfad – 04.10.2026

`pnpm --dir backend test:central-upgrade` und der kompatible Aufruf `test:goods-receipt-upgrade` verwenden dieselbe aktualisierte Probe: 36 Vorgängermigrationen → alle 49 aktuellen Migrationen, einschließlich Arbeitszeiten und persönlicher Agenda. Die frühere feste Erwartung von nur 37 Migrationen war veraltet und wurde ersetzt. Jede alte Tabelle/Spalte/Zeile bleibt erhalten; neue Tabellen und additive Spalten werden gesondert behandelt. Zusätzliche alte Kunden-, Angebots-, Rechnungs-, Projekt- und Katalogdaten mit Dezimalbeträgen und mehrzeiligen Texten sind einbezogen. Null-Defaults und das Ausbleiben erfundener Zahlungen/Termine/Lohnbuchungen/Kunden-AB sind geprüft. Aktuelle Agenda-/Lohn-Fixtures und Prisma-Lesezugriffe funktionieren danach.

49 echte Historieneinträge samt SQL-Prüfsummen, regulärer Deploy-Preflight, unverändertes Wiederholungs-Deploy und zwei unabhängige Altstand-Restores bestanden. Auch die separate `test:goods-receipt-backup`-Probe mit direkter SQL-Batch-Migration bestand erneut. Eigene Testdatenbanken/temporäre Dateien entfernt; bestehende Firmendaten nicht verändert. Details und Grenzen: [zentrale Sicherung und Rücksicherung](CENTRAL_BACKUP_RECOVERY.md). Das ist weiterhin keine vollständige Abnahme mit historischem Release-Artefakt, realer Firmenkopie oder installiertem Windows-Programm.

### Regulärer Prisma-Updatepfad – 29.09.2026

`pnpm --dir backend test:goods-receipt-upgrade` bestanden. Der neue Modus kopiert ausschließlich für die Testlaufzeit das Schema und die 36 Vorgängermigrationen in ein temporäres Verzeichnis. Prisma deploy erzeugt die Ausgangsdatenbank und echte Migrationshistorie; keine Historieneinträge werden künstlich als angewendet markiert. Nach Sicherung und verifizierter Rücksicherung läuft die vorhandene Deploy-Vorprüfung im Modus reconcile-existing, danach Prisma deploy mit dem aktuellen Migrationsbestand. Alle 37 erfolgreichen Historieneinträge und ihre SQL-SHA-256-Prüfsummen werden geprüft. Ein zweiter Durchlauf ändert weder Tabelleninhalte noch Migrationshistorie.

Der aktuelle generierte Prisma-Client liest anschließend den verknüpften Wareneingang einschließlich Gruppe und Dezimalmenge 2,5. Originalbytes stimmen mit dem gespeicherten SHA-256 überein. Die unabhängige Rücksicherung enthält weiterhin den vollständigen alten Datenstand einschließlich ursprünglicher Historie. Temporäre Migrationskopien und alle drei Testdatenbanken wurden entfernt. Ein erster Startversuch scheiterte vor dem Test an noch nicht verfügbaren Docker-Diensten; nach deren Start erfolgreicher Lauf.

Grenzen: lokaler synthetischer Zwei-Firmen-Bestand; kopiertes aktuelles Prisma-Schema mit voriger SQL-Migrationsmenge, kein unverändertes historisches Release-Artefakt. Client-Leseprüfung ist keine vollständige App-/Desktop-Abnahme. Produktive Backups, Wiederanlauf mit tatsächlich ausgelieferter Version und Freigabe bei realistischen Datenmengen bleiben separat nachzuweisen. Keine Veröffentlichung oder Änderung der bestehenden Firmendatenbank.

### Vollständiges SQL-Schema und Backup-Rücksicherung – 28.09.2026

`pnpm --dir backend test:goods-receipt-backup` bestanden. Das lokale Labor erzeugt drei zufällig benannte Wegwerf-Datenbanken: Ausgangszustand, Update-Ziel und unabhängige Wiederherstellung. Die Ausgangsdatenbank enthält das vollständige Schema aus allen 36 SQL-Migrationen vor der Sammelbuchung sowie synthetische Daten für zwei Firmen: Geschäftspartner, Lieferanten, Material, teilgelieferte Bestellungen mit Dezimalmengen, Wareneingänge mit Positionen und Originaldateien. Ein echtes pg_dump-Custom-Archiv wird im Arbeitsspeicher gehalten und mit pg_restore zweimal eingespielt. Keine App-Umgebungsdateien oder produktiven Zugangsdaten werden geladen.

Sämtliche öffentlichen Tabellen und ihre gespeicherten Zeilen werden vor/nach Rücksicherung verglichen, nach der additiven Migration unter Auslassung des neuen Batch-Feldes und der neuen Tabelle erneut. Alte Wareneingänge erhalten batchId=null. Der wiederhergestellte Originalschutz blockiert eine Inhaltsänderung; die neue Fremdschlüsselprüfung blockiert eine firmenübergreifende Gruppenzuordnung. Die zweite Rücksicherung stellt unabhängig vom bereits migrierten Ziel den alten Datenstand wieder her. Ausgangsdaten bleiben unverändert. Alle drei Testdatenbanken anschließend entfernt und deren Abwesenheit kontrolliert.

Beim ersten Testaufbau fehlte die inzwischen verpflichtende Geschäftspartner-Verknüpfung am synthetischen Lieferanten. Die Testdaten wurden korrigiert; erfolgreicher Gesamtlauf danach. Grenze: SQL-Migrationsfolge ohne Prisma-Deploy-Historie, kleiner synthetischer Bestand, kein Test einer veröffentlichten Altversion, kein produktives Backup und kein App-Rollback-Nachweis. Vor Freigabe weiter erforderlich: regulärer Deploy-Pfad mit Migrationshistorie, passender App-Version und dokumentierter Wiederanlaufstrategie; Produktionssicherung separat verifizieren. Keine Marktfreigabe.

### Migrationsvorprüfung und Bestandsdatenprobe – 28.09.2026

Die Deploy-Vorprüfung sperrt eine unvollständige oder zurückgerollte Sammelbuchungs-Migration sowie bereits vorhandene Batch-Tabellen/Indizes oder batchId-Spalten ohne abgeschlossenen Migrationseintrag. Sie liest ausschließlich und repariert oder überschreibt nichts. Die vorhandenen Backup- und Baseline-Freigaben bleiben erforderlich. Bei bereits abgeschlossenem Migrationseintrag ersetzt diese Prüfung keinen vollständigen Schema-Drift-Abgleich.

`pnpm --dir backend test:goods-receipt-batch-migration` bestanden: tatsächliche additive SQL-Migration gegen ein isoliertes, fokussiertes Altschema mit zwei Firmen, vorhandenen Wareneingängen und Originalbytes. Bestehende Felder bleiben unverändert, batchId zunächst null. Sechs Datenbank-Negativfälle bestanden: fremde Firma oder fehlende Buchungsgruppe, firmenfremdes Original, doppelte Originalverknüpfung sowie Löschen einer verwendeten Gruppe oder ihres Originals. Vorhandene Teilstrukturen werden abgewiesen. Zusätzlich sechs bestehende Preflight-Tests erfolgreich.

Alle Teststrukturen durch Rollback entfernt; Nachkontrolle: null temporäre Schemas, Auth-Testbenutzer und Gateway-Testdatenbanken. Bestehende App-Datenbank und entferntes Supabase unverändert. Diese fokussierte Probe ist kein vollständiger Upgrade-Test einer früheren Produktversion und kein Backup-Wiederherstellungsnachweis. Vor produktivem Rollout bleiben erforderlich: vollständige Ausgangsversion in isolierter Umgebung, verifiziertes Backup mit Rücksicherung, kontrollierte Migration und anschließende Funktionsabnahme. Keine Veröffentlichungsfreigabe.

### Bestätigte Sammelbuchung in der Oberfläche – 28.09.2026

Die Mehrbestellungs-Prüfung bietet nach erfolgreicher Serverprüfung und bei Schreibberechtigung jetzt „Alle Wareneingänge gemeinsam buchen“. Die eigene Bestätigung umfasst tatsächlichen Warenempfang, Warenzustand und die Zuordnung aller Positionen. Auswahländerungen verwerfen Prüfstand und Bestätigung; beide müssen erneut erfolgen. Gebucht werden exakt die geprüften Zuordnungen, Original-/Auslesehashes und Bestellversionen. Nach Erfolg bleiben Auswahlfelder gesperrt und der Buchungsbutton entfällt. Unklare Buchungsfehler sperren weitere Versuche aus demselben Prüfstand; eine fehlgeschlagene Bestandsaktualisierung macht aus einer erfolgreichen Buchung keinen Fehler.

Die Serverantwort bietet Sammelbuchung nur an, wenn die Tabelle GoodsReceiptBatch bereits vorhanden und RECEIPT_CREATE erlaubt ist. Damit bleibt die Aktion auf noch nicht migrierten Installationen deaktiviert; bestehende App-Daten wurden in diesem Schritt nicht migriert. Die Prüfung speichert bis zur ausdrücklichen Buchungsbestätigung weiterhin nichts.

Nachweise: 13 Oberflächentests bestanden (sechs neue Sammelbuchungstests und sieben bestehende Einzellieferschein-Tests), Frontend-Typecheck und Backend-Build erfolgreich. Echter `--delivery-multi`-Browserlauf bestanden: Scanupload, Positionszuordnung, Prüfung, zunächst gesperrter Buchungsbutton, Checkbox, POST 201, sichtbare Erfolgsmeldung und genau eine Gruppe mit zwei Teil-Wareneingängen. Der Lauf enthält weiterhin Versions-/Bestätigungssperren und den vollständigen Rollback beim erzwungenen Fehler der zweiten Teilbuchung. Der erste Lauf wurde durch eine laufende UI-Hot-Aktualisierung gestört; unveränderter Wiederholungslauf erfolgreich. Separater Konkurrenzmodus bleibt mit `--delivery-multi --batch-race` verfügbar (in diesem Schritt nicht erneut ausgeführt). Testdaten entfernt.

Grenzen: synthetische Belege und lokaler Serviceverbund; keine vollständige Marktfreigabe, breite Lieferanten-OCR-Abnahme oder mobile visuelle Abnahme. Migration für vorhandene Installationen weiterhin kontrolliert auszurollen.

### Atomare Sammelbuchung über API – 28.09.2026

`GoodsReceiptBatch` und additive Migration `20260928010000_goods_receipt_batch` ergänzt: ein gemeinsamer Datensatz verknüpft das Inbox-Original mit mehreren Teil-Wareneingängen. Firmenübergreifende Verknüpfungen werden durch zusammengesetzte Fremdschlüssel verhindert; pro Original/Firma ist nur eine Buchungsgruppe vorgesehen. Bestehende Wareneingänge erhalten lediglich ein optionales batchId-Feld, keine Bestandsumschreibung.

Neue Route `POST /document-inbox/:id/convert-to-goods-receipt-batch` verlangt Buchungsberechtigung, Schreib-Rollout, ausdrückliche Sammelbestätigung, Original-/Auslesehashes, vollständige Positionszuordnung und alle erwarteten Bestellversionen. Nach erneuter OCR werden Originalrevision, Zuordnung, Lieferant, offene Mengen und Dubletten in einer serialisierbaren Transaktion geprüft. Erst danach entstehen Gruppe und Teil-Wareneingänge samt Versionsänderungen, Audit-Ereignissen und Originalverknüpfung. Die gemeinsame Referenz ist nur innerhalb dieser einen neu erzeugten Gruppe zulässig; bereits gespeicherte Wareneingänge werden nicht vom Dublettenschutz ausgenommen.

Erweiterter echter `--delivery-multi`-Lauf bestanden: fehlende Bestätigung und veraltete Version abgewiesen. Ein ausschließlich in der Wegwerf-Datenbank angelegter Testtrigger erzwingt einen Fehler beim zweiten Teil-Wareneingang. Danach sind Gruppe, Wareneingänge und Audit-Ereignisse vollständig zurückgerollt; Mengen, Bestellversionen und Originaldatensatz bleiben unverändert. Testtrigger anschließend entfernt. Zwei parallele Sammelbuchungsversuche liefern genau einmal 201 und einmal 409; Wiederholung bleibt gesperrt. Genau eine Gruppe, zwei Teil-Wareneingänge über zwei/drei Stück, richtige Originalverknüpfung, bytegleiches Original und je eine Versionserhöhung nachgewiesen.

182 Service-Tests und Backend-Build bestanden. Docker Desktop musste vor dem Integrationstest wieder gestartet werden. Migration ausschließlich in einer frisch erzeugten Testdatenbank angewendet; bestehende App-Datenbank und entferntes Supabase-Projekt nicht migriert. Testdatenbank und Auth-Testbenutzer entfernt. Sammelbuchung noch nicht in der Oberfläche freigeschaltet; aktuelle Vorschau bleibt lesend. Vor produktivem Einsatz ist die Migration kontrolliert auszurollen; keine Veröffentlichungsfreigabe.

### Mehrbestellungs-Auswahl und serverseitige Vorschau – 28.09.2026

Lieferschein-Prüfansicht um positionsweise Auswahl referenzierter Bestellpositionen ergänzt. Auswahlmöglichkeiten enthalten Bestellung, Beschreibung, Einheit und offene Menge. Der lesende POST-Prüfaufruf auf `/document-inbox/:id/delivery-note-review` prüft Eingabeschema, Original-/Auslesehash, Firma und alle fachlichen Zuordnungsregeln neu. Keine Mengen oder Klassifizierungen werden gespeichert. Ergebnisse enthalten Restmengen je Zielbestellung und Bestellversionen; `multiOrderBookingEnabled` bleibt false. Der bestehende Einbestellungs-Buchungsbutton wird bei mehreren Referenzen ausdrücklich nicht angeboten.

Echter lokaler Browserlauf `pnpm --dir backend exec tsx scripts/test-local-auth-gateway.ts --delivery-multi` bestanden (Paketbefehl `test:local-delivery-multi`): künstliches Bild mit zwei Bestellreferenzen und identischen Artikelbeschreibungen, echte OCR, zwei Auswahlfelder, Prüfung erst nach vollständiger Auswahl. Erfolgreiches Ergebnis mit Restmengen null/zwei. Änderung einer Auswahl verwirft den Erfolg; zweimal dieselbe Bestellposition führt zur Klärung. Veralteter Originalhash liefert 409. Datenbanknachweis: null Wareneingänge/Rechnungen, erhaltene Mengen null und unveränderter Inbox-Datensatz. Testidentität und Datenbank entfernt.

182 Service-Tests, sieben bestehende Dialogtests, Frontend-Typecheck und Backend-Build bestanden. Auswahl wird nicht als Dialogentwurf gespeichert, bei Belegwechsel zurückgesetzt; veraltete Antworten nach Unmount werden ignoriert. Grenzen: noch keine gemeinsame atomare Buchung/Originalverknüpfung über mehrere Bestellungen, kein Produktionskorpus oder vollständiger Dauerbetriebsnachweis. Die gemeinsame Buchung darf nicht durch getrennte Buchungen mit manipulierten Lieferscheinnummern ersetzt werden.

### Ausdrückliche Mehrbestellungs-Zuordnung als Domain-Grundlage – 28.09.2026

Neue Funktion `buildMultiOrderDeliveryProposal` prüft vollständige positionsweise Zuordnungen eines gemeinsamen Lieferscheins zu mehreren ausdrücklich referenzierten Bestellungen. Jede Lieferposition darf genau einer Bestellposition zugeordnet werden; Aufteilen einer Lieferposition und mehrfaches Verwenden einer Bestellposition bleiben gesperrt. Alle referenzierten Bestellungen müssen eindeutig, derselben Firma und derselben Lieferanten-ID zugeordnet sowie empfangsfähig sein. Identische Artikelbeschreibungen werden durch die ausdrückliche Zielauswahl unterscheidbar, ohne Mengen-/Einheiten-/Lieferantenprüfung aufzuheben.

Nur der bisherige Prüfgrund MULTIPLE_ORDERS_REQUIRE_ALLOCATION kann durch vollständige Zuordnung aufgelöst werden. Andere Erkennungswarnungen, niedrige Konfidenz, Überlieferungen und bereits erfasste Lieferscheinnummern bleiben wirksam. Ausgabe enthält Bestellversionen, positionsweise Liefermengen und Restmengen; Originalauslesung und Kandidaten werden nicht verändert.

Fünf neue Testfälle bestanden, einschließlich zwei Bestellungen mit identischen Beschreibungen, unvollständigen/mehrfachen Zuordnungen, fremden Firmen, unterschiedlichen Lieferanten-IDs bei gleichem Namen, Mehrdeutigkeit, Einheiten, Mengen und Dubletten auf weiteren Bestellungen. Gesamtlauf: 182 Tests bestanden; Backend-Build erfolgreich.

Noch reine Domain-Grundlage: kein neuer API-Endpunkt, keine Auswahlfelder und keine Sammelbuchung. Der bestehende Einbestellungsablauf bleibt unverändert. Vor Freischaltung braucht es eine gemeinsame atomare Buchung samt Originalverknüpfung zu allen Teil-Wareneingängen, eine gemeinsame Dublettenidentität und erneute Versionsprüfungen; die aktuelle Dublettensperre wird ausdrücklich nicht gelockert.

### Dublettenschutz über Wareneingangswege hinweg – 28.09.2026

Gemeinsame Prüfung `assertNoDuplicateReceipt` für manuelle Wareneingänge, Lieferschein-Übernahme und Erstimport ergänzt. Abgleich auf Firmen-/Lieferantenebene über abgeschlossene Wareneingänge sämtlicher Bestellungen: Groß-/Kleinschreibung und überflüssige Leerzeichen werden vereinheitlicht, bedeutende Zeichen wie Bindestriche bleiben erhalten. Der manuelle Weg läuft nun ebenfalls serialisierbar; Import und Lieferschein-Übernahme waren bereits serialisierbar. Prüfung und Schreiben erfolgen in derselben Transaktion. Vorhandene Dubletten führen zu 409 (`supplier_delivery_note_already_received`), ohne Mengen zu verändern.

177 Service-Tests und Build bestanden. Echter lokaler `--delivery`-Lauf erneut erfolgreich, einschließlich Browserbestätigung und zusätzlichem API-Nachweis: Nach Übernahme von LS-2 wird eine manuelle Buchung von „  ls-2  “ auf einer anderen Bestellung desselben Lieferanten abgewiesen. Zwei gleichzeitige manuelle Buchungen von LS-RACE / „ ls-race “ auf unterschiedlichen Bestellungen ergeben genau einmal 201 und einmal 409; insgesamt nur eine zusätzliche gebuchte Einheit. Testdaten entfernt.

Grenzen: Ohne Lieferscheinnummer kann eine manuelle Lieferung nicht anhand dieser Referenz als Dublette erkannt werden. Mehrbestellungs-Lieferscheine werden konservativ gesperrt und benötigen einen eigenen gemeinsamen Zuordnungs-/Buchungsablauf; die Sperre darf nicht durch neue Fantasienummern umgangen werden. Keine Datenbank-Unique-Constraint oder Garantie für direkte SQL-/Fremdschreibzugriffe. Der Erstimport verwendet dieselbe Prüfung, ist in diesem Lauf aber nicht zusätzlich Ende-zu-Ende getestet. Keine bestehenden Dubletten gelöscht, keine Migration bestehender Firmendaten.

### Bestätigte Wareneingangsbuchung in der Prüfansicht – 28.09.2026

Die Lieferschein-Prüfansicht bietet jetzt bei Schreibbetrieb, serverseitiger RECEIPT_CREATE-Berechtigung und plausibler Zuordnung „Wareneingang verbindlich buchen“. Zuvor muss der tatsächliche Warenempfang einschließlich Lieferant, Positionen, Mengen und Warenzustand ausdrücklich bestätigt werden. Bestätigung wird bei Belegwechsel zurückgesetzt und nicht als Dialogentwurf gespeichert. Eine lokale Sperre verhindert parallele Klicks; API-Aufrufe werden nicht automatisch wiederholt. Übermittelte Bestellversion, Originalhash und Auslesehash entsprechen dem angezeigten Prüfstand.

Bei einem unklaren Fehler wird keine erneute Buchung aus demselben Prüfstand angeboten; der Anwender muss schließen, Bestand aktualisieren und erneut prüfen. Erfolgreiche Buchung bleibt als Erfolg sichtbar, auch wenn die anschließende Bestandsaktualisierung scheitert. Nach Erfolg entfällt die Buchungsaktion, die Übersicht und der Dokumenteneingang werden neu geladen.

Nachweise: sieben neue Komponententests bestanden (Bestätigung/Payload, schreibgeschützt, fehlende Serverberechtigung, unsichere Zuordnung, Buchungsfehler, Belegwechsel, fehlgeschlagene Aktualisierung nach Erfolg); in Jest-Testliste aufgenommen. Frontend-Typecheck und Backend-Build erfolgreich. Echter lokaler `--delivery`-Browserlauf bestanden: Upload, Prüfansicht, zunächst gesperrter Button, Checkbox, Buchung 201, sichtbare Erfolgsmeldung, genau ein Wareneingang und unverändertes Original mit Verknüpfung. Separater `--delivery --delivery-race`-Lauf erneut bestanden: zwei gleichzeitige API-Aufrufe ergeben genau einen Erfolg und eine Sperre. Testbenutzer und Testdatenbanken entfernt.

Grenzen: synthetische einseitige Belege und lokale isolierte Dienste. Kein breiter Lieferantenkorpus, keine mobile visuelle Abnahme, kein Mail-/Worker-Dauerbetrieb und keine allgemeine Produktionsfreigabe. Konkurrenz mit anderen manuellen Importwegen sowie einheitlicher Dublettenschutz bleiben gesondert abzusichern.

### Bestätigte Lieferschein-Buchung über API – 28.09.2026

Neue Route `POST /document-inbox/:id/convert-to-goods-receipt`: verlangt RECEIPT_CREATE, aktiven Schreib-Rollout, explizite Bestätigung, erwartete Bestellung/Version sowie Hashes von Original und Ausleseergebnis. Original wird erneut geprüft und außerhalb der Transaktion ausgelesen. Innerhalb einer serialisierbaren Transaktion werden Belegrevision, Firmenzuordnung, Bestellstatus, Lieferant, Dubletten und offene Mengen neu geprüft; anschließend Mengen/Bestellstatus aktualisiert, ein Wareneingang erzeugt, das unveränderte Original verknüpft und ein Audit-Ereignis geschrieben. Abweichungen rollen alle Änderungen zurück. Vorschau und Buchung verwenden dieselbe Kandidaten-/Zuordnungslogik.

Erweiterter lokaler `--delivery`-Lauf bestanden: fehlende Bestätigung (400), abweichender Auslesehash, veraltete Bestellversion und Überlieferung (409); anschließend zwei parallele authentifizierte Buchungsversuche mit genau einem Erfolg (201) und einer Sperre (409). Wiederholter Versuch ebenfalls gesperrt. Datenbanknachweis: genau ein Wareneingang über zwei Stück, richtige Person/Lieferscheinnummer, genau eine Versionserhöhung, vollständig erhaltene Bestellung, Originalverknüpfung und bytegleiches Original; keine Rechnung erzeugt. Testbenutzer und Datenbank entfernt. 174 Service-Tests und Build bestanden.

Grenzen: Buchung per authentifiziertem HTTP getestet, noch kein Buchungsbutton in der Prüfansicht (`bookingEnabled` bleibt false). Kein Nachweis für sämtliche konkurrierenden manuellen/anderen Importwege; Dublettenschutz ist vor Produktionsfreigabe auch dort zu vereinheitlichen. Keine neue Migration, keine Änderung an bestehenden Firmendaten. Synthetisches Scanlayout, erneute synchrone OCR, 500-Bestellungen-Grenze und übrige Testgateway-Grenzen bleiben bestehen.

### Lieferschein-Prüfansicht im Browser – 27.09.2026

Im zentralen Dokumenteneingang steht für unverknüpfte PDF-/Bildbelege in RECEIVED/REVIEW_REQUIRED die Aktion „Als Lieferschein prüfen“ bereit. Der neue Dialog zeigt erkannte Kopfdaten, Bestellreferenzen, Lieferpositionen, errechnete Restmengen und Prüfgründe. Passende Zuordnung und Klärungsbedarf sind sichtbar getrennt; es gibt keine Buchungsaktion. Ladezustand und Fehlermeldung sind vorhanden. Wechsel/Schließen schützt vor nachträglich eintreffenden Antworten eines alten Belegs. Der API-Aufruf wiederholt OCR bei Fehlern nicht automatisch und hat ein 60-Sekunden-Clientlimit (kein serverseitiger OCR-Abbruch).

Erweiterter `--delivery`-Lauf erfolgreich: echtes Hochladen, Klick auf die neue Aktion, Anzeige der passenden Lieferscheinnummer, Überlieferungswarnung bzw. plausibler Zuordnung und Schließen des Dialogs für zwei unterschiedliche Belege. Datenbankprüfungen bestätigen weiterhin keine Wareneingänge/Rechnungen und unveränderte Belege/Mengen. Firmen-/Prüfsummensperren bleiben getestet. Frontend-Typecheck erfolgreich. Eine anfänglich falsche Testannahme zur Anzahl der Dialogbuttons wurde an die bestehenden Minimieren-/Maximieren-/Schließen-Steuerelemente angepasst; keine Produktprüfung entfernt.

Grenzen: synthetische einseitige Bilder, Desktop-Chromium; keine mobile visuelle Abnahme oder breite Lieferantenlayout-Abdeckung. Keine bestätigte Wareneingangsbuchung, kein Lieferschein-Worker und kein Produktionsbetriebsnachweis. Als Nächstes ist die transaktional abgesicherte, ausdrücklich bestätigte Buchung mit Originalverknüpfung, Versions- und Dublettenschutz erforderlich.

### Lesender Lieferschein-Prüfendpunkt – 27.09.2026

`GET /document-inbox/:id/delivery-note-review` ergänzt. Benötigt `PROCUREMENT_READ`, lädt ausschließlich den Beleg der aktuellen Firma, akzeptiert nur unverknüpfte Belege im Status RECEIVED/REVIEW_REQUIRED und unterstützte PDF-/Bildformate. Prüft SHA-256 gegen Originalbytes, liest Text/OCR aus und gibt Lieferschein-Auslesung plus Bestellvorschlag zurück. Keine Klassifizierung, Lieferung oder Rechnung wird gespeichert; `bookingEnabled` ist ausdrücklich false. Geschlossene Bestellungen werden für Dubletten berücksichtigt. Bei mehr als 500 Bestellungen erzwingt ein Prüfgrund die Klärung, statt eine vollständige Suche vorzutäuschen.

Integration `pnpm --dir backend exec tsx scripts/test-local-auth-gateway.ts --delivery` bestanden; Paketbefehl `pnpm --dir backend test:local-delivery-review`. Echte Anmeldung und Browserupload zweier synthetischer Lieferscheinbilder, danach authentifizierter API-Aufruf mit realer lokaler OCR. Drei gelieferte bei zwei bestellten Stück erfordern Prüfung; zwei Stück ergeben einen bestätigungsfähigen Vorschlag mit Restmenge null. Inbox-Datensatz bleibt unverändert, erhaltene Menge bleibt null, keine Wareneingänge oder Rechnungen entstehen. Fremdfirmenbeleg trotz gefälschtem Firmenheader: 404. Separat angelegter künstlicher Beleg mit falschem Originalhash: 409. Testdaten anschließend entfernt.

Der erste Negativtest versuchte einen Originaldatensatz zu verändern und wurde von dessen Datenbanksperre verhindert. Angepasst wurde ausschließlich die Testvorbereitung (separate synthetische Belege), nicht die Unveränderbarkeit. 174 Service-Tests und Build bestanden. Grenzen: Auslesung auf Anfrage, noch kein gespeicherter Lieferschein-Workerablauf, keine Prüfansicht und keine Buchungsroute. OCR läuft synchron; für Produktionsbetrieb sind Laufzeit-/Parallelitätsbegrenzung und Wiederverwendung geprüfter Ergebnisse erforderlich. Kein vollständiger Lieferschein-Browserworkflow und keine Produktionsfreigabe.

### Sichere Lieferschein-Bestellzuordnung als Domain-Grundlage – 27.09.2026

Neue reine Funktion `buildDeliveryNoteMatchProposal`: berücksichtigt nur Kandidaten der angegebenen Firma und verlangt genau eine passende Bestellreferenz, passenden Lieferantennamen, empfangsfähigen Bestellstatus und eindeutige Positionsbeschreibungen. Stück-Schreibweisen werden verglichen, unterschiedliche Dimensionen nicht umgerechnet. Lieferscheinnummern bereits erfasster Lieferungen desselben Lieferanten werden auch über andere mitgelieferte Bestellungen hinweg geprüft. Das ist eine Vorschlagsprüfung gegen übergebene Daten, keine transaktionale Dublettengarantie.

Positionsmengen werden in Tausendste umgerechnet und gegen bestellte minus bereits erhaltene Mengen geprüft. Restmenge nach der vorgeschlagenen Lieferung wird ausgewiesen; Überlieferungen, ungültige Mengen, wiederverwendete Bestellpositionen, mehrdeutige Beschreibungen und bestehende Auslesewarnungen verhindern `READY_FOR_CONFIRMATION`. Bestellversion wird für eine spätere transaktionale Prüfung mitgegeben. Hohe OCR-Konfidenz ersetzt keine Bestätigung.

Sechs neue Testfälle einschließlich Firmenisolation, Teil-/Restmenge, Dezimalmengen, Einheiten, Mehrdeutigkeit, Status und Dubletten erfolgreich. Gesamtlauf Einkaufsdienst: 174 Tests bestanden, TypeScript-Build erfolgreich. Noch nicht an Worker/API/Oberfläche angebunden, keine Datenmigration oder Buchung. Nächster Integrationsschritt: eigener lesender Lieferschein-Prüfendpunkt und Prüfansicht. Vor Buchungsanbindung müssen Version, Firma, Originalverknüpfung und Dubletten erneut in derselben Transaktion geprüft werden. Mehrbestellungs-Lieferscheine bleiben ausdrücklich zur manuellen Zuordnung offen.

### Grundlage zur Lieferschein-Auslesung – 27.09.2026

Neue getrennte Domain-Funktion `extractDeliveryNoteFromText` für einen ausdrücklich begrenzten ersten Tabellenaufbau: `Pos. Bezeichnung Geliefert Einheit`. Liest Lieferscheinnummer, explizites Lieferdatum, benannten Lieferanten/Absender, Bestellreferenzen und gelieferte Mengen ohne Preise. Rechnungen bzw. gemischte Rechnungs-/Lieferscheintexte werden nicht als Lieferschein übernommen. Nicht unterstützte Bestellt/Geliefert/Rest-Spalten, mehrdeutige Zahlen, doppelte Positionsnummern, ungültige Daten, mehrere Bestellungen und niedrige OCR-Konfidenz erzeugen Prüfgründe.

Fünf neue Tests bestanden, darunter ein synthetisches Lieferscheinbild mit echter lokaler OCR. Die Funktion ist bewusst noch nicht an Worker, API oder Oberfläche angeschlossen: keine neue Wareneingangsbuchung, keine automatische Bestellzuordnung und kein Lieferschein-Browsernachweis. Vor Anbindung benötigt sie einen typisierten separaten Prüfablauf, positionsweise Zuordnung und transaktionale Original-/Dublettensicherung. Mehrere Bestellungen müssen ausdrücklich auf Positionsebene verteilt werden. Unterstützt ist noch kein allgemeiner Lieferantenlayout-Katalog; numerische Artikelbeschreibungen können konservativ zur Prüfung führen.

### Scanvarianten und OCR-Sicherheitssperre – 27.09.2026

Zwei zusätzliche synthetische Bildtests mit echter lokaler OCR bestanden: 1,5 Grad Schräglage und graue Schrift (#aaaaaa) auf weißem Hintergrund. Rechnungsnummer, Lieferant, Rechnungs-/Fälligkeitsdatum, Bestellreferenz, Netto/Steuer/Brutto und Positionsmenge/-preis/-betrag werden gegen feste Sollwerte geprüft. Gesamtlauf des Einkaufsdienstes: 163 Tests bestanden; TypeScript-Build erfolgreich.

Neue Schutzprüfung `OCR_CONFIDENCE_REVIEW`: OCR-Extraktionen mit Konfidenz unter 0,85 oder ungültigem Wert werden zur Klärung gesperrt, selbst wenn Bestellung und Beträge passen. 0,85 ist eine vorläufige Sicherheitsgrenze, keine am Lieferantenkorpus kalibrierte Fehlerwahrscheinlichkeit. Hohe Konfidenz ersetzt weder fachlichen Abgleich noch Benutzerbestätigung. Ein besser lesbarer Beleg oder erneutes Auslesen ist erforderlich; ein manueller Korrektur-/Freigabeworkflow wird hier nicht hinzugefügt.

Erweiterter `--scan`-Browserlauf bestanden: Nach echter OCR wird ausschließlich die Extraktion des synthetischen Belegs in der Wegwerf-Datenbank vorübergehend auf Konfidenz 0,4 gesetzt. Warnung sichtbar, Übernahme-Schaltfläche fehlt, direkter authentifizierter API-Aufruf liefert 409 (`document_inbox_match_not_safe`), keine Rechnung angelegt. Nach Wiederherstellung der ursprünglichen Extraktion gelingt die bestätigte Übernahme. Dies prüft die Sperre kontrolliert, nicht eine absichtlich unzuverlässige OCR-Antwort. Testbenutzer und Testdatenbank entfernt.

Lieferschein-Status geprüft: Der Abgleich nutzt gespeicherte Wareneingänge und deren Lieferanten-Lieferscheinnummern. Das ist noch kein automatischer Upload-/Auslese-/Zuordnungsablauf für Lieferscheine. Reale unscharfe Fotos, Handschrift, weitere Layouts und der mindestens 200 Belege umfassende Abnahmekorpus bleiben offen.

### Bildscan-OCR bis zur Browserübernahme – 27.09.2026

Testmodus `--scan` ergänzt; Paketbefehl `pnpm --dir backend test:local-scan-browser`. Direkter Lauf (`pnpm --dir backend exec tsx scripts/test-local-auth-gateway.ts --scan`) bestanden. Die PDF-Fixture enthält ausschließlich ein gerastertes Rechnungsbild, keine versteckte Textebene. Echter Browserupload, produktiver Extraktionsworker und echtes lokales deutsches OCR-Modell; keine nachgebildeten OCR- oder API-Antworten. Datenbankprüfungen bestätigen Quelltyp OCR, Rechnungsnummer, Lieferant, Rechnungs-/Fälligkeitsdatum, Bestellreferenz, Mengen und sämtliche Summen sowie unveränderte Originalbytes/SHA-256.

Beide Mengenfälle bestanden: drei Stück auf der Rechnung bei zwei gelieferten sind im Dialog BLOCKED, ohne Übernahme-Schaltfläche; direkter authentifizierter API-Versuch liefert 409 (`document_inbox_line_match_not_safe`) und erzeugt keine Rechnung. Der zweite Scan über zwei Stück zu je 50 Euro lässt sich im Browser bestätigen und wird als genau eine Rechnung über 100 Euro netto mit Originalverknüpfung gespeichert. Testidentität und Wegwerf-Datenbank anschließend entfernt.

Grenzen: sauberes synthetisches einseitiges Scanbild. Unscharfe/gedrehte Fotos, verschiedene Lieferantenlayouts, Handschrift und reale mehrseitige Belege sind noch nicht abgenommen. Liefermenge ist vorbereitet, nicht aus einem hochgeladenen Lieferschein ermittelt. Kein E-Mail-Eingang, kein Worker-Dauerbetrieb, kein Produktions-Virenscanner oder vollständiger Serviceverbund. Keine allgemeine Veröffentlichungsfreigabe.

### PDF-Upload, Extraktionsworker und Liefermengensperre im Browser – 27.09.2026

Neuer Testmodus `--pdf` in `backend/scripts/test-local-auth-gateway.ts`, aufrufbar über `pnpm --dir backend test:local-pdf-browser`. Direkter Lauf mit `pnpm --dir backend exec tsx scripts/test-local-auth-gateway.ts --pdf` erfolgreich. Verwendet reale lokale Anmeldung, Gateway, Einkaufsrouter, migrierte Wegwerf-Datenbank, Chromium und den produktiven Extraktionsworker ohne simulierte API-Antworten.

Zwei selbst erzeugte Text-PDFs prüfen denselben vorbereiteten Auftrag mit zwei gelieferten Stück. Bei drei berechneten Stück zeigt der Abgleich BLOCKED; die Übernahme-Schaltfläche fehlt. Auch ein direkter authentifizierter Übernahmeversuch scheitert mit 409 und `document_inbox_line_match_not_safe`, ohne Rechnung anzulegen. Zwei berechnete Stück werden als MATCHED angezeigt und nach Browserbestätigung als genau eine Rechnung mit 100 Euro netto und zwei Stück gespeichert. Originalbytes, SHA-256, PDF_TEXT-Extraktion, Prüfstatus und Originalverknüpfung sind in der Datenbank geprüft. Ein zweiter Worker-Aufruf findet keine weiteren unbearbeiteten Belege.

Der erste Testbeleg enthielt zunächst kein Fälligkeitsdatum und wurde daher vor dem erwarteten Mengenfehler abgewiesen; die synthetischen Belege wurden vervollständigt. Keine Produktivvalidierung wurde dafür gelockert. Testbenutzer und Wegwerf-Datenbank wurden entfernt. Grenzen: kein Scan-/Bild-OCR-Browserlauf, kein Lieferschein-Upload (Liefermenge ist vorbereitet), kein E-Mail-Eingang, kein Worker-Dauerbetrieb und keine vollständige Produktionsabnahme. Fehlende Nebenservices liefern im Harness weiterhin 404; beim Beenden können noch laufende Hintergrundanfragen abgebrochen werden.

### Gemischte Text-/Scan-PDFs – 27.09.2026

Fehler reproduziert und behoben: Die Texterkennung entschied zuvor anhand der gesamten Textmenge im PDF, ob OCR nötig war. Eine textreiche erste Seite konnte dadurch nachfolgende bildbasierte Seiten verdecken. Nun erfolgt die Entscheidung pro Seite. Seiten mit ausreichend Text bleiben unverändert; textarme Seiten werden gerendert und per OCR verarbeitet. Die Seitenreihenfolge bleibt erhalten, und je Seite wird nur eine Textrepräsentation verwendet, damit erkannte Positionen nicht durch doppelte Textschichten verdoppelt werden. Leere OCR-Ergebnisse brechen die Verarbeitung ab, statt eine Seite stillschweigend wegzulassen. PDF-Ressourcen werden im Erfolgs- und Fehlerfall freigegeben.

Regression: synthetisches zweiseitiges PDF, gezielt eingesetzter Test-Recognizer, genau ein OCR-Aufruf, zwei Positionen ohne Verdopplung, gemittelte Konfidenz und Abbruch bei leerer OCR. Vor der Änderung fehlgeschlagen, danach erfolgreich. Der vorhandene separate Test mit echtem lokalem deutschem OCR-Modell besteht ebenfalls. Gesamtlauf: 160 Tests erfolgreich; TypeScript-Build erfolgreich.

Grenzen: Die 80-Zeichen-Heuristik pro Seite ist keine vollständige Layoutanalyse; Scanbereiche auf einer bereits textreichen Seite sind damit nicht abgesichert. Eine tatsächlich leere Seite kann konservativ einen Fehler auslösen. Bestehende Seitenlimits bleiben erhalten. Noch kein vollständiger PDF-/Scan-Upload im Browser und kein Qualitätsnachweis mit realen Lieferantenbelegen.

### Browser-Freigabe und interne Zahlungsmarkierung – 27.09.2026

Erweiterter Rechnungs-Browserlauf erfolgreich (`pnpm --dir backend exec tsx scripts/test-local-auth-gateway.ts --invoice`): Nach Upload und Übernahme gibt der MANAGER dieselbe Rechnung im Browser frei; Status, Freigabeperson und Zeitpunkt sind in der Datenbank geprüft. Die Zahlungsmarkierung ist für diese Rolle nicht sichtbar und wird auch beim direkten authentifizierten Gateway-Aufruf mit 403 abgewiesen.

Nur der synthetische lokale Testbenutzer wird anschließend in Supabase und der Wegwerf-Datenbank auf ADMIN gesetzt. Eine bewusst erzeugte Abweichung zwischen Positionsbetrag und Rechnungssumme führt beim Browser-Klick zur Sperre mit 409 (`invoice_match_unreliable`). Freigabestatus, Version und fehlender Zahlungszeitpunkt bleiben unverändert; die Oberfläche verlangt eine Aktualisierung. Nach Wiederherstellung des richtigen Betrags und Neuladen gelingt die interne Zahlungsmarkierung. Geprüft: PAID, richtige Person, gesetzter Zeitpunkt, genau eine Versionserhöhung und weiterhin genau eine Rechnung. Keine Bankzahlung ausgelöst.

Aufräumen separat per SQL bestätigt: null Auth-Benutzer im isolierten lokalen Teststack und null temporäre `auth_gateway_test_*`-Datenbanken. Bestehende Firmendaten und entferntes Supabase-Projekt bleiben unberührt. Das Firmen-Onboarding wird im Harness übersprungen; dessen Nebenservices sind nicht eingebunden. Weiter offen: reale Lieferantenvarianten, OCR-/E-Mail-Eingang, Produktions-Virenscanner, vollständiger Serviceverbund und Deployment-Abnahme. Kein allgemeiner Nachweis der Marktreife.

### Echter Browser-Rechnungsupload und Übernahme – 27.09.2026

`pnpm --dir backend test:local-invoice-browser` erfolgreich: Chromium-Anmeldung bei lokalem Supabase, produktiver Session-Endpunkt, erneutes Laden der Einkaufsansicht, Datei-Upload durch den echten Gateway/Einkaufsrouter, KoSIT-Prüfung, Prüfansicht und bestätigte Übernahme. Keine nachgebildeten API-Antworten. Der originale XML-Inhalt und sein SHA-256 stimmen mit dem gespeicherten Beleg überein; der akzeptierte Prüfnachweis ist an denselben Hash gebunden.

Datenbanknachweis: genau eine Lieferantenrechnung in Firma A, 99 Euro netto, separate Positionskorrekturen von 2 Euro Rabatt und 1 Euro Zuschlag, 99 Euro Bestellzuordnung und verknüpfter Posteingangsbeleg. Wiederholte Übernahme per authentifiziertem HTTP-Aufruf über den Gateway abgewiesen (409); Firma B enthält keine Rechnung. Temporäre Datenbank und der erzeugte Auth-Benutzer wurden entfernt.

Die lokale Supabase-Testumgebung musste wegen neu reservierter Windows-Ports mit Datenerhalt auf 46321 (API), 46322 (DB) und 46324 (Testpostfach) umgestellt werden. Bestehende App-Datenbank und entferntes Supabase-Projekt blieben unverändert.

Freigabe/Zahlungsmarkierung im selben Browserablauf ist durch die obige Erweiterung abgedeckt. Offen bleiben reale Lieferantenvarianten, OCR und E-Mail, Produktions-Virenscanner sowie vollständiges Deployment. Dieser Test benutzt synthetische XML und eine vorab angelegte Bestellung mit Liefermenge. Nebenservices für Ausgangsrechnungen/Lieferscheine und Service Worker bleiben außerhalb dieses Testgateways; keine allgemeine Produktionsfreigabe.

### Browseranmeldung und Sitzungswiederherstellung – 25.09.2026

`pnpm --dir backend test:local-auth-browser` bestanden: echtes Chromium-Formular → lokale Supabase-Passwortanmeldung → produktiver Session-Endpunkt → Gateway-Auth/Proxy → Einkaufsrouter → frisch migrierte Testdatenbank. Beide Firmen wurden künstlich angelegt; angezeigt wird nur die angemeldete Firma. Nach Browser-Neuladen bleibt die zentrale Einkaufsansicht erhalten. Auth-Testbenutzer und temporäre Datenbank wurden entfernt.

Behobener Fehler: `AuthContext` prüfte beim ersten Render zunächst den voreingestellten Offline-Modus und löste vor der zentralen Sitzungswiederherstellung eine Weiterleitung aus. Der Anmeldemodus wird nun unmittelbar aus der Konfiguration ermittelt. Der Browserfall reproduzierte den Fehler vor der Änderung und besteht danach.

Testgrenzen: Kein Rechnungsupload/-buchen in diesem Browserlauf. Kein vollständiges Produktionsgateway; eingebunden sind die echten Auth-Routen und der echte Einkaufsproxy/-router. Rechnungs-/Lieferscheindienste fehlen in diesem begrenzten Harness. Service Worker deaktiviert, lokale Auth-Anbindung über Vite-Proxy, keine simulierten API-Antworten und keine externen Browserverbindungen. Vollständige Rechnungsübernahme über diese Sitzung bleibt der nächste Schritt.

### Echte lokale Anmeldung bis zum Einkaufsbestand – 25.09.2026

`pnpm --dir backend test:local-auth-gateway` erfolgreich. Echte Passwortanmeldung beim lokalen Supabase, echte Gateway-Auth-Middleware mit Datenbankabgleich, produktiver Einkaufsproxy und Router sowie eine frisch migrierte isolierte Datenbank. Zwei synthetische Firmen besitzen unterschiedliche Bestellungen; der angemeldete Manager sieht ausschließlich seine Firma, auch mit gefälschten Mandanten-/Rollenheadern.

Fehlende und ungültige Tokens führen zu 401; fehlender gespiegelter Benutzer, Sperrung, Rollenabweichung und falsche Firmenmitgliedschaft zu 403. Wiederhergestellte Mitgliedschaft erlaubt den Zugriff erneut. Nur der neu angelegte Testbenutzer und die neue Testdatenbank wurden entfernt. Keine entfernten Auth-Zugangsdaten und keine bestehende App-Datenbank verwendet. Offen bleibt der Browserablauf mit dieser Anmeldung und anschließender Rechnungsübernahme; dieser Test prüft den lesenden Einkaufszugriff, nicht bereits sämtliche Schreibberechtigungen.

### Gemeinsame Gateway-Weiterleitung und erneuter Datenbanktest – 25.09.2026

Alle sieben tatsächlich registrierten Service-Proxys (Angebote, Projekte, Einkauf, Lieferscheine, Rechnungen, Benachrichtigungen und PDF) verwenden jetzt `serviceProxy.ts`. Die bestehenden Zielpfade bleiben erhalten, insbesondere `/api/pdf` → `/generate`. JSON-Inhalte werden nach dem Einlesen wiederhergestellt; Anfragen ohne Request-Body erhalten keinen künstlichen `{}`-Inhalt. Vom Client mitgesendete Identitätsheader werden durch den bereits authentifizierten Gateway-Kontext ersetzt.

47 Gateway-Tests bestanden, darunter 21 zusätzliche lokale HTTP-Fälle (POST, PATCH und GET je Route) mit Zielpfad, Query-Parametern, Unicode, Byte-Länge und Identitätsheadern. Der bestehende Test für bytegleiche XML-/PDF-Uploads besteht ebenfalls. Gateway-Build erfolgreich. Diese Tests setzen eine synthetische Identität und ersetzen weder Supabase-Login noch fachliche Service-Tests.

Docker Desktop wurde wieder gestartet; die vorhandenen PostgreSQL-/RabbitMQ-Container melden sich gesund. `pnpm --dir backend test:adjusted-invoice-upload-api` erneut erfolgreich: echter XML-Upload, Normprüfung, Dublettenschutz, Reprocess/Worker, Übernahme mit gespeicherten Positionskorrekturen, Freigabe und Konsistenzsperre vor interner Zahlungsmarkierung. Ausschließlich die eigens angelegte synthetische Testdatenbank wurde anschließend entfernt; bestehende Datenbestände wurden nicht migriert oder verändert. Der vollständige Browser-/Supabase-/Gateway-/Datenbanknachweis bleibt offen.

### Gateway-Weiterleitung für den Einkauf – 25.09.2026

Vor dem durchgehenden Anmeldetest wurde die echte HTTP-Weiterleitung separat abgesichert. Das Gateway verarbeitet JSON bereits mit `express.json()`; der Einkaufsproxy stellt diesen verbrauchten Request-Body nun mit `fixRequestBody` wieder her. XML und PDF bleiben unveränderte Upload-Streams. Die produktive Route verwendet dieselbe Proxy-Fabrik wie der neue Test.

`pnpm --dir backend --filter @bauplan/api-gateway test`: 25 Tests bestanden, einschließlich drei HTTP-Prüffällen für Konvertierungs-JSON (Bestellrevision, Bestätigung, Umlaute und korrekte Byte-Länge), XML-Upload und binären PDF-Upload. Fremde Benutzer-, Rollen-, Mandanten- und Planheader werden entfernt; maßgeblich ist die bereits authentifizierte Gateway-Identität. Gateway-TypeScript-Build erfolgreich.

Grenzen: Zwei lokale HTTP-Server, synthetische Identität und ein empfangender Testserver; kein echter Supabase-Login und keine Datenbankbuchung. Docker war beim Prüfen nicht verfügbar. Der vollständige Browser-/Anmelde-/Gateway-/Datenbankablauf bleibt offen. Die Änderung betrifft ausschließlich den Einkaufsproxy; die anderen Service-Proxys benötigen eine eigene Prüfung ihrer JSON-Weiterleitung.

### Browserablauf mit kontrollierten API-Antworten – 24.09.2026

`npm run test:e2e:inbox` startet eine eigene Vite-Testinstanz auf Port 4187 und führt `e2e/document-inbox.spec.ts` aus. Drei Chromium-Tests bestanden: XML-Upload mit Prüfung der unveränderten Dateibytes, MIME-Typ und Dateiname; Anzeige des Originalpreises je 100 Einheiten und ausdrückliche Übernahme mit der geprüften Bestellrevision; gesperrte Übernahme nach abgelehnter Normprüfung; Dublettenmeldung ohne zweiten Listeneintrag. Der erfolgreiche Übernahmefall prüft genau einen Konvertierungsaufruf und die aktualisierte Belegverknüpfung.

Testgrenzen: API-Antworten sind synthetisch, Anmeldung erfolgt über das lokale Entwicklungstestkonto. Service Worker sind für diese abgefangenen HTTP-Anfragen deaktiviert. Keine echten Firmenkonten, keine Produktivdaten und kein echter Buchungsvorgang werden verwendet. Damit ist die Browserbedienung separat abgesichert, nicht die vollständige Verbindung Browser → zentrale Anmeldung → Gateway → Datenbank. Auch Offline-/Cache-Verhalten, mobile Geräte und andere Browser sind durch diesen Lauf nicht abgenommen. Der bestehende echte Upload-/Worker-/API-Test bleibt ein separater Nachweis.

### Prüfansicht und Belegwechsel – 24.09.2026

Die Übernahme-Schaltfläche verlangt nun für UBL, CII und ZUGFeRD einen akzeptierten Normprüfnachweis, zusätzlich zum sicheren Belegabgleich. Beim Wechsel der Beleg-ID wird die Dialoginstanz neu aufgebaut: alte Rechnungsdaten, Fehler und Bestätigungen (einschließlich § 13b und Nebenkostenschlüssel) werden nicht weiterverwendet. Der serverseitige Originalhash- und Berechtigungsabgleich bleibt maßgeblich.

Acht neue React-Komponententests in `DocumentInboxExtractionDialog.test.tsx` erfolgreich: fehlende Prüfung für drei Formate, abgelehnte Prüfung, bestätigte Übernahme mit Bestellrevision, Nur-Lese-Zugriff, Belegwechsel mit neuer Steuerbestätigung und Versionskonflikt ohne Erfolgsmeldung. Frontend-Typecheck erfolgreich. Diese Tests verwenden nachgebildete API-Antworten in jsdom; sie sind kein vollständiger Browser-/Upload-Test. Dieser bleibt als nächster Integrationsschritt offen.

### Upload und Hintergrundverarbeitung im API-Test – 24.09.2026

`pnpm --dir backend test:adjusted-invoice-upload-api` startet mit der synthetischen XML-Datei am echten HTTP-Upload-Endpunkt. XML wird dort synchron ausgelesen und durch den realen Normprüfer geprüft. Der Test weist den erfolgreichen Upload und die Ablehnung eines identischen zweiten Uploads nach. Anschließend fordert er über den echten Reprocess-Endpunkt eine erneute Verarbeitung an und führt `runOnce()` des unveränderten Extraktions-Workers aus.

Erwartungen erfolgreich geprüft: Statuswechsel `REVIEW_REQUIRED → RECEIVED → REVIEW_REQUIRED`, ursprünglicher Prüfnachweis bleibt erhalten, ein zweiter akzeptierter und hashgebundener Nachweis wird angehängt, ein weiterer Worker-Lauf verarbeitet nichts mehr. Danach läuft dieselbe Rechnung über Übernahme, Rabatt-/Zuschlagsspeicherung, Bestellzuordnung, Freigabe und interne Zahlungsmarkierung. Lokaler Gesamtlauf erfolgreich; isolierte Testdatenbank anschließend entfernt.

Der Test läuft im lokalen Entwicklungsmodus und ersetzt keine Produktionsabnahme des Virenscanners. Er simuliert weder E-Mail-Eingang noch OCR und nutzt keine Browseroberfläche. Geprüft ist der echte Worker-Durchlauf, nicht dessen zeitgesteuerter Dauerbetrieb, Prozessneustart oder Parallelbetrieb. Der zusätzliche Upload-Test ist noch kein Pflichtlauf der Linux-CI.

### XML-Erkennung und echte Normprüfung im API-Ablauf – 24.09.2026

`pnpm --dir backend test:adjusted-invoice-xml-api` erweitert den isolierten API-Test um die selbst erstellte synthetische UBL-Datei `backend/quality/einvoice-corpus/adjusted-api-fixture.xml`. Tatsächlich ausgeführt werden XML-Extraktion und der gepinnte KoSIT-Prüfer, keine erfundene erfolgreiche Normprüfung. Die Datei enthält zwei Stück zu 5.000 Euro je 100 Stück, zwei Euro Positionsrabatt und einen Euro Zuschlag: 99 Euro netto, 18,81 Euro Steuer, 117,81 Euro brutto.

Der Test speichert den echten Prüfbericht samt Hash-Nachweisen. Ohne Nachweis und bei abweichendem Originalhash scheitert die Übernahme mit HTTP 409, ohne Rechnung anzulegen. Mit passendem Nachweis läuft der vorhandene API-Test durch Übernahme, getrennte Korrekturspeicherung, Bestellzuordnung, Freigabe und interne Zahlungsmarkierung. Die temporäre Datenbank wird anschließend entfernt.

Auch der Gegenfall ist erfolgreich ausgeführt: Eine zweite, ebenfalls vom echten KoSIT-Prüfer akzeptierte XML-Rechnung mit anderer Rechnungsnummer liefert einen nicht zum Original passenden Bericht. Dessen Zuordnung verhindert die Übernahme. Änderungsversuche am Originalhash und am gespeicherten Prüfnachweis werden durch die Datenbank abgewiesen. Der korrekte Bericht wird anschließend als neue Prüffolge ergänzt, ohne den vorherigen Nachweis umzuschreiben; erst dann gelingt der API-Ablauf. Beide Prüfnachweise bleiben bis zum Entfernen der isolierten Testdatenbank erhalten. Lokaler XML-/API-Gesamtlauf am 24.09.2026 bestanden.

Voraussetzungen: lokale PostgreSQL-Verbindung mit Recht zum Erzeugen einer isolierten Testdatenbank sowie vorbereitete Validator-Laufzeit. Der XML-Test ist ein zusätzlicher lokaler Befehl, noch kein Pflichtschritt der Linux-CI. Kein Nachweis für Upload-Endpunkt, Hintergrundworker, Mailzustellung, OCR, Browserbedienung oder echte Bankzahlung. Die Testvorbereitung ruft Extraktor und Validator direkt auf und speichert deren Ergebnisse; anschließend werden die echten HTTP-Endpunkte verwendet.

### HTTP-/Datenbank-Test des Rabattablaufs – 24.09.2026

`pnpm --dir backend test:adjusted-invoice-api` erzeugt eine neue, zufällig benannte lokale Testdatenbank, spielt alle Migrationen ein und startet den echten Procurement-Router auf einem freien Loopback-Port. Ausschließlich synthetische Daten. Ab dem vorbereiteten Extraktionsergebnis werden per HTTP geprüft: Übernahme, getrennte Korrekturspeicherung, Bestellzuordnung, Abgleich, Freigabe und Zahlungsmarkierung. Zusätzlich: fremder Mandant, wiederholte Übernahme und blockierte Zahlungsmarkierung nach absichtlich veränderter Positionssumme. Nach Reparatur der Testsumme gelingt die Zahlungsmarkierung. Testdatenbank wird anschließend entfernt.

Der Test hat einen veralteten Prisma-Client im gebauten Datenbankpaket aufgedeckt. Deshalb bauen sowohl dieser Test als auch das Procurement-Qualitätsgate jetzt das Datenbankpaket vollständig, einschließlich Client-Kopie nach `dist`. Lokaler HTTP-/Datenbank-Lauf erfolgreich. In der Backend-CI konfiguriert, aber noch kein Nachweis eines GitHub-Laufs.

Grenzen: keine echte Mailzustellung, keine OCR/PDF-Erkennung in diesem Test, keine Browserbedienung und kein Zahlungsauftrag an eine Bank. Der Test startet bewusst am gespeicherten Extraktionsergebnis; `PAID` ist lediglich der interne Rechnungsstatus. Die synthetische PDF-Datei ist kein gültiger gerenderter Rechnungsbeleg.

### Anbindung von Positionskorrekturen – 24.09.2026

Die Posteingangsübernahme speichert gültige Korrekturen zu eindeutig zugeordneten Bestellpositionen jetzt als separate `SupplierInvoiceLineAdjustment`-Datensätze. Positionsnetto, Rechnungsnetto und Bestellzuordnung berücksichtigen dieselbe Berechnung. Erstellungs-Audit enthält Korrekturen und korrigierte Beträge. Bei Freigabe werden gespeicherte Korrekturen erneut geladen und jede Positionssumme sowie Gesamt-/Zuordnungssummen geprüft; auch vor dem Markieren als bezahlt wird die finanzielle Konsistenz geprüft.

Preisvergleich und Freigabedialog verwenden bei Korrekturen den effektiven Preis pro Einheit. Ungültige Korrekturen, abweichende Positionssummen, überhöhte Mengen und Preisabweichungen außerhalb der bestehenden Toleranz verhindern weiterhin die sichere Posteingangsübernahme. Rabatte/Zuschläge auf separat verteilten Nebenkosten bleiben ausdrücklich gesperrt, da diese noch keine eigene Korrekturtabelle besitzen. Belegweite Rabatte und Zuschläge bleiben ebenfalls außerhalb dieser Umsetzung.

Nachweise: 159 Backend-Tests, Backend-Build, Frontend-Typprüfung und 9 Dialogtests bestanden. Datenbank-Probelauf mit Speichern/Laden von Rabatt und Zuschlag, erneuter Betragsberechnung und Preisprüfung erfolgreich, Testtransaktion zurückgerollt. Noch kein vollständiger HTTP-/Browser-Ende-zu-Ende-Lauf von Posteingang bis Zahlung und keine Veröffentlichung. Frühere Sperrhinweise weiter unten beschreiben frühere Zwischenstände.

### Datenbankgrundlage lokal eingespielt – 24.09.2026

Migration `20260923010000_supplier_invoice_line_adjustments` ergänzt `SupplierInvoiceLineAdjustment` mit Positionsbezug, Reihenfolge, Art (Rabatt/Zuschlag), Nettobetrag, Grund und Zeitstempel. Bestehende Rechnungspositionen und Beträge werden nicht umgeschrieben. Fremdschlüssel, eindeutige Reihenfolge und Werteprüfung verhindern verwaiste oder doppelte Zuordnungen sowie negative bzw. nicht endliche Beträge; referenzierte Rechnungspositionen dürfen nicht gelöscht werden.

Die Migration wurde zuerst in einem isolierten Schema innerhalb einer zurückgerollten Transaktion geprüft: Erhalt eines Bestandsbetrags, getrennte Korrekturen sowie fünf Datenbankschutzfälle. Wiederholbar mit `pnpm --dir backend test:invoice-adjustment-migration`. Anschließend lokales Backup und vollständige Archiv-Lesbarkeitsprüfung, erfolgreiche Migrationsvorprüfung und Deployment auf `localhost:55432/bauplan`. Keine Produktivdatenbank geändert.

Backup: `C:/Users/menke/Desktop/bauplan-backups/bauplan-before-line-adjustments-20260924.dump`, SHA-256 `d5bb1b271363c82ae13045645dfabcc3c2f055c28d18ca01786f259a3742c455`. Die Lesbarkeitsprüfung ersetzt keinen vollständigen Wiederherstellungstest. Datenbankclient neu erzeugt. Die Anwendung schreibt noch keine Korrekturzeilen; Übernahmesperre bleibt bis zur konsistenten Anbindung von Speicherung, Freigabe und Projektzuordnung bestehen. Frühere Abschnitte dokumentieren die jeweiligen Zwischenstände.

### Gemeinsame Berechnung für die geplante Speicherung

`calculateInvoiceLineAmounts` berechnet Grundbetrag, Rabattbetrag, Zuschlagsbetrag und Endbetrag getrennt und erhält die ursprünglichen Korrekturpositionen. Die Posteingangsprüfung verwendet diese Funktion bereits. Rabatte und Zuschläge werden in ganzzahligen Centbeträgen summiert; Bruchteile von Cent, ungültige Kennzeichen, nicht endliche Werte und negative Endbeträge werden abgewiesen. Der Grundbetrag wird einmal auf Cent gerundet. 156 Backend-Tests und Backend-Build erfolgreich.

Die Datenbank wurde in diesem Schritt nicht geändert. Vor Aufhebung der Übernahmesperre sind weiterhin notwendig: additive Datenmigration für explizite Korrekturdaten, konsistente Speicherung von Positions- und Rechnungssummen, Neuberechnung der Projekt-/Bestellzuordnungen sowie erneute Prüfung bei Freigabe und Zahlung. Die bestehende Sperre bleibt aktiv; dies ist eine Vorbereitung, keine abgeschlossene Rabatt-Buchungsfunktion.

### Positionsrabatte und Zuschläge: Erkennung, noch keine Buchungsfreigabe

UBL-Positionskorrekturen (`InvoiceLine/AllowanceCharge`) und CII-Positionskorrekturen (`SpecifiedLineTradeSettlement/SpecifiedTradeAllowanceCharge`) bleiben mit Art, Betrag und gegebenenfalls Grund in der Extraktion erhalten. Die Rechenprüfung berücksichtigt Menge × Einzelpreis minus Positionsrabatte plus Positionszuschläge. UBL-Preisrabatte innerhalb `Price` werden nicht nochmals als Positionsrabatt abgezogen. Unklare Kennzeichen und leere/ungültige Beträge werden zur Prüfung markiert.

Die bestehende Datenbankübernahme berechnet weiterhin Menge × Einzelpreis. Deshalb verhindert `POSITION_ADJUSTMENTS_REVIEW_*` bis zur Erweiterung dieser Speicherung ausdrücklich die Übernahme aller solchen Belege, auch bei sich ausgleichenden Korrekturen. Der Hinweis nennt Art und Betrag. Dies ist keine vollständige Rabatt-Buchungsfunktion; Beleg-Rabatte, OCR-Erkennung und Prozentsatz-/Basisabgleich bleiben offen. 153 Backend-Tests und Backend-Build erfolgreich.

Quellen: [Peppol Positionszuschlag](https://docs.peppol.eu/poacc/billing/3.0/2025-Q4/rules/ubl-tc434/BR-43/), [FeRD CII-Syntaxzuordnung BG-27/BG-28](https://www.ferd-net.de/upload/Dokumente/FACTUR-X_ZUGFeRD_2p0_Teil1_Profil_EN16931_1p03.pdf). Die Syntaxzuordnung ersetzt nicht die bereits getrennt ausgeführte aktuelle Normvalidierung.

### Strukturierte Preisbasismengen

UBL `Price/BaseQuantity` und CII `NetPriceProductTradePrice/BasisQuantity` werden jetzt ausgewertet. Beispiel: 25 Euro je 100 Stück ergibt 0,25 Euro je Stück; 200 Stück ergeben 50 Euro. Originalpreis, Basismenge und Basiseinheit bleiben als `priceBasis` in der Extraktion erhalten und werden im Posteingang angezeigt. Ohne angegebenes Basisfeld bleibt die bisherige Einzelpreisinterpretation unverändert.

Explizit ungültige oder leere Basismengen, abweichende Einheiten und nicht mit vier Nachkommastellen speicherbare Einzelpreise erhalten keinen übernahmefähigen Einzelpreis. Es gibt keine automatische Tonnen-/Kilogramm-Umrechnung und keine automatische Erkennung solcher Preisbasen aus OCR-Freitext. Vorhandene Extraktionen werden nicht nachträglich verändert; betroffene Belege müssen erneut verarbeitet werden.

149 Backend-Tests und Backend-Build erfolgreich, darunter UBL-/CII-Fälle für Preise je 100 sowie ungültige und leere Preisbasen. Grundlagen für UBL: [Peppol-Preisinformationen](https://docs.peppol.eu/poacc/billing/3.0/syntax/ubl-invoice/cac-InvoiceLine/cac-Price/).

### Positionsbeträge und Nettosumme

Der Posteingang prüft jetzt jede Position auf Menge × Einzelpreis gegenüber dem erkannten Positionsnetto und zusätzlich die Summe der erkannten Positionsbeträge gegenüber dem Rechnungsnetto. Verglichen werden centgerundete Beträge mit einer technischen Toleranz von zwei Cent; dies ist keine Aussage über gesetzliche Toleranzen. Fehlende oder nicht sicher berechenbare Werte verlangen Prüfung. Gegenläufige Abweichungen zweier Positionen können sich nicht mehr allein durch eine passende Gesamtsumme verdecken.

Die Hinweise `POSITION_ARITHMETIC_INCOMPLETE_*`, `POSITION_ARITHMETIC_MISMATCH_*` und `POSITION_SUM_MISMATCH` verhindern über die bestehenden Dokumentprüfungen die Übernahme. Abweichungen werden bewusst als prüfpflichtig und nicht als ungültige Lieferantenrechnung bezeichnet: Rabatte, Zuschläge und abweichende Preisbasismengen sind im Extraktionsmodell noch nicht vollständig abgebildet. Vier zusätzliche Regressionstests; insgesamt 145 Tests und TypeScript-Build erfolgreich. Kein Browser-/Datenbank-Ende-zu-Ende-Nachweis in diesem Schritt.

### Mengen, Preise und Einheiten im Posteingang

Fehlende, nicht endliche oder nicht positive Mengen sowie fehlende, nicht endliche oder negative Einzelpreise erhalten kein `MATCHED` mehr. Fehlende oder abweichende Einheiten erfordern ebenfalls Prüfung; der Positionshinweis nennt Rechnungs- und Bestelleinheit. Die bestehende serverseitige Übernahmeprüfung weist solche Positionen zurück. Stück-Schreibweisen `C62`, `Stk.`, `Stück`, `stueck` und `pcs` werden gleichgesetzt; sonst werden nur identische, normalisierte Einheiten akzeptiert. Es findet keine automatische Umrechnung von Mengen oder Preisen statt.

Regressionen decken unter anderem Meter gegenüber Quadratmetern, Kilogramm gegenüber Tonnen, Meter gegenüber Zentimetern und Sets gegenüber Stück ab. Fehlende Pflichtwerte und diese Einheitenabweichungen wurden vor der Korrektur fehlschlagend reproduziert. Danach: 141 Tests und TypeScript-Build erfolgreich. Die positiven Sammelrechnungs-Tests enthalten jetzt explizite Einheiten.

### Zusätzlicher Schutz im Posteingang

Der Zuordnungsvorschlag benötigt jetzt auch einen übereinstimmenden normalisierten Lieferantennamen, bevor eine einzelne Bestellung als wahrscheinlich passend gilt. Bestellnummer und Betrag dürfen einen fehlenden, fremden oder nur teilweise passenden Namen nicht überdecken. Der Dokumenthinweis `SUPPLIER_IDENTITY_REVIEW` verhindert außerdem die Übernahme, wenn eine referenzierte Bestellung einen abweichenden Lieferantennamen trägt. Bedienoberfläche und Server berücksichtigen diesen Hinweis über die bestehende Prüfung der Dokumenthinweise. Dies ist eine konservative Namensprüfung, keine verifizierte Identität über Umsatzsteuer-ID oder Bankverbindung.

Zwei zusätzliche Regressionstests wurden zunächst mit dem bisherigen Verhalten fehlschlagend ausgeführt. Nach der Korrektur: 139 Tests erfolgreich, TypeScript-Build erfolgreich. Keine Veröffentlichung und kein vollständiger Browser-/Datenbank-Ende-zu-Ende-Test in diesem Schritt.

Praxisabnahme über Posteingang, Belegzuordnung, Datenbank und Bedienoberfläche mit anonymisierten Rechnungen, Bestellungen und Lieferscheinen. Die Szenarientests prüfen weder OCR-Qualität noch Mailzustellung, konkurrierende Datenbanktransaktionen oder die vollständige Benutzerführung.
