import { apiSlice } from './apiSlice';

/** The student fields S07 needs from GET /students/{id} (Student in openapi.yaml). */
export type TransferStudent = {
  id: string;
  firstName: string;
  lastName: string;
  classId: string;
};

/** StudentTransferRequest in openapi.yaml. */
export type StudentTransferInput = {
  studentId: string;
  toClassId: string;
  /** YYYY-MM-DD, not before the start of the school year */
  effectiveDate: string;
  reason?: string;
  /** explicit approval for a class in another grade; without it the server rejects such a move */
  confirmGradeChange?: boolean;
};

/** S07 · moving a student to another class (the class list is listClasses in subjectsAssignmentsApi). */
export const studentTransferApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    getTransferStudent: build.query<TransferStudent, string>({
      query: (studentId) => `/students/${studentId}`,
      providesTags: ['Students'],
    }),
    transferStudent: build.mutation<void, StudentTransferInput>({
      query: ({ studentId, ...body }) => ({
        url: `/students/${studentId}/transfer`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Students', 'Classes'],
    }),
  }),
});

export const { useGetTransferStudentQuery, useTransferStudentMutation } = studentTransferApi;
