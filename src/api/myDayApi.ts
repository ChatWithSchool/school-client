import { apiSlice } from './apiSlice';

/** One lesson of MyDay in openapi.yaml: ids only, without names. */
export type MyDayLesson = {
  lessonId: string;
  period: number;
  classId: string;
  subjectId: string;
  roomId: string | null;
  /** filled when the signed-in teacher is the substitute of this lesson today */
  substituteTeacherId: string | null;
  roomChanged: boolean;
};

/** MyDay in openapi.yaml. */
export type MyDay = {
  date: string;
  isDayOff: boolean;
  dayOffTitle: string | null;
  lessons: MyDayLesson[];
};

/** T06: the lessons of the signed-in teacher today. The server knows who she is from the token. */
export const myDayApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    getMyDay: build.query<MyDay, void>({
      query: () => '/me/today',
    }),
  }),
});

export const { useGetMyDayQuery } = myDayApi;
