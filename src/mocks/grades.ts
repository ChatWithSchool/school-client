import { http, HttpResponse } from 'msw';
import type { GradeChange } from '../api/types';
import { authz, err } from './http';
import { shared } from './shared';
import { STAFF_ID, SUBJECTS } from './shared/people';

/** grade_history is owned by G03, so its data lives here and not in ./shared. */
const gradeHistory: GradeChange[] = [
  {
    id: 'gh-1',
    gradeId: 'grd-asm-1-stu-17',
    studentId: 'stu-17',
    assessmentId: 'asm-1',
    changedBy: STAFF_ID.mathH1,
    changedByName: 'עמית כהן',
    oldScore: 78,
    newScore: 85,
    reason: 'השלמת מבחן',
    createdAt: '2026-10-16T11:20:00.000Z',
  },
  {
    id: 'gh-2',
    gradeId: 'grd-asm-1-stu-17',
    studentId: 'stu-17',
    assessmentId: 'asm-1',
    changedBy: STAFF_ID.mathH1,
    changedByName: 'עמית כהן',
    oldScore: 65,
    newScore: 78,
    reason: 'בדיקת עבודה',
    createdAt: '2026-10-14T09:05:00.000Z',
  },
  {
    id: 'gh-3',
    gradeId: 'grd-asm-2-stu-19',
    studentId: 'stu-19',
    assessmentId: 'asm-2',
    changedBy: STAFF_ID.eng,
    changedByName: 'מור דהן',
    oldScore: 90,
    newScore: 87,
    reason: 'תיקון שגיאת חישוב',
    createdAt: '2026-10-10T15:40:00.000Z',
  },
];

export const gradeHandlers = [
  http.get('*/api/grades/:id/history', ({ params, request }) => {
    const access = authz(request, 'G03', 'read');
    if (access.res) return access.res;
    if (!shared.grades.some((grade) => grade.id === params.id))
      return err(404, 'NOT_FOUND', 'הציון לא נמצא');
    return HttpResponse.json({
      items: gradeHistory
        .filter((change) => change.gradeId === params.id)
        .map((change) => {
          const student = shared.students.find((item) => item.id === change.studentId);
          const assessment = shared.assessments.find((item) => item.id === change.assessmentId);
          return {
            ...change,
            studentName: student ? `${student.firstName} ${student.lastName}` : undefined,
            subjectName: SUBJECTS.find((item) => item.id === assessment?.subjectId)?.name,
          };
        }),
    });
  }),
];
