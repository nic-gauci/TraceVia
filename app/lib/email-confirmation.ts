export const pendingEmailKey = "tracevia-confirm-email";
/** Used by earlier releases; read once so a verification in progress keeps working. */
export const legacyPendingEmailKey = "clearcheck-confirm-email";

export function emailConfirmationUrl(origin: string) {
  return new URL("/check-email?confirm=1", origin).href;
}
