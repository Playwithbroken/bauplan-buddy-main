import { useState } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import '@/services/accessibilityService';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from './dialog';
import { DialogFrame } from './dialog-frame';
import { useDialogSafety } from './dialog-safety';
import { DialogLayerContext, DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './dropdown-menu';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import tailwindConfig from '../../../tailwind.config';

const scope = (children: React.ReactNode, organizationId = 'company-a', userId = 'user-a') => <DialogAccountProvider organizationId={organizationId} userId={userId}><DialogManagerProvider>{children}</DialogManagerProvider></DialogAccountProvider>;
function Save() { const { markSaved } = useDialogSafety(); return <button onClick={markSaved}>Erfolgreich gespeichert</button>; }
function Form({ name = 'Bearbeiten', busy = false }: { name?: string; busy?: boolean }) {
  const [open, setOpen] = useState(true); const [text, setText] = useState(''); const [check, setCheck] = useState(false);
  return <><button onClick={() => setOpen(true)}>Öffnen {name}</button><Dialog open={open} onOpenChange={setOpen} busy={busy}>
    <DialogFrame title={name} description="Testfenster" autosaveKey={`test:${name}`} busy={busy}>
      <label>Text {name}<input name="title" value={text} onChange={event => setText(event.target.value)} /></label>
      <label>Haken {name}<input name="checked" type="checkbox" checked={check} onChange={event => setCheck(event.target.checked)} /></label>
      <output>{text}|{String(check)}</output><Save />
    </DialogFrame>
  </Dialog></>;
}
let confirm: jest.SpyInstance;
beforeEach(() => { window.sessionStorage.clear(); confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); });
afterEach(() => { confirm.mockRestore(); });
const flush = async () => { await act(async () => { await Promise.resolve(); }); };

it('keeps resized legacy-dialog dimensions for restoration while maximize and minimize take precedence', () => {
  render(scope(<Dialog open><DialogContent resizable><DialogTitle>Skalierbare Stammdaten</DialogTitle><DialogDescription>Fenstermodus prüfen</DialogDescription><input aria-label="Unveränderte Fenstereingabe" defaultValue="Entwurf behalten" /></DialogContent></Dialog>));
  const dialog=screen.getByRole('dialog');const rect=jest.spyOn(dialog,'getBoundingClientRect').mockReturnValue({x:100,y:100,left:100,top:100,right:700,bottom:500,width:600,height:400,toJSON:()=>({})});
  try{
    const grip=dialog.querySelectorAll('span.cursor-nwse-resize')[1];fireEvent.mouseDown(grip,{screenX:600,screenY:400});fireEvent.mouseMove(document,{screenX:680,screenY:440});fireEvent.mouseUp(document);
    expect(dialog.style.width).toBe('680px');expect(dialog.style.height).toBe('440px');
    // jsdom does not implement dvh; the browser and Electron rehearsal checks the full maximized geometry.
    fireEvent.click(screen.getByRole('button',{name:'Fenster maximieren',exact:true}));expect(dialog.style.width).toBe('100vw');
    fireEvent.click(screen.getByRole('button',{name:'Fenster wiederherstellen',exact:true}));expect(dialog.style.width).toBe('680px');expect(dialog.style.height).toBe('440px');
    fireEvent.click(screen.getByRole('button',{name:'Fenster minimieren',exact:true}));expect(dialog.style.width).toBe('680px');expect(dialog.style.height).toBe('72px');
    fireEvent.click(screen.getByRole('button',{name:'Fenster wiederherstellen',exact:true}));expect(dialog.style.height).toBe('440px');expect(screen.getByLabelText('Unveränderte Fenstereingabe')).toHaveValue('Entwurf behalten');
  }finally{rect.mockRestore();}
});

