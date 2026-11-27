import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Props = {
  itemTitle: string;
  title: string;
  subtitle: string;
  amount: string;
  amountError: string;
  amountErrorId?: string;
  lineItemsText: string;
  canEditAmount: boolean;
  canEditLineItems: boolean;
  onTitleChange: (value: string) => void;
  onSubtitleChange: (value: string) => void;
  onAmountChange: (value: string) => void;
  onLineItemsChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
};

export default function EntityBasicEditFields({
  itemTitle,
  title,
  subtitle,
  amount,
  amountError,
  amountErrorId,
  lineItemsText,
  canEditAmount,
  canEditLineItems,
  onTitleChange,
  onSubtitleChange,
  onAmountChange,
  onLineItemsChange,
  onSave,
  onCancel,
}: Props) {
  const instanceId = useId();
  const positionHintId = `${instanceId}-position-hint`;
  const errorId = amountErrorId || `${instanceId}-amount-error`;
  const handleFieldKeyDown = (key: string) => {
    if (key === "Enter") onSave();
    if (key === "Escape") onCancel();
  };

  return (
    <fieldset className="grid min-w-0 gap-4 lg:col-span-full">
      <legend className="mb-3 text-sm font-semibold">Eintrag bearbeiten</legend>
      <div
        data-basic-field-grid
        className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] items-start gap-3"
      >
        <label className="grid min-w-0 gap-2 text-sm">
          <span className="font-medium">Titel</span>
          <Input
            aria-label={`Titel für ${itemTitle} bearbeiten`}
            value={title}
            onChange={(event) => onTitleChange(event.target.value)}
            onKeyDown={(event) => handleFieldKeyDown(event.key)}
          />
        </label>
        <label className="grid min-w-0 gap-2 text-sm">
          <span className="font-medium">Beschreibung</span>
          <Input
            aria-label={`Beschreibung für ${itemTitle} bearbeiten`}
            value={subtitle}
            onChange={(event) => onSubtitleChange(event.target.value)}
            onKeyDown={(event) => handleFieldKeyDown(event.key)}
          />
        </label>
        {canEditAmount ? (
          <label className="grid min-w-0 gap-2 text-sm">
            <span className="font-medium">Betrag</span>
            <Input
              aria-label={`Betrag für ${itemTitle} bearbeiten`}
              inputMode="decimal"
              value={amount}
              placeholder="Betrag"
              aria-invalid={amountError ? "true" : undefined}
              aria-describedby={amountError ? errorId : undefined}
              onChange={(event) => onAmountChange(event.target.value)}
              onKeyDown={(event) => handleFieldKeyDown(event.key)}
            />
          </label>
        ) : null}
      </div>
      {amountError ? (
        <p
          id={errorId}
          className="break-words text-sm text-red-700 dark:text-red-300"
          role="alert"
        >
          {amountError}
        </p>
      ) : null}
      {canEditLineItems ? (
        <div className="grid min-w-0 gap-2 rounded-md border bg-muted/40 p-3">
          <label className="grid min-w-0 gap-2 text-sm">
            <span className="font-medium">Positionen</span>
            <Textarea
              aria-label={`Positionen für ${itemTitle} bearbeiten`}
              aria-describedby={positionHintId}
              value={lineItemsText}
              placeholder={
                "Montagearbeiten; 2; 1250,00; Std\nMaterial; 1; 300,00; Pauschal"
              }
              rows={4}
              onChange={(event) => onLineItemsChange(event.target.value)}
            />
          </label>
          <p id={positionHintId} className="text-sm text-muted-foreground">
            Pro Zeile: Beschreibung; Menge; Einzelpreis; Einheit. Der
            Nettobetrag wird daraus berechnet.
          </p>
        </div>
      ) : null}
      <div
        role="group"
        aria-label="Bearbeitung abschließen"
        className="flex min-w-0 flex-wrap gap-2 border-t pt-3"
      >
        <Button
          size="sm"
          className="h-auto min-h-11 whitespace-normal break-words text-sm"
          onClick={onSave}
        >
          Speichern
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-auto min-h-11 whitespace-normal break-words text-sm"
          onClick={onCancel}
        >
          Abbrechen
        </Button>
      </div>
    </fieldset>
  );
}
