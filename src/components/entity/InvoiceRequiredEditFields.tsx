import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useId, type ChangeEvent } from "react";
import { reverseChargeNotice } from "@/domain/eInvoiceReadiness";

export type InvoiceRequiredEditField =
  | "supplierName"
  | "supplierStreet"
  | "supplierPostalCode"
  | "supplierCity"
  | "supplierCountryCode"
  | "supplierTaxId"
  | "supplierPhone"
  | "supplierElectronicAddress"
  | "supplierElectronicAddressScheme"
  | "recipientName"
  | "recipientStreet"
  | "recipientPostalCode"
  | "recipientCity"
  | "recipientCountryCode"
  | "recipientTaxId"
  | "recipientElectronicAddress"
  | "recipientElectronicAddressScheme"
  | "buyerReference"
  | "invoiceNumber"
  | "issueDate"
  | "serviceDate"
  | "dueDate"
  | "paymentTermsDays"
  | "discountPercent"
  | "discountDays"
  | "serviceDescription"
  | "taxRate"
  | "reductionNote"
  | "taxExemptionNote"
  | "reverseChargeNote"
  | "reverseCharge13b"
  | "reverseChargeEvidence";

type Props = {
  values: Record<InvoiceRequiredEditField, string>;
  error: string;
  errorId?: string;
  onChange: (field: InvoiceRequiredEditField, value: string) => void;
};

type InvoiceField = {
  key: InvoiceRequiredEditField;
  name: string;
  caption?: string;
  placeholder?: string;
  type?: "date" | "tel";
  inputMode?: "numeric" | "decimal";
  maxLength?: number;
  multiline?: boolean;
  wide?: boolean;
};

const fieldGroups: ReadonlyArray<{
  key: string;
  name: string;
  title: string;
  fields: ReadonlyArray<InvoiceField>;
}> = [
  {
    key: "supplier", name: "Ausstellerdaten", title: "Aussteller",
    fields: [
      { key: "supplierName", name: "Leistendes Unternehmen", placeholder: "Leistendes Unternehmen" },
      { key: "supplierTaxId", name: "Steuernummer oder USt-IdNr.", placeholder: "Steuernummer oder USt-IdNr." },
      { key: "supplierPhone", name: "Telefonnummer des Rechnungsausstellers", caption: "Telefonnummer", type: "tel", placeholder: "Telefonnummer des Rechnungsausstellers" },
      { key: "supplierStreet", name: "Straße und Hausnummer leistendes Unternehmen", caption: "Straße und Hausnummer", placeholder: "Straße und Hausnummer leistendes Unternehmen" },
      { key: "supplierPostalCode", name: "Postleitzahl leistendes Unternehmen", caption: "Postleitzahl", placeholder: "Postleitzahl leistendes Unternehmen" },
      { key: "supplierCity", name: "Ort leistendes Unternehmen", caption: "Ort", placeholder: "Ort leistendes Unternehmen" },
      { key: "supplierCountryCode", name: "ISO-Ländercode leistendes Unternehmen", caption: "ISO-Ländercode", maxLength: 2, placeholder: "Ländercode, z. B. DE" },
      { key: "supplierElectronicAddress", name: "Elektronische Adresse leistendes Unternehmen", caption: "Elektronische Adresse", placeholder: "z. B. USt-IdNr. oder E-Mail" },
      { key: "supplierElectronicAddressScheme", name: "Scheme elektronische Adresse leistendes Unternehmen", caption: "Scheme", placeholder: "Scheme-ID, z. B. 9930" },
    ],
  },
  {
    key: "recipient", name: "Empfängerdaten", title: "Empfänger",
    fields: [
      { key: "recipientName", name: "Rechnungsempfänger", placeholder: "Rechnungsempfänger" },
      { key: "recipientTaxId", name: "USt-IdNr. des Rechnungsempfängers", maxLength: 25 },
      { key: "recipientStreet", name: "Straße und Hausnummer Rechnungsempfänger", caption: "Straße und Hausnummer", placeholder: "Straße und Hausnummer Rechnungsempfänger" },
      { key: "recipientPostalCode", name: "Postleitzahl Rechnungsempfänger", caption: "Postleitzahl", placeholder: "Postleitzahl Rechnungsempfänger" },
      { key: "recipientCity", name: "Ort Rechnungsempfänger", caption: "Ort", placeholder: "Ort Rechnungsempfänger" },
      { key: "recipientCountryCode", name: "ISO-Ländercode Rechnungsempfänger", caption: "ISO-Ländercode", maxLength: 2, placeholder: "Ländercode, z. B. DE" },
      { key: "recipientElectronicAddress", name: "Elektronische Adresse Rechnungsempfänger", caption: "Elektronische Adresse", placeholder: "z. B. Leitweg-ID oder E-Mail" },
      { key: "recipientElectronicAddressScheme", name: "Scheme elektronische Adresse Rechnungsempfänger", caption: "Scheme", placeholder: "Scheme-ID, z. B. 0204" },
      { key: "buyerReference", name: "Käuferreferenz oder Leitweg-ID", placeholder: "Käuferreferenz oder Leitweg-ID" },
    ],
  },
  {
    key: "invoice", name: "Rechnungsdaten", title: "Rechnungsdaten",
    fields: [
      { key: "invoiceNumber", name: "Rechnungsnummer", placeholder: "Rechnungsnummer" },
      { key: "issueDate", name: "Ausstellungsdatum", type: "date" },
      { key: "serviceDate", name: "Leistungsdatum", type: "date" },
      { key: "dueDate", name: "Fälligkeitsdatum", type: "date" },
      { key: "paymentTermsDays", name: "Zahlungsziel in Tagen", inputMode: "numeric", placeholder: "Zahlungsziel in Tagen" },
      { key: "discountPercent", name: "Rabatt oder Skonto in Prozent", inputMode: "decimal", placeholder: "Rabatt oder Skonto in Prozent" },
      { key: "discountDays", name: "Skontofrist in Tagen", inputMode: "numeric", placeholder: "Skontofrist in Tagen" },
    ],
  },
  {
    key: "service", name: "Leistung und Steuern", title: "Leistung und Steuern",
    fields: [
      { key: "serviceDescription", name: "Leistungsbeschreibung", caption: "Beschreibung", placeholder: "Leistungsbeschreibung", multiline: true, wide: true },
      { key: "taxRate", name: "Steuersatz", inputMode: "decimal", placeholder: "Steuersatz" },
      { key: "reductionNote", name: "Minderung oder Skonto", placeholder: "Minderung oder Skonto, falls relevant" },
      { key: "taxExemptionNote", name: "Steuerbefreiungshinweis", caption: "Steuerbefreiung", placeholder: "Steuerbefreiungshinweis, falls relevant" },
      { key: "reverseChargeNote", name: "Reverse-Charge-Hinweis", placeholder: "Reverse-Charge-Hinweis, falls relevant", wide: true },
    ],
  },
];

