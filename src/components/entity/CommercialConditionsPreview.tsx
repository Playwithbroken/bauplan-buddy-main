import CommercialLineItemsPreview from "@/components/entity/CommercialLineItemsPreview";
import {
  getInvoiceAmounts,
  getInvoiceDiscountDays,
  getInvoiceDiscountPercent,
  getInvoicePaymentTermsDays,
} from "@/domain/invoiceConditions";
import {
  getQuoteAmounts,
  getQuotePaymentTermsDays,
} from "@/domain/quoteConditions";
import type { WorkspaceItem } from "@/domain/workspace";
import type { EInvoiceReadinessResult } from "@/domain/eInvoiceReadiness";

type AmountFormatter = (value?: number) => string | null;

type QuoteProps = {
  item: WorkspaceItem;
  conditionWarnings: string[];
  formatAmount: AmountFormatter;
};

export function QuoteConditionsPreview({
  item,
  conditionWarnings,
  formatAmount,
}: QuoteProps) {
  const amounts = getQuoteAmounts(item);
  const paymentTermsDays = getQuotePaymentTermsDays(item);

  return (
    <div className="mt-2 rounded-md border bg-muted/40 p-2 text-xs text-muted-foreground">
      <CommercialLineItemsPreview item={item} />
      {conditionWarnings.length > 0 ? (
        <div className="mb-1 font-medium text-amber-700">
          Konditionen prüfen: {conditionWarnings.join(", ")}.
        </div>
      ) : null}
      {item.quoteValidUntil ? (
        <div className="mb-1">
          Angebot gültig bis {item.quoteValidUntil}.
        </div>
      ) : null}
      {paymentTermsDays !== null ? (
        <div className="mb-1">
          Zahlungsziel nach Rechnung: {paymentTermsDays} Tage.
        </div>
      ) : null}
      {amounts.discountPercent > 0 ? (
        <div className="mb-1">
          Angebotsrabatt: {amounts.discountPercent} %.
        </div>
      ) : null}
      {amounts.discountAmount && amounts.amountAfterDiscount ? (
        <div className="mb-1">
          Rabattbetrag: {formatAmount(amounts.discountAmount)}, Angebot nach
          Rabatt: {formatAmount(amounts.amountAfterDiscount)}.
        </div>
      ) : null}
    </div>
  );
}

type RequiredFieldStatus = {
  complete: boolean;
  missing: string[];
};

type InvoiceProps = {
  item: WorkspaceItem;
  finalized: boolean;
  correction: boolean;
  conditionWarnings: string[];
  requiredFieldStatus: RequiredFieldStatus;
  eInvoiceReadiness: EInvoiceReadinessResult;
  discountDueDate?: string;
  overdue: boolean;
  formatAmount: AmountFormatter;
};

export function InvoiceConditionsPreview({
  item,
  finalized,
  correction,
  conditionWarnings,
  requiredFieldStatus,
  eInvoiceReadiness,
  discountDueDate,
  overdue,
  formatAmount,
}: InvoiceProps) {
  const amounts = getInvoiceAmounts(item);
  const paymentTermsDays = getInvoicePaymentTermsDays(item);
  const discountPercent = getInvoiceDiscountPercent(item);
  const discountDays = getInvoiceDiscountDays(item);

  return (
    <div className="mt-2 rounded-md border bg-muted/40 p-2 text-xs text-muted-foreground">
      <CommercialLineItemsPreview item={item} />
      {finalized ? (
        <div className="mb-1 font-medium text-slate-700">
          Finalisierte Rechnung: Bearbeiten und Löschen gesperrt.
        </div>
      ) : null}
      {correction ? (
        <div className="mb-1 font-medium text-slate-700">
          Gutschrift zu Rechnung {item.correctionOfInvoiceId}.
        </div>
      ) : null}
      {item.quoteId ? (
        <div className="mb-1 font-medium text-slate-700">
          Erstellt aus Angebot {item.quoteId}.
        </div>
      ) : null}
      {item.paidAt ? (
        <div className="mb-1 font-medium text-emerald-700">
          Zahlung bestätigt:{" "}
          {item.paymentSource === "bank_match" ? "Bankzuordnung" : "Manuell"}.
        </div>
      ) : null}
      {!item.paidAt && item.paymentReversedAt ? (
        <div className="mb-1 font-medium text-amber-700">
          Zahlungsbestätigung storniert.
        </div>
      ) : null}
      {item.dueDate ? (
        <div
          className={`mb-1 font-medium ${
            overdue ? "text-destructive" : "text-slate-700"
          }`}
        >
          {overdue
            ? `Überfällig seit ${item.dueDate}.`
            : `Fällig am ${item.dueDate}.`}
        </div>
      ) : null}
      {conditionWarnings.length > 0 ? (
        <div className="mb-1 font-medium text-amber-700">
          Rechnungswerte prüfen: {conditionWarnings.join(", ")}.
        </div>
      ) : null}
      {paymentTermsDays !== null ? (
        <div className="mb-1">Zahlungsziel: {paymentTermsDays} Tage.</div>
      ) : null}
      {discountPercent > 0 ? (
        <div className="mb-1">
          Rabatt/Skonto: {discountPercent} %
          {discountDays ? ` innerhalb ${discountDays} Tagen` : ""}
          {discountDueDate ? ` bis ${discountDueDate}` : ""}.
        </div>
      ) : null}
      {amounts.discountAmount && amounts.payableWithDiscount ? (
        <div className="mb-1">
          Skontobetrag: {formatAmount(amounts.discountAmount)}, Zahlbetrag bei
          Skonto: {formatAmount(amounts.payableWithDiscount)}.
        </div>
      ) : null}
      {item.reminderLevel ? (
        <div className="mb-1 font-medium text-amber-700">
          Mahnstufe {item.reminderLevel}
          {item.reminderDate ? ` seit ${item.reminderDate}` : ""}.
        </div>
      ) : null}
      {requiredFieldStatus.complete ? (
        <span className="font-medium text-emerald-700">
          Pflichtangaben vollständig erfasst
        </span>
      ) : (
        <>
          <span className="font-medium text-amber-700">
            Pflichtangaben unvollständig:
          </span>{" "}
          {requiredFieldStatus.missing.join(", ")}
        </>
      )}
      {eInvoiceReadiness.ready ? (
        <div className="mt-1 font-medium text-emerald-700">
          E-Rechnung erfolgreich geprüft. XML und Prüfbericht sind hinterlegt.
        </div>
      ) : (
        <div className="mt-1 font-medium text-amber-700">
          E-Rechnung noch nicht bereit: {eInvoiceReadiness.invoiceIssueCount}{" "}
          Datenpunkte und {eInvoiceReadiness.implementationIssueCount}{" "}
          technische Voraussetzungen offen.
        </div>
      )}
    </div>
  );
}
