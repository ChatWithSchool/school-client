import { http, HttpResponse } from 'msw';
import type { Announcement } from '../api/types';
import { assessmentHandlers } from './assessments';
import { eventHandlers } from './events';
import { studentFormHandlers } from './studentForm';
import {
  DEMO_PASSWORD,
  USERS,
  addAnnouncement,
  announcements,
  removeUncoveredLesson,
  t03AvailableTeachers,
  t03UncoveredLessons,
} from './data';
import { authz, err, userOf } from './http';
import { inviteHandlers } from './invites';
import { landingFor, permissionsFor } from './permissions';
import { gradeHandlers } from './grades';
import { joinInviteHandlers } from './joinInvite';
import { shared } from './shared';
import { sharedHandlers } from './shared/handlers';
import { studentsImportHandlers } from './studentsImport';
import { studentTransferHandlers } from './studentTransfer';
import { subjectsAssignmentsHandlers } from './subjectsAssignments';
import { teachingHandlers } from './teaching';
import { usersHandlers } from './users';
import { rolesPrivacyHandlers } from './rolesPrivacy';
import { reportHandlers } from './reports';
import { gradingHandlers } from './grading';
import { institutionHandlers } from './institutions';

/**
 * Mock API. Add handlers for your endpoints so your screen works before the server is ready.
 *
 * The GET handlers for the shared collections (rooms, events, lessons, teaching assignments,
 * invites, assessments, grades, student tags, attendance and attendance alerts) already exist in
 * ./shared/handlers.ts. Do not add them again here: add only the write handlers (POST, PUT,
 * PATCH, DELETE) of your own screen, and change the data in ./shared so the GET handlers see it.
 */
const MOCK_INSTITUTION = {
  id: 'inst-1',
  name: 'בית ספר לדוגמה',
  type: 'mixed',
  address: 'רחוב הדוגמה 1, תל אביב',
  phone: '03-1234567',
  contactEmail: 'office@school.example',
  activeYearId: 'y2026',
};

const MOCK_TERMS = [
  { id: 't1', name: "מחצית א'", startDate: '2026-09-01', endDate: '2027-01-31', status: 'closed' },
  { id: 't2', name: "מחצית ב'", startDate: '2027-02-01', endDate: '2027-06-30', status: 'open' },
];

/** Parents who already have an account. Any other email is an invitation (a temporary userId). */
const EXISTING_PARENTS: Record<string, { userId: string; name: string }> = {
  'amit.biton@school.example': {
    userId: 'usr-amit-biton',
    name: 'עמית ביטון',
  },
};