it('keeps changed input on canceled close, asks on Escape, and closes only after confirmation', async () => {
  render(scope(<Form />)); fireEvent.change(screen.getByLabelText('Text Bearbeiten'), { target: { value: 'Reparatur' } }); await flush();
  fireEvent.click(screen.getByRole('button', { name: 'Fenster schließen' })); expect(confirm).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Text Bearbeiten')).toHaveValue('Reparatur');
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); expect(confirm).toHaveBeenCalledTimes(2); expect(screen.getByRole('dialog')).toBeInTheDocument();
  confirm.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Fenster schließen' })); expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
it('does not ask after restoring the original input, and blocks close while busy', async () => {
  const view = render(scope(<Form />)); fireEvent.change(screen.getByLabelText('Text Bearbeiten'), { target: { value: 'x' } }); fireEvent.change(screen.getByLabelText('Text Bearbeiten'), { target: { value: '' } }); await flush();
  fireEvent.click(screen.getByRole('button', { name: 'Fenster schließen' })); expect(confirm).not.toHaveBeenCalled();
  view.unmount(); render(scope(<Form busy />)); fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); expect(screen.getByRole('button', { name: 'Fenster schließen' })).toBeDisabled(); expect(screen.getByRole('dialog')).toBeInTheDocument();
});
it('restores controlled text and checkbox state explicitly, never automatically', async () => {
  const first = render(scope(<Form />)); fireEvent.change(screen.getByLabelText('Text Bearbeiten'), { target: { value: 'Langtext' } }); fireEvent.click(screen.getByLabelText('Haken Bearbeiten')); await flush(); first.unmount();
  render(scope(<Form />)); expect(screen.getByLabelText('Text Bearbeiten')).toHaveValue(''); expect(screen.getByLabelText('Haken Bearbeiten')).not.toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); await flush();
  expect(screen.getByLabelText('Text Bearbeiten')).toHaveValue('Langtext'); expect(screen.getByLabelText('Haken Bearbeiten')).toBeChecked(); expect(screen.getByText('Langtext|true')).toBeInTheDocument();
});
it('does not load another company/user draft and clears a successful save', async () => {
  const first = render(scope(<Form />)); fireEvent.change(screen.getByLabelText('Text Bearbeiten'), { target: { value: 'Eigenes' } }); await flush(); first.unmount();
  const other = render(scope(<Form />, 'company-b')); expect(screen.queryByText(/Ein Zwischenentwurf ist/)).not.toBeInTheDocument(); other.unmount();
  const user = render(scope(<Form />, 'company-a', 'user-b')); expect(screen.queryByText(/Ein Zwischenentwurf ist/)).not.toBeInTheDocument(); user.unmount();
  render(scope(<Form />)); fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); await flush(); fireEvent.click(screen.getByRole('button', { name: 'Erfolgreich gespeichert' })); await flush();
  fireEvent.click(screen.getByRole('button', { name: 'Fenster schließen' })); expect(confirm).not.toHaveBeenCalled(); expect(window.sessionStorage.length).toBe(0);
});
it('only closes the topmost dialog on Escape/Ctrl-W and retains a minimized form', async () => {
  render(scope(<><Form name="Erstes" /><Form name="Zweites" /></>));
  const second = screen.getByRole('dialog', { name: 'Zweites' }); fireEvent.keyDown(second, { key: 'Escape' }); expect(screen.queryByRole('dialog', { name: 'Zweites' })).not.toBeInTheDocument();
  const first = screen.getByRole('dialog', { name: 'Erstes' }); fireEvent.change(within(first).getByLabelText('Text Erstes'), { target: { value: 'Behalten' } }); await flush();
  fireEvent.click(within(first).getByRole('button', { name: 'Fenster minimieren' })); expect(within(first).getByLabelText('Text Erstes')).toHaveValue('Behalten');
  fireEvent.click(within(first).getByRole('button', { name: 'Minimiertes Fenster wiederherstellen' })); fireEvent.keyDown(first, { key: 'w', ctrlKey: true }); expect(confirm).toHaveBeenCalledTimes(1); expect(first).toBeInTheDocument();
});
it('routes Escape to the focused older window rather than the last-mounted window', () => {
  render(scope(<><Form name="Erstes" /><Form name="Zweites" /></>));
  const first = screen.getByRole('dialog', { name: 'Erstes' }); fireEvent.focus(first); fireEvent.keyDown(first, { key: 'Escape' });
  expect(screen.queryByRole('dialog', { name: 'Erstes' })).not.toBeInTheDocument(); expect(screen.getByRole('dialog', { name: 'Zweites' })).toBeInTheDocument();
});
it('fits and clamps window geometry on small screens and permits resizing on desktop', () => {
  const original = window.innerWidth; Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  const view = render(scope(<Form />)); const dialog = screen.getByRole('dialog'); expect(dialog.style.width).toBe('374px'); expect(dialog.querySelector('[data-resize-direction]')).toBeNull();
  expect(dialog.style.animation).toBe('none');
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 }); fireEvent(window, new Event('resize'));
  expect(parseFloat(dialog.style.width)).toBe(900);
  const handle = dialog.querySelector('[data-resize-direction="se"]')!; fireEvent.mouseDown(handle, { button: 0, clientX: 10, clientY: 10 }); fireEvent.mouseMove(document, { clientX: 210, clientY: 110 }); fireEvent.mouseUp(document);
  expect(parseFloat(dialog.style.width)).toBe(1100); expect(screen.getByRole('button', { name: 'Größe an Inhalt anpassen' })).toBeInTheDocument();
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1200 }); fireEvent(window, new Event('resize')); expect(parseFloat(dialog.style.width)).toBe(1100);
  view.unmount(); Object.defineProperty(window, 'innerWidth', { configurable: true, value: original });
});
it('viewport-sized windows expand again after phone widths instead of retaining a narrow desktop layout', () => {
  const original = window.innerWidth;
  try {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    render(scope(<Dialog defaultOpen><DialogFrame title="Responsive Projektansicht" width="max-w-[95vw]"><p>Inhalt</p></DialogFrame></Dialog>));
    const dialog = screen.getByRole('dialog'); expect(dialog.style.width).toBe('374px');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 }); fireEvent(window, new Event('resize')); expect(dialog.style.width).toBe('304px');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 }); fireEvent(window, new Event('resize')); expect(dialog.style.width).toBe('1400px');
  } finally { Object.defineProperty(window, 'innerWidth', { configurable: true, value: original }); }
});
it('guards document cancel/close buttons and protects an uncontrolled dialog', async () => {
  const close = jest.fn(); const view = render(scope(<DocumentDialog open onOpenChange={close} title="Dokument" description="Test" footer={null}><input aria-label="Eingabe" /></DocumentDialog>));
  fireEvent.change(screen.getByLabelText('Eingabe'), { target: { value: 'x' } }); await flush(); fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' })); expect(close).not.toHaveBeenCalled(); expect(confirm).toHaveBeenCalledTimes(1); view.unmount();
  render(scope(<Dialog><DialogTrigger>Start</DialogTrigger><DialogFrame title="Unkontrolliert"><input aria-label="Freitext" /></DialogFrame></Dialog>));
  fireEvent.click(screen.getByText('Start')); fireEvent.change(screen.getByLabelText('Freitext'), { target: { value: 'y' } }); await flush(); fireEvent.click(screen.getByRole('button', { name: 'Fenster schließen' })); expect(screen.getByRole('dialog')).toBeInTheDocument();
});

