import {
  formatCommercialLineItem,
  getCommercialLineItems,
} from "@/domain/lineItems";
import type { WorkspaceItem } from "@/domain/workspace";

type Props = {
  item: WorkspaceItem;
  maxItems?: number;
};

export default function CommercialLineItemsPreview({
  item,
  maxItems = 3,
}: Props) {
  const lineItems = getCommercialLineItems(item);
  if (!lineItems.length) return null;

  const visibleItems = lineItems.slice(0, maxItems);
  const remainingCount = lineItems.length - visibleItems.length;

  return (
    <div className="mb-2 space-y-1">
      <div className="font-medium text-slate-700">Positionen</div>
      {visibleItems.map((lineItem) => (
        <div key={lineItem.id}>{formatCommercialLineItem(lineItem)}</div>
      ))}
      {remainingCount > 0 ? (
        <div>
          + {remainingCount} weitere Position
          {remainingCount === 1 ? "" : "en"}
        </div>
      ) : null}
    </div>
  );
}
