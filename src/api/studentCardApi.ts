import { apiSlice } from './apiSlice';
import type { List } from './types';

/**
 * The API of the student card (S03), in the shapes of openapi.yaml.
 * The endpoint names start with getStudentCard so they do not clash with other screens.
 *  - GET    /students/{id}              Student          (S03)
 *  - GET    /students/{id}/summary      StudentSummary   (S03)
 *  - POST   /students/{id}/tags         StudentTagList   (S03)
 *  - DELETE /students/{id}/tags/{tag}   StudentTagList   (S03)
 *  - GET    /students/{id}/attendance   StudentAttendance (N02's endpoint, read by the attendance tab)
 *  - GET    /students/{id}/grades       StudentGrades     (G02's endpoint, read by the grades tab)
 */

/** A linked parent (Guardian in the contract). */
export type StudentCardGuardian = {
  name: string;
  relation?: string;
  phone?: string;
  email?: string;
  userId?: string;
};

/** Student in the contract. */
export type StudentCard = {
  id: string;
  firstName: string;
  lastName: string;
  nationalId: string;
  birthDate?: string;
  classId?: string;
  /** The name of the class, or null without a class. */
  className?: string | null;
  guardians?: StudentCardGuardian[];
  address?: string;
  notes?: string;
  tags?: string[];
  status?: 'active' | 'inactive';
};

/** StudentSummary in the contract: the three cards at the top of the card. */
export type StudentCardSummary = {
  studentId: string;
  attendanceMonthPercent: number | null;
  gradeAverage: number | null;
  openNotes: number;
  tags: string[];
};

export type StudentAttendanceStatus = 'present' | 'absent' | 'late';

/** StudentAttendance in the contract. */
export type StudentCardAttendance = {
  studentId: string;
  from: string;
  to: string;
  percent: number | null;
  absences: number;
  lates: number;
  records: {
    date: string;
    period: number | null;
    status: StudentAttendanceStatus;
    note: string | null;
  }[];
};

/** StudentGrades in the contract. */
export type StudentCardGrades = {
  studentId: string;
  studentName: string;
  termId: string | null;
  subjects: {
    subjectId: string;
    subjectName: string;
    average: number | null;
    trend: 'up' | 'down' | 'flat' | null;
    grades: { assessmentId: string; title: string; date: string | null; score: number | null }[];
    feedback: { text: string; authorId: string; authorName: string; createdAt: string }[];
  }[];
};

const studentPath = (id: string) => `/students/${encodeURIComponent(id)}`;

// One cache tag per student: adding or removing a tag refreshes the card, the summary and S01.
const cardTag = (id: string) => ({ type: 'Students' as const, id: `card-${id}` });

export const studentCardApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    // GET /students/{id}
    getStudentCard: build.query<StudentCard, string>({
      query: (id) => studentPath(id),
      providesTags: (_r, _e, id) => [cardTag(id)],
    }),

    // GET /students/{id}/summary
    getStudentCardSummary: build.query<StudentCardSummary, string>({
      query: (id) => `${studentPath(id)}/summary`,
      providesTags: (_r, _e, id) => [cardTag(id)],
    }),

    // GET /students/{id}/attendance (from and to are optional; without them, the server's default)
    getStudentCardAttendance: build.query<
      StudentCardAttendance,
      { id: string; from?: string; to?: string }
    >({
      query: ({ id, from, to }) => ({
        url: `${studentPath(id)}/attendance`,
        params: { ...(from && { from }), ...(to && { to }) },
      }),
    }),

    // GET /students/{id}/grades
    getStudentCardGrades: build.query<StudentCardGrades, string>({
      query: (id) => `${studentPath(id)}/grades`,
    }),

    // POST /students/{id}/tags
    addStudentCardTag: build.mutation<List<string>, { id: string; tag: string }>({
      query: ({ id, tag }) => ({ url: `${studentPath(id)}/tags`, method: 'POST', body: { tag } }),
      invalidatesTags: (_r, _e, { id }) => [cardTag(id), 'Students'],
    }),

    // DELETE /students/{id}/tags/{tag}
    removeStudentCardTag: build.mutation<List<string>, { id: string; tag: string }>({
      query: ({ id, tag }) => ({
        url: `${studentPath(id)}/tags/${encodeURIComponent(tag)}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_r, _e, { id }) => [cardTag(id), 'Students'],
    }),
  }),
});

export const {
  useGetStudentCardQuery,
  useGetStudentCardSummaryQuery,
  useGetStudentCardAttendanceQuery,
  useGetStudentCardGradesQuery,
  useAddStudentCardTagMutation,
  useRemoveStudentCardTagMutation,
} = studentCardApi;