export const handlers = [
  ...joinInviteHandlers,
  http.get('*/api/institutions/:id', ({ request }) => {
    const user = userOf(request);
    if (!user) return err(401, 'UNAUTHENTICATED', 'נדרשת התחברות');
    return HttpResponse.json(MOCK_INSTITUTION);
  }),

  http.get('*/api/terms', ({ request }) => {
    const user = userOf(request);
    if (!user) return err(401, 'UNAUTHENTICATED', 'נדרשת התחברות');
    return HttpResponse.json({ items: MOCK_TERMS });
  }),

  // A08: link a parent to a student.
  http.post('*/api/students/:id/guardians', async ({ params, request }) => {
    const a = authz(request, 'A08', 'write');
    if (a.res) return a.res;

    const student = shared.students.find((s) => s.id === params.id);
    if (!student) return err(404, 'NOT_FOUND', 'התלמיד לא נמצא');

    const body = (await request.json()) as {
      email?: string;
      relation?: string;
    };

    const email = body.email?.trim().toLowerCase() ?? '';
    const details: { field: string; message: string }[] = [];

    if (!email) {
      details.push({ field: 'email', message: 'חובה למלא אימייל' });
    } else if (student.guardians.some((g) => g.email?.toLowerCase() === email)) {
      details.push({
        field: 'email',
        message: 'ההורה עם האימייל הזה כבר מקושר לתלמיד',
      });
    }

    if (details.length) {
      return err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', details);
    }

    const account = EXISTING_PARENTS[email];

    const guardian = {
      name: account?.name ?? email,
      relation: body.relation,
      email,
      userId: account?.userId ?? `invite-${email}`,
    };

    student.guardians.push(guardian);

    return HttpResponse.json({ id: guardian.userId }, { status: 201 });
  }),

  // A08: unlink a parent from a student.
  http.delete('*/api/students/:id/guardians/:gid', ({ params, request }) => {
    const a = authz(request, 'A08', 'write');
    if (a.res) return a.res;

    const student = shared.students.find((s) => s.id === params.id);
    if (!student) return err(404, 'NOT_FOUND', 'התלמיד לא נמצא');

    const gid = decodeURIComponent(String(params.gid));
    const index = student.guardians.findIndex((g) => g.userId === gid);

    if (index === -1) {
      return err(404, 'NOT_FOUND', 'הקישור לא נמצא');
    }

    student.guardians.splice(index, 1);

    return new HttpResponse(null, { status: 204 });
  }),

  http.post('*/api/auth/login', async ({ request }) => {
    const { email, password } = (await request.json()) as { email: string; password: string };
    const user = USERS[email.trim().toLowerCase()];
    if (!user || password !== DEMO_PASSWORD)
      return err(401, 'INVALID_CREDENTIALS', 'האימייל או הסיסמה שגויים');
    return HttpResponse.json({
      token: `mock.${email.trim().toLowerCase()}`,
      landing: landingFor(user.roles),
    });
  }),
  http.post('*/api/auth/forgot', async ({ request }) => {
    const { email } = (await request.json()) as { email?: string };
    if (!email?.trim() || !email.includes('@'))
      return err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', [
        { field: 'email', message: 'נא להזין כתובת אימייל תקינה' },
      ]);
    // Deliberately identical for registered and unregistered addresses.
    console.info(`[mock reset email] link: /forgot-password?token=demo-valid for ${email.trim()}`);
    return new HttpResponse(null, { status: 204 });
  }),
  http.post('*/api/auth/reset', async ({ request }) => {
    const { token, password } = (await request.json()) as { token?: string; password?: string };
    if (token !== 'demo-valid')
      return err(400, 'RESET_TOKEN_INVALID', 'קישור האיפוס פג תוקף או שכבר נעשה בו שימוש');
    if (!password || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
      return err(400, 'VALIDATION_ERROR', 'הסיסמה אינה עומדת במדיניות', [
        { field: 'password', message: 'לפחות 8 תווים, אות באנגלית וספרה' },
      ]);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get('*/api/auth/me', ({ request }) => {
    const u = userOf(request);
    if (!u) return err(401, 'UNAUTHENTICATED', 'נדרשת התחברות');
    return HttpResponse.json({
      user: {
        id: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        institutionId: MOCK_INSTITUTION.id,
        roles: u.roles,
        // the student herself, or a parent's children (by the guardian's email in the mock)
        students: shared.students
          .filter(
            (s) =>
              s.userId === u.email || s.guardians.some((g) => g.email?.toLowerCase() === u.email),
          )
          .map((s) => ({ id: s.id, firstName: s.firstName, lastName: s.lastName })),
      },
      permissions: permissionsFor(u.roles),
      landing: landingFor(u.roles),
    });
  }),

  http.get('*/api/announcements', ({ request }) => {
    const a = authz(request, 'I10', 'read');
    if (a.res) return a.res;
    return HttpResponse.json({
      items: announcements,
      total: announcements.length,
      page: 1,
      size: 25,
    });
  }),

  http.post('*/api/announcements', async ({ request }) => {
    const a = authz(request, 'I10', 'write');
    if (a.res) return a.res;
    const body = (await request.json()) as { title?: string; body?: string; pinned?: boolean };
    const details: { field: string; message: string }[] = [];
    if (!body.title || body.title.trim().length < 2)
      details.push({ field: 'title', message: 'חובה כותרת (לפחות 2 תווים)' });
    if (!body.body || !body.body.trim()) details.push({ field: 'body', message: 'חובה תוכן' });
    if (details.length) return err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', details);
    const created: Announcement = {
      id: `a${announcements.length + 1}`,
      title: body.title!.trim(),
      body: body.body!.trim(),
      audience: 'staff',
      pinned: Boolean(body.pinned),
      createdAt: new Date().toISOString(),
      read: false,
    };
    addAnnouncement(created);
    return HttpResponse.json({ id: created.id }, { status: 201 });
  }),

  http.post('*/api/announcements/:id/read', ({ params, request }) => {
    const z = authz(request, 'I10', 'read');
    if (z.res) return z.res;
    const a = announcements.find((x) => x.id === params.id);
    if (!a) return err(404, 'NOT_FOUND', 'ההודעה לא נמצאה');
    a.read = true;
    return new HttpResponse(null, { status: 204 });
  }),

  ...inviteHandlers,
  http.get('*/api/staff/available', ({ request }) => {
    const a = authz(request, 'T03', 'read');
    if (a.res) return a.res;
    return HttpResponse.json({ items: t03AvailableTeachers });
  }),
  // T02 owns GET /lessons. This handler answers only for the T03 list (uncovered=true);
  // returning nothing passes every other request on to the shared handler.
  http.get('*/api/lessons', ({ request }) => {
    if (new URL(request.url).searchParams.get('uncovered') !== 'true') return;
    const a = authz(request, 'T03', 'read');
    if (a.res) return a.res;
    return HttpResponse.json({ items: t03UncoveredLessons });
  }),

  http.post('*/api/lessons/:id/substitute', async ({ params, request }) => {
    const a = authz(request, 'T03', 'write');
    if (a.res) return a.res;
    const body = (await request.json()) as { date?: string; substituteTeacherId?: string };
    const details: { field: string; message: string }[] = [];
    if (!body.date || !/^\d{4}-\d{2}-\d{2}$/.test(body.date))
      details.push({ field: 'date', message: 'תאריך בפורמט YYYY-MM-DD' });
    if (!body.substituteTeacherId)
      details.push({ field: 'substituteTeacherId', message: 'חובה לבחור ממלא מקום' });
    if (details.length) return err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', details);
    const lesson = t03UncoveredLessons.find((l) => l.id === params.id);
    if (!lesson) return err(404, 'NOT_FOUND', 'השיעור לא נמצא או שכבר שובץ לו ממלא מקום');
    removeUncoveredLesson(lesson.id);
    // the shape of LessonSubstitution in openapi.yaml
    return HttpResponse.json({
      id: `sub-${lesson.id}`,
      lessonId: lesson.id,
      date: body.date,
      absentTeacherId: lesson.absentTeacher,
      substituteTeacherId: body.substituteTeacherId,
      assignedBy: userOf(request)?.email ?? '',
    });
  }),
  ...usersHandlers,
  ...studentFormHandlers,

  ...eventHandlers,
  ...institutionHandlers,
  ...rolesPrivacyHandlers,
  ...sharedHandlers,
  ...subjectsAssignmentsHandlers,
  ...teachingHandlers,
  ...assessmentHandlers,
  ...reportHandlers,
  ...gradeHandlers,
  ...gradingHandlers,
  ...studentsImportHandlers,
  ...studentTransferHandlers,
];
