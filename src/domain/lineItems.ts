import type { CommercialLineItem, WorkspaceItem } from "@/domain/workspace";

export type ParsedLineItems = {
  items: CommercialLineItem[];
  errors: string[];
};

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function parseDecimal(value: string) {
  const normalized = value.trim().replace(/\./g, "").replace(",", ".");
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatGermanDecimal(value: number) {
  return new Intl.NumberFormat("de-DE", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatGermanMoney(value: number) {
  return new Intl.NumberFormat("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

const euroAmountFormatter = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Display only: never round or replace the stored/calculated amount. */
export function formatEuroAmount(value?: number | null): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return euroAmountFormatter.format(value);
}

export function normalizeCommercialLineItems(value: unknown): CommercialLineItem[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((item, index) => {
    if (!item || typeof item !== "object") return [];
    const source = item as Partial<CommercialLineItem>;
    const description =
      typeof source.description === "string" ? source.description.trim() : "";
    const quantity = typeof source.quantity === "number" ? source.quantity : NaN;
    const unitPrice = typeof source.unitPrice === "number" ? source.unitPrice : NaN;
    if (!description || !Number.isFinite(quantity) || !Number.isFinite(unitPrice)) {
      return [];
    }

    return [
      {
        id:
          typeof source.id === "string" && source.id.trim()
            ? source.id.trim()
            : `POS-${String(index + 1).padStart(3, "0")}`,
        description,
        quantity: roundMoney(Math.max(0, quantity)),
        unitPrice: roundMoney(Math.max(0, unitPrice)),
        unit:
          typeof source.unit === "string" && source.unit.trim()
            ? source.unit.trim().slice(0, 20)
            : undefined,
      },
    ];
  });
}

export function getCommercialLineItems(item: WorkspaceItem) {
  return normalizeCommercialLineItems(item.lineItems);
}

export function getCommercialLineItemsNetAmount(item: WorkspaceItem) {
  const lineItems = getCommercialLineItems(item);
  if (!lineItems.length) {
    return typeof item.amount === "number" && Number.isFinite(item.amount)
      ? item.amount
      : null;
  }

  return roundMoney(
    lineItems.reduce((sum, lineItem) => {
      return sum + lineItem.quantity * lineItem.unitPrice;
    }, 0),
  );
}

export function serializeCommercialLineItems(items: CommercialLineItem[]) {
  return normalizeCommercialLineItems(items)
    .map((item) =>
      [item.description, item.quantity, item.unitPrice, item.unit ?? ""].join("; "),
    )
    .join("\n");
}

export function parseCommercialLineItemsText(value: string): ParsedLineItems {
  const errors: string[] = [];
  const items = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line, index) => {
      const [descriptionRaw, quantityRaw = "1", unitPriceRaw = "0", unitRaw = ""] =
        line.split(";").map((part) => part.trim());
      const description = descriptionRaw.trim();
      const quantity = parseDecimal(quantityRaw);
      const unitPrice = parseDecimal(unitPriceRaw);

      if (!description || quantity === null || unitPrice === null) {
        errors.push(
          `Position ${index + 1}: Bitte als "Beschreibung; Menge; Einzelpreis" erfassen.`,
        );
        return [];
      }
      if (quantity <= 0 || unitPrice < 0) {
        errors.push(
          `Position ${index + 1}: Menge muss groesser 0 sein, Einzelpreis darf nicht negativ sein.`,
        );
        return [];
      }

      return [
        {
          id: `POS-${String(index + 1).padStart(3, "0")}`,
          description,
          quantity: roundMoney(quantity),
          unitPrice: roundMoney(unitPrice),
          unit: unitRaw || undefined,
        },
      ];
    });

  return { items, errors };
}

export function formatCommercialLineItem(item: CommercialLineItem) {
  const unit = item.unit ? ` ${item.unit}` : "";
  return `${item.description} - ${formatGermanDecimal(item.quantity)}${unit} x ${formatGermanMoney(item.unitPrice)} EUR`;
}
