# Geschützte Upgradeprobe der lokalen Pilotkopie

Stand: 04.10.2026. Technischer SQL-Nachweis, keine Firmen-/Anwendungs-/Produktionsfreigabe.

## Ergebnis und tatsächlicher Bestand

Die konfigurierte zentrale Pilotdatenbank `bauplan` auf Port 55432 enthält 58 öffentliche Tabellen und 36 abgeschlossene Migrationen, aber **null Anwendungszeilen** außerhalb der Migrationshistorie. Es gibt darin noch keinen echten Firmen-, Kunden-, Projekt- oder Belegbestand. Diese Aussage betrifft nur diese Datenbank, nicht lokale Desktop-JSON-Dateien, Browserdaten oder ein anderes Supabase-Projekt. Diese Quellen wurden in diesem Schritt nicht inventarisiert oder importiert.

Der neue Kopierlauf bestand zweimal nach Korrektur des Restore-Einstiegs: Zwei unabhängige Kopien stimmen exakt mit dem konsistenten Ausgangs-Snapshot überein. Nur die Upgradekopie erhält alle 13 ausstehenden Migrationen; anschließend 49 gültige Historieneinträge samt SQL-Prüfsummen und 70 Tabellen. Alle alten Spalten, deren Typen/Defaults und Zeilen-Fingerprints bleiben erhalten. Ein zweites Deploy ändert weder Daten noch Historie. Der aktuelle Prisma-Client kann Firmen, Projekte, Rechnungen, Termine und Arbeitszeiten lesen. Die zweite Kopie und die Quelle bleiben auf dem alten Stand.

Da keine Geschäftsdaten vorhanden sind, ist dieser Lauf ausdrücklich eine **Schema-Kopierprobe**, keine echte Firmen-Datenabnahme. Der neue Cursor-/Fingerprint-Vergleich wird zusätzlich in `test:central-backup` mit zwei befüllten synthetischen Firmen und allen 70 Tabellen geprüft; beide verschlüsselten Datei-Restores bestanden erneut. Reale Mengen, Benutzeranmeldung, Web-/Windows-Abläufe und externe Dateien sind damit nicht abgenommen.

## Wiederholen

Vom Repository-Hauptverzeichnis:

```text
pnpm --dir backend test:pilot-copy-guards
pnpm --dir backend test:pilot-upgrade-copy
```

Voraussetzung: bestehender lokaler Compose-Postgres, passende Backend-Konfiguration und aktueller generierter Prisma-Client. Das Skript lädt die Backend-Konfiguration, gibt aber keine Verbindungszeichenfolge, Zugangsdaten, Geschäftswerte oder ungefilterten Kindprozessfehler aus. Quelle ist ausschließlich PostgreSQL auf `localhost`/`127.0.0.1:55432`, Datenbank `bauplan`, Schema `public`. Andere Hosts, Ports, Datenbanken, Schemawerte und zusätzliche URL-Optionen werden abgewiesen. Der Compose-Container und seine Portzuordnung müssen passen. Kein frei wählbares Restoreziel oder Produktionsmodus.

## Schutzregeln

