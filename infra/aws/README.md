# Backup-Infrastruktur: vorbereitete Vorlage, nicht eingerichtet

Stand 01.10.2026. Passt zum bestehenden Produktionsplan AWS Frankfurt
(`eu-central-1`). `backup-storage.cloudformation.json` ist ausschließlich ein
lokaler Infrastrukturentwurf; kein AWS-Aufruf, Deployment oder Kostenlauf.
Keine Zugangsdaten oder echten Konto-/Rollenkennungen enthalten.

Ergänzung: Ein v2-Anwendungsarchiv mit individuell erzeugtem Datenschlüssel und
geschützter Schlüsselkopie ist inzwischen lokal geprüft (synthetischer
In-Memory-Anbieter, kein AWS KMS). Diese Vorlage bleibt **unverändert** und
stellt keinen Anwendungs-KMS-Schlüssel bereit. Direkte GenerateDataKey/Decrypt-
Aufrufe des künftigen Anwendungsanbieters brauchen einen separaten Schlüssel und
kontextgebundene Betreiberrechte, nicht die unten an S3 gebundenen Rechte.
Unabhängige Kryptoprüfung/Standardentscheidung sowie echter Adapter und
Schlüssel-Recovery sind vor Produktion nötig. Aktueller Laborstand:
`docs/CENTRAL_BACKUP_RECOVERY.md`.

## Umfang

Die Vorlage definiert einen privaten S3-Bucket, eigene rotierende symmetrische
KMS-Speicherverschlüsselung und eine Bucket-Policy. Versionierung, Object Lock
im GOVERNANCE-Modus und explizit festzulegende Schutzdauer. Alle drei Ressourcen
bleiben bei Stack-Löschung/Ersetzung erhalten (`Retain`), auch die Bucket-Policy.
Kein automatisches Löschen nach Ende der Schutzfrist und keine Lifecycle-Regeln:
ohne freigegebenen Betrieb kann Speicher unbegrenzt wachsen und Kosten erzeugen.

Die drei bereits vorhandenen Betreiberrollen müssen verschieden und im selben
AWS-Konto sein. Ihre Erstellung, Vertrauensrichtlinien, MFA, Berechtigungsgrenzen
und mögliche Rollenwechsel/PassRole-Rechte sind hier **nicht** enthalten.

| Rolle | Vorgesehene Datenrechte |
| --- | --- |
| BackupWriterRoleArn | Nur neue Uploads unter `archives/`, S3-vermitteltes `kms:GenerateDataKey`; Lesen, Löschen, Schutzänderungen gesperrt |
| RecoveryRoleArn | Lesen/Versionen und prefixgebundenes Auflisten, S3-vermitteltes `kms:Decrypt`; Schreiben, Löschen, Schutzänderungen gesperrt |
| KeyAdministratorRoleArn | Schlüsselverwaltung ohne direktes Entschlüsseln oder Bucket-Datenfreigabe; muss die CloudFormation-Ausführungsrolle sein |

Schlüsselverwaltung darf die Key-Policy ändern und dadurch Rechte erweitern oder
den Schlüssel deaktivieren. Sie ist deshalb eine hochprivilegierte, separat
kontrollierte Funktion, keine absolute kryptografische Trennung vom Administrator.
Keine breite Account-Root-IAM-Delegation im Schlüssel; KMS-Lockout-Sicherheitsprüfung
bleibt aktiv. Existierende Rollen müssen vor Key-Erstellung für KMS sichtbar sein.

Uploads müssen beide SSE-KMS-Header mit dem **vollständigen ARN** dieses Schlüssels
setzen. Retention-/Legal-Hold-Override-Header werden verweigert; Bucket-Default
ist maßgeblich. Object-Lock-Uploads brauchen den von AWS geforderten Checksum-
oder Content-MD5-Nachweis. Schreiben unterstützt hier nur Single-Part-PutObject:
SSE-KMS-Multipart benötigt zusätzlich `kms:Decrypt`, das dem Writer fehlt.
Upload-Adapter/Checksum-Verfahren sind noch nicht implementiert oder getestet.

S3 Bucket Keys sind ausgeschaltet, weil die Key-Policy den Objekt-ARN-Kontext
unter `archives/*` prüft. Einschalten erfordert eine überarbeitete Policy und
erneute Abnahme. Die Richtlinien verhindern kein Schreiben **einer neuen Version**
unter demselben Objektnamen: eindeutige unveränderliche Namen und VersionId müssen
im späteren Uploader/Manifest verbindlich verarbeitet werden.

