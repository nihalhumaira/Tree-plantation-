/**
 * Security Rules Specification Verification (Phase 0 TDD)
 * Documents the 12 adversarial payloads expected to fail with PERMISSION_DENIED.
 */

export interface DirtyPayloadTestCase {
  id: string;
  collection: string;
  operation: 'create' | 'update' | 'delete' | 'get' | 'list';
  auth: { uid: string; email: string; emailVerified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyPayloadTestCase[] = [
  {
    id: 'unauth-company-create',
    collection: 'companies/walton',
    operation: 'create',
    auth: null,
    payload: { name: 'Fake' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'non-admin-company-create',
    collection: 'companies/evil',
    operation: 'create',
    auth: { uid: 'u1', email: 'outsider@example.com', emailVerified: true },
    payload: { name: 'Evil Corp' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'unverified-email-admin-spoof',
    collection: 'companies/walton',
    operation: 'create',
    auth: { uid: 'u2', email: 'MILE483743@gmail.com', emailVerified: false },
    payload: { name: 'Spoof' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'shadow-field-injection',
    collection: 'companies/walton',
    operation: 'create',
    auth: { uid: 'admin1', email: 'MILE483743@gmail.com', emailVerified: true },
    payload: { name: 'Walton', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'oversized-company-name',
    collection: 'companies/walton',
    operation: 'create',
    auth: { uid: 'admin1', email: 'MILE483743@gmail.com', emailVerified: true },
    payload: { name: 'A'.repeat(121) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'invalid-doc-id',
    collection: 'companies/' + 'x'.repeat(129),
    operation: 'create',
    auth: { uid: 'admin1', email: 'MILE483743@gmail.com', emailVerified: true },
    payload: { name: 'Walton' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'spoofed-created-by',
    collection: 'sponsorships/rec-1',
    operation: 'create',
    auth: { uid: 'admin1', email: 'MILE483743@gmail.com', emailVerified: true },
    payload: { createdBy: 'other-uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'orphaned-sponsorship',
    collection: 'sponsorships/rec-1',
    operation: 'create',
    auth: { uid: 'admin1', email: 'MILE483743@gmail.com', emailVerified: true },
    payload: { companyId: 'nonexistent-company' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'forged-timestamp',
    collection: 'companies/walton',
    operation: 'create',
    auth: { uid: 'admin1', email: 'MILE483743@gmail.com', emailVerified: true },
    payload: { createdAt: '1970-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'unbounded-species-array',
    collection: 'sponsorships/rec-1',
    operation: 'create',
    auth: { uid: 'admin1', email: 'MILE483743@gmail.com', emailVerified: true },
    payload: { species: Array.from({ length: 21 }, (_, i) => `Tree-${i}`) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'pii-admin-list-by-non-admin',
    collection: 'admins',
    operation: 'list',
    auth: { uid: 'u1', email: 'outsider@example.com', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'immutable-field-tamper',
    collection: 'sponsorships/rec-1',
    operation: 'update',
    auth: { uid: 'admin1', email: 'MILE483743@gmail.com', emailVerified: true },
    payload: { createdBy: 'another-uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'invalid-tree-status',
    collection: 'trees/SAF-KUR1-001',
    operation: 'create',
    auth: { uid: 'admin1', email: 'MILE483743@gmail.com', emailVerified: true },
    payload: { status: 'dead_fake' },
    expected: 'PERMISSION_DENIED',
  },
];
