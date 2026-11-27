import { useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DialogAccountProvider } from './DialogAccountContext';
import { DialogManagerProvider } from './DialogManagerContext';

type WorkspaceAccount = {
  id: string;
  organizationId?: string;
  role: string;
  status: string;
  permissions?: string[];
};

function Workspace({ account, children }: { account: WorkspaceAccount | null; children: ReactNode }) {
  const [workspace] = useState(() => ({
    generation: 0,
    client: new QueryClient({
      defaultOptions: {
        queries: { retry: 1, refetchOnWindowFocus: false },
        // Central writes fail while offline instead of waiting for a later account.
        mutations: { retry: false, networkMode: 'always' },
      },
    }),
  }));
  const { client } = workspace;

  useEffect(() => {
    const current = ++workspace.generation;
    return () => {
      // StrictMode replays effects on the same live client. Only dispose a
      // genuinely detached workspace; clearing does not undo server writes.
      queueMicrotask(() => { if (workspace.generation === current) client.clear(); });
    };
  }, [client, workspace]);

  return (
    <QueryClientProvider client={client}>
      <DialogAccountProvider organizationId={account?.organizationId} userId={account?.id}>
        <DialogManagerProvider>{children}</DialogManagerProvider>
      </DialogAccountProvider>
    </QueryClientProvider>
  );
}

/** A new committed account/authorization scope always gets a new UI and cache. */
export function AccountWorkspace({ account, session, mode, children }: {
  account: WorkspaceAccount | null;
  session: number;
  mode: string;
  children: ReactNode;
}) {
  const key = JSON.stringify([mode, session, account?.organizationId ?? null,
    account?.id ?? null, account?.role ?? null, account?.status ?? null,
    [...new Set(account?.permissions ?? [])].sort()]);
  return <Workspace key={key} account={account}>{children}</Workspace>;
}
