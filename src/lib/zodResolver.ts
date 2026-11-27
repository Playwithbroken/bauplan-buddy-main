import type { FieldErrors, FieldValues, Resolver } from 'react-hook-form';
import type * as z from 'zod';

function setNestedError(
  target: Record<string, unknown>,
  path: readonly PropertyKey[],
  error: { type: string; message: string },
) {
  if (!path.length) return;
  let cursor = target;
  for (let i = 0; i < path.length - 1; i++) {
    const key = String(path[i]);
    if (!cursor[key] || typeof cursor[key] !== 'object') {
      cursor[key] = {};
    }
    cursor = cursor[key] as Record<string, unknown>;
  }
  const lastKey = String(path[path.length - 1]);
  if (!cursor[lastKey]) {
    cursor[lastKey] = error;
  }
}

/**
 * Zod v4-compatible resolver for react-hook-form using safeParse so validation
 * failures return structured field errors instead of throwing unhandled ZodErrors.
 */
export function zodResolver<T extends FieldValues>(
  schema: z.ZodType<T>,
): Resolver<T> {
  return async (values) => {
    const parsed = schema.safeParse(values);
    if (parsed.success) {
      return { values: parsed.data, errors: {} };
    }
    const fieldErrors: Record<string, unknown> = {};
    for (const issue of parsed.error.issues) {
      setNestedError(fieldErrors, issue.path, {
        type: issue.code,
        message: issue.message,
      });
    }
    return {
      values: {},
      errors: fieldErrors as FieldErrors<T>,
    };
  };
}
