import type { LessonValidation } from '../api/lessonsApi';
import { CLASS_ID, STAFF_ID, shared } from './shared';

const API = import.meta.env.VITE_API_URL;
const MANAGEMENT = 'mock.yuval.mizrahi@school.example';

const send = (method: string, path: string, body?: unknown) =>
  fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${MANAGEMENT}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

// The seed lesson of ח1 on Sunday, period 1: English in כיתה 201
const seedLesson = () => shared.lessons.find((l) => l.id === `les-${CLASS_ID['ח1']}-0-1`)!;
const withoutId = () => {
  const { id: _id, ...input } = seedLesson();
  return input;
};

describe('lesson write mocks (T02)', () => {
  it('validate does not check a lesson against itself when lessonId is sent', async () => {
    const lesson = seedLesson();
    const res = await send('POST', '/lessons/validate', { ...withoutId(), lessonId: lesson.id });
    expect(res.status).toBe(200);
    expect(((await res.json()) as LessonValidation).ok).toBe(true);

    const withoutLessonId = await send('POST', '/lessons/validate', withoutId());
    const body = (await withoutLessonId.json()) as LessonValidation;
    expect(body.ok).toBe(false);
    expect(body.conflicts.map((c) => c.type)).toContain('class');
  });

  it('refuses a conflicting save with 409', async () => {
    const res = await send('POST', '/lessons', withoutId());
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('CONFLICT');
  });

  it('refuses an inactive room with 409', async () => {
    const res = await send('PUT', `/lessons/${seedLesson().id}`, {
      ...withoutId(),
      roomId: 'room-302',
    });
    expect(res.status).toBe(409);
  });

  it('returns 400 for missing fields', async () => {
    const res = await send('POST', '/lessons', { teacherId: STAFF_ID.eng });
    expect(res.status).toBe(400);
  });
});
