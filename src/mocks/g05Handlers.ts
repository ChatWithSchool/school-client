import { http, HttpResponse } from 'msw';
import type { AssessmentStats, ClassComparison } from '../api/gradesApi';
import { authz, err } from './http';
import { shared } from './shared';

/** G05 · סטטיסטיקות והשוואות: מחושב מהנתונים המשותפים. ציון null לא נספר. */

const MIN_REPRESENTATIVE = 5;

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
  return { n, average, median: median(sorted), stdDev };
}

export const g05Handlers = [
  http.get('*/api/assessments/:id/stats', ({ params, request }) => {
    const a = authz(request, 'G05', 'read');
    if (a.res) return a.res;
    const id = String(params.id);
    if (!shared.assessments.some((x) => x.id === id)) return err(404, 'NOT_FOUND', 'המבחן לא נמצא');
    const scores = shared.grades
      .filter((g) => g.assessmentId === id && g.score !== null)
      .map((g) => g.score as number);
    const s = summarize(scores);
    const body: AssessmentStats = {
      assessmentId: id,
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

    const assessments = shared.assessments.filter(
      (x) =>
        (!assessmentId || x.id === assessmentId) &&
        (!subjectId || x.subjectId === subjectId) &&
        (!termId || x.termId === termId) &&
        (!classIds.length || classIds.includes(x.classId)),
    );

    // הציונים של כל כיתה, מכל המבחנים שנבחרו
    const byClass = new Map<string, { studentId: string; score: number }[]>();
    for (const asm of assessments) {
      const rows = shared.grades
        .filter((g) => g.assessmentId === asm.id && g.score !== null)
        .map((g) => ({ studentId: g.studentId, score: g.score as number }));
      byClass.set(asm.classId, [...(byClass.get(asm.classId) ?? []), ...rows]);
    }

    const items: ClassComparison[] = [...byClass.entries()].map(([classId, rows]) => {
      const s = summarize(rows.map((r) => r.score));
      const studentCount = new Set(rows.map((r) => r.studentId)).size;
      return {
        classId,
        average: s.average,
        median: s.median,
        studentCount,
        representative: studentCount >= MIN_REPRESENTATIVE,
      };
    });
    return HttpResponse.json({ items });
  }),
];