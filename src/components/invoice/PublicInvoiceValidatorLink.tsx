import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function PublicInvoiceValidatorLink({ size }: { size?: 'sm' }) {
  return <Button asChild variant="outline" size={size}>
    <a href="https://erechnungsvalidator.service-bw.de/" target="_blank" rel="noopener noreferrer">
      <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
      Service-BW-Validator öffnen
    </a>
  </Button>;
}
