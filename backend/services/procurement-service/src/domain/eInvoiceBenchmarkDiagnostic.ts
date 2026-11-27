/** Match an actual Mustang error, not a warning or notice. */
export const hasExpectedMustangError = (report: Buffer, code: string): boolean => {
  if (!/^[A-Z][A-Z0-9-]{1,79}$/.test(code)) return false;
  const errors = report.toString('utf8').match(/<error\b[^>]*>[\s\S]*?<\/error\s*>/g) ?? [];
  return errors.some((error) => error.includes(`[ID ${code}]`));
};
