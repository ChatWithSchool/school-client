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

/** הורה בגוף ה-POST וה-PUT (Guardian בחוזה). userId שומר את הקישור להורה */
export interface StudentGuardianInput {
  name: string;
  relation?: string;
  phone?: string;
  email?: string;
  userId?: string;
}

/** StudentInput מהחוזה: גוף ה-POST וה-PUT */
export interface StudentInput {
  firstName: string;
  lastName: string;
  nationalId: string;
  birthDate: string;
  classId: string;
  address?: string;
  notes?: string;
  tags: string[];
  guardians: StudentGuardianInput[];
}

/** DuplicateCheck מהחוזה */
export interface DuplicateCheck {
  duplicate: boolean;
  studentId: string | null;
}

export const studentsApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    // GET /students/{id}: עונה ה-handler המשותף (shared/handlers.ts)
    getStudent: build.query<Student, string>({
      query: (id) => `/students/${encodeURIComponent(id)}`,
    }),

    // לפי החוזה: 201 עם { id }
    createStudent: build.mutation<{ id: string }, StudentInput>({
      query: (body) => ({ url: '/students', method: 'POST', body }),
    }),

    // לפי החוזה: 204 בלי גוף
    updateStudent: build.mutation<void, { id: string; body: StudentInput }>({
      query: ({ id, body }) => ({
        url: `/students/${encodeURIComponent(id)}`,
        method: 'PUT',
        body,
      }),
    }),

    checkStudentDuplicate: build.query<DuplicateCheck, string>({
      query: (nationalId) => ({ url: '/students/check-duplicate', params: { nationalId } }),
    }),
  }),
});

export const {
  useGetStudentQuery,
  useCreateStudentMutation,
  useUpdateStudentMutation,
  useLazyCheckStudentDuplicateQuery,
} = studentsApi;
