import type { LessonSubstitution } from '../api/substitutesApi';
import type { Announcement } from '../api/types';
import { resetShared } from './shared';
import { resetStaffProfiles } from './staffProfile';

export const DEMO_PASSWORD = 'Demo1234!';

/** Fictional demo users (the same people as in the design file and in the server seed). */
export const USERS: Record<string, { firstName: string; lastName: string; roles: string[] }> = {
  'yuval.mizrahi@school.example': { firstName: 'יובל', lastName: 'מזרחי', roles: ['management'] },
  'or.barak@school.example': { firstName: 'אור', lastName: 'ברק', roles: ['secretary'] },
  'amit.cohen@school.example': {
    firstName: 'עמית',
    lastName: 'כהן',
    roles: ['homeroom', 'teacher'],
  },
  'mor.dahan@school.example': { firstName: 'מור', lastName: 'דהן', roles: ['teacher'] },
  'amit.biton@school.example': { firstName: 'עמית', lastName: 'ביטון', roles: ['parent'] },
  'yuval.klein@school.example': { firstName: 'יובל', lastName: 'קליין', roles: ['student'] },
};

const seed = (): Announcement[] => [
  {
    id: 'a1',
    title: 'ברוכים הבאים לשנת הלימודים',
    body: 'נשמח לפגוש את כולם בישיבת הצוות הראשונה.',
    audience: 'staff',
    pinned: true,
    createdAt: '2026-09-01T08:00:00.000Z',
    read: false,
  },
  {
    id: 'a2',
    title: 'עדכון מערכת שעות',
    body: 'מערכת השעות החדשה תפורסם בתחילת השבוע.',
    audience: 'staff',
    pinned: false,
    createdAt: '2026-09-03T08:00:00.000Z',
    read: false,
  },
];

export let announcements: Announcement[] = seed();
/** Puts all the mock data back to the seed (the test setup calls it after every test). */
export const resetData = (): void => {
  announcements = seed();
  t03Substitutions = [];
  resetShared();
  resetStaffProfiles();
};
export const addAnnouncement = (a: Announcement): void => {
  announcements = [a, ...announcements];
};

/* T03: the substitutes assigned in the mock (LessonSubstitution in openapi.yaml) */
export let t03Substitutions: LessonSubstitution[] = [];
export const addSubstitution = (s: LessonSubstitution): void => {
  t03Substitutions = [...t03Substitutions, s];
};
