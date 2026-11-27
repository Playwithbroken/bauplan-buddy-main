import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { updateDraftGuard } from './updateDraftGuard';
import { UpdateRestartGuardDialog } from '@/components/UpdateRestartGuardDialog';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';

describe('updateDraftGuard & UpdateRestartGuardDialog', () => {
  beforeEach(() => {
    updateDraftGuard.resetForTests();
  });

  it('allows restart when all open drafts are saved and no operations are running', async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();

    updateDraftGuard.reportDraft({
      id: 'org-1:u-1:form:Angebot-Entwurf',
      label: 'Angebotsentwurf ANG-2026-10',
      status: 'saved',
      storageMode: 'device',
    });

    const readiness = updateDraftGuard.evaluateReadiness();
    expect(readiness.canRestart).toBe(true);
    expect(readiness.savedDrafts).toHaveLength(1);

    render(
      <DialogManagerProvider>
        <UpdateRestartGuardDialog
          open
          onOpenChange={() => {}}
          targetLabel="Windows-App aktualisieren"
          onConfirmRestart={onConfirm}
        />
      </DialogManagerProvider>,
    );

    expect(screen.getByText('Angebotsentwurf ANG-2026-10')).toBeInTheDocument();
    const restartBtn = screen.getByRole('button', { name: /Jetzt neu starten/i });
    expect(restartBtn).toBeEnabled();

    await user.click(restartBtn);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('blocks restart when a draft failed to save or an operation is in flight', () => {
    updateDraftGuard.reportDraft({
      id: 'draft-fail',
      label: 'Rechnungsentwurf RE-12',
      status: 'failed',
      storageMode: 'session',
    });
    const endOp = updateDraftGuard.beginOperation('op-1', 'E-Rechnung wird versendet');

    const readiness = updateDraftGuard.evaluateReadiness();
    expect(readiness.canRestart).toBe(false);
    expect(readiness.failedDrafts).toHaveLength(1);
    expect(readiness.activeOperations).toHaveLength(1);

    render(
      <DialogManagerProvider>
        <UpdateRestartGuardDialog
          open
          onOpenChange={() => {}}
          targetLabel="Web-App aktualisieren"
          onConfirmRestart={() => {}}
        />
      </DialogManagerProvider>,
    );

    expect(screen.getByText(/Laufende Vorgänge blockieren den Neustart/i)).toBeInTheDocument();
    expect(screen.getByText(/Entwurfssicherung fehlgeschlagen/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Jetzt neu starten/i })).toBeDisabled();

    // Cleanup
    act(() => {
      endOp();
      updateDraftGuard.clearDraft('draft-fail');
    });
    expect(updateDraftGuard.evaluateReadiness().canRestart).toBe(true);
  });
});
