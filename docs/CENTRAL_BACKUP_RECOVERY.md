# Zentrale Sicherung und Rücksicherung

## Fortschreibung: Kopierprobe der vorhandenen lokalen Pilotdatenbank – 04.10.2026

`test:pilot-upgrade-copy` prüft jetzt zusätzlich die tatsächlich konfigurierte lokale Quelle **nur lesend** und aktualisiert ausschließlich eigene Kopien im selben Postgres-Container. Konsistenter exportierter Snapshot, zweimaliger exakter Restore, alle 13 Pending-Migrationen nur in der Upgradekopie, 49 Historienprüfsummen, unverändertes Wiederholungs-Deploy und aktueller Prisma-Lesezugriff bestanden. Die Quelle blieb unverändert; beide Kopien wurden entfernt. Der neue begrenzte Cursor-/Fingerprint-Vergleich wurde zusätzlich mit den befüllten 70 Tabellen der synthetischen Datei-Restore-Probe geprüft; beide Restores bestanden erneut.

**Wichtige Bestandskorrektur:** Die zentrale lokale Quelle enthält aktuell 58 Tabellen / 36 Migrationen, aber null Anwendungszeilen. Die Kopierprobe ist daher keine Abnahme echter Firmendaten. Lokale Desktop-/Browserbestände und andere Supabase-Projekte sind nicht mit dieser Aussage erfasst. Kurzlebiger verschlüsselter Dump nur im Speicher, kein aufbewahrtes Firmenbackup. Details, Quelle-/Zielgrenzen und fehlender anonymisierter Fachbelegsatz: [Lokale Pilot-Kopierprobe](LOCAL_PILOT_COPY_REHEARSAL.md).

## Aktueller Nachweis: vollständiges Upgrade, Agenda und Arbeitszeiten – 04.10.2026

Die aktuelle SQL-Restore-Probe umfasst **70 öffentliche Tabellen einschließlich Migrationshistorie**. Die älteren 59-/61-Tabellen-Angaben unten sind historische Prüfstände. Zwei unabhängige Rücksicherungen aus verschlüsselten v1-/v2-Dateien erhalten sämtliche Zeilen exakt, darunter jetzt befüllte Termin- und Arbeitszeit-Tabellen statt nur deren leere Struktur.

Der gemeinsame SQL-Testbestand enthält zwei synthetische Firmen mit vier zentralen Benutzerzuordnungen, acht Terminen (mit Uhrzeit, ganztägig, erledigt und abgesagt), zehn Mitarbeiterzuordnungen, acht Arbeitszeiteinträgen (offen, freigegeben und storniert) und vier Audit-Einträgen. Projekte, Kalenderdaten, mehrzeilige Texte, Zuordnungsnamen, Versionen, Provider-ID-Zuordnungen und Änderungsvermerke bleiben erhalten. Der eingefrorene Lohnkostensatz 35,50 EUR bei 485 Minuten ergibt 286,96 EUR; stornierte und offene Einträge werden in der geprüften SQL-Summe nicht mitgezählt. Firmenfremde Projekt-/Benutzer-/Terminzuordnungen, ungültige Terminzeiten, Arbeitszeit-Quelländerung, Neubewertung bei Stornierung, unzulässige Statuswechsel und physisches Löschen werden auch nach beiden Restores abgewiesen.

`pnpm --dir backend test:central-upgrade` prüft zusätzlich den regulären Prisma-Updatepfad von 36 Vorgängermigrationen auf alle 49 aktuellen Migrationen. Der bisherige Name `test:goods-receipt-upgrade` bleibt als kompatibler Alias erhalten. Ein echtes Altstand-Archiv wird zweimal unabhängig wiederhergestellt; vor/nach Upgrade werden **alle alten Tabellen, Spalten und Zeilen** verglichen. Neue Tabellen/Spalten werden nicht fälschlich als Datenverlust gewertet; fehlende alte Spalten werden auch bei leeren Tabellen abgewiesen. Alle 49 echten Historieneinträge und SQL-Prüfsummen sowie die bestehende Deploy-Vorprüfung werden geprüft. Wiederholtes Deploy ist unverändert. Zusätzliche Kosten-/Überschrifts-/Vorlagenfelder bleiben zunächst `null`; Termine, Arbeitszeiten, Zahlungen und Kunden-AB werden nicht erfunden. Danach funktionieren synthetische Agenda-/Lohnbuchungen samt aktuellem Prisma-Client im aktualisierten Testziel. Die separate direkte SQL-Batch-Probe bleibt auf diese einzelne Migration begrenzt.

