import { useState, type RefObject } from "react";
import { Download, Printer, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import PrintSettingsPreview from "@/components/settings/PrintSettingsPreview";
import PdfLetterheadToggle from '@/components/settings/PdfLetterheadToggle';
import type { BankTransaction } from "@/domain/bankTransactions";
import type { CalculationProfile } from "@/domain/calculationProfile";
import { getInvoiceAmounts } from "@/domain/invoiceConditions";
import { E_INVOICE_VALIDATION_POLICY } from "@/domain/eInvoiceReadiness";
import type { EInvoiceValidatorState } from "@/domain/eInvoiceReadiness";
import type { WorkspaceItem } from "@/domain/workspace";
import type {
  BillingProfile,
  PrintSettings,
} from "@/components/settings/printSettingsTypes";
import TenantBrandingCard from "@/components/settings/TenantBrandingCard";
import DocumentTemplateSettings from "@/components/settings/DocumentTemplateSettings";
import LetterheadPicker from "@/components/settings/LetterheadPicker";

type Props = {
  fileInputRef: RefObject<HTMLInputElement | null>;
  logoInputRef: RefObject<HTMLInputElement | null>;
  canCheckDesktopUpdates: boolean;
  message: string;
  backupWarnings: string[];
  updateStatus: string;
  isCheckingUpdate: boolean;
  printSettings: PrintSettings;
  billingProfile: BillingProfile;
  eInvoiceValidatorState: EInvoiceValidatorState;
  calculationProfile: CalculationProfile;
  bankTransactions: BankTransaction[];
  saveBackup: () => Promise<void>;
  importBackup: (file: File) => Promise<void>;
  resetData: () => void;
  downloadSupportReport: () => Promise<void>;
  updateBillingProfile: (next: BillingProfile) => void;
  updateBillingProfileNumber: (
    key: "defaultTaxRate" | "defaultPaymentTermsDays",
    value: string,
  ) => void;
  resetBillingProfile: () => void;
  updateCalculationProfileNumber: (
    key: keyof CalculationProfile,
    value: string,
  ) => void;
  resetCalculationProfile: () => void;
  downloadComplianceExport: () => Promise<void>;
  importBankFile: (file: File) => Promise<void>;
  updateBankTransactionMatch: (
    transactionId: string,
    invoiceId: string,
  ) => void;
  getBankTransactionInvoiceOptions: (
    transaction: BankTransaction,
  ) => WorkspaceItem[];
  formatAmount: (value?: number) => string | null;
  updatePrintSettings: (next: PrintSettings) => void;
  resetPrintSettings: () => void;
  importPrintLogo: (file: File) => Promise<void>;
  removePrintLogo: () => void;
  openPrintPreview: () => void;
  checkDesktopUpdates: () => Promise<void>;
};

export default function DesktopSettingsContent({
  fileInputRef,
  logoInputRef,
  canCheckDesktopUpdates,
  message,
  backupWarnings,
  updateStatus,
  isCheckingUpdate,
  printSettings,
  billingProfile,
  eInvoiceValidatorState,
  calculationProfile,
  bankTransactions,
  saveBackup,
  importBackup,
  resetData,
  downloadSupportReport,
  updateBillingProfile,
  updateBillingProfileNumber,
  resetBillingProfile,
  updateCalculationProfileNumber,
  resetCalculationProfile,
  downloadComplianceExport,
  importBankFile,
  updateBankTransactionMatch,
  getBankTransactionInvoiceOptions,
  formatAmount,
  updatePrintSettings,
  resetPrintSettings,
  importPrintLogo,
  removePrintLogo,
  openPrintPreview,
  checkDesktopUpdates,
}: Props) {
  const [backupImportRevision, setBackupImportRevision] = useState(0);
  const [lastBackupImportName, setLastBackupImportName] = useState("");
  return (
    <>
      <TenantBrandingCard billingProfile={billingProfile} printSettings={printSettings} />
      <DocumentTemplateSettings />
      <Card><CardContent className="space-y-3 p-5"><LetterheadPicker value={printSettings.letterheadBackground} onChange={letterheadBackground => updatePrintSettings({ ...printSettings, letterheadBackground, paper: 'digital' })} /><p className="text-sm text-muted-foreground">Gilt für lokale Angebote, Rechnungen, Lieferscheine und Bestellungen. Für zentrale Belege die Vorlage oben speichern.</p></CardContent></Card>
      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <p className="font-medium">Lokale Datensicherung</p>
            <p className="text-sm text-muted-foreground">
              Diese Sicherung umfasst den lokalen Speicher dieses Arbeitsplatzes.
              Zentrale Bestellungen, Wareneingänge und Eingangsrechnungen werden
              damit nicht gesichert oder wiederhergestellt. Dafür ist eine separate
              serverseitige Datenbank- und Dateisicherung erforderlich.
            </p>
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm font-medium">Lokale Kerndaten</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Projekte, Kunden, Angebote, Rechnungen, Termine und
                Dokumenteinträge bleiben im lokalen Speicher.
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm font-medium">Drucklayout</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Logo, Briefkopf und Brieffuß werden mit Backups gesichert und
                beim Restore wiederhergestellt.
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm font-medium">Dateien</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Importierte und verlinkte Dokumente sind lokal nutzbar. Backups
                nehmen verfügbare Datei-Inhalte als lokale Archivdaten mit.
              </p>
            </div>
          </div>
          <div className="grid gap-3 xl:grid-cols-[1fr_auto] xl:items-center">
            <div className="grid gap-3 lg:grid-cols-3">
              <Button
                variant="outline"
                className="h-auto min-h-10 whitespace-normal py-2 text-center"
                onClick={() => void saveBackup()}
              >
                Lokale Daten sichern
              </Button>
              <Button
                variant="outline"
                className="h-auto min-h-10 whitespace-normal py-2 text-center"
                onClick={() => fileInputRef.current?.click()}
              >
                Lokale Sicherung einspielen
              </Button>
              <Button
                variant="outline"
                className="h-auto min-h-10 whitespace-normal py-2 text-center"
                onClick={() => void downloadSupportReport()}
              >
                Supportbericht herunterladen
              </Button>
            </div>
            <Button
              variant="outline"
              className="h-auto min-h-10 whitespace-normal border-destructive/30 py-2 text-center text-destructive hover:bg-destructive/10"
              onClick={resetData}
            >
              Beispieldaten zurücksetzen
            </Button>
          </div>
          <input
            key={backupImportRevision}
            ref={fileInputRef}
            className="hidden"
            type="file"
            accept="application/json,.json"
            aria-label="Datensicherung auswählen"
            data-import-revision={backupImportRevision}
            data-last-import-name={lastBackupImportName}
            onChange={(event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              if (!file) return;
              void importBackup(file).finally(() => {
                input.value = "";
                setLastBackupImportName(file.name);
                setBackupImportRevision((current) => current + 1);
              });
            }}
          />
          {message ? (
            <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              {message}
            </p>
          ) : null}
          {backupWarnings.length ? (
            <div
              className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
              role="alert"
            >
              <p className="font-medium">Dateihinweise zur Datensicherung</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {backupWarnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Kalkulationsstammdaten</CardTitle>
          <p className="text-sm text-muted-foreground">
            Diese lokalen Firmenwerte werden in neue Excel-Kalkulationen als
            prüfbare Vorschläge eingetragen. Material, Geräte und
            Nachunternehmer bleiben immer positionsbezogen.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {(
              [
                ["laborRate", "Lohnsatz in EUR pro Stunde", 1000],
                ["overheadPercent", "Gemeinkosten in Prozent", 500],
                ["riskPercent", "Risiko in Prozent", 500],
                ["marginPercent", "Marge in Prozent", 500],
              ] as const
            ).map(([key, label, max]) => (
              <label key={key} className="block space-y-2">
                <span className="text-sm font-medium">{label}</span>
                <Input
                  aria-label={label}
                  inputMode="decimal"
                  type="number"
                  min="0"
                  max={max}
                  step="0.01"
                  value={calculationProfile[key]}
                  onChange={(event) =>
                    updateCalculationProfileNumber(key, event.target.value)
                  }
                />
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Der Wert 0 bedeutet: nicht vorbelegen. Vor jeder Angebotsübernahme
            müssen Kostenansatz und Ergebnis fachlich geprüft werden.
          </p>
          <Button
            type="button"
            variant="subtle"
            onClick={resetCalculationProfile}
          >
            <RotateCcw className="mr-2 h-4 w-4" />
            Kalkulationsstammdaten zurücksetzen
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Rechnungsdaten</CardTitle>
          <p className="text-sm text-muted-foreground">
            Diese lokalen Angaben werden für neue Rechnungen und Rechnungen aus
            Angeboten vorbefüllt. Fehlende Pflichtdaten bleiben in der Rechnung
            sichtbar.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 p-5">
          <div className="grid gap-3 lg:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Leistendes Unternehmen für Rechnungen
              </span>
              <Input
                aria-label="Leistendes Unternehmen für Rechnungen"
                value={billingProfile.supplierName}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    supplierName: event.target.value,
                  })
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Steuernummer oder USt-IdNr. für Rechnungen
              </span>
              <Input
                aria-label="Steuernummer oder USt-IdNr. für Rechnungen"
                value={billingProfile.supplierTaxId}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    supplierTaxId: event.target.value,
                  })
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Telefonnummer des Rechnungsausstellers
              </span>
              <Input
                aria-label="Telefonnummer des Rechnungsausstellers"
                type="tel"
                value={billingProfile.supplierPhone}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    supplierPhone: event.target.value,
                  })
                }
              />
            </label>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">
              Strukturierte Anschrift des leistenden Unternehmens
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  ["street", "Straße und Hausnummer"],
                  ["postalCode", "Postleitzahl"],
                  ["city", "Ort"],
                  ["countryCode", "ISO-Ländercode"],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="block space-y-2">
                  <span className="text-xs text-muted-foreground">{label}</span>
                  <Input
                    aria-label={`${label} leistendes Unternehmen für Rechnungen`}
                    maxLength={field === "countryCode" ? 2 : undefined}
                    value={billingProfile.supplierPostalAddress[field]}
                    onChange={(event) =>
                      updateBillingProfile({
                        ...billingProfile,
                        supplierPostalAddress: {
                          ...billingProfile.supplierPostalAddress,
                          [field]: event.target.value,
                        },
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Diese Felder sind die gemeinsame Datenquelle für Druckanschrift
              und spätere strukturierte E‑Rechnung.
            </p>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Elektronische Verkäuferadresse
              </span>
              <Input
                aria-label="Elektronische Verkäuferadresse für E-Rechnungen"
                value={billingProfile.supplierElectronicAddress}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    supplierElectronicAddress: event.target.value,
                  })
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Scheme der Verkäuferadresse
              </span>
              <Input
                aria-label="Scheme der elektronischen Verkäuferadresse"
                value={billingProfile.supplierElectronicAddressScheme}
                placeholder="z. B. 9930 für USt-IdNr."
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    supplierElectronicAddressScheme: event.target.value,
                  })
                }
              />
            </label>
          </div>
          <div className="grid gap-3 lg:grid-cols-4">
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                E-Rechnungs-Zielprofil
              </span>
              <select
                aria-label="E-Rechnungs-Zielprofil"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={billingProfile.eInvoiceProfile ?? ""}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    eInvoiceProfile:
                      event.target.value === "EN16931_CORE" ||
                      event.target.value === "XRECHNUNG"
                        ? event.target.value
                        : undefined,
                  })
                }
              >
                <option value="">Noch nicht festgelegt</option>
                <option value="EN16931_CORE">EN 16931 Core</option>
                <option value="XRECHNUNG">XRechnung 3.0.2</option>
              </select>
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Zahlungsart für Rechnungen
              </span>
              <select
                aria-label="Zahlungsart für Rechnungen"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={billingProfile.paymentMeansCode}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    paymentMeansCode: event.target.value === "30" ? "30" : "58",
                  })
                }
              >
                <option value="58">SEPA-Überweisung</option>
                <option value="30">Überweisung</option>
              </select>
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Bankname für Rechnungen
              </span>
              <Input
                aria-label="Bankname für Rechnungen"
                value={billingProfile.bankName}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    bankName: event.target.value,
                  })
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">IBAN für Rechnungen</span>
              <Input
                aria-label="IBAN für Rechnungen"
                value={billingProfile.iban}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    iban: event.target.value,
                  })
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">BIC für Rechnungen</span>
              <Input
                aria-label="BIC für Rechnungen"
                value={billingProfile.bic}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    bic: event.target.value,
                  })
                }
              />
            </label>
          </div>
          <div
            className={
              eInvoiceValidatorState.available
                ? "rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950"
                : "rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
            }
            role="status"
          >
            <p className="font-medium">
              {eInvoiceValidatorState.available
                ? "E-Rechnungsprüfung installiert"
                : "E-Rechnungsprüfung noch nicht installiert"}
            </p>
            <p className="mt-1">
              Freigegebenes Prüfziel: XRechnung{" "}
              {E_INVOICE_VALIDATION_POLICY.xrechnungVersion}, KoSIT Validator{" "}
              {E_INVOICE_VALIDATION_POLICY.validatorEngineVersion},
              Konfiguration{" "}
              {E_INVOICE_VALIDATION_POLICY.validatorConfigurationRelease}.
              Gebündelte Laufzeit: Temurin JRE{" "}
              {E_INVOICE_VALIDATION_POLICY.javaRuntimeVersion}.{" "}
              {eInvoiceValidatorState.available
                ? "Die Prüfkomponente ist einsatzbereit. Finalisierte Rechnungen können als XML erzeugt und dokumentbezogen geprüft werden. Erst ein akzeptierter Prüfnachweis schaltet den Bereitschaftsstatus frei."
                : "Bis zur Installation und erfolgreichen Dokumentprüfung bleibt die strukturierte Ausgabe gesperrt."}
            </p>
          </div>
          <label className="block space-y-2">
            <span className="text-sm font-medium">
              Zahlungshinweis für Rechnungen
            </span>
            <Textarea
              aria-label="Zahlungshinweis für Rechnungen"
              className="min-h-20"
              value={billingProfile.paymentNote}
              onChange={(event) =>
                updateBillingProfile({
                  ...billingProfile,
                  paymentNote: event.target.value,
                })
              }
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Standard-Steuersatz für Rechnungen
              </span>
              <Input
                aria-label="Standard-Steuersatz für Rechnungen"
                inputMode="decimal"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={billingProfile.defaultTaxRate}
                onChange={(event) =>
                  updateBillingProfileNumber(
                    "defaultTaxRate",
                    event.target.value,
                  )
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Standard-Zahlungsziel in Tagen
              </span>
              <Input
                aria-label="Standard-Zahlungsziel in Tagen"
                inputMode="numeric"
                type="number"
                min="0"
                max="365"
                step="1"
                value={billingProfile.defaultPaymentTermsDays}
                onChange={(event) =>
                  updateBillingProfileNumber(
                    "defaultPaymentTermsDays",
                    event.target.value,
                  )
                }
              />
            </label>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button
              type="button"
              variant="subtle"
              onClick={resetBillingProfile}
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Rechnungsdaten zurücksetzen
            </Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Rechnungs- und Audit-Export</CardTitle>
          <p className="text-sm text-muted-foreground">
            Lokaler Prüfexport für Rechnungen, Nummernkreis, Audit-Journal und
            Bankimporte. Das ist keine GoBD- oder E-Rechnungsfreigabe.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 p-5">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm font-medium">Rechnungen</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Pflichtfeldstatus, Finalisierung, Gutschriften und
                Rechnungswerte werden exportiert.
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm font-medium">Audit-Journal</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Steuerrelevante lokale Ereignisse werden als Journal-Auszug
                mitgesichert.
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm font-medium">Bankimport</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Importierte Bankumsätze und lokale Zuordnungen werden für die
                Nachprüfung ausgegeben.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => void downloadComplianceExport()}
          >
            <Download className="h-4 w-4" />
            Rechnungs- und Audit-Export herunterladen
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Bankabgleich</CardTitle>
          <p className="text-sm text-muted-foreground">
            Lokaler CSV- oder CAMT.053-Import für Kontoauszüge. Es werden keine
            Bankzugangsdaten gespeichert und kein automatischer Bankabruf
            ausgeführt.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button variant="outline" asChild>
              <label className="cursor-pointer">
                Kontoauszug importieren
                <input
                  accept=".csv,.xml,text/csv,application/xml,text/xml"
                  aria-label="Bankumsatzdatei auswählen"
                  className="sr-only"
                  type="file"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void importBankFile(file);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
            </Button>
            <p className="text-sm text-muted-foreground">
              CSV-Spalten: Datum, Name, Verwendungszweck, Betrag. XML:
              ISO-20022-Kontoauszug CAMT.053.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Importiert</p>
              <p className="mt-1 text-2xl font-semibold">
                {bankTransactions.length}
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Zugeordnet</p>
              <p className="mt-1 text-2xl font-semibold">
                {
                  bankTransactions.filter((item) => item.matchedInvoiceId)
                    .length
                }
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Offen</p>
              <p className="mt-1 text-2xl font-semibold">
                {
                  bankTransactions.filter((item) => !item.matchedInvoiceId)
                    .length
                }
              </p>
            </div>
          </div>
          {bankTransactions.length ? (
            <div className="space-y-2">
              {bankTransactions.slice(0, 5).map((transaction) => {
                const invoiceOptions =
                  getBankTransactionInvoiceOptions(transaction);
                return (
                  <div
                    key={transaction.id}
                    className="grid gap-2 rounded-md border bg-background p-3 text-sm md:grid-cols-[120px_1fr_150px_minmax(200px,260px)] md:items-start"
                  >
                    <span>{transaction.date}</span>
                    <span className="min-w-0">
                      <span className="font-medium">
                        {transaction.name || "Umsatz"}
                      </span>
                      <br />
                      <span className="text-muted-foreground">
                        {transaction.purpose || "Ohne Verwendungszweck"}
                      </span>
                    </span>
                    <span className="font-semibold md:text-right">
                      {formatAmount(transaction.amount)}
                      <br />
                      <span className="text-xs font-normal text-muted-foreground">
                        {transaction.matchedInvoiceId
                          ? transaction.matchedBy === "manual"
                            ? `Zugeordnet manuell: ${transaction.matchedInvoiceId}`
                            : `Zugeordnet automatisch: ${transaction.matchedInvoiceId}${transaction.matchRule === "customer_and_amount" ? " (Kunde und Betrag)" : transaction.matchRule === "invoice_reference" ? " (Rechnungsreferenz)" : ""}`
                          : "Nicht zugeordnet"}
                      </span>
                    </span>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-muted-foreground">
                        Rechnung zuordnen
                      </span>
                      <select
                        aria-label={`Bankumsatz vom ${transaction.date} über ${formatAmount(transaction.amount) ?? "unbekannten Betrag"} zuordnen`}
                        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                        disabled={
                          !invoiceOptions.length &&
                          !transaction.matchedInvoiceId
                        }
                        value={transaction.matchedInvoiceId ?? ""}
                        onChange={(event) =>
                          updateBankTransactionMatch(
                            transaction.id,
                            event.target.value,
                          )
                        }
                      >
                        <option value="">
                          {invoiceOptions.length
                            ? "Nicht zugeordnet"
                            : "Kein passender Rechnungsbetrag"}
                        </option>
                        {invoiceOptions.map((invoice) => {
                          const amount =
                            getInvoiceAmounts(invoice).grossAmount ??
                            invoice.amount;
                          return (
                            <option key={invoice.id} value={invoice.id}>
                              {invoice.invoiceNumber || invoice.id} -{" "}
                              {formatAmount(amount) ?? "ohne Betrag"} -{" "}
                              {invoice.title}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
              Noch keine Bankumsätze importiert.
            </p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Drucklayout</CardTitle>
          <p className="text-sm text-muted-foreground">
            Logo, Briefkopf und Brieffuß werden lokal gespeichert und in der
            Druckansicht von Angeboten und Rechnungen verwendet.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm font-medium">Logo optional</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => logoInputRef.current?.click()}
                >
                  Logo auswählen
                </Button>
                {printSettings.logoDataUrl ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={removePrintLogo}
                  >
                    Logo entfernen
                  </Button>
                ) : null}
              </div>
              <input
                ref={logoInputRef}
                className="hidden"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Logo für Drucklayout auswählen"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void importPrintLogo(file);
                }}
              />
              <p className="text-xs text-muted-foreground">
                {printSettings.logoName
                  ? `Aktuelles Logo: ${printSettings.logoName}`
                  : "Optional: PNG, JPG oder WebP bis 1 MB. Ohne Logo wird nur der Briefkopf gedruckt."}
              </p>
              {printSettings.logoDataUrl ? (
                <div className="grid max-w-xl gap-3 sm:grid-cols-2">
                  <label className="block space-y-2">
                    <span className="text-sm font-medium">Logogröße</span>
                    <select
                      aria-label="Logogröße für Drucklayout"
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={printSettings.logoSize}
                      onChange={(event) => {
                        const value = event.target.value;
                        updatePrintSettings({
                          ...printSettings,
                          logoSize:
                            value === "small" || value === "large"
                              ? value
                              : "medium",
                        });
                      }}
                    >
                      <option value="small">Klein</option>
                      <option value="medium">Normal</option>
                      <option value="large">Groß</option>
                    </select>
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-medium">Logo-Position</span>
                    <select
                      aria-label="Logo-Position für Drucklayout"
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={printSettings.logoPlacement}
                      onChange={(event) =>
                        updatePrintSettings({
                          ...printSettings,
                          logoPlacement:
                            event.target.value === "above" ? "above" : "beside",
                        })
                      }
                    >
                      <option value="beside">Neben Briefkopf</option>
                      <option value="above">Über Briefkopf</option>
                    </select>
                  </label>
                </div>
              ) : null}
            </div>
            <label className="block space-y-2">
              <span className="text-sm font-medium">Briefkopf</span>
              <Textarea
                aria-label="Briefkopf für Drucklayout"
                className="min-h-28"
                value={printSettings.letterhead}
                onChange={(event) =>
                  updatePrintSettings({
                    ...printSettings,
                    letterhead: event.target.value,
                  })
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">Brieffuß</span>
              <Textarea
                aria-label="Brieffuß für Drucklayout"
                className="min-h-28"
                value={printSettings.footer}
                onChange={(event) =>
                  updatePrintSettings({
                    ...printSettings,
                    footer: event.target.value,
                  })
                }
              />
            </label>
            <PdfLetterheadToggle paper={printSettings.paper} onChange={paper => updatePrintSettings({ ...printSettings, paper })} label="Mit Briefpapier für lokale Belege" />
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block space-y-2">
                <span className="text-sm font-medium">Papierformat</span>
                <select
                  aria-label="Papierformat für Drucklayout"
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={printSettings.paperSize}
                  onChange={(event) =>
                    updatePrintSettings({
                      ...printSettings,
                      paperSize:
                        event.target.value === "Letter" ? "Letter" : "A4",
                    })
                  }
                >
                  <option value="A4">A4</option>
                  <option value="Letter">Letter</option>
                </select>
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-medium">Ausrichtung</span>
                <select
                  aria-label="Ausrichtung für Drucklayout"
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={printSettings.orientation}
                  onChange={(event) =>
                    updatePrintSettings({
                      ...printSettings,
                      orientation:
                        event.target.value === "landscape"
                          ? "landscape"
                          : "portrait",
                    })
                  }
                >
                  <option value="portrait">Hochformat</option>
                  <option value="landscape">Querformat</option>
                </select>
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-medium">Ränder</span>
                <select
                  aria-label="Ränder für Drucklayout"
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={printSettings.marginPreset}
                  onChange={(event) => {
                    const value = event.target.value;
                    updatePrintSettings({
                      ...printSettings,
                      marginPreset:
                        value === "compact" || value === "wide"
                          ? value
                          : "normal",
                    });
                  }}
                >
                  <option value="compact">Schmal</option>
                  <option value="normal">Normal</option>
                  <option value="wide">Breit</option>
                </select>
              </label>
            </div>
            <div className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
              Drucker, Papierfach, Skalierung und Zielgerät werden im nativen
              Druckdialog des Betriebssystems gewählt. Diese Ansicht liefert die
              lokale Dokumentansicht dafür.
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button
                type="button"
                variant="outline"
                onClick={openPrintPreview}
              >
                <Printer className="mr-2 h-4 w-4" />
                Drucklayout-Vorschau öffnen
              </Button>
              <Button
                type="button"
                variant="subtle"
                onClick={resetPrintSettings}
              >
                <RotateCcw className="mr-2 h-4 w-4" />
                Drucklayout zurücksetzen
              </Button>
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Vorschau</p>
            <PrintSettingsPreview settings={printSettings} />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <p className="font-medium">Desktop-Updates</p>
            <p className="text-sm text-muted-foreground">
              Die Desktop-App prüft den nativen Update-Kanal ohne externe
              Dienste.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button
              variant="outline"
              onClick={() => void checkDesktopUpdates()}
              disabled={!canCheckDesktopUpdates || isCheckingUpdate}
            >
              {isCheckingUpdate
                ? "Updater läuft..."
                : canCheckDesktopUpdates
                  ? "Updater prüfen"
                  : "Nur Desktop-App"}
            </Button>
            <p
              className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground"
              aria-live="polite"
            >
              {updateStatus}
            </p>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
