import type { DocumentPaper } from '@/domain/documentTemplates';

export default function PdfLetterheadToggle({ paper, onChange, disabled = false, label = 'Mit Briefpapier' }: {
  paper?: DocumentPaper;
  onChange: (paper: DocumentPaper) => void;
  disabled?: boolean;
  label?: string;
}) {
  return <div className="min-w-0 space-y-1 text-sm">
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="checkbox" aria-label={label} className="h-4 w-4 shrink-0 accent-primary" checked={paper !== 'letterhead'} disabled={disabled} onChange={event => { if (!disabled) onChange(event.target.checked ? 'digital' : 'letterhead'); }} />
      <span>Mit Briefpapier</span>
    </label>
    <p className="text-xs text-muted-foreground">{paper !== 'letterhead' ? 'Logo und Firmenfuß werden im PDF mitgedruckt.' : 'Ohne Briefpapier: PDF ohne Logo und Firmenfuß, z. B. zum Druck auf vorgedrucktes Papier.'}</p>
  </div>;
}
