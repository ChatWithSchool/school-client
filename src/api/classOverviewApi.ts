import { apiSlice } from './apiSlice';

export type ClassOverviewStudent = {
  studentId: string;
  firstName: string;
  lastName: string;
  /** null = no data yet */
  attendancePercent: number | null;
  average: number | null;
  tags: string[];
};

/** ClassOverview in openapi.yaml. homeroomTeacherName is optional and not in the contract yet. */
export type ClassOverview = {
  classId: string;
  name: string;
  grade: string;
  homeroomTeacherId: string | null;
  homeroomTeacherName?: string;
  studentCount: number;
  attendanceMonthPercent: number | null;
  gradeAverage: number | null;
  studentsWithAlert: number;
  students: ClassOverviewStudent[];
};

export const classOverviewApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    getClassOverview: build.query<ClassOverview, string>({
      query: (classId) => `/classes/${classId}/overview`,
      providesTags: ['Classes', 'Attendance', 'Grades'],
    }),
  }),
});

export const { useGetClassOverviewQuery } = classOverviewApi;
