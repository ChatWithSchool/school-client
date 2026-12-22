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

export const teachingApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    /**
     * termId (one of GET /terms): the two counts cover only that term's assessments. Without it
     * they cover the whole year (G03 and G04 read it so). The cards are the same either way.
     */
    getMyTeaching: build.query<List<TeachingCard>, { termId?: string } | void>({
      query: (params) => ({ url: '/me/teaching', params: params ?? undefined }),
      providesTags: ['Grades'],
    }),
  }),
});

export const { useGetMyTeachingQuery } = teachingApi;