Die erste erweiterte Upgrade-Probe scheiterte an einem falschen `taxRate`-Feld im synthetischen Angebotspositions-Fixture. Dieses wurde an das tatsächliche Vorgängerschema angepasst; keine SQL-Migration oder Schutzregel wurde dafür geändert. Die anschließend vollständige Probe und die separate Batch-Probe bestanden. Sämtliche eigenen Testdatenbanken und temporären Ablagen wurden entfernt; vorhandene Firmenbestände wurden nicht migriert.

Abschlusschecks: erneute aktuelle SQL-Restore-Probe einschließlich Neubewertungsschutz bei Stornierung bestanden, 49 bestehende Backup-/Infrastruktur-/Migration-Preflight-Tests bestanden und gezielter strikter TypeScript-Check der drei Rehearsal-Dateien bestanden. Diese 49 Tests sind nicht mit den 49 Schema-Migrationen gleichzusetzen. Frontend-/Installer-Tests wurden in diesem reinen Backup-/Upgrade-Schritt nicht erneut ausgeführt.

**Abgrenzung:** Benutzer-/Provider-ID-Zuordnungen im App-Schema sind keine Supabase-Auth-Konten und kein Nachweis wiederhergestellter Anmeldung oder API-Rollenrechte. Die früher separat geprüften Gateway-Rechtetests ersetzen keine Recovery-Anwendungsabnahme. Auch Bank-/Zahlungstabellen werden vollständig strukturell gesichert, deren komplette Fachabläufe wurden in dieser Restore-Probe nicht erneut durchlaufen. Weiter offen: reale Firmenkopie mit gesicherter Migration, unabhängige Schlüsselbeschaffung, Auth-/Datei-Recovery, produktiver Backupdienst und installierte Windows-Abnahme.

Lesende Instanzprüfung am 04.10.2026: Die konfigurierte lokale Datenbank `bauplan` auf Port 55432 hat weiterhin diese 13 Migrationen ausstehend; auf App-Port 4188 und Gateway-Port 4000 war kein Dienst erreichbar. Eine vorhandene Login-URL im Browser beweist keinen laufenden aktuellen Backendstand. Keine Dienste gestartet, keine ausgehenden Worker aktiviert und nichts veröffentlicht.

## Geschützter individueller Archivschlüssel: Laborformat v2 – 01.10.2026

Neu: `central-backup-managed-envelope.ts` trennt Archivschlüssel und geschützten Wurzelschlüssel über einen ausdrücklich übergebenen `BackupKeyProvider`. Für jedes Archiv wird ein frischer 32-Byte-Datenschlüssel erzeugt; gespeichert wird nur seine geschützte Kopie (`wrappedKey`), nicht der Klartextschlüssel. Der Aufrufer gibt aktive Schlüsselkennung und zugelassene Kennungen sowie eine nicht personenbezogene Deployment-UUID vor. Unzulässige Kennungen und fremde Deployment-IDs werden vor dem Entschlüsselungsanbieter abgewiesen. Keine dynamischen Endpunkte, Zugangsdaten, Default-Anbieter oder Umgebungsdateien.

Binärformat v2: `BPCB` + Versionbyte 2, 4-Byte-Big-Endian-Metadatenlänge, kanonisches UTF-8-JSON (`keyId`, `deploymentId`, `backupId`, `wrappedKey` als Base64), 12-Byte-Nonce, 16-Byte-GCM-Tag und Archivciphertext. Gesamter Header einschließlich JSON ist AAD. Metadaten höchstens 12 KiB, geschützte Schlüsselbytes höchstens 6144, Archiv weiterhin höchstens 32 MiB. Schlüsselkennung und Kontext sind sichtbar, dürfen keine Geschäfts-/Personendaten enthalten. Provider-Kontext bindet Zweck, Format, Deployment und zufällige Backup-ID. Kein Nachweis der Aktualität oder Schutz gegen Wiederholung eines vollständig gültigen Altarchivs.

