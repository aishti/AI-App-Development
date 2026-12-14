/**
 * Recursively strips properties with `undefined` values from plain objects and arrays
 * so payloads are safe for Firestore `setDoc` / `updateDoc` (which reject `undefined`).
 */
export function stripUndefinedFields<T>(value: T): T {
  if (value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(item => stripUndefinedFields(item)) as unknown as T;
  }

  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        result[key] = stripUndefinedFields(val);
      }
    }
    return result as T;
  }

  return value;
}
