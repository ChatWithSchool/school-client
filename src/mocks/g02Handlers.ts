import { http, HttpResponse } from 'msw';
import type { StudentGrades, SubjectGrades, Trend } from '../api/gradesApi';
import { authz, err } from './http';
import { shared } from './shared';


/** G02 · גיליון ציונים של תלמיד: GET /students/:id/grades, מחושב מהנתונים המשותפים */

/** משווה את שני הציונים האחרונים. פחות משני ציונים = אין מגמה */
function trendOf(scores: number[]): Trend | null {
  if (scores.length < 2) return null;
  const [prev, last] = scores.slice(-2);
  if (last > prev) return 'up';
  if (last < prev) return 'down';
  return 'flat';
}

export const g02Handlers = [
  http.get('*/api/students/:id/grades', ({ params, request }) => {
    const a = authz(request, 'G02', 'read');
    if (a.res) return a.res;

    const studentId = String(params.id);
    if (!shared.students.some((s) => s.id === studentId))
      return err(404, 'NOT_FOUND', 'התלמיד לא נמצא');

    const term = new URL(request.url).searchParams.get('term');
    const assessments = shared.assessments.filter((x) => !term || x.termId === term);

    // קיבוץ הציונים של התלמיד לפי מקצוע
    const bySubject = new Map<string, SubjectGrades>();
    for (const asm of assessments) {
      const grade = shared.grades.find(
        (g) => g.assessmentId === asm.id && g.studentId === studentId,
      );
      if (!grade) continue;
      const subject = bySubject.get(asm.subjectId) ?? {
        subjectId: asm.subjectId,
        average: null,
        trend: null,
        grades: [],
        feedback: [],
      };
      subject.grades.push({
        assessmentId: asm.id,
        title: asm.title,
        date: asm.date,
        score: grade.score,
      });
      subject.feedback.push(
        ...shared.gradeFeedback
          .filter((f) => f.gradeId === grade.id)
          .map(({ text, authorId, createdAt }) => ({ text, authorId, createdAt })),
      );
      bySubject.set(asm.subjectId, subject);
    }

    // ממוצע ומגמה: ציון ריק (null) לא נספר, ולא מוחלף ב-0
    const subjects = [...bySubject.values()].map((s) => {
      const scores = s.grades
        .filter((g) => g.score !== null)
        .sort((x, y) => (x.date ?? '').localeCompare(y.date ?? ''))
        .map((g) => g.score as number);
      return {
        ...s,
        average: scores.length ? scores.reduce((t, n) => t + n, 0) / scores.length : null,
        trend: trendOf(scores),
      };
    });

    const body: StudentGrades = { studentId, termId: term, subjects };
    return HttpResponse.json(body);
  }),
];