it('separates the title, conventional window controls and business toolbar even with a long title', () => {
  const title = 'Auftragsbestätigung für ein langes Bauvorhaben mit einem ausführlichen Kundennamen';
  render(scope(<Dialog defaultOpen><DialogFrame title={title} description="Fachliche Hinweise" headerActions={<button>Vorschau</button>}><p>Formular</p></DialogFrame></Dialog>));
  const dialog = screen.getByRole('dialog', { name: title });
  const bar = dialog.querySelector('[data-window-titlebar]')!;
  const controls = within(dialog).getByRole('group', { name: 'Fenstersteuerung' });
  const heading = within(dialog).getByRole('heading', { name: title });
  expect(heading).toHaveAttribute('title', title); expect(heading).toHaveClass('truncate');
  expect(bar).toContainElement(heading); expect(bar).toContainElement(controls); expect(heading.parentElement).not.toContainElement(controls);
  expect(within(controls).getAllByRole('button').map(button => button.getAttribute('aria-label'))).toEqual(['Fenster minimieren', 'Fenster maximieren', 'Fenster schließen']);
  for (const button of within(controls).getAllByRole('button')) expect(button).toHaveClass('h-11', 'w-11');
  const preview = screen.getByRole('button', { name: 'Vorschau' });
  expect(dialog.querySelector('[data-window-toolbar]')).toContainElement(preview); expect(bar).not.toContainElement(preview);
  fireEvent.doubleClick(preview); expect(screen.getByRole('button', { name: 'Fenster maximieren' })).toBeInTheDocument();
  fireEvent.doubleClick(heading); expect(screen.getByRole('button', { name: 'Fenster wiederherstellen' })).toBeInTheDocument();
  fireEvent.doubleClick(controls); expect(screen.getByRole('button', { name: 'Fenster wiederherstellen' })).toBeInTheDocument();
  fireEvent.doubleClick(heading); expect(screen.getByRole('button', { name: 'Fenster maximieren' })).toBeInTheDocument();
});

