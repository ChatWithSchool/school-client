import { http, HttpResponse } from 'msw';
import type { StaffProfileDetail, StaffUpdate } from '../api/staffApi';
import type { RoleKey } from '../api/types';
import { authz, err } from './http';
import { permissionsFor } from './permissions';
import { STAFF, shared } from './shared';

// I05 · GET and PATCH /staff/{id}, with the same rules as the server (teacherprofiles module).
// The staff ids of the mock are their emails, like the user ids of /auth/me.

const STAFF_ROLES: RoleKey[] = ['management', 'coordinator', 'secretary', 'homeroom', 'teacher'];
const SELF_FIELDS = ['firstName', 'lastName', 'phone'];
const PHONE = /^[0-9+\- ]{7,20}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

type Card = Omit<StaffProfileDetail, 'teaching'>;

const seed = (): Record<string, Card> =>
  Object.fromEntries(
    STAFF.map((s, i) => [
      s.id,
      {
        id: s.id,
        firstName: s.firstName,
        lastName: s.lastName,
        email: s.id,
        phone: `050-12345${String(i).padStart(2, '0')}`,
        roles: s.roles as RoleKey[],
        status: s.status,
        startDate: `20${String(15 + (i % 8))}-09-01`,
      },
    ]),
  );

let cards = seed();
/** Puts the cards back to the seed (resetData calls it after every test). */
export const resetStaffProfiles = (): void => {
  cards = seed();
};

const detail = (card: Card): StaffProfileDetail => ({
  ...card,
  teaching: shared.teachingAssignments
    .filter((t) => t.teacherId === card.id)
    .map((t) => ({
      subjectId: t.subjectId,
      classId: t.classId,
      hoursPerWeek: shared.lessons.filter(
        (l) => l.teacherId === card.id && l.classId === t.classId && l.subjectId === t.subjectId,
      ).length,
    })),
});

function validate(body: StaffUpdate): { field: string; message: string }[] {
  const details: { field: string; message: string }[] = [];
  const name = (field: 'firstName' | 'lastName', label: string) => {
    const v = body[field];
    if (v !== undefined && (!v.trim() || v.trim().length > 50))
      details.push({ field, message: `חובה ${label} (עד 50 תווים)` });
  };
  name('firstName', 'שם פרטי');
  name('lastName', 'שם משפחה');
  if (body.phone !== undefined && !PHONE.test(body.phone.trim()))
    details.push({ field: 'phone', message: 'מספר טלפון לא תקין' });
  if (body.startDate !== undefined && !DAY.test(body.startDate))
    details.push({ field: 'startDate', message: 'תאריך בפורמט YYYY-MM-DD' });
  if (
    body.roles !== undefined &&
    (!body.roles.length || body.roles.some((r) => !STAFF_ROLES.includes(r)))
  )
    details.push({ field: 'roles', message: 'יש לבחור לפחות תפקיד אחד' });
  if (body.status !== undefined && !['active', 'disabled'].includes(body.status))
    details.push({ field: 'status', message: 'סטטוס לא תקין' });
  if (!Object.keys(body).length) details.push({ field: '', message: 'יש לשלוח לפחות שדה אחד' });
  return details;
}

export const staffProfileHandlers = [
  // /staff/available (T03) is registered before this one, so it is not caught here
  http.get('*/api/staff/:id', ({ request, params }) => {
    const a = authz(request, 'I05', 'read');
    if (a.res) return a.res;
    const id = String(params.id);
    if (permissionsFor(a.user.roles).I05 === 'scoped' && id !== a.user.email)
      return err(403, 'FORBIDDEN', 'אין הרשאה לפעולה זו');
    const card = cards[id];
    if (!card) return err(404, 'NOT_FOUND', 'איש הצוות לא נמצא');
    return HttpResponse.json(detail(card));
  }),

  http.patch('*/api/staff/:id', async ({ request, params }) => {
    const a = authz(request, 'I05', 'write');
    if (a.res) return a.res;
    const id = String(params.id);
    const body = ((await request.json().catch(() => ({}))) ?? {}) as StaffUpdate;

    const details = validate(body);
    if (details.length) return err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', details);
    if (
      permissionsFor(a.user.roles).I05 === 'scoped' &&
      (id !== a.user.email || Object.keys(body).some((k) => !SELF_FIELDS.includes(k)))
    )
      return err(403, 'FORBIDDEN', 'אין הרשאה לפעולה זו');

    const card = cards[id];
    if (!card) return err(404, 'NOT_FOUND', 'איש הצוות לא נמצא');
    if (
      body.status === 'disabled' &&
      card.status !== 'disabled' &&
      shared.lessons.some((l) => l.teacherId === id)
    )
      return err(
        409,
        'CONFLICT',
        'לאיש הצוות יש שיעורים במערכת השעות. יש להעביר אותם למורה אחר לפני ההשבתה',
      );

    const trimmed = Object.fromEntries(
      Object.entries(body).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]),
    );
    cards[id] = { ...card, ...trimmed };
    return new HttpResponse(null, { status: 204 });
  }),
];
