import { http, HttpResponse } from 'msw';
import type { TeachingCard } from '../api/teachingApi';
import { authz, err } from './http';
import { CLASSES, SUBJECTS, shared } from './shared';
import { MOCK_TERMS } from './terms';

/**
 * G08: the classes and subjects of the signed-in teacher, from the shared mock data. With
 * ?termId (one of GET /terms), only that term's assessments count, as on the server: its termId,
 * or no termId and a date inside the term. A term that does not exist: 404.
 */
export const teachingHandlers = [
  http.get('*/api/me/teaching', ({ request }) => {
    const a = authz(request, 'G08', 'read');
    if (a.res) return a.res;
    const termId = new URL(request.url).searchParams.get('termId');
    const term = termId ? MOCK_TERMS.find((t) => t.id === termId) : undefined;
    if (termId && !term) return err(404, 'NOT_FOUND', 'המחצית לא נמצאה');
    const inTerm = (x: { termId: string | null; date: string | null }) =>
      !term ||
      x.termId === term.id ||
      (!x.termId && x.date !== null && x.date >= term.startDate && x.date <= term.endDate);
    const items: TeachingCard[] = shared.teachingAssignments
      .filter((t) => t.teacherId === a.user.email)
      .map((t) => {
        const assessments = shared.assessments.filter(
          (x) => x.classId === t.classId && x.subjectId === t.subjectId && inTerm(x),
        );
        const missing = shared.grades.filter(
          (g) => g.score === null && assessments.some((x) => x.id === g.assessmentId),
        );
        return {
          classId: t.classId,
          className: CLASSES.find((c) => c.id === t.classId)?.name ?? t.classId,
          subjectId: t.subjectId,
          subjectName: SUBJECTS.find((s) => s.id === t.subjectId)?.name ?? t.subjectId,
          openAssessments: new Set(missing.map((g) => g.assessmentId)).size,
          studentsWithoutGrade: new Set(missing.map((g) => g.studentId)).size,
          studentCount: shared.students.filter((s) => s.classId === t.classId).length,
        };
      });
    return HttpResponse.json({ items });
  }),
];
