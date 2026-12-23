/**
 * Return a readable text for an unknown error.
 * Node network errors (for example AggregateError on connect timeout) can have
 * an empty message, so fall back to the code or a fixed text.
 */
export function errorMessage(error: unknown, fallback = 'Delivery failed'): string {
  if (typeof error === 'string' && error.trim()) {
    return error.trim();
  }
  if (error && typeof error === 'object') {
    const item = error as { message?: unknown; code?: unknown };
    if (typeof item.message === 'string' && item.message.trim()) {
      return item.message.trim();
    }
    if (typeof item.code === 'string' && item.code.trim()) {
      return `${fallback} (${item.code.trim()})`;
    }
  }
  return fallback;
}