it('uses the common controls for a controlled fullscreen window and restores its previous mode and inputs', () => {
  function Controlled() {
    const [fullscreen, setFullscreen] = useState(false);
    return <Dialog defaultOpen><DialogFrame title="Kontrolliertes Fenster" fullscreen={fullscreen} onFullscreenChange={setFullscreen}><input aria-label="Notiz" defaultValue="Erhalten" /></DialogFrame></Dialog>;
  }
  render(scope(<Controlled />)); const dialog = screen.getByRole('dialog');
  const normalWidth = dialog.style.width;
  fireEvent.click(screen.getByRole('button', { name: 'Fenster maximieren' }));
  expect(dialog.style.width).toBe(`${window.innerWidth}px`); expect(dialog).toHaveClass('rounded-none');
  fireEvent.click(screen.getByRole('button', { name: 'Fenster minimieren' }));
  expect(screen.getByLabelText('Notiz')).not.toBeVisible(); expect(screen.getByLabelText('Notiz')).toHaveValue('Erhalten');
  fireEvent.click(screen.getByRole('button', { name: 'Minimiertes Fenster wiederherstellen' }));
  expect(screen.getByLabelText('Notiz')).toBeVisible(); expect(dialog.style.width).toBe(`${window.innerWidth}px`);
  fireEvent.click(screen.getByRole('button', { name: 'Fenster wiederherstellen', exact: true })); expect(dialog.style.width).toBe(normalWidth);
  fireEvent.keyDown(dialog, { key: 'm', ctrlKey: true }); expect(dialog.style.width).toBe(`${window.innerWidth}px`);
  fireEvent.keyDown(dialog, { key: 'm', ctrlKey: true }); expect(dialog.style.width).toBe(normalWidth);
});

