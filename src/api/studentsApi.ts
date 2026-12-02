import { apiSlice } from './apiSlice';

/** הורה מקושר, כמו Student.guardians בחוזה */
export interface StudentGuardian {
  name: string;
  relation?: string;
  phone?: string;
  email?: string;
  userId?: string;
}

/** Student מהחוזה, כפי שמחזיר ה-GET המשותף של /students/{id} */
export interface Student {
  id: string;
  firstName: string;
  lastName: string;
  classId: string;
  nationalId: string;
  birthDate?: string;
  address?: string;
  notes?: string;
  status: 'active' | 'inactive';
  tags: string[];
  guardians: StudentGuardian[];
}

/** מה שהטופס שולח ב-POST וב-PUT */
export interface StudentFormPayload {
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
    // GET /students/{id}: עונה ה-handler המשותף (shared/handlers.ts)
    getStudent: build.query<Student, string>({
      query: (id) => `/students/${encodeURIComponent(id)}`,
    }),

    createStudent: build.mutation<Student, StudentFormPayload>({
      query: (body) => ({ url: '/students', method: 'POST', body }),
    }),

    updateStudent: build.mutation<Student, { id: string; body: StudentFormPayload }>({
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
