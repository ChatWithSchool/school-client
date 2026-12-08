import { apiSlice } from './apiSlice';
import type { Lesson, List, Page, Room } from './types';

/** A lesson before it is saved: the server gives it the id. */
export type LessonInput = Omit<Lesson, 'id'>;

/** The body of POST /lessons/validate. `id` is the lesson being edited, so it is not checked against itself. */
export type LessonValidateInput = LessonInput & { id?: string };

/** LessonValidation in openapi.yaml. */
export type LessonConflictType = 'teacher' | 'class' | 'room' | 'room_inactive';
export type LessonConflict = {
  type: LessonConflictType;
  /** the lesson it overlaps, when there is one */
  lessonId: string | null;
  message: string;
};
export type LessonValidation = { ok: boolean; conflicts: LessonConflict[] };

export const lessonsApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    listLessons: build.query<List<Lesson>, void>({
      query: () => '/lessons',
      providesTags: ['Schedule'],
    }),
    // T02 · the rooms to choose from (GET /rooms is in mocks/shared)
    listLessonRooms: build.query<Page<Room>, void>({
      query: () => '/rooms',
    }),
    validateLesson: build.mutation<LessonValidation, LessonValidateInput>({
      query: (body) => ({ url: '/lessons/validate', method: 'POST', body }),
    }),
    createLesson: build.mutation<{ id: string }, LessonInput>({
      query: (body) => ({ url: '/lessons', method: 'POST', body }),
      invalidatesTags: ['Schedule'],
    }),
    updateLesson: build.mutation<void, Lesson>({
      query: ({ id, ...body }) => ({ url: `/lessons/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Schedule'],
    }),
    deleteLesson: build.mutation<void, string>({
      query: (id) => ({ url: `/lessons/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Schedule'],
    }),
  }),
});

export const {
  useListLessonsQuery,
  useListLessonRoomsQuery,
  useValidateLessonMutation,
  useCreateLessonMutation,
  useUpdateLessonMutation,
  useDeleteLessonMutation,
} = lessonsApi;
