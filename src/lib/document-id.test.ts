import { newDocumentId } from '@/lib/document-id';

describe('newDocumentId', () => {
  it('is a non-empty id made of letters and digits only (a valid Firestore document id)', () => {
    expect(newDocumentId()).toMatch(/^[a-z0-9]{8,}$/);
  });

  it('does not repeat across many calls', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newDocumentId()));
    expect(ids.size).toBe(1000);
  });
});
