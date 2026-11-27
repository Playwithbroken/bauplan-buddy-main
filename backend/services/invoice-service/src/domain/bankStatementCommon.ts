import { createHash } from 'node:crypto';
export class BankStatementError extends Error {
  constructor(public code: string, public status = 400, public row?: number) { super(code); }
}
export const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
