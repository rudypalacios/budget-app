// An id for a new Firestore document, made on the device. Writing with a
// known id (setAt) lets a screen use the new record at once — select it,
// link to it — without waiting for the server to confirm an auto-id add(),
// which only resolves after reconnecting when offline (offline-first, FR-10).
export function newDocumentId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}