Kanonische Metadaten, exakte Base64-Rückwandlung, Größen, erlaubte Schlüssel und zurückgemeldete Schlüsselkennung werden geprüft. Metadaten/Nonce/Tag/Nutzdaten sind authentifiziert. Keine Klartextausgabe vor erfolgreicher GCM-Prüfung. Zurückgegebene Datenschlüssel und temporäre Klartextpuffer werden bestmöglich überschrieben; keine vollständige Laufzeit-/Crypto-Speicherbereinigung garantiert. Der Provider ist eine Vertrauensgrenze und muss Schlüssel kryptografisch schützen, Kontext/Identität erzwingen, Fehler/Timeouts begrenzen und Schlüssel nicht cachen. Fehler werden im Baustein auf begrenzte Codes reduziert.

`saveManagedBackup`, `readManagedBackup` und `verifyManagedBackupDirectory` verwenden dieselbe geschützte Dateipublikation/Leseroutine wie v1, mit eigener Formatprüfung. V1 bleibt ausdrücklich lesbar über die bisherige Funktion und eigenen Schlüssel; kein Downgrade-Fallback, keine automatische Umstellung. Gemischte Bestände melden das jeweils andere Format als nicht unterstützt. Die rein lesende Metadaten-Inventur verwendet jetzt die konservative maximale v2-Dateigröße; eigentliche Format-/Größenprüfung erfolgt beim authentifizierten Lesen.

Prüfstand: 11 neue Formattests und drei zusätzliche Datei-/Integrationsfälle, insgesamt **43 lokale Tests** mit den bisherigen Backup- und Infrastrukturtests bestanden. Gezielt strikter Typecheck aller beteiligten Bausteine bestanden. Geprüft: unabhängiger frischer Anbieter, Schlüsselwechsel (Altschlüssel muss erlaubt und verfügbar bleiben), falscher Kontext/Key, Manipulation, doppelte/unkanonische Metadaten, Fehlerbereinigung, Eingabeänderung während asynchroner Recovery, Formatgrenzen und vollständige 32-MiB-Datei. `test:central-backup` erneut erfolgreich: erstes SQL-Restore aus v1-Datei, zweites aus v2-Datei nach Schließen des Schreibanbieters mit frischem Leser. Alle 59 Tabellen, Originalbytes/Hashes und Schutzregeln erhalten; eigene Datenbanken/Dateiablagen entfernt.

**Nur Laboranbieter, keine AWS-KMS-Abnahme:** `central-backup-key-provider.fixture.ts` ist ausdrücklich ein synthetischer In-Memory-Anbieter; sein Wurzelschlüssel stammt aus dem Test und liegt nur im Speicher. Das ersetzt weder einen echten KMS-Adapter noch KMS-Ausfall-/Rollen-/Rotation-/Schlüssellöschungsproben. Es wurde kein Prozess-/Maschinenneustart des Schlüsselservers und keine Wiederbeschaffung aus einem externen Schlüsselspeicher geprüft. Für Produktion braucht dieses eigene Format eine unabhängige kryptografische Prüfung bzw. eine begründete Entscheidung für einen geprüften Standardbaustein. Keine produktiven Originale, Schlüssel oder Sicherungen umgestellt.

Die S3-Vorlage wurde nicht verändert und stellt nur den Speicherschlüssel bereit. Ein **separater Anwendungs-KMS-Schlüssel** mit direkten GenerateDataKey-/Decrypt-Rechten, festem Kontext und Betreiberrollen wäre noch zu entwerfen; `kms:ViaService`-S3-Rechte allein passen nicht zum lokalen v2-Datenschlüsselaufruf. Ebenso offen: echte Cloud-/UI-Anbindung, Zeitplan/Alarm, Streaming großer Bestände, Auth-Provider und Anwendungs-Recovery. Keine Veröffentlichung oder Kosten.

