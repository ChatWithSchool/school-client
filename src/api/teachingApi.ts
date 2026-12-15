import { apiSlice } from './apiSlice';
import type { List } from './types';

/**
 * One class and subject the signed-in teacher teaches (TeachingCard in openapi.yaml).
 * The server adds className and subjectName, because a teacher has no access to /classes or
 * /subjects. studentCount: the active students of the class (G04, the "28/30" of the graded column).
 */
export type TeachingCard = {
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  openAssessments: number;
  studentsWithoutGrade: number;
  studentCount: number;
};

/**
 * The terms of the year, for the term selector. Fixed here for now. GET /terms is open to every
 * signed-in user and /me/teaching takes its termId (contract), so G08 should load the terms from
 * there; then these and termOf go, and the mock filters by the GET /terms dates.
 */
export const TERMS = [
  { id: 'term-1', name: 'מחצית א׳' },
  { id: 'term-2', name: 'מחצית ב׳' },
];

/** The term of a day: Sept to Jan is the first, Feb to Aug the second. */
export const termOf = (day: Date) =>
  day.getMonth() >= 1 && day.getMonth() <= 7 ? 'term-2' : 'term-1';

export const teachingApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    getMyTeaching: build.query<List<TeachingCard>, { termId?: string } | void>({
      query: (params) => ({ url: '/me/teaching', params: params ?? undefined }),
      providesTags: ['Grades'],
    }),
  }),
});

export const { useGetMyTeachingQuery } = teachingApi;
