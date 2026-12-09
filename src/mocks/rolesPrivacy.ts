import { http, HttpResponse } from 'msw';
import type { RoleSummary, VisibilitySetting } from '../api/rolesApi';
import { authz } from './http';

/** Demo data for A09. The coordinator is a custom role (spec: extra permissions on a base role). */
export const mockRoles: RoleSummary[] = [
  { id: 'r1', key: 'management', name: 'הנהלה', builtIn: true, userCount: 2 },
  { id: 'r2', key: 'coordinator', name: 'רכז/ת', builtIn: false, userCount: 1 },
  { id: 'r3', key: 'secretary', name: 'מזכירות', builtIn: true, userCount: 1 },
  { id: 'r4', key: 'homeroom', name: 'מחנך/ת', builtIn: true, userCount: 6 },
  { id: 'r5', key: 'teacher', name: 'מורה מקצועי', builtIn: true, userCount: 10 },
  { id: 'r6', key: 'parent', name: 'הורה', builtIn: true, userCount: 2 },
  { id: 'r7', key: 'student', name: 'תלמיד', builtIn: true, userCount: 0 },
];

export const mockVisibility: VisibilitySetting[] = [
  { id: 'v1', infoType: 'attendance', parent: true, student: true, teacher: true },
  { id: 'v2', infoType: 'grades', parent: true, student: true, teacher: true },
  { id: 'v3', infoType: 'notes', parent: true, student: false, teacher: true },
  { id: 'v4', infoType: 'timetable', parent: true, student: true, teacher: true },
];

export const rolesPrivacyHandlers = [
  http.get('*/api/roles', ({ request }) => {
    const a = authz(request, 'A09', 'read');
    if (a.res) return a.res;
    return HttpResponse.json({ items: mockRoles });
  }),

  http.get('*/api/settings/visibility', ({ request }) => {
    const a = authz(request, 'A09', 'read');
    if (a.res) return a.res;
    return HttpResponse.json({ items: mockVisibility });
  }),
];
