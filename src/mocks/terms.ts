import type { TermDto } from '../api/institutionApi';

/** The terms of GET /terms in the mock. G08 (/me/teaching?termId) counts by the same terms. */
export const MOCK_TERMS: TermDto[] = [
  { id: 't1', name: "מחצית א'", startDate: '2026-09-01', endDate: '2027-01-31', status: 'closed' },
  { id: 't2', name: "מחצית ב'", startDate: '2027-02-01', endDate: '2027-06-30', status: 'open' },
];
