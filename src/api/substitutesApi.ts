import { apiSlice } from './apiSlice';
import type { List } from './types';

/** AvailableTeacher in openapi.yaml. */
export type AvailableTeacher = {
  teacherId: string;
  firstName: string;
  lastName: string;
  subjectIds: string[];
  lessonsThatDay: number;
};

/** LessonSubstitution in openapi.yaml. */
export type LessonSubstitution = {
  id: string;
  lessonId: string;
  date: string;
  absentTeacherId: string;
  substituteTeacherId: string;
  assignedBy: string;
};

/** T03: available teachers, and assigning a substitute for one day. */
export const substitutesApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    // date is 'YYYY-MM-DD', slot is the lesson number (1 to 10)
    listAvailableTeachers: build.query<List<AvailableTeacher>, { date: string; slot: string }>({
      query: (params) => ({ url: '/staff/available', params }),
    }),
    assignSubstitute: build.mutation<
      LessonSubstitution,
      { lessonId: string; date: string; substituteTeacherId: string }
    >({
      query: ({ lessonId, ...body }) => ({
        url: `/lessons/${lessonId}/substitute`,
        method: 'POST',
        body,
      }),
    }),
  }),
});

export const { useListAvailableTeachersQuery, useAssignSubstituteMutation } = substitutesApi;
