import { apiSlice } from './apiSlice';

/** ImportJob in openapi.yaml: the result of validate (status validated) and of commit (committed). */
export type ImportJob = {
  id: string;
  fileName: string;
  status: 'validated' | 'committed' | 'cancelled';
  totalRows: number;
  toCreate: number;
  toUpdate: number;
  /** One entry per problem; `row` is the line in the file (the header is line 1). */
  errors: { row: number; field: string; message: string }[];
  committedAt: string | null;
  createdAt: string;
};

export type ImportFileInput = { fileName: string; csv: string };

/** S05 · importing students from a CSV file: validate first, then commit the valid rows. */
export const studentsImportApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    validateStudentsImport: build.mutation<ImportJob, ImportFileInput>({
      query: (body) => ({ url: '/students/import/validate', method: 'POST', body }),
    }),
    commitStudentsImport: build.mutation<ImportJob, ImportFileInput & { jobId: string }>({
      query: (body) => ({ url: '/students/import/commit', method: 'POST', body }),
      // the students lists (S01 and the class lists) change after an import
      invalidatesTags: ['Students'],
    }),
  }),
});

export const { useValidateStudentsImportMutation, useCommitStudentsImportMutation } =
  studentsImportApi;
