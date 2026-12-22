import { http, HttpResponse } from 'msw';
import type { StudentGrades, SubjectGrades, Trend } from '../api/studentGradesApi';
import { authz, err } from './http';
import { permissionsFor } from './permissions';
import { STAFF, SUBJECTS, shared, type MockStudent } from './shared';

/** G02 · גיליון ציונים של תלמיד: GET /students/:id/grades, מחושב מהנתונים המשותפים */

const round2 = (n: number) => Math.round(n * 100) / 100;

/** הציונים מסודרים מהחדש לישן: משווים את האחרון לזה שלפניו. פחות משני ציונים = אין מגמה */
function trendOf(newestFirst: number[]): Trend | null {
  if (newestFirst.length < 2) return null;
  const [last, prev] = newestFirst;
  if (last > prev) return 'up';
  if (last < prev) return 'down';
  return 'flat';
}

/** כמו בשרת: תלמידה רק את עצמה, הורה רק את הילדים שלו, מורה רק כיתות שהיא מלמדת */
function canSee(email: string, student: MockStudent) {
  if (student.userId === email) return true;
  if (student.guardians.some((g) => g.email?.toLowerCase() === email)) return true;
  return shared.teachingAssignments.some(
    (t) => t.teacherId === email && t.classId === student.classId,
  );
}

const subjectNameOf = (id: string) => SUBJECTS.find((s) => s.id === id)?.name ?? id;

function authorNameOf(id: string) {
  const author = STAFF.find((s) => s.id === id);
  return author ? `${author.firstName} ${author.lastName}` : '';
}

export const g02Handlers = [
  // דורס את GET /students/:id/grades של S03 ב-studentCard.ts: רשום לפניו ב-handlers.ts,
  // ולכן עונה גם ללשונית הציונים של S03. התשובה חייבת להישאר בדיוק לפי StudentGrades בחוזה.
  http.get('*/api/students/:id/grades', ({ params, request }) => {
    const a = authz(request, 'G02', 'read');
    if (a.res) return a.res;

    const student = shared.students.find((s) => s.id === params.id);
    if (!student) return err(404, 'NOT_FOUND', 'התלמיד לא נמצא');

    if (permissionsFor(a.user.roles).G02 !== 'full' && !canSee(a.user.email, student))
      return err(403, 'FORBIDDEN', 'אין הרשאה לצפות בציונים של התלמיד הזה');

    const term = new URL(request.url).searchParams.get('term');
    const assessments = shared.assessments.filter((x) => !term || x.termId === term);

    // קיבוץ הציונים של התלמיד לפי מקצוע
    const bySubject = new Map<string, SubjectGrades>();
    for (const asm of assessments) {
      const grade = shared.grades.find(
        (g) => g.assessmentId === asm.id && g.studentId === student.id,
      );
      if (!grade) continue;
      const subject = bySubject.get(asm.subjectId) ?? {
        subjectId: asm.subjectId,
        subjectName: subjectNameOf(asm.subjectId),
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
          .map((f) => ({
            text: f.text,
            authorId: f.authorId,
            authorName: authorNameOf(f.authorId),
            createdAt: f.createdAt,
          })),
      );
      bySubject.set(asm.subjectId, subject);
    }

    // מהחדש לישן (בלי תאריך בסוף). ממוצע ומגמה: ציון ריק (null) לא נספר, ולא מוחלף ב-0
    const subjects = [...bySubject.values()].map((s) => {
      const grades = [...s.grades].sort((x, y) => (y.date ?? '').localeCompare(x.date ?? ''));
      const scores = grades.filter((g) => g.score !== null).map((g) => g.score as number);
      return {
        ...s,
        grades,
        average: scores.length ? round2(scores.reduce((t, n) => t + n, 0) / scores.length) : null,
        trend: trendOf(scores),
      };
    });

    const body: StudentGrades = {
      studentId: student.id,
      studentName: `${student.firstName} ${student.lastName}`,
      termId: term,
      subjects,
    };
    return HttpResponse.json(body);
  }),
];
