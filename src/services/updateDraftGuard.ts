export type GuardedDraftStatus = 'saved' | 'failed' | 'restored';

export interface GuardedDraftEntry {
  id: string;
  label: string;
  status: GuardedDraftStatus;
  updatedAt: string;
  storageMode: 'session' | 'device';
}

export interface InFlightOperationEntry {
  id: string;
  label: string;
  startedAt: string;
}

export interface UpdateRestartReadiness {
  canRestart: boolean;
  savedDrafts: GuardedDraftEntry[];
  failedDrafts: GuardedDraftEntry[];
  activeOperations: InFlightOperationEntry[];
}

type Listener = () => void;

const drafts = new Map<string, GuardedDraftEntry>();
const operations = new Map<string, InFlightOperationEntry>();
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore listener errors so registry stays consistent
    }
  }
}

export const updateDraftGuard = {
  reportDraft(entry: Omit<GuardedDraftEntry, 'updatedAt'> & { updatedAt?: string }) {
    drafts.set(entry.id, {
      ...entry,
      updatedAt: entry.updatedAt ?? new Date().toISOString(),
    });
    emit();
  },

  clearDraft(id: string) {
    if (drafts.delete(id)) {
      emit();
    }
  },

  beginOperation(id: string, label: string): () => void {
    operations.set(id, {
      id,
      label,
      startedAt: new Date().toISOString(),
    });
    emit();
    return () => {
      if (operations.delete(id)) {
        emit();
      }
    };
  },

  endOperation(id: string) {
    if (operations.delete(id)) {
      emit();
    }
  },

  evaluateReadiness(): UpdateRestartReadiness {
    const allDrafts = [...drafts.values()];
    const savedDrafts = allDrafts.filter(d => d.status === 'saved' || d.status === 'restored');
    const failedDrafts = allDrafts.filter(d => d.status === 'failed');
    const activeOperations = [...operations.values()];

    return {
      canRestart: failedDrafts.length === 0 && activeOperations.length === 0,
      savedDrafts,
      failedDrafts,
      activeOperations,
    };
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  resetForTests() {
    drafts.clear();
    operations.clear();
    emit();
  },
};