- Quelle mit `default_transaction_read_only=on` öffnen; Inventur und Datenvergleich in einer lesenden Repeatable-Read-Transaktion. `pg_dump` übernimmt denselben exportierten PostgreSQL-Snapshot. Dadurch stammen Vergleich und Archiv aus demselben Datenstand, auch wenn andere Prozesse parallel schreiben.
- Nur zwei frisch erzeugte Datenbanken `pilot_copy_upgrade_<UUID>` und `pilot_copy_recovery_<UUID>` im **selben lokalen Container** sind Ziele. Zufallsname und erfolgreiches CREATE in diesem Lauf sind Voraussetzung für Restore, Deploy und Cleanup. Bereits vorhandene Datenbanken werden nicht übernommen oder gelöscht.
- Restore nur in leere eigene Ziele, als einzelne Transaktion mit Fehlerabbruch. Ein explizites Public-Schema-Archiv enthält `CREATE SCHEMA public`; deshalb wird nur das bereits vorhandene **leere Public-Schema einer neuen eigenen Kopie** vorher ohne `CASCADE` entfernt. Die Quelle ist kein Ziel dieser Anweisung.
- Alle bisherigen Migrationen müssen ein vollständig abgeschlossenes, prüfsummenidentisches Präfix des aktuellen Repositorybestands sein. Unvollständige, zurückgerollte, unbekannte, übersprungene oder veränderte Historie wird nicht automatisch repariert oder als angewendet markiert. Der reguläre Deploy-Preflight wird nur für die verifizierte eigene Kopie freigegeben.
- Zeilen werden sortiert, mit Längenrahmen gehasht und in Cursor-Blöcken von höchstens 200 Zeilen gelesen. Auch leere alte Tabellen und ihre Spalten werden geprüft. Am Ende prüft eine neue lesende Transaktion die Quelle erneut. Fremde parallele Änderungen führen zum Abbruch, nicht zu deren Rücknahme.
- Kein Dienst, Port, Mail-/IMAP-/OCR-Arbeiter oder Auth-Konto wird gestartet. Die Kopien werden geschlossen, ausschließlich eigene Datenbanken entfernt und die Entfernung abgefragt. Quelle weder migriert noch gelöscht. Kopien sind temporäre Wegwerfdaten, keine dauerhaften Sicherungen.

## Grenzen und Nachweise

SQL-Archiv, kurzlebiger Schlüssel und AES-GCM-Envelope bleiben nur im Arbeitsspeicher; Puffer werden nach Gebrauch überschrieben. Keine garantierte vollständige Bereinigung der JavaScript-/Crypto-Runtime. **Kein aufbewahrtes Backup und keine externe Schlüsselwiederbeschaffung.** Quelle, JSON-Vergleich und Archiv haben konservative 32-MiB-Laborgrenzen; kein Streamingnachweis großer Firmenbestände. Tabellen mit RLS erfordern separate Prüfung und werden hier abgewiesen. Umfang: öffentliches App-Schema, ohne Rollen-/Ownership-/Privilegienrekonstruktion, Auth-Provider oder externe Dateien. Kopien sind über dieselbe lokale PostgreSQL-Instanz erreichbar und haben kein eigenes abgeschottetes Recovery-Netz.

Acht neue Schutzregeltests bestanden: feste Quellgrenze, ausschließlich selbst erzeugte Zielnamen, vollständiges Migrationspräfix/Prüfsummen, exakte Fingerprints mit Zeilengrenzen und Größenlimit sowie Erhalt leerer Tabellen. Zusätzliche SQL-Client-Mocks prüfen die Ablehnung schreibfähiger Transaktionen, fehlender/geänderter Spalten selbst bei leeren Tabellen und geordneten Cursor-Abgleich samt Cursorabschluss. Mit den 49 bestehenden Backup-/Infrastruktur-/Preflight-Tests insgesamt **57 Tests bestanden**; gezielter strikter TypeScript-Check ebenfalls bestanden. Die beiden vollständigen SQL-Restores prüfen den Vergleich zusätzlich mit echten PostgreSQL-Daten. Die ersten Restoreversuche scheiterten am doppelt angelegten Public-Schema; eigene Kopien wurden dabei entfernt. Nach der ausschließlich zielseitigen Korrektur vollständige Probe bestanden und nach abschließender Codehärtung erneut bestanden. Keine Produktionsmigration, Veröffentlichung oder neue Installer-Abnahme.

Für die nächste Fachabnahme fehlt ein getrennt freigegebener, anonymisierter Belegsatz eines typischen Projekts: Kundenangebot, Bestellung, Lieferanten-AB, Lieferschein und Eingangsrechnung, einschließlich Teil-/Sammellieferungen. Die Original-Firmendatenbank darf erst nach dauerhaft verifiziertem Backup, geprüftem Rückfallplan und ausdrücklicher Ziel-Freigabe aktualisiert werden. Sie hat weiterhin 13 Migrationen ausstehend.

Weitere Betriebsgrenzen: [Zentrale Sicherung und Rücksicherung](CENTRAL_BACKUP_RECOVERY.md).
