import { createContext, useContext, type ReactNode } from 'react';
type Account = { organizationId?: string; userId?: string };
const DialogAccountContext = createContext<Account>({});
export function DialogAccountProvider({ organizationId, userId, children }: Account & { children: ReactNode }) {
  return <DialogAccountContext.Provider value={{ organizationId, userId }}>{children}</DialogAccountContext.Provider>;
}
export const useDialogAccount = () => useContext(DialogAccountContext);
