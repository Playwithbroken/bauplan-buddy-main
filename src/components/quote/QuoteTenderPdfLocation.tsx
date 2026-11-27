import { useCallback, useState } from 'react';
import { DocumentPdfPreview } from '@/components/documents/DocumentPdfPreview';
import { Button } from '@/components/ui/button';
import { quotesApi } from '@/services/api/quotes.api';
import { tenderPdfPageLabel, type QuoteTenderOriginal, type TenderPdfPages } from '../../../backend/common/src/quoteTenderOrigin';

type Props = { pages: TenderPdfPages } & ({ quoteId: string; original: QuoteTenderOriginal; file?: never } | { file: File; quoteId?: never; original?: never });

export function QuoteTenderPdfLocation({ pages, quoteId, original, file }: Props) {
  const [open, setOpen] = useState(false);
  const { id, fileName, byteSize, sha256 } = original ?? {};
  const loadSource = useCallback(async () => {
    if (file) return file;
    if (quoteId && id && fileName && byteSize && sha256) return quotesApi.downloadTenderOriginal(quoteId, { id, fileName, byteSize, sha256 });
    throw new Error('tender_pdf_unavailable');
  }, [file, quoteId, id, fileName, byteSize, sha256]);
  return <div className="min-w-0 space-y-2">
    <Button type="button" size="sm" variant="outline" className="h-auto min-h-9 whitespace-normal" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      {open ? 'PDF-Vorschau schließen' : `${tenderPdfPageLabel(pages)} ansehen`}
    </Button>
    {open && <DocumentPdfPreview key={`${quoteId ?? file?.name}:${id ?? file?.lastModified}:${pages.start}:${pages.end}`}
      loadSource={loadSource} firstPage={pages.start} lastRequiredPage={pages.end} />}
  </div>;
}
