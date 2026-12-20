import { http, HttpResponse } from 'msw';
import type { NoteSeverity, NoteType, StudentNote } from '../api/studentNotesApi';
import { authz, err } from './http';
import { shared } from './shared';

/**
 * S06: GET and POST /api/students/:id/notes. It answers like the real server (the same fields and
 * error codes): GET gives { items }, the newest note first. The students come from the shared mock
 * data, so a note belongs to a student that the other screens know.
 */
const TYPES: NoteType[] = ['positive', 'discipline', 'other'];
const SEVERITIES: NoteSeverity[] = ['low', 'medium', 'high'];

const note = (
  id: string,
  studentId: string,
  day: string,
  type: NoteType,
  severity: NoteSeverity | null,
  text: string,
  visibleToParent: boolean,
  authorId: string,
  authorName: string,
): StudentNote => ({
  id,
  studentId,
  authorId,
  authorName,
  type,
  severity,
  text,
  visibleToParent,
  createdAt: `${day}T08:00:00.000Z`,
});

/** Notes by student id. Built on first use (the first student has notes, the others none). */
let store: Record<string, StudentNote[]> | null = null;
function notes(): Record<string, StudentNote[]> {
  if (!store) {
    store = {};
    const first = shared.students[0];
    if (first) {
      store[first.id] = [
        note(
          'note-1',
          first.id,
          '2026-10-16',
          'positive',
          null,
          'השתתף באופן פעיל בדיון הכיתתי.',
          true,
          'amit.cohen@school.example',
          'עמית כהן',
        ),
        note(
          'note-2',
          first.id,
          '2026-10-14',
          'discipline',
          'medium',
          'אי-קיום כללי הכיתה במהלך השיעור.',
          false,
          'mor.dahan@school.example',
          'מור דהן',
        ),
        note(
          'note-3',
          first.id,
          '2026-10-09',
          'positive',
          null,
          'עזר לחבר לכיתה שהתקשה בשיעור.',
          true,
          'ofek.shapira@school.example',
          'אופק שפירא',
        ),
      ];
    }
  }
  return store;
}

/** The notes of one student (used by the S03 summary mock to count the open notes). */
export const listStudentNotesFor = (studentId: string): StudentNote[] => notes()[studentId] ?? [];

/** For the tests: starts from the first data again. */
export const resetStudentNotes = (): void => {
  store = null;
};

let counter = 0;

export const studentNotesHandlers = [
  http.get('*/api/students/:id/notes', ({ params, request }) => {
    const a = authz(request, 'S06', 'read');
    if (a.res) return a.res;
    const id = String(params.id);
    if (!shared.students.some((s) => s.id === id)) return err(404, 'NOT_FOUND', 'התלמיד לא נמצא');
    const items = [...(notes()[id] ?? [])].sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    return HttpResponse.json({ items });
  }),

  http.post('*/api/students/:id/notes', async ({ params, request }) => {
    const a = authz(request, 'S06', 'write');
    if (a.res) return a.res;
    const body = (await request.json()) as {
      type?: NoteType;
      severity?: NoteSeverity | '' | null;
      text?: string;
    };
    const details: { field: string; message: string }[] = [];
    if (!body.type || !TYPES.includes(body.type)) {
      details.push({ field: 'type', message: 'יש לבחור סוג הערה' });
    }
    if (body.severity && !SEVERITIES.includes(body.severity)) {
      details.push({ field: 'severity', message: 'החומרה אינה מוכרת' });
    }
    if (!body.text || !body.text.trim()) details.push({ field: 'text', message: 'חובה תיאור' });
    else if (body.text.trim().length > 2000) {
      details.push({ field: 'text', message: 'התיאור ארוך מדי' });
    }
      if (details.length) {
      return err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', details);
    }

    const id = String(params.id);
    if (!shared.students.some((s) => s.id === id)) return err(404, 'NOT_FOUND', 'התלמיד לא נמצא');

    counter += 1;
    const created: StudentNote = {
      id: `note-new-${counter}`,
      studentId: id,
      authorId: a.user.email,
      authorName: `${a.user.firstName} ${a.user.lastName}`,
      type: body.type!,
      severity: body.severity || null,
      text: body.text!.trim(),
      visibleToParent: false,
      createdAt: new Date().toISOString(),
    };
    notes()[id] = [created, ...(notes()[id] ?? [])];
    return HttpResponse.json({ id: created.id }, { status: 201 });
  }),
];
