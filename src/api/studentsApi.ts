import { apiSlice } from './apiSlice';

export interface StudentFormRecord {
  id: string;
  firstName: string;
  lastName: string;
  nationalId: string;
  birthDate: string;
  className: string;
  phone: string;
  phoneExtra: string;
  parentEmail: string;
  address: string;
  notes: string;
  tags: string[];
}

export type StudentFormPayload = Omit<StudentFormRecord, 'id'>;

export interface CheckDuplicateParams {
  nationalId?: string;
  parentEmail?: string;
  excludeId?: string;
}

export interface CheckDuplicateResult {
  nationalIdExists: boolean;
  parentEmailExists: boolean;
}

// זמני: עד ש-#32 ימוזג. אחר כך למחוק ולהשתמש ב-useListClassesQuery
export interface ClassDto {
  id: string;
  name: string;
}

export const studentsApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    // זמני: GET /students/{id} שייך ל-S03/A08. כש-A08 (#4) ייכנס ל-dev, למחוק מכאן ולהשתמש במשותף.
    getStudent: build.query<StudentFormRecord, string>({
      query: (id) => `/students/${encodeURIComponent(id)}`,
    }),

    createStudent: build.mutation<StudentFormRecord, StudentFormPayload>({
      query: (body) => ({ url: '/students', method: 'POST', body }),
    }),

    updateStudent: build.mutation<StudentFormRecord, { id: string; body: StudentFormPayload }>({
      query: ({ id, body }) => ({
        url: `/students/${encodeURIComponent(id)}`,
        method: 'PUT',
        body,
      }),
    }),

    checkStudentDuplicate: build.query<CheckDuplicateResult, CheckDuplicateParams>({
      query: (params) => ({ url: '/students/check-duplicate', params }),
    }),

    // זמני: עד ש-#32 ימוזג. אחר כך למחוק ולהשתמש ב-useListClassesQuery
    getClasses: build.query<{ items: ClassDto[] }, void>({
      query: () => '/classes',
    }),
  }),
});

export const {
  useGetStudentQuery,
  useCreateStudentMutation,
  useUpdateStudentMutation,
  useLazyCheckStudentDuplicateQuery,
  useGetClassesQuery,
} = studentsApi;