export default function InvoiceRequiredEditFields({
  values,
  error,
  errorId,
  onChange,
}: Props) {
  const id = useId();
  const hintId = id + "-hint";
  const resolvedErrorId = errorId || id + "-error";
  const reverseCharge = values.reverseCharge13b === "yes";
  return (
    <fieldset
      className="grid min-w-0 gap-5 rounded-md border bg-muted/40 p-3 lg:col-span-full"
      aria-label="Rechnungspflichtangaben"
      aria-describedby={[hintId, error && resolvedErrorId].filter(Boolean).join(" ")}
    >
      <legend className="px-1 text-sm font-semibold">Rechnungsangaben</legend>
      <p id={hintId} className="text-xs text-muted-foreground">
        Diese Angaben werden für Export und Druckansicht gespeichert. Hinweise
        zur rechtlichen Freigabe stehen in den Einstellungen.
      </p>
      {fieldGroups.map(group => (
        <fieldset key={group.key} aria-label={group.name} className="min-w-0 border-0 p-0">
          <legend className="mb-3 text-sm font-semibold">{group.title}</legend>
          <div data-invoice-field-grid className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] items-end gap-3">
            {group.fields.map(field => {
              const displayedValue = reverseCharge && field.key === "taxRate" ? "0"
                : reverseCharge && field.key === "reverseChargeNote" ? reverseChargeNotice
                : values[field.key] ?? "";
              const props = {
                "aria-label": field.name,
                value: displayedValue,
                readOnly: reverseCharge && (field.key === "taxRate" || field.key === "reverseChargeNote"),
                placeholder: field.placeholder,
                onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(field.key, event.target.value),
              };
              // Implicit labels deliberately leave control IDs/names unchanged:
              // generated IDs must not become new stable autosave identities.
              return (
                <label key={field.key} className={"min-w-0 space-y-2" + (field.wide ? " col-span-full" : "")}>
                  <span className="block text-sm font-medium [overflow-wrap:anywhere]">{field.caption || field.name}</span>
                  {field.multiline
                    ? <Textarea {...props} rows={3} />
                    : <Input {...props} type={field.type} maxLength={field.maxLength} inputMode={field.inputMode} />}
                </label>
              );
            })}
            {group.key === "service" && <div className="col-span-full space-y-2 rounded-md border bg-background px-3 py-2">
              <label className="flex min-h-10 items-start gap-2 py-2 text-sm">
                <input type="checkbox" className="mt-1 size-4 !min-h-0 !min-w-0 shrink-0 accent-primary" checked={reverseCharge}
                  aria-label="§ 13b geprüft und anwenden"
                  onChange={event => onChange("reverseCharge13b", event.target.checked ? "yes" : "")} />
                <span>§ 13b geprüft und anwenden</span>
              </label>
              {reverseCharge && <label className="block space-y-2 text-sm">
                <span className="font-medium">Nachweis zu § 13b</span>
                <Textarea value={values.reverseChargeEvidence ?? ""} maxLength={500} rows={2}
                  placeholder="Bezeichnung oder Ablageort des Nachweises" onChange={event => onChange("reverseChargeEvidence", event.target.value)} />
              </label>}
            </div>}
          </div>
        </fieldset>
      ))}
      {error ? (
        <p id={resolvedErrorId} className="text-sm text-destructive" role="alert">{error}</p>
      ) : null}
    </fieldset>
  );
}