it('keeps restore and close reachable if a minimized window is moved to a phone viewport', () => {
  const original = window.innerWidth;
  try {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
    render(scope(<Form />)); fireEvent.click(screen.getByRole('button', { name: 'Fenster minimieren' }));
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 }); fireEvent(window, new Event('resize'));
    expect(screen.getByRole('button', { name: 'Fenster schließen' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Minimiertes Fenster wiederherstellen' }));
    expect(screen.getByLabelText('Text Bearbeiten')).toBeVisible(); expect(screen.getByRole('dialog').style.width).toBe('304px');
    expect(screen.queryByRole('button', { name: 'Fenster maximieren' })).not.toBeInTheDocument();
    fireEvent.doubleClick(screen.getByRole('heading', { name: 'Bearbeiten' })); expect(screen.getByRole('dialog').style.width).toBe('304px');
  } finally { Object.defineProperty(window, 'innerWidth', { configurable: true, value: original }); }
});

it('does not change a fixed window mode by a hidden maximize control, title double click or shortcut', () => {
  render(scope(<Dialog defaultOpen><DialogFrame title="Feste Ansicht" showFullscreenToggle={false}><p>Inhalt</p></DialogFrame></Dialog>));
  const dialog = screen.getByRole('dialog'), width = dialog.style.width;
  fireEvent.doubleClick(screen.getByRole('heading')); fireEvent.keyDown(dialog, { key: 'm', ctrlKey: true });
  expect(dialog.style.width).toBe(width); expect(screen.queryByRole('button', { name: 'Fenster maximieren' })).not.toBeInTheDocument();
});
it.each([false, true])('declares modal semantics only when the actual frame is modal (%s)', modal => {
  render(scope(<Dialog modal={modal} defaultOpen><DialogFrame modal={modal} title="Modaler Nachweis"><p>Inhalt</p></DialogFrame></Dialog>));
  const dialog = screen.getByRole('dialog');
  if (modal) expect(dialog).toHaveAttribute('aria-modal', 'true'); else expect(dialog).not.toHaveAttribute('aria-modal');
});

it('provides separate size boundaries for the window and its available content, including the footer', () => {
  render(scope(<Dialog defaultOpen><DialogFrame title="Schmales Formular" footer={<button>Ein langer Speichern-Knopf</button>}><div className="grid dialog-sm:grid-cols-2"><input aria-label="Erstes Feld" /><input aria-label="Zweites Feld" /></div></DialogFrame></Dialog>));
  const dialog = screen.getByRole('dialog'); expect(dialog).toHaveClass('dialog-container');
  expect(dialog.querySelector('[data-dialog-body]')?.firstElementChild).toHaveClass('dialog-container');
  expect(screen.getByRole('button', { name: 'Ein langer Speichern-Knopf' }).parentElement).toHaveClass('dialog-footer', 'dialog-sm:flex-row', 'flex-col-reverse');
});

it('compiles window layout variants to named container queries, not monitor-width media queries', async () => {
  const result = await postcss([tailwindcss({ ...tailwindConfig, content: [{ raw: 'dialog-sm:grid-cols-2 dialog-sm:col-span-2 dialog-sm:flex-row dialog-lg:grid-cols-4 dialog-xl:grid-cols-5' }] })]).process('@tailwind utilities;', { from: undefined });
  expect(result.css).toContain('@container dialog (min-width: 640px)');
  expect(result.css).toContain('@container dialog (min-width: 1024px)');
  expect(result.css).toContain('@container dialog (min-width: 1280px)');
  expect(result.css).toContain('grid-column: span 2 / span 2'); expect(result.css).toContain('flex-direction: row');
  expect(result.css).not.toContain('@media');
});

// Native Radix portal/context tests, not the business-editor menu test double.
// Pixel occlusion and pointer hit testing live in the real browser/Windows rehearsal.
it('lets the real modal focus scope wrap Tab without selecting disabled or hidden controls', async () => {
  render(scope(<Dialog modal defaultOpen><DialogFrame modal title="Tastaturfenster"><button disabled>Gesperrte erste Aktion</button><div hidden><button>Verborgene Aktion</button></div><button>Letzte nutzbare Aktion</button><button disabled>Gesperrte letzte Aktion</button></DialogFrame></Dialog>));
  await flush();
  const dialog = screen.getByRole('dialog', { name: 'Tastaturfenster' });
  expect(dialog).toHaveAttribute('aria-modal', 'true');
  const first = within(dialog).getAllByRole('button').find(button => !button.hasAttribute('disabled'))!;
  const last = within(dialog).getByRole('button', { name: 'Letzte nutzbare Aktion' });
  await act(async () => { last.focus(); });
  fireEvent.keyDown(last, { key: 'Tab' });
  expect(first).toHaveFocus();
  fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
  expect(last).toHaveFocus();
  fireEvent.keyDown(last, { key: '1', altKey: true });
  fireEvent.keyDown(last, { key: '2', altKey: true });
  expect(last).toHaveFocus();
});

it('keeps a portaled menu keyboard-operable inside a real modal and returns focus to its trigger', () => {
  // Radix deliberately defers menu navigation/focus restoration with zero-
  // delay timers. Drive those explicitly, without raising the test timeout.
  jest.useFakeTimers();
  try {
    render(scope(<Dialog modal defaultOpen><DialogFrame modal title="Tastaturmenü"><DropdownMenu modal={false}><DropdownMenuTrigger>Aktionen</DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem>Erste Menüaktion</DropdownMenuItem><DropdownMenuItem disabled>Gesperrt</DropdownMenuItem><DropdownMenuItem>Zweite Menüaktion</DropdownMenuItem></DropdownMenuContent></DropdownMenu></DialogFrame></Dialog>));
    const trigger = screen.getByRole('button', { name: 'Aktionen' });
    act(() => { trigger.focus(); });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    act(() => { jest.runOnlyPendingTimers(); });
    const menu = document.querySelector<HTMLElement>('[role="menu"]');
    expect(menu).not.toBeNull();
    const items = menu!.querySelectorAll<HTMLElement>('[role="menuitem"]');
    expect(items).toHaveLength(3);
    const first = items[0], second = items[2];
    expect(first).toHaveTextContent('Erste Menüaktion');
    expect(items[1]).toHaveAttribute('aria-disabled', 'true');
    expect(second).toHaveTextContent('Zweite Menüaktion');
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    act(() => { jest.runOnlyPendingTimers(); });
    expect(second).toHaveFocus();
    fireEvent.keyDown(second, { key: 'Escape' });
    act(() => { jest.runOnlyPendingTimers(); });
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(trigger).toHaveFocus();
    expect(screen.getByRole('dialog', { name: 'Tastaturmenü' })).toBeInTheDocument();
  } finally {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
  }
});

it('places a portaled menu immediately above its actual owning dialog', async () => {
  render(scope(<Dialog defaultOpen><DialogFrame title="Menüfenster"><DropdownMenu modal={false}><DropdownMenuTrigger>Mehr</DropdownMenuTrigger><DropdownMenuContent style={{ minWidth: 180 }}><DropdownMenuItem>Verschieben</DropdownMenuItem></DropdownMenuContent></DropdownMenu></DialogFrame></Dialog>));
  fireEvent.keyDown(screen.getByRole('button', { name: 'Mehr' }), { key: 'Enter' });
  const menu = await screen.findByRole('menu');
  expect(screen.getByRole('dialog')).not.toContainElement(menu);
  expect(Number(menu.style.zIndex)).toBe(Number(screen.getByRole('dialog').style.zIndex) + 1);
  expect(menu.style.minWidth).toBe('180px');
});

it('follows its owner layer without adopting the layer of an unrelated window', () => {
  const content = (layer: number) => <DialogLayerContext.Provider value={900}><DialogLayerContext.Provider value={layer}><DropdownMenu open modal={false}><DropdownMenuTrigger>Mehr</DropdownMenuTrigger><DropdownMenuContent data-testid="own-menu" onOpenAutoFocus={event => event.preventDefault()}><DropdownMenuItem>Aktion</DropdownMenuItem></DropdownMenuContent></DropdownMenu></DialogLayerContext.Provider></DialogLayerContext.Provider>;
  const view = render(content(300)); expect(screen.getByTestId('own-menu').style.zIndex).toBe('301');
  view.rerender(content(600)); expect(screen.getByTestId('own-menu').style.zIndex).toBe('601');
});

it('retains ordinary standalone menu styling without requiring a dialog manager', async () => {
  const menu = (style?: React.CSSProperties) => <DropdownMenu defaultOpen modal={false}><DropdownMenuTrigger>Mehr</DropdownMenuTrigger><DropdownMenuContent style={style}><DropdownMenuItem>Aktion</DropdownMenuItem></DropdownMenuContent></DropdownMenu>;
  const view = render(menu()); expect((await screen.findByRole('menu')).style.zIndex).toBe('');
  view.rerender(menu({ zIndex: 700 })); expect(screen.getByRole('menu').style.zIndex).toBe('700');
});
