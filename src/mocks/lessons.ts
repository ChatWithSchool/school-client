import { http, HttpResponse } from 'msw';
import type { Lesson } from '../api/types';
import type { LessonConflict } from '../api/lessonsApi';
import { authz, err } from './http';
import { CLASSES, STAFF, SUBJECTS, shared } from './shared';

// T02 · the write handlers of /lessons. GET /lessons is in ./shared/handlers.ts, and these change
// shared.lessons so it sees every change.

const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי'];

/** LessonInput, or ValidateLessonRequest with the lessonId of the lesson being edited. */
type LessonBody = Partial<Omit<Lesson, 'id'>> & { lessonId?: string };
type Detail = { field: string; message: string };

const className = (id: string) => CLASSES.find((c) => c.id === id)?.name ?? id;
const subjectName = (id: string) => SUBJECTS.find((s) => s.id === id)?.name ?? id;
const roomName = (id: string) => shared.rooms.find((r) => r.id === id)?.name ?? id;
const teacherName = (id: string) => {
  const t = STAFF.find((s) => s.id === id);
  return t ? `${t.firstName} ${t.lastName}` : id;
};

async function readBody(request: Request): Promise<LessonBody> {
  try {
    return ((await request.json()) as LessonBody | null) ?? {};
  } catch {
    return {};
  }
}

/** Checks the fields; returns the lesson without its id, or the field errors. */
function parse(body: LessonBody): { lesson: Omit<Lesson, 'id'> } | { details: Detail[] } {
  const details: Detail[] = [];
  if (!body.classId || !CLASSES.some((c) => c.id === body.classId))
    details.push({ field: 'classId', message: 'חובה לבחור כיתה' });
  if (!body.subjectId || !SUBJECTS.some((s) => s.id === body.subjectId))
    details.push({ field: 'subjectId', message: 'חובה לבחור מקצוע' });
  if (!body.teacherId || !STAFF.some((s) => s.id === body.teacherId && s.status === 'active'))
    details.push({ field: 'teacherId', message: 'חובה לבחור מורה' });
  if (body.roomId != null && !shared.rooms.some((r) => r.id === body.roomId))
    details.push({ field: 'roomId', message: 'החדר לא נמצא' });
  const day = body.dayOfWeek;
  if (!(Number.isInteger(day) && day! >= 0 && day! <= 5))
    details.push({ field: 'dayOfWeek', message: 'יום בין ראשון לשישי' });
  const period = body.period;
  if (!(Number.isInteger(period) && period! >= 1 && period! <= 10))
    details.push({ field: 'period', message: 'מספר שיעור בין 1 ל-10' });
  if (details.length) return { details };
  return {
    lesson: {
      classId: body.classId!,
      groupId: body.groupId ?? null,
      subjectId: body.subjectId!,
      teacherId: body.teacherId!,
      roomId: body.roomId ?? null,
      dayOfWeek: day!,
      period: period!,
    },
  };
}

/** Every conflict of the lesson with the others in the same slot (not with itself, when editing). */
function conflictsOf(lesson: Omit<Lesson, 'id'>, selfId?: string): LessonConflict[] {
  const when = `ביום ${DAY_NAMES[lesson.dayOfWeek]} בשיעור ${lesson.period}`;
  const conflicts: LessonConflict[] = [];

  const room = lesson.roomId ? shared.rooms.find((r) => r.id === lesson.roomId) : undefined;
  if (room && !room.active)
    conflicts.push({
      type: 'room_inactive',
      lessonId: null,
      message: `${room.name} מושבת כרגע, ואי אפשר לשבץ בו שיעורים.`,
    });

  const sameSlot = shared.lessons.filter(
    (l) => l.id !== selfId && l.dayOfWeek === lesson.dayOfWeek && l.period === lesson.period,
  );
  for (const other of sameSlot) {
    if (other.teacherId === lesson.teacherId)
      conflicts.push({
        type: 'teacher',
        lessonId: other.id,
        message: `${teacherName(other.teacherId)} כבר מלמד/ת ${subjectName(other.subjectId)} בכיתה ${className(other.classId)} ${when}.`,
      });
    if (other.classId === lesson.classId)
      conflicts.push({
        type: 'class',
        lessonId: other.id,
        message: `לכיתה ${className(other.classId)} כבר יש שיעור ${subjectName(other.subjectId)} ${when}.`,
      });
    if (lesson.roomId && other.roomId === lesson.roomId)
      conflicts.push({
        type: 'room',
        lessonId: other.id,
        message: `${roomName(other.roomId)} תפוס ${when}: ${subjectName(other.subjectId)} של כיתה ${className(other.classId)}.`,
      });
  }
  return conflicts;
}

const invalid = (details: Detail[]) =>
  err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', details);

/** A save with a conflict (an inactive room too) is refused with 409, as in the contract. */
const conflict = (conflicts: LessonConflict[]) => err(409, 'CONFLICT', conflicts[0].message);

let nextId = 1;

export const lessonHandlers = [
  http.post('*/api/lessons/validate', async ({ request }) => {
    const a = authz(request, 'T02', 'write');
    if (a.res) return a.res;
    const body = await readBody(request);
    const parsed = parse(body);
    if ('details' in parsed) return invalid(parsed.details);
    const conflicts = conflictsOf(parsed.lesson, body.lessonId);
    return HttpResponse.json({ ok: conflicts.length === 0, conflicts });
  }),

  http.post('*/api/lessons', async ({ request }) => {
    const a = authz(request, 'T02', 'write');
    if (a.res) return a.res;
    const parsed = parse(await readBody(request));
    if ('details' in parsed) return invalid(parsed.details);
    const conflicts = conflictsOf(parsed.lesson);
    if (conflicts.length) return conflict(conflicts);
    const created: Lesson = { id: `les-new-${nextId++}`, ...parsed.lesson };
    shared.lessons.push(created);
    return HttpResponse.json({ id: created.id }, { status: 201 });
  }),

  http.put('*/api/lessons/:id', async ({ params, request }) => {
    const a = authz(request, 'T02', 'write');
    if (a.res) return a.res;
    const index = shared.lessons.findIndex((l) => l.id === params.id);
    if (index === -1) return err(404, 'NOT_FOUND', 'השיעור לא נמצא');
    const parsed = parse(await readBody(request));
    if ('details' in parsed) return invalid(parsed.details);
    const id = String(params.id);
    const conflicts = conflictsOf(parsed.lesson, id);
    if (conflicts.length) return conflict(conflicts);
    shared.lessons[index] = { id, ...parsed.lesson };
    return new HttpResponse(null, { status: 204 });
  }),

  http.delete('*/api/lessons/:id', ({ params, request }) => {
    const a = authz(request, 'T02', 'write');
    if (a.res) return a.res;
    if (!shared.lessons.some((l) => l.id === params.id))
      return err(404, 'NOT_FOUND', 'השיעור לא נמצא');
    shared.lessons = shared.lessons.filter((l) => l.id !== params.id);
    return new HttpResponse(null, { status: 204 });
  }),
];
