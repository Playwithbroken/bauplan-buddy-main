import { Input } from "@/components/ui/input";
import { useId } from "react";

export type CustomerEditField =
  | "customerEmail"
  | "customerPhone"
  | "customerStreet"
  | "customerPostalCode"
  | "customerCity"
  | "customerCountryCode";

type Props = {
  values: Record<CustomerEditField, string>;
  onChange: (field: CustomerEditField, value: string) => void;
};

type CustomerField = {
  key: CustomerEditField;
  name: string;
  caption: string;
  placeholder: string;
  inputMode?: "email" | "tel";
  maxLength?: number;
  wide?: boolean;
};

const fieldGroups: ReadonlyArray<{ name: string; fields: ReadonlyArray<CustomerField> }> = [
  {
    name: "Kontakt",
    fields: [
      { key: "customerEmail", name: "E-Mail für Kunde", caption: "E-Mail", placeholder: "E-Mail", inputMode: "email" },
      { key: "customerPhone", name: "Telefon für Kunde", caption: "Telefon", placeholder: "Telefon", inputMode: "tel" },
    ],
  },
  {
    name: "Anschrift",
    fields: [
      { key: "customerStreet", name: "Straße und Hausnummer für Kunde", caption: "Straße und Hausnummer", placeholder: "Straße und Hausnummer", wide: true },
      { key: "customerPostalCode", name: "Postleitzahl für Kunde", caption: "Postleitzahl", placeholder: "Postleitzahl" },
      { key: "customerCity", name: "Ort für Kunde", caption: "Ort", placeholder: "Ort" },
      { key: "customerCountryCode", name: "ISO-Ländercode für Kunde", caption: "ISO-Ländercode", placeholder: "Ländercode, z. B. DE", maxLength: 2 },
    ],
  },
];

export default function CustomerEditFields({ values, onChange }: Props) {
  const hintId = useId();
  return (
    <fieldset aria-label="Kundendaten" aria-describedby={hintId} className="grid min-w-0 gap-5 rounded-md border bg-muted/40 p-3 lg:col-span-full">
      <legend className="px-1 text-sm font-semibold">Kundendaten</legend>
      <p id={hintId} className="text-xs text-muted-foreground">
        Anschrift und Kontakt werden lokal gespeichert und für Angebote sowie
        Rechnungen wiederverwendet.
      </p>
      {fieldGroups.map(group => (
        <fieldset key={group.name} className="min-w-0 border-0 p-0">
          <legend className="mb-3 text-sm font-semibold">{group.name}</legend>
          <div data-customer-field-grid className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] items-end gap-3">
            {group.fields.map(field => (
              // Implicit labels preserve the existing empty control IDs/names,
              // so the presentation change cannot create new autosave identities.
              <label key={field.key} className={"min-w-0 space-y-2 text-sm" + (field.wide ? " col-span-full" : "")}>
                <span className="block font-medium [overflow-wrap:anywhere]">{field.caption}</span>
                <Input aria-label={field.name} value={values[field.key]} placeholder={field.placeholder} inputMode={field.inputMode} maxLength={field.maxLength} onChange={event => onChange(field.key, event.target.value)} />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </fieldset>
  );
}
