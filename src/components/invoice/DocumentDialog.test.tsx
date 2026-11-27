import type { ComponentProps } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DocumentDialog } from './DocumentDialog';
import { DialogManagerProvider, useDialogManager } from '@/contexts/DialogManagerContext';

const Probe = () => { const { activeDialogId } = useDialogManager(); return <output data-testid="active">{activeDialogId || 'none'}</output>; };
const Surface = ({ open, busy = false, onChange = jest.fn() }: { open: boolean; busy?: boolean; onChange?: (open: boolean) => void }) => <DialogManagerProvider><Probe />
  <DocumentDialog open={open} busy={busy} onOpenChange={onChange} title="Arbeitszettel erfassen" description="Leistungen ohne Preise." footer={<button disabled={busy}>Speichern</button>}><label>Arbeit<input /></label></DocumentDialog>
  <DocumentDialog open={false} onOpenChange={jest.fn()} title="Geschlossene Rechnung" description="Nicht aktiv." footer={null}>Nicht sichtbar</DocumentDialog>
</DialogManagerProvider>;

it('measures its initial content after the portal mounts, without requiring a field change', async () => {
  const height = jest.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(400);
  try {
    render(<Surface open />);
    const dialog = await screen.findByRole('dialog', { name: 'Arbeitszettel erfassen' });
    await waitFor(() => expect(dialog).toHaveStyle({ height: '432px' }));
  } finally { height.mockRestore(); }
});

it('registers only mounted open dialogs and uses an opaque readable surface', async () => {
  const view = render(<Surface open={false} />);
  expect(screen.getByTestId('active')).toHaveTextContent('none');
  view.rerender(<Surface open />);
  const dialog = screen.getByRole('dialog', { name: 'Arbeitszettel erfassen' });
  await waitFor(() => expect(screen.getByTestId('active')).not.toHaveTextContent('none'));
  expect(dialog).toHaveClass('bg-card', 'text-card-foreground');
  expect(dialog.className).not.toMatch(/opacity-90|bg-card\/95|backdrop-blur/);
  expect(dialog).toHaveClass('flex', 'overflow-hidden');
  expect(screen.getByLabelText('Arbeit')).toBeInTheDocument();
  view.rerender(<Surface open={false} />);
  await waitFor(() => expect(screen.getByTestId('active')).toHaveTextContent('none'));
});

it('allows explicit cancel/close and Escape without saving', () => {
  const onChange = jest.fn();
  render(<Surface open onChange={onChange} />);
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Dialog schließen' }));
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' });
  expect(onChange.mock.calls).toEqual([[false], [false], [false]]);
});

it('keeps a pending save open and disables all close buttons', () => {
  const onChange = jest.fn();
  render(<Surface open busy onChange={onChange} />);
  expect(screen.getByRole('button', { name: 'Abbrechen' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Dialog schließen' })).toBeDisabled();
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' });
  expect(onChange).not.toHaveBeenCalled();
});

describe('compact document headers', () => {
  const instructions = 'Original und tatsächlichen Warenempfang vergleichen. Nur eine ausdrückliche Bestätigung darf einen Wareneingang buchen.';
  const compact = (props: Partial<ComponentProps<typeof DocumentDialog>> = {}) => <DialogManagerProvider><DocumentDialog open onOpenChange={jest.fn()} title="Lieferschein prüfen" description={instructions} summary="Warenempfang prüfen." footer={null} {...props}><label>Prüfnotiz<input /></label></DocumentDialog></DialogManagerProvider>;

  it('keeps the complete accessible instructions once in the scrollable body, not in the fixed header', () => {
    render(compact()); const dialog = screen.getByRole('dialog'), body = dialog.querySelector('[data-dialog-body]')!, note = screen.getByText(instructions);
    expect(body).toContainElement(note); expect(note).toHaveAttribute('data-document-instructions');
    expect(body).not.toContainElement(screen.getByText('Warenempfang prüfen.'));
    expect(dialog).toHaveAccessibleDescription(instructions); expect(screen.getAllByText(instructions)).toHaveLength(1);
    expect(document.getElementById(dialog.getAttribute('aria-describedby')!)).toBe(note);
    expect(note.className).not.toMatch(/truncate|line-clamp|sr-only|hidden/);
  });

  it.each([undefined, '', '  '])('keeps the existing header description when no meaningful summary is supplied: %s', summary => {
    render(compact({ summary })); const dialog = screen.getByRole('dialog'), note = screen.getByText(instructions);
    expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(note); expect(dialog).toHaveAccessibleDescription(instructions);
    expect(dialog.querySelector('[data-document-instructions]')).toBeNull(); expect(screen.getAllByText(instructions)).toHaveLength(1);
  });

  it('changes the summary and instructions without remounting fields or losing close protection', () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), close = jest.fn();
    try {
      const rendered = render(compact({ dirty: true, onOpenChange: close })); const input = screen.getByLabelText('Prüfnotiz'); fireEvent.change(input, { target: { value: 'Original geprüft' } });
      rendered.rerender(compact({ dirty: true, summary: 'Bestand prüfen.', description: 'Aktuellen Bestand mit dem Original vergleichen.', onOpenChange: close }));
      expect(screen.getByLabelText('Prüfnotiz')).toBe(input); expect(input).toHaveValue('Original geprüft'); expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Aktuellen Bestand mit dem Original vergleichen.');
      fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' })); fireEvent.click(screen.getByRole('button', { name: 'Dialog schließen' })); fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
      expect(confirm).toHaveBeenCalledTimes(3); expect(close).not.toHaveBeenCalled(); expect(input).toHaveValue('Original geprüft');
    } finally { confirm.mockRestore(); }
  });

  it('keeps pending operations and all close paths locked with a compact header', () => {
    const close = jest.fn(); render(compact({ busy: true, onOpenChange: close }));
    expect(screen.getByRole('button', { name: 'Abbrechen' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Dialog schließen' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); expect(close).not.toHaveBeenCalled(); expect(screen.getByRole('dialog')).toHaveAccessibleDescription(instructions);
  });

  it('closes a clean compact document without inventing a discard warning', () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), close = jest.fn();
    try { render(compact({ dirty: false, onOpenChange: close })); fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' })); expect(close).toHaveBeenCalledWith(false); expect(confirm).not.toHaveBeenCalled(); }
    finally { confirm.mockRestore(); }
  });
});
