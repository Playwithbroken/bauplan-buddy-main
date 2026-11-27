import { useCallback, useEffect, useRef, useState } from 'react';
import { sha256 as sha256Bytes } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { Download, Eye, FileText, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { DocumentPdfPreview } from '@/components/documents/DocumentPdfPreview';

export interface OriginalDocumentPreviewProps {
  open: boolean;
  title: string;
  description?: string;
  fileName: string;
  mimeType?: string | null;
  sha256?: string | null;
  expectedByteSize?: number;
  renderPdfInApp?: boolean;
  returnLabel?: string;
  loadBlob: () => Promise<Blob>;
  onClose: () => void;
}

function inferMimeType(fileName: string, explicitMime?: string | null, blobType?: string): string {
  if (explicitMime && explicitMime !== 'application/octet-stream') return explicitMime;
  if (blobType && blobType !== 'application/octet-stream') return blobType;
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.xml')) return 'application/xml';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.tif') || lower.endsWith('.tiff')) return 'image/tiff';
  return explicitMime || blobType || 'application/octet-stream';
}

export function OriginalDocumentPreviewDialog({
  open,
  title,
  description = 'Originalgetreue Vorschau und direkter Download des gespeicherten Belegs.',
  fileName,
  mimeType,
  sha256,
  expectedByteSize,
  renderPdfInApp = false,
  returnLabel = 'Schließen',
  loadBlob,
  onClose,
}: OriginalDocumentPreviewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [resolvedMime, setResolvedMime] = useState<string>('application/pdf');
  const [blobSize, setBlobSize] = useState<number>(0);
  const [reloadTick, setReloadTick] = useState(0);
  const currentBlobRef = useRef<Blob | null>(null);
  const loadPdfSource = useCallback(async () => {
    if (!currentBlobRef.current) throw new Error('original_pdf_missing');
    return currentBlobRef.current;
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);
    setError('');
    setObjectUrl(null);
    setTextContent(null);
    currentBlobRef.current = null;

    void loadBlob()
      .then(async (rawBlob) => {
        if (!active) return;
        if (expectedByteSize !== undefined && (rawBlob.size !== expectedByteSize ||
          bytesToHex(sha256Bytes(new Uint8Array(await rawBlob.arrayBuffer()))) !== sha256)) {
          if (active) setError('Die geladene Datei stimmt nicht mit dem gespeicherten Original überein.');
          return;
        }
        if (!active) return;
        const mime = inferMimeType(fileName, mimeType, rawBlob.type);
        const typedBlob = rawBlob.type === mime ? rawBlob : new Blob([rawBlob], { type: mime });
        currentBlobRef.current = typedBlob;
        setResolvedMime(mime);
        setBlobSize(typedBlob.size);

        if (mime.includes('xml') || mime.startsWith('text/')) {
          const text = await typedBlob.text();
          if (!active) return;
          setTextContent(text);
        }

        if (mime === 'application/pdf' && renderPdfInApp) return;
        createdUrl = URL.createObjectURL(typedBlob);
        if (!active) {
          URL.revokeObjectURL(createdUrl);
          return;
        }
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) {
          setError('Die Originaldatei konnte nicht geladen werden. Bitte Verbindung und Berechtigung prüfen.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [open, fileName, mimeType, reloadTick, renderPdfInApp, expectedByteSize, sha256]);

  const handleSave = () => {
    const blob = currentBlobRef.current;
    if (!blob) return;
    const downloadUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = downloadUrl;
    anchor.download = Array.from(fileName || 'original-beleg', (ch) =>
      ch.charCodeAt(0) < 32 || ch === '/' || ch === '\\' ? '_' : ch,
    ).join('');
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  };

  return (
    <DocumentDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title={title}
      description={description}
      cancelLabel={returnLabel}
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => setReloadTick((v) => v + 1)}
          >
            <RefreshCw className={loading ? 'mr-1.5 h-4 w-4 animate-spin' : 'mr-1.5 h-4 w-4'} />
            Neu laden
          </Button>
          <Button
            type="button"
            disabled={loading || !currentBlobRef.current}
            onClick={handleSave}
          >
            <Download className="mr-1.5 h-4 w-4" />
            Originaldatei abspeichern
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-3 text-xs">
          <div className="min-w-0 space-y-0.5">
            <p className="font-medium text-foreground break-all">
              <FileText className="mr-1.5 inline h-4 w-4 text-primary" />
              {fileName}
            </p>
            <p className="text-muted-foreground">
              Typ: {resolvedMime}
              {blobSize > 0 ? ` · Größe: ${(blobSize / 1024).toFixed(1)} KB` : ''}
              {sha256 ? ` · SHA-256: ${sha256.slice(0, 16)}…` : ''}
            </p>
          </div>
          {currentBlobRef.current && !renderPdfInApp ? (
            <Button type="button" size="sm" variant="secondary" onClick={handleSave}>
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Als Datei speichern
            </Button>
          ) : null}
        </div>

        {loading ? (
          <div role="status" className="flex h-64 items-center justify-center rounded-lg border bg-muted/10 p-6 text-muted-foreground">
            <RefreshCw className="mr-2 h-5 w-5 animate-spin" />
            Originalbeleg wird für die Vorschau geladen…
          </div>
        ) : error ? (
          <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive">
            {error}
          </div>
        ) : resolvedMime === 'application/pdf' && renderPdfInApp ? (
          <DocumentPdfPreview loadSource={loadPdfSource} />
        ) : resolvedMime === 'application/pdf' && objectUrl ? (
          <div className="space-y-2">
            <iframe
              title={`Originalvorschau ${fileName}`}
              src={objectUrl}
              className="h-[68vh] w-full rounded-lg border bg-white"
            />
          </div>
        ) : resolvedMime.startsWith('image/') && (!renderPdfInApp || resolvedMime !== 'image/tiff') && objectUrl ? (
          <div className="flex max-h-[68vh] items-center justify-center overflow-auto rounded-lg border bg-muted/10 p-3">
            <img
              src={objectUrl}
              alt={`Originalbeleg ${fileName}`}
              className="max-h-[64vh] max-w-full rounded object-contain"
            />
          </div>
        ) : textContent !== null ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Strukturierter Originalinhalt ({resolvedMime}) – über „Originaldatei abspeichern“ im Originalformat speicherbar:
            </p>
            <pre className="max-h-[62vh] overflow-auto rounded-lg border bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {textContent}
            </pre>
          </div>
        ) : (
          <div className="rounded-lg border p-6 text-center text-muted-foreground">
            <Eye className="mx-auto mb-2 h-6 w-6 opacity-60" />
            <p>Für diesen Dateityp ({resolvedMime}) ist keine direkte Browser-Einbettung verfügbar.</p>
            <p className="mt-1 text-xs">Nutzen Sie „Originaldatei abspeichern“, um die Datei lokal zu öffnen.</p>
          </div>
        )}
      </div>
    </DocumentDialog>
  );
}
export default OriginalDocumentPreviewDialog;
