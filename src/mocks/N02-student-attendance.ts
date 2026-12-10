import { http, HttpResponse } from 'msw';
import { shared } from './shared';
import { err, userOf } from './http';

export const studentAttendanceHandlers = [
  http.get('*/api/students/:id/attendance', ({ params, request }) => {
    const user = userOf(request);

    if (!user) {
      return err(401, 'UNAUTHENTICATED', 'נדרשת התחברות');
    }

    const studentId = String(params.id);
    const student = shared.students.find((item) => item.id === studentId);

    if (!student) {
      return err(404, 'NOT_FOUND', 'התלמיד לא נמצא');
    }

    const url = new URL(request.url);
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');

    const records = shared.attendance
      .filter((record) => {
        if (record.studentId !== studentId) return false;
        if (from && record.date < from) return false;
        if (to && record.date > to) return false;
        return true;
      })
      .map((record) => ({
        date: record.date,
        period: record.period,
        status: record.status,
        note: null,
      }));

    const absences = records.filter((record) => record.status === 'absent').length;
    const lates = records.filter((record) => record.status === 'late').length;

    return HttpResponse.json({
      studentId,
      from: from ?? '',
      to: to ?? '',
      percent: null,
      absences,
      lates,
      records,
    });
  }),
];