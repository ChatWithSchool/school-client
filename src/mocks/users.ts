import { http, HttpResponse } from 'msw';
import type { RoleKey } from '../api/types';
import type { UserAccount } from '../api/usersApi';
import { authz, err, userOf } from './http';

const ROLE_KEYS: RoleKey[] = [
  'management',
  'coordinator',
  'secretary',
  'homeroom',
  'teacher',
  'parent',
  'student',
];

/** The starting demo data for A04. resetUsers() brings mockUsers back to it. */
const SEED: UserAccount[] = [
  {
    id: 'u1',
    firstName: 'יובל',
    lastName: 'מזרחי',
    email: 'yuval.mizrahi@school.example',
    roles: ['management'],
    status: 'active',
    lastLoginAt: '2026-12-01T08:15:00.000Z',
  },
  {
    id: 'u2',
    firstName: 'נועה',
    lastName: 'כהן',
    email: 'noa.cohen@school.example',
    roles: ['management'],
    status: 'active',
    lastLoginAt: '2026-11-30T09:10:00.000Z',
  },
  {
    id: 'u3',
    firstName: 'דנה',
    lastName: 'לוי',
    email: 'dana.levi@school.example',
    roles: ['secretary'],
    status: 'active',
    lastLoginAt: '2026-11-29T10:02:00.000Z',
  },
  {
    id: 'u4',
    firstName: 'יעל',
    lastName: 'אזולאי',
    email: 'yael.azulay@school.example',
    roles: ['homeroom', 'teacher'],
    status: 'active',
    lastLoginAt: '2026-11-28T07:40:00.000Z',
  },
  {
    id: 'u5',
    firstName: 'מיכל',
    lastName: 'פרץ',
    email: 'michal.peretz@school.example',
    roles: ['teacher'],
    status: 'active',
    lastLoginAt: null,
  },
  {
    id: 'u6',
    firstName: 'רונית',
    lastName: 'גבאי',
    email: 'ronit.gabay@school.example',
    roles: ['coordinator', 'teacher'],
    status: 'active',
    lastLoginAt: '2026-11-25T12:30:00.000Z',
  },
  {
    id: 'u7',
    firstName: 'שירה',
    lastName: 'ביטון',
    email: 'shira.biton@school.example',
    roles: ['teacher'],
    status: 'disabled',
    lastLoginAt: '2026-10-12T09:00:00.000Z',
  },
  {
    id: 'u8',
    firstName: 'תמר',
    lastName: 'אברהם',
    email: 'tamar.avraham@school.example',
    roles: ['parent'],
    status: 'invited',
    lastLoginAt: null,
  },
];

const fresh = () => SEED.map((u) => ({ ...u, roles: [...u.roles] }));

/** The live demo data. The write handlers change it in place. */
export const mockUsers: UserAccount[] = fresh();

/** Puts the demo data back to the seed (call it in afterEach of a test). */
export function resetUsers() {
  mockUsers.splice(0, mockUsers.length, ...fresh());
}

const activeManagers = () =>
  mockUsers.filter((u) => u.status === 'active' && u.roles.includes('management')).length;

const isLastActiveManager = (u: UserAccount) =>
  u.status === 'active' && u.roles.includes('management') && activeManagers() === 1;

export const usersHandlers = [
  http.get('*/api/users', ({ request }) => {
    const a = authz(request, 'A04', 'read');
    if (a.res) return a.res;
    const sp = new URL(request.url).searchParams;
    const role = sp.get('role');
    const status = sp.get('status');
    const q = sp.get('q')?.trim().toLowerCase();
    const page = Math.max(1, Number(sp.get('page')) || 1);
    const size = Math.min(100, Math.max(1, Number(sp.get('size')) || 25));
    const filtered = mockUsers.filter(
      (u) =>
        (!role || u.roles.includes(role as RoleKey)) &&
        (!status || u.status === status) &&
        (!q || `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(q)),
    );
    return HttpResponse.json({
      items: filtered.slice((page - 1) * size, page * size),
      total: filtered.length,
      page,
      size,
    });
  }),

  http.patch('*/api/users/:id', async ({ params, request }) => {
    const a = authz(request, 'A04', 'write');
    if (a.res) return a.res;
    const target = mockUsers.find((u) => u.id === params.id);
    if (!target) return err(404, 'NOT_FOUND', 'המשתמש לא נמצא');
    const body = (await request.json()) as { roles?: string[] };
    const roles = body.roles ?? [];
    if (!roles.length || roles.some((r) => !ROLE_KEYS.includes(r as RoleKey)))
      return err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', [
        { field: 'roles', message: 'יש לבחור לפחות תפקיד אחד' },
      ]);
    const losesManagement = target.roles.includes('management') && !roles.includes('management');
    if (losesManagement && isLastActiveManager(target))
      return err(409, 'CONFLICT', 'חייב להישאר לפחות מנהל פעיל אחד במוסד');
    if (losesManagement && target.email === userOf(request)?.email)
      return err(409, 'CONFLICT', 'אי אפשר להוריד תפקיד לעצמך');
    target.roles = roles as RoleKey[];
    return new HttpResponse(null, { status: 204 });
  }),

  http.post('*/api/users/:id/deactivate', ({ params, request }) => {
    const a = authz(request, 'A04', 'write');
    if (a.res) return a.res;
    const target = mockUsers.find((u) => u.id === params.id);
    if (!target) return err(404, 'NOT_FOUND', 'המשתמש לא נמצא');
    if (isLastActiveManager(target))
      return err(409, 'CONFLICT', 'אי אפשר להשבית את המנהל הפעיל האחרון במוסד');
    if (target.email === userOf(request)?.email)
      return err(409, 'CONFLICT', 'אי אפשר להשבית את עצמך');
    target.status = 'disabled';
    return new HttpResponse(null, { status: 204 });
  }),
];
