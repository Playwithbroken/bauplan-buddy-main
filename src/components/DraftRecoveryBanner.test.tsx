import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DraftRecoveryBanner } from './DraftRecoveryBanner';
import { dialogDraftKey, serializeDialogDraft } from '@/domain/dialogDraftFields';

let mockAuthUser = { id: 'user-a', organizationId: 'org-a', role: 'MANAGER' };
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockAuthUser }),
}));

describe('DraftRecoveryBanner', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockAuthUser = { id: 'user-a', organizationId: 'org-a', role: 'MANAGER' };
  });

  it('lists only drafts for the active organization and user, and allows discarding', async () => {
    const user = userEvent.setup();
    const ownKey = dialogDraftKey('org-a', 'user-a', 'form:Angebot-Entwurf')!;
    const otherUserKey = dialogDraftKey('org-a', 'user-b', 'form:Fremder-Entwurf')!;
    const otherOrgKey = dialogDraftKey('org-b', 'user-a', 'form:Andere-Firma')!;

    window.localStorage.setItem(ownKey, serializeDialogDraft({ title: 'Stahlhalle' })!);
    window.localStorage.setItem(otherUserKey, serializeDialogDraft({ title: 'Geheim' })!);
    window.localStorage.setItem(otherOrgKey, serializeDialogDraft({ title: 'Fremd' })!);

    render(
      <MemoryRouter>
        <DraftRecoveryBanner />
      </MemoryRouter>,
    );

    expect(screen.getByText('Angebot Entwurf')).toBeInTheDocument();
    expect(screen.queryByText('Fremder Entwurf')).not.toBeInTheDocument();
    expect(screen.queryByText('Andere Firma')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Entwurf Angebot Entwurf verwerfen' }));
    expect(window.localStorage.getItem(ownKey)).toBeNull();
    expect(screen.queryByText('Angebot Entwurf')).not.toBeInTheDocument();
    // Other accounts' drafts remain untouched
    expect(window.localStorage.getItem(otherUserKey)).not.toBeNull();
  });
});
