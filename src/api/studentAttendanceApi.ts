import { apiSlice } from './apiSlice';

export type StudentAttendance = {
  studentId: string;
  from: string;
  to: string;
  percent: number | null;
  absences: number;
  lates: number;
  records: {
    date: string;
    period: number | null;
    status: 'present' | 'absent' | 'late';
    note: string | null;
  }[];
};

export const studentAttendanceApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    getStudentAttendance: build.query<
      StudentAttendance,
      { id: string; from?: string; to?: string }
    >({
      query: ({ id, from, to }) => ({
        url: `/students/${id}/attendance`,
        params: { from, to },
      }),
      providesTags: ['Attendance'],
    }),
  }),
});

export const { useGetStudentAttendanceQuery } =
  studentAttendanceApi;