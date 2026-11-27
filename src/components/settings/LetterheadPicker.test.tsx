import { StrictMode, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import LetterheadPicker from './LetterheadPicker';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import { importLetterhead, loadHoefelmeyerLetterhead } from '@/domain/letterheadImport';

jest.mock('@/domain/letterheadImport', () => ({ importLetterhead: jest.fn(), loadHoefelmeyerLetterhead: jest.fn() }));
const paper = { name: 'Firma A', dataUrl: 'data:image/png;base64,AAAA', widthMm: 210, heightMm: 297 };
const choose = () => fireEvent.change(screen.getByLabelText('Eigenes Briefpapier laden'), { target: { files: [new File(['test'], 'firma.pdf', { type: 'application/pdf' })] } });
beforeEach(() => { jest.clearAllMocks(); jest.mocked(importLetterhead).mockResolvedValue(paper); });

it('does not automatically load the optional company preset', () => {
  render(<LetterheadPicker onChange={jest.fn()} />); expect(importLetterhead).not.toHaveBeenCalled(); expect(loadHoefelmeyerLetterhead).not.toHaveBeenCalled();
});

it('ignores a file that finishes after the company changes', async () => {
  let finish!: (value: typeof paper) => void; jest.mocked(importLetterhead).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const change = jest.fn();
  const view = render(<DialogAccountProvider organizationId="a" userId="user"><LetterheadPicker onChange={change} /></DialogAccountProvider>); choose();
  await act(async () => {});
  view.rerender(<DialogAccountProvider organizationId="b" userId="user"><LetterheadPicker onChange={change} /></DialogAccountProvider>);
  await act(async () => finish(paper)); expect(change).not.toHaveBeenCalled();
});

it('does not apply a pending file after the editor becomes disabled', async () => {
  let finish!: (value: typeof paper) => void; jest.mocked(importLetterhead).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const change = jest.fn();
  const view = render(<LetterheadPicker onChange={change} />); choose(); await act(async () => {});
  view.rerender(<LetterheadPicker disabled onChange={change} />); await act(async () => finish(paper)); expect(change).not.toHaveBeenCalled();
});

it('shows the chosen paper and removes it only on request', async () => {
  function Editor() { const [value, setValue] = useState<typeof paper>(); return <LetterheadPicker value={value} onChange={setValue} />; }
  render(<Editor />); choose(); expect(await screen.findByAltText('Vorschau des eingebetteten Briefpapiers')).toHaveAttribute('src', paper.dataUrl); fireEvent.click(screen.getByRole('button', { name: 'Briefpapier entfernen' })); expect(screen.queryByAltText('Vorschau des eingebetteten Briefpapiers')).not.toBeInTheDocument();
});

it('retains an existing paper and focuses a recoverable import error', async () => {
  jest.mocked(importLetterhead).mockRejectedValueOnce(new Error('Bitte eine unbeschädigte Datei wählen.')); const change = jest.fn(), busy = jest.fn(); render(<LetterheadPicker value={paper} onChange={change} onBusyChange={busy} />); choose();
  expect(await screen.findByRole('alert')).toHaveFocus(); expect(screen.getByAltText('Vorschau des eingebetteten Briefpapiers')).toHaveAttribute('src', paper.dataUrl); expect(change).not.toHaveBeenCalled(); expect(busy.mock.calls).toEqual([[true], [false]]);
  choose(); await act(async () => {}); expect(change).toHaveBeenCalledWith(paper); expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('invalidates a pending result even through A B A account changes', async () => {
  let finish!: (value: typeof paper) => void; jest.mocked(importLetterhead).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const change = jest.fn();
  const surface = (organizationId: string) => <DialogAccountProvider organizationId={organizationId} userId="user"><LetterheadPicker onChange={change} /></DialogAccountProvider>;
  const view = render(surface('a')); choose(); await act(async () => {}); view.rerender(surface('b')); view.rerender(surface('a')); await act(async () => finish(paper)); expect(change).not.toHaveBeenCalled();
});

it('does not copy an import into a different document or customer scope', async () => {
  let finish!: (value: typeof paper) => void; jest.mocked(importLetterhead).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const change = jest.fn();
  const view = render(<LetterheadPicker scopeKey="quote:customer-a" onChange={change} />); choose(); await act(async () => {}); view.rerender(<LetterheadPicker scopeKey="invoice:customer-b" onChange={change} />); await act(async () => finish(paper)); expect(change).not.toHaveBeenCalled();
});

it('does not apply an old user import inside the same company', async () => {
  let finish!: (value: typeof paper) => void; jest.mocked(importLetterhead).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const change = jest.fn();
  const surface = (userId: string) => <DialogAccountProvider organizationId="a" userId={userId}><LetterheadPicker onChange={change} /></DialogAccountProvider>;
  const view = render(surface('one')); choose(); await act(async () => {}); view.rerender(surface('two')); await act(async () => finish(paper)); expect(change).not.toHaveBeenCalled();
});

it('releases the parent busy state and ignores an import after unmount', async () => {
  let finish!: (value: typeof paper) => void; jest.mocked(importLetterhead).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const change = jest.fn(), busy = jest.fn();
  const view = render(<LetterheadPicker onChange={change} onBusyChange={busy} />); choose(); await act(async () => {}); view.unmount(); await act(async () => finish(paper)); expect(change).not.toHaveBeenCalled(); expect(busy.mock.calls).toEqual([[true], [false]]);
});

it('locks the local import controls and does not start duplicate reads', async () => {
  let finish!: (value: typeof paper) => void; jest.mocked(importLetterhead).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const change = jest.fn(); render(<LetterheadPicker value={paper} onChange={change} />);
  choose(); choose(); await act(async () => {}); expect(importLetterhead).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Eigenes Briefpapier laden')).toBeDisabled(); expect(screen.getByRole('button', { name: 'Briefpapier entfernen' })).toBeDisabled(); await act(async () => finish(paper)); expect(change).toHaveBeenCalledTimes(1);
});

it('uses the latest controlled editor callback within the same scope', async () => {
  let finish!: (value: typeof paper) => void; jest.mocked(importLetterhead).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const old = jest.fn(), latest = jest.fn(); const view = render(<LetterheadPicker onChange={old} />); choose(); await act(async () => {}); view.rerender(<LetterheadPicker onChange={latest} />); await act(async () => finish(paper)); expect(old).not.toHaveBeenCalled(); expect(latest).toHaveBeenCalledWith(paper);
});

it('loads the named existing preset only after explicit selection', async () => {
  jest.mocked(loadHoefelmeyerLetterhead).mockResolvedValue(paper); const change = jest.fn(); render(<LetterheadPicker onChange={change} />); fireEvent.click(screen.getByRole('button', { name: 'Briefpapier MB Höfelmeyer übernehmen' })); await act(async () => {}); expect(loadHoefelmeyerLetterhead).toHaveBeenCalledTimes(1); expect(change).toHaveBeenCalledWith(paper); expect(importLetterhead).not.toHaveBeenCalled();
});

it('remains usable after StrictMode cleanup and reattachment', async () => {
  const change = jest.fn(); render(<StrictMode><LetterheadPicker onChange={change} /></StrictMode>); choose(); await act(async () => {}); expect(change).toHaveBeenCalledWith(paper);
});