## Sicherheits- und Produktgrenzen

- Firmen-`ADMIN` am Gateway ist ein Mandantenrecht, **kein** Cloud-Betreiberrecht.
  Weder API-Gateway noch Web/Desktop erhalten diese drei Rollen. Zentrale Dumps
  enthalten mehrere Firmen und dürfen niemals über einen Firmen-Downloadpfad
  ausgegeben werden. Restore nur in isolierter, ausdrücklich freigegebener Umgebung.
- Dies ist S3-Speicherverschlüsselung, **nicht** die Schlüsselverwaltung des
  BPCB-AES-256-GCM-Anwendungsarchivs. Dessen getrennte Schlüsselwiederherstellung
  fehlt weiterhin. Ein SSE-KMS-Download allein macht BPCB nicht entschlüsselbar.
- GOVERNANCE ist kein unangreifbarer Compliance-Nachweis. Privilegierte Betreiber
  können Policies ändern. Keine rechtliche Aufbewahrungsdauer für Rechnungen
  abgeleitet; Schutzdauer, Löschpflichten und Berechtigungen separat freigeben.
- Noch kein Backupjob, Zeitplan/Alarm, Offsite-/Zweitkonto-Kopie, RDS/PITR,
  Auth-Provider- oder externe Dateiablagen-Sicherung. Kein erreichte RPO/RTO.
- Kein CloudTrail-S3-Datenereignis-Trail in dieser Vorlage. Audit, Alarmierung und
  überprüfte Recovery-Rollen-Sitzungen sind vor Produktion separat erforderlich.
- Die Vorlage passt die Region nicht automatisch an und erzwingt Frankfurt nicht
  selbst. Eine freizugebende Deployment-Pipeline muss Region, Konto und Rollen
  gegen eine freigegebene Konfiguration prüfen.

## Prüfstand und nächste Abnahme

`pnpm --dir backend test:backup-infrastructure`: neun lokale Strukturtests für
Privacy, Verschlüsselung, Retain, Rollen, explizite Verbote, Header, Kontext und
zyklusfreie Ressourcenreferenzen. Kein vollständiger CloudFormation-Schema-Lint,
AWS-ValidateTemplate, IAM-Policy-Simulator oder Live-Betriebsnachweis. AWS-CLI und
cfn-lint sind im aktuellen Werkzeugpfad nicht vorhanden; nichts installiert.

Vor Deployment: AWS-Konto/Budget, Region, alle drei Rollen mit Vertrauensregeln,
global eindeutigen Bucketnamen und RetentionDays freigeben. Danach in eigener
Testumgebung Schema/ValidateTemplate, Access Analyzer und Policies prüfen; das
Change Set auf Kosten/Ersetzung prüfen und separat freigeben. KMS-Zugriff der
Ausführungsrolle nicht durch Abschalten der Lockout-Prüfung erzwingen.

Praktische Negativfälle: Writer kann nicht herunterladen/löschen/schutzändern;
Recovery kann nicht hochladen/löschen; Firmen-API-Rolle und Fremdrolle sehen keine
Backups; HTTP, falscher Schlüssel, fehlende Header, andere Prefixe und Retention-
Overrides sind gesperrt. Positiv: Upload mit Checksum und eindeutiger Version,
Recovery liest exakt diese Version, BPCB-Schlüssel unabhängig beschaffen und
komplette getrennte SQL-/Original-/Anwendungs-Recovery durchführen. Erst danach
Zeitplan, Monitoring und regelmäßige Wiederherstellungsproben freigeben.

## AWS-Quellen (am 01.10.2026 geprüft)

- [S3 SSE-KMS: Berechtigungen, Header und Kontext](https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingKMSEncryption.html)
- [CloudFormation S3-Bucket](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-s3-bucket.html)
- [KMS-Key und Policy-Lockout-Schutz](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-kms-key.html)
- [S3 Object Lock und GOVERNANCE-Grenzen](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html)
- [S3-API-Berechtigungen](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-with-s3-policy-actions.html)

App-Laborstand und Grenzen: `docs/CENTRAL_BACKUP_RECOVERY.md`.
