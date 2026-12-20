import { http, HttpResponse } from 'msw';
import type { AssessmentStats, ClassComparison } from '../api/gradeStatsApi';
import { authz, err } from './http';
import { permissionsFor } from './permissions';
import { shared } from './shared';

/** G05 · סטטיסטיקות והשוואות, כמו השרת: ציון null לא נספר, ועיגול ל-2 ספרות. */

const MIN_REPRESENTATIVE = 5;
const round2 = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);

function median(sorted: number[]) {
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function summarize(scores: number[]) {
  const sorted = [...scores].sort((a, b) => a - b);
  const n = sorted.length;
  const average = n ? sorted.reduce((t, x) => t + x, 0) / n : null;
  const stdDev =
    average === null ? null : Math.sqrt(sorted.reduce((t, x) => t + (x - average) ** 2, 0) / n);
  return { n, average: round2(average), median: round2(median(sorted)), stdDev: round2(stdDev) };
}

/** הכיתות של מורה (scoped). null = הנהלה (full), כל הכיתות. */
function classesOf(user: { email: string; roles: string[] }) {
  if (permissionsFor(user.roles).G05 === 'full') return null;
  return new Set(
    shared.teachingAssignments.filter((t) => t.teacherId === user.email).map((t) => t.classId),
  );
}

export const g05Handlers = [
  http.get('*/api/assessments/:id/stats', ({ params, request }) => {
    const a = authz(request, 'G05', 'read');
    if (a.res) return a.res;
    const asm = shared.assessments.find((x) => x.id === params.id);
    if (!asm) return err(404, 'NOT_FOUND', 'המבחן לא נמצא');
    const mine = classesOf(a.user);
    if (mine && !mine.has(asm.classId)) return err(403, 'FORBIDDEN', 'המבחן שייך לכיתה שאינה שלך');
    const scores = shared.grades
      .filter((g) => g.assessmentId === asm.id && g.score !== null)
      .map((g) => g.score as number);
    const s = summarize(scores);
    const body: AssessmentStats = {
      assessmentId: asm.id,
      count: s.n,
      average: s.average,
      median: s.median,
      stdDev: s.stdDev,
      representative: s.n >= MIN_REPRESENTATIVE,
    };
    return HttpResponse.json(body);
  }),

  http.get('*/api/stats/compare', ({ request }) => {
    const a = authz(request, 'G05', 'read');
    if (a.res) return a.res;
    const q = new URL(request.url).searchParams;
    const assessmentId = q.get('assessmentId');
    const subjectId = q.get('subjectId');
    const termId = q.get('termId');
    const classIds = q.get('classIds')?.split(',').filter(Boolean) ?? [];

    // מורה משווה רק כיתות שהיא מלמדת
    const mine = classesOf(a.user);
    if (mine && classIds.some((id) => !mine.has(id)))
      return err(403, 'FORBIDDEN', 'אפשר להשוות רק כיתות שלך');

    const assessments = shared.assessments.filter(
      (x) =>
        (!assessmentId || x.id === assessmentId) &&
        (!subjectId || x.subjectId === subjectId) &&
        (!termId || x.termId === termId) &&
        (!classIds.length || classIds.includes(x.classId)) &&
        (!mine || mine.has(x.classId)),
    );

    const byClass = new Map<string, number[]>();
    for (const asm of assessments) {
      const scores = shared.grades
        .filter((g) => g.assessmentId === asm.id && g.score !== null)
        .map((g) => g.score as number);
      byClass.set(asm.classId, [...(byClass.get(asm.classId) ?? []), ...scores]);
    }

    // כמו בשרת: לפי מספר הציונים שהוזנו
    const items: ClassComparison[] = [...byClass.entries()].map(([classId, scores]) => {
      const s = summarize(scores);
      return {
        classId,
        average: s.average,
        median: s.median,
        studentCount: s.n,
        representative: s.n >= MIN_REPRESENTATIVE,
      };
    });
    return HttpResponse.json({ items });
  }),
];
