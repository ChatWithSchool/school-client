import { http, HttpResponse } from 'msw';
import type { MyDay } from '../api/myDayApi';
import { authz } from './http';
import { shared } from './shared';

/** T06 · GET /me/today: the lessons of the signed-in teacher today, as in openapi.yaml. */
export const myDayHandlers = [
  http.get('*/api/me/today', ({ request }) => {
    const a = authz(request, 'T06', 'read');
    if (a.res) return a.res;
    const now = new Date();
    const day: MyDay = {
      date: now.toLocaleDateString('en-CA'),
      isDayOff: false,
      dayOffTitle: null,
      lessons: shared.lessons
        .filter((l) => l.teacherId === a.user.email && l.dayOfWeek === now.getDay())
        .sort((x, y) => x.period - y.period)
        .map((l) => ({
          lessonId: l.id,
          period: l.period,
          classId: l.classId,
          subjectId: l.subjectId,
          roomId: l.roomId,
          substituteTeacherId: null,
          roomChanged: false,
        })),
    };
    return HttpResponse.json(day);
  }),
];
