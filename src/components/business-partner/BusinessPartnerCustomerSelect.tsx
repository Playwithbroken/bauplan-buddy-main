import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { procurementApi, type BusinessPartnerOption } from "@/services/api/procurement.api";

interface BusinessPartnerCustomerSelectProps {
  value?: string;
  disabled?: boolean;
  onChange: (partner: BusinessPartnerOption) => void;
}

export function BusinessPartnerCustomerSelect({ value, disabled = false, onChange }: BusinessPartnerCustomerSelectProps) {
  const [partners, setPartners] = useState<BusinessPartnerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      setPartners(await procurementApi.getBusinessPartnerOptions("CUSTOMER"));
    } catch {
      setPartners([]);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (loading) {
    return <div className="flex h-10 items-center gap-2 rounded-md border px-3 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Kunden werden geladen…</div>;
  }
  if (error) {
    return <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/40 px-3 py-2 text-sm text-destructive"><span className="flex items-center gap-2"><AlertCircle className="h-4 w-4" />Kunden nicht verfügbar</span><Button type="button" size="sm" variant="ghost" onClick={() => void load()}><RefreshCw className="mr-1 h-3.5 w-3.5" />Neu laden</Button></div>;
  }
  if (!partners.length) {
    return <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground">Noch kein aktiver Kunde vorhanden. Bitte zuerst in den Firmendaten anlegen und prüfen.</div>;
  }

  return (
    <Select value={value || undefined} disabled={disabled} onValueChange={(id) => {
      const partner = partners.find((entry) => entry.id === id);
      if (partner) onChange(partner);
    }}>
      <SelectTrigger aria-label="Kunde aus Firmendaten auswählen"><SelectValue placeholder="Aktiven Kunden auswählen…" /></SelectTrigger>
      <SelectContent>{partners.map((partner) => <SelectItem key={partner.id} value={partner.id}>{partner.number} · {partner.displayName || partner.legalName}</SelectItem>)}</SelectContent>
    </Select>
  );
}