AWS-Grundlagen geprüft: [GenerateDataKey](https://docs.aws.amazon.com/kms/latest/APIReference/API_GenerateDataKey.html), [Decrypt mit festem KeyId](https://docs.aws.amazon.com/kms/latest/APIReference/API_Decrypt.html), [nicht geheimer Encryption Context](https://docs.aws.amazon.com/kms/latest/developerguide/encrypt_context.html). Keine Verwendung des AWS Encryption SDK oder Behauptung seiner Formatkompatibilität.

## AWS-Speichergrundlage lokal vorbereitet – 01.10.2026

Der vorhandene Produktionsplan sieht AWS Frankfurt vor. Dafür liegt jetzt `infra/aws/backup-storage.cloudformation.json` als **nicht deployte** Vorlage vor: privater versionierter S3-Bucket, GOVERNANCE-Object-Lock mit ausdrücklich freizugebender Schutzdauer, eigene rotierende KMS-Speicherverschlüsselung und Retain für Bucket/Key/Policy. Drei verschiedene vorhandene Betreiberrollen: Schreiben, Recovery-Lesen, Schlüsselverwaltung. Rollenrechte, explizite Sperren für Lesen/Schreiben/Löschen/Schutz- und Bucket-Konfigurationsänderungen, Prefixe, TLS und genaue SSE-KMS-Header sind strukturell geprüft. Keine API- oder Firmen-Admin-Freigabe für mehrmandantige Dumps.

Neun lokale Strukturtests und gezielter strikter Typecheck bestanden. Dies ist keine vollständige CloudFormation-Schema-/IAM-/AWS-Betriebsabnahme. Kein AWS-Aufruf, kein Konto eingerichtet, keine Ressourcen/Kosten, nichts veröffentlicht. Konto/Budget, Rollen samt Vertrauensregeln, Frankfurt-Deployment und Aufbewahrungsdauer bleiben freizugeben. Kein Backupjob, Uploader, Zeitplan, Alarm, RDS/PITR oder Offsite-/Zweitkonto-Nachweis enthalten.

**S3-KMS ersetzt nicht den BPCB-Anwendungsschlüssel.** Seine getrennte Verwaltung/Wiederbeschaffung ist weiterhin offen. Der Writer hat bewusst kein KMS-Decrypt; nur Single-Part-Upload vorgesehen, kein Multipart. Versionierung erlaubt neue Versionen unter gleichem Namen: unveränderliche Objektnamen, Versionsreferenzen und praktische Wiederherstellung sind im späteren Uploader abzusichern. Vollständige Grenzen und AWS-Quellen: `infra/aws/README.md`. Frühere SQL-/Datei-Prüfungen bleiben historische Nachweise; in diesem Infrastruktur-Schritt kein neuer SQL-Restore.

## Authentifizierte Prüfung gespeicherter Archive – 01.10.2026

`central-backup-verification.ts` ergänzt `verifyBackupDirectory(directory, key)` als internen Backend-Baustein. Anders als die Metadaten-CLI liest dieser die Archivkandidaten nacheinander und prüft deren AES-256-GCM-Authentifizierung. Ergebnisse unterscheiden `authenticated`, `rejected` mit begrenzten technischen Fehlercodes und `not-checked` für Zwischen-/Fremd-/auffällige Einträge. Kein SQL, Löschen oder Reparieren. Leerer Bestand hat null authentifizierte Archive und wird nicht als vorhandene Sicherung ausgegeben. Vor Beginn maximal 100 Kandidaten; bei Überschreitung Fehler statt Teil-Erfolg. Bestehende 32-MiB-Grenze je Archiv bleibt bestehen.

Der Aufrufer muss den passenden 32-Byte-Schlüssel unabhängig beschaffen. Keine Schlüsselargumente, Umgebungsdateien oder Schlüsselablage ergänzt. Der Baustein erstellt eine eigene Schlüsselpufferkopie und überschreibt diese sowie zurückgegebene Klartextpuffer nach Gebrauch; keine vollständige Crypto-/Runtime-Speicherbereinigung garantiert. Bericht enthält weder Schlüssel noch Archivinhalt; Dateinamen/Metadaten weiterhin nur berechtigten Bedienern zugänglich machen. Ein einzelner Schlüssel gilt für den Aufruf; Schlüsselrotation und Auswahl über Schlüsselkennungen sind noch nicht implementiert.

`scope: envelope-authentication-only` und `restoreVerified: false` verhindern die Gleichsetzung mit einer SQL-Rücksicherung. Authentifizierung bestätigt Integrität unter dem bereitgestellten Schlüssel, nicht Aktualität, Vollständigkeit, Herkunft unabhängig vom Schlüsselinhaber, gültigen PostgreSQL-Inhalt oder normkonforme Belege. Die Ablage muss vertrauenswürdig sein; der Prüfbericht ist kein transaktionaler Snapshot gegen parallele Änderungen.

Fünf neue Tests bestanden, insgesamt 20 Datei-/Format-/Bestands-/Authentifizierungstests und gezielter strikter Typecheck. Zusätzlich `pnpm --dir backend test:central-backup` erneut bestanden: gespeichertes echtes pg_dump-Archiv mit richtigem/falschem Schlüssel geprüft, anschließend separat zwei echte Restores mit allen 59 Tabellen, Originalbytes und Schutzregeln. Drei eigene Datenbanken und temporäre Testablagen entfernt; vorhandene Firmendaten unverändert. Noch keine UI-/Produktionsanbindung, dauerhafte Schlüsselverwaltung, Zeitplan, externer Speicher oder Auth-Provider-Recovery. Die Metadaten-CLI bleibt bewusst schlüssellos.

## Lesende Bestandsprüfung der Ablage – 01.10.2026

`central-backup-inventory.ts` und die Bediener-CLI prüfen ausschließlich Metadaten eines ausdrücklich angegebenen vertrauenswürdigen Verzeichnisses. Keine Umgebungsdateien/Schlüssel laden, keine Inhalte öffnen, nichts entschlüsseln/löschen, keine Unterordner oder Eintragsverknüpfungen verfolgen. Fertige Namen mit passender Größe werden ausdrücklich nur als **nicht authentifizierte Archivkandidaten** bezeichnet. Ein passend großes beschädigtes Archiv ist damit noch keine gültige Sicherung.

Aufruf vom Repository-Hauptverzeichnis, Pfad durch das tatsächlich vorgesehene Verzeichnis ersetzen:

```text
pnpm --dir backend backup:inspect --directory "C:\Backups\BauplanBuddy"
```

Exitcode 0: mindestens ein Kandidat und keine auffälligen Metadaten, kein Restore-/Echtheitsnachweis. Exitcode 2: Bedienerprüfung nötig (auch leeres Verzeichnis). Exitcode 1: Aufruf-/E/A-Fehler oder Bestandsgrenze überschritten; kein vollständiger Bericht. Grenze 1000 Einträge, sortierte JSON-Ausgabe mit Name, Typ, Größe und Änderungszeit. Namen können vertrauliche Angaben enthalten; Ausgabe nur berechtigten Bedienern zugänglich machen. Parallele Dateiveränderungen bedeuten, dass dies kein transaktionaler Snapshot ist.

Kanonische `.pending-<UUIDv4>`-Dateien werden nach Änderungszeit in jünger als 24 Stunden bzw. mindestens 24 Stunden alt eingeteilt; zukünftige Zeiten gesondert markiert. **Alter beweist weder einen abgebrochenen Vorgang noch Löschbarkeit.** Alle Zwischen-Dateien erfordern Prüfung; keine automatische Bereinigung. Unerwartete Namen, nicht-reguläre Einträge und unzulässige Archivgrößen werden ebenfalls gemeldet.

Fünf neue Tests bestanden: unbestätigte Kandidaten (einschließlich passend großer ungültiger Bytes), Alters-/Zukunftserkennung ohne Änderungen, keine Rekursion/Verfolgung einer Windows-Junction, Bestands-/Uhrgrenzen und CLI-Exitcodes. Insgesamt 15 Datei-/Verschlüsselungs-/Bestandstests sowie strikter Typecheck der beteiligten Bausteine bestanden. Eigene temporäre Testablagen entfernt; kein SQL-Restore erneut ausgeführt und keine Datenbank/Firmensicherung geändert. Noch keine Anbindung an Benutzeroberfläche, geplanter Dienst, produktives Sicherungsziel oder Schlüsselverwaltung.

## Gezielter Schreibabbruch geprüft – 01.10.2026

`pnpm --dir backend test:central-backup-store` jetzt mit sechs bestandenen Tests. Neu: Verzeichnis statt Datei, zu kurzes Envelope und übergroße Datei werden vor Entschlüsselung abgewiesen. Ein separater echter Node-Schreibprozess wird nach Schreiben/Datei-fsync und vor Veröffentlichung per Hardlink gezielt beendet. Nur im Test wird der Veröffentlichungssystemaufruf angehalten; der produktive Baustein enthält keinen Testschalter. Ergebnis: kein endgültiges Archiv für den abgebrochenen Vorgang, vorhandene Sicherung bytegleich und weiterhin lesbar. Zurückbleibende `.pending-*`-Datei ist über den Restore-Einstieg nicht auswählbar. Der Test entfernt anschließend ausschließlich seine eigene temporäre Ablage.

Der erste Testlauf scheiterte an der ESM/CommonJS-Exportauflösung des Kindprozesses; die Testauflösung wurde korrigiert, ohne Schutzregeln zu ändern. Dies ist ein gezielter Prozessabbruch an einem Kontrollpunkt, keine vollständige Abnahme aller Absturzzeitpunkte, kein Stromausfall-/Datenträgerausfalltest und kein Nachweis der dauerhaften Speicherung eines bereits veröffentlichten Verzeichniseintrags. Automatische Altdateibereinigung weiterhin nicht implementiert. Die vier Envelope-Tests ebenfalls erneut bestanden; die zuvor bestandene Datenbank-Restore-Probe wurde in diesem reinen Testschritt nicht wiederholt. Produktive Schlüsselverwaltung und Sicherungsziel bleiben offen.

## Verschlüsselte Dateiablage und Rücksicherung – 01.10.2026

Neuester Stand, ersetzt die reine In-Memory-Aussage im vorherigen Abschnitt: `central-backup-store.ts` speichert ausschließlich das verschlüsselte Envelope in einem vom Aufrufer bereitgestellten, geschützten Verzeichnis. Dateinamen sind begrenzt; Pfadwechsel werden abgewiesen. Schreiben erfolgt in eine eigene zufällige Zwischen-Datei mit Dateisynchronisierung, anschließend wird das vollständige Archiv über einen Hardlink unter dem endgültigen Namen sichtbar. Bestehende Sicherungen werden nicht überschrieben, auch nicht bei konkurrierenden Schreibern. Nicht unterstützte Dateisysteme führen zum Fehler; kein überschreibender Fallback. Eigene Zwischen-Dateien werden im normalen Fehler-/Erfolgspfad entfernt.

`pnpm --dir backend test:central-backup-store`: vier Tests bestanden (Datei-Roundtrip, konkurrierende Schreiber/Überschreibschutz, ungültige Namen/leeres Archiv, falscher Schlüssel/manipulierte Datei). Vier Envelope-Tests ebenfalls bestanden. `pnpm --dir backend test:central-backup` liest das Archiv jetzt tatsächlich aus einer verschlüsselten temporären Datei; beide unabhängigen Restores erhalten alle 59 Tabellen, Originalbytes und Schutzregeln. Drei eigene Datenbanken und die temporäre Backupablage anschließend entfernt. Schlüssel bleibt ausschließlich im Speicher; kein Schlüssel oder Klartextarchiv auf Datenträger geschrieben.

Grenzen: weiterhin 32 MiB und Verarbeitung im Arbeitsspeicher, kein produktives Sicherungsziel, Zeitplan, Aufbewahrung oder Schlüsselverwaltung. Modus 0600 ersetzt unter Windows keine abgesicherten ACLs; das Zielverzeichnis muss separat geschützt werden. Hardlink-Unterstützung ist erforderlich. Kein Nachweis für Prozessabbruch/Stromausfall und keine garantierte Dauerhaftigkeit des Verzeichniseintrags (kein Directory-fsync). Eine Zwischen-Datei kann nach abruptem Abbruch zurückbleiben; automatische Bereinigung solcher Altdateien ist nicht implementiert. Auth-Provider, externe Dateien und die im aktuellen Workspace fehlende Recovery-API bleiben ungeprüft. Keine Veröffentlichung oder Änderung bestehender Firmendaten.

## Verschlüsselter Labor-Roundtrip – 01.10.2026

`pnpm --dir backend test:central-backup-encryption` (vier Tests) und `pnpm --dir backend test:central-backup` bestanden. `central-backup-envelope.ts` implementiert ein versioniertes binäres AES-256-GCM-Envelope mit authentifiziertem Header, zufälligem 12-Byte-Nonce und 16-Byte-Tag. Erwartet werden ein exakt 32-Byte-Schlüssel und maximal 32 MiB Archivinhalt. Das Format enthält keinen Schlüssel. Klartext wird erst nach erfolgreicher Authentifizierung zurückgegeben; falscher Schlüssel, veränderte Nonce/Tag/Nutzdaten, unbekannte Version, abgeschnittenes Envelope und ungültige Größen werden abgewiesen.

Die echte pg_dump-/pg_restore-Probe verwendet für beide gültigen Restores jetzt das zuvor verschlüsselte und wieder entschlüsselte Archiv. Alle 59 Tabellen, Originalbytes und Schutzregeln bleiben erhalten. Der zufällige Laborschlüssel wird nicht protokolliert oder gespeichert und sein Buffer anschließend überschrieben. Dies garantiert keine vollständige Speicherbereinigung der JavaScript-/Crypto-Runtime. Archiv, Schlüssel und Envelope liegen nur im Arbeitsspeicher: kein persistiertes oder verschlüsseltes Fernbackup, kein Produktionsschlüssel, kein Zeitplan, keine Schlüsselrotation oder Schlüsselwiederherstellungsprobe. Die 32-MiB-Grenze ist eine ausdrückliche Grenze dieses ersten In-Memory-Bausteins, keine Eignung für große Firmenbestände.

Abweichung im aktuellen Workspace: Die in der vorherigen Unterhaltung geprüfte Datei `central-recovery-api.ts` und ihr Scriptaufruf sind derzeit nicht vorhanden. Sie wurden in diesem Schritt nicht stillschweigend rekonstruiert. Die jetzige grüne Prüfung bestätigt daher SQL-/Original-Restore mit Verschlüsselung, keine erneut geprüfte Recovery-API oder Provider-Rücksicherung.

Vor Produktion weiter erforderlich: Schlüsselverwaltung getrennt vom Archiv, dauerhaftes geschütztes Sicherungsziel, Versionierung/Aufbewahrung, atomare Datei-/Upload-Abschlüsse, Größen-/Streamingkonzept, regelmäßiger Restore mit unabhängig beschafftem Schlüssel sowie Anmeldeprovider und externe Dateiablagen. Keine vorhandenen Firmendaten oder Sicherungen geändert; eigene Testdatenbanken entfernt.

Stand: 01.10.2026. Laborprobe bestanden; kein produktiver Backupdienst eingerichtet.

## Was die App aktuell speichert

Fortschreibung vom 01.10.2026: Die aktuelle Probe umfasst inzwischen **61 Tabellen**, einschließlich zentraler Kunden-Auftragsbestätigungen und `DocumentTemplateProfile`. Auch gespeicherte Angebots-/Rechnungsvorlagen, AB-Snapshot-Vorlagen und Firmen-/Kundenprofile wurden in beiden unabhängigen Restores exakt verglichen. Die älteren 59-Tabellen-Angaben unten beschreiben den vorausgehenden Prüfstand. Vorlagenfunktion und verbleibende Aktivierung siehe [Belegtexte und Briefpapier](DOCUMENT_TEMPLATES_AND_LETTERHEAD.md).

Die folgenden Originale liegen im zentralen PostgreSQL-Schema als Binärdaten, nicht nur als Pfad: `DocumentInboxItem.content`, `SupplierInvoiceOriginal.content`, `DocumentInboxEmail.rawMime` (optional) und XML-/HTML-Berichte in `DocumentInboxEInvoiceValidation`. Ein Datenbankdump dieses Schemas nimmt diese tatsächlich gespeicherten Inhalte mit. Ein bereits fehlendes optionales E-Mail-Original wird dadurch nicht wiederhergestellt.

Die lokale JSON-Sicherung der Desktop-App ist hiervon getrennt. Sie ist kein Backup der zentralen Einkaufsdaten. Ebenso ist ein App-Schema-Dump kein Nachweis für die Sicherung externer Buckets, verlinkter CAD-/Projektdateien, lokaler Desktop-Dateien oder des Anmeldeproviders.

## Wiederholbare Laborprobe

Voraussetzung: vorhandenes isoliertes Supabase-Labor auf 127.0.0.1:46322 und Container `supabase_db_bauplan-auth-test`. Vom Repository-Hauptverzeichnis:

```text
pnpm --dir backend test:central-backup
```

Das Skript `backend/scripts/rehearse-central-backup.ts` akzeptiert keine frei wählbaren Datenbanknamen oder Produktionsziele. Es erstellt drei neue zufällig benannte `central_backup_*`-Datenbanken. Nur die in diesem Lauf erfolgreich erzeugten Datenbanken sind Restore-/Cleanup-Ziele. Die normale App-Datenbank wird nicht geöffnet oder verändert; Zugangsdaten und Dump-Inhalte werden nicht ausgegeben.

Geprüft am 01.10.2026:

- Aktuelle Prisma-Migrationen in eine neue Quelldatenbank deployen; 59 öffentliche Tabellen einschließlich Migrationshistorie vergleichen.
- Zwei synthetische Firmen, pro Firma zwei Bestellungen und zwei Wareneingänge in einem beleggebundenen Batch. Eingangsbeleg mit Roh-E-Mail, separates Rechnungsoriginal und synthetische abgelehnte XML-/HTML-Prüfberichte. Die Prüfberichte sind ausdrücklich keine Normprüfung gültiger Rechnungen.
- `pg_dump --format=custom --no-owner --no-privileges`; Archiv ausschließlich im Arbeitsspeicher. Größe und SHA-256 vor Restore vergleichen. Dieses lokale Manifest ist kein signierter Authentizitätsnachweis.
- Zwei unabhängige Rücksicherungen per `pg_restore --exit-on-error --single-transaction` in leere, eigene Testdatenbanken. Vollständige Zeilen-Snapshots aller Tabellen vergleichen; Originalbytes, Größen und Hashes zusätzlich prüfen.
- Verknüpfungen zwischen E-Mail, Eingang, Batch, Wareneingängen und Bestellungen erhalten. Original-/Prüfbericht-Änderungstrigger sowie firmenübergreifende Batch-Fremdschlüsselsperre nach Restore aktiv.
- Verändertes Archiv vor Restore abweisen; nichtleeres Ziel abweisen. Abgeschnittenes Archiv scheitert auch beim tatsächlichen pg_restore, ohne teilweise angelegte Tabellen. Danach gelingt die gültige Rücksicherung in dasselbe leere Testziel.
- Quelldaten unverändert; alle drei Wegwerf-Datenbanken anschließend entfernt und Entfernung abgefragt.

## Was vor dem Firmenbetrieb noch umgesetzt und abgenommen werden muss

1. Backupziel und Betreiber festlegen: getrennter Speicher, Zugriffsschutz, Verschlüsselung samt separat verwaltetem Schlüssel, Aufbewahrung und Wiederherstellungszuständigkeit. Das Laborskript ist kein produktives Backupwerkzeug.
2. Verlust-/Ausfallziele festlegen (RPO: tolerierbarer Datenverlust; RTO: tolerierbare Wiederherstellungsdauer). Erst danach Sicherungsintervall, Versionierung und Wiederherstellungsablauf verbindlich einrichten.
3. Vollständigen Umfang inventarisieren: App-Datenbank, Anmeldeprovider, vorhandene externe Dateiablagen, Konfiguration, Geheimnisse, Datenbankrollen und Berechtigungen. Die Laborprobe verwendet `--no-owner --no-privileges` und prüft nicht deren Rekonstruktion. Fehlende Dateien/Bereiche dürfen keinen grünen Vollbackup-Status ergeben.
4. Automatisierte Sicherung mit Fehlermeldung, überprüfbarem Manifest und Nachweis der Kopie am Ziel implementieren. Keine Schlüssel in Logs, Browser-Downloads oder öffentliche Update-Artefakte aufnehmen.
5. Regelmäßige Rücksicherung in einen getrennten Recovery-Stack, niemals direkt über die laufende Firmen-Datenbank. Erst Datenbank-/Dateiintegrität prüfen, dann Anmeldung und Firmen-/Rollenrechte, Originaldownload, Rechnungs-/Wareneingangsabläufe und Auditnachweise über die Anwendung abnehmen.
6. Worker, Mailversand und ausstehende Jobs beim Recovery kontrollieren: keine alte Bestellung/Rechnung erneut versenden oder erneut buchen. Ausgehende Verbindungen während der Probe sperren bzw. isolieren.
7. Freigabe zur Umschaltung und Rückfallplan dokumentieren. Eine gelungene SQL-Rücksicherung allein ist keine Anwendungs-, Mehrbenutzer- oder Produktionsfreigabe.

Noch nicht gemessen/geprüft: reale Datenmengen, Restorezeit, geplante Sicherung, verschlüsseltes Fernbackup, externe Dateien/STEP-Inhalte, Supabase-Auth-Recovery, produktive Rollen/RLS, Recovery über installierte App sowie vollständige Wiederaufnahme der Worker. Keine bestehende Installation migriert und nichts veröffentlicht.
