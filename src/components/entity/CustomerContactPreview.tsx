import type { WorkspaceItem } from "@/domain/workspace";

type Props = {
  customer: WorkspaceItem;
};

export default function CustomerContactPreview({ customer }: Props) {
  return (
    <div className="mt-2 rounded-md border bg-muted/40 p-2 text-xs text-muted-foreground">
      {customer.customerEmail ? (
        <div className="mb-1">E-Mail: {customer.customerEmail}</div>
      ) : null}
      {customer.customerPhone ? (
        <div className="mb-1">Telefon: {customer.customerPhone}</div>
      ) : null}
      {customer.customerAddress ? (
        <div className="whitespace-pre-line">
          Anschrift: {customer.customerAddress}
        </div>
      ) : (
        <div>Anschrift noch nicht hinterlegt.</div>
      )}
    </div>
  );
}
