import { apiSlice } from './apiSlice';

// Types follow StaffImportCheck and ImportResult in openapi.yaml.
// The request body is not defined in the contract yet (C-03 writes it),
// so everything about the request lives in this file only.
export type StaffImportRow = {
  row: number;
  name: string;
  email: string;
  status: 'new' | 'update' | 'error';
  error: string | null;
};

export type StaffImportCheck = {
  totalRows: number;
  toCreate: number;
  toUpdate: number;
  rows: StaffImportRow[];
};

export type ImportResult = { created: number; updated: number; failed: number };

function fileBody(file: File) {
  const body = new FormData();
  body.append('file', file);
  return body;
}

export const staffImportApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    validateStaffImport: build.mutation<StaffImportCheck, File>({
      query: (file) => ({ url: '/staff/import/validate', method: 'POST', body: fileBody(file) }),
    }),
    commitStaffImport: build.mutation<ImportResult, File>({
      query: (file) => ({ url: '/staff/import/commit', method: 'POST', body: fileBody(file) }),
      invalidatesTags: ['Staff'],
    }),
  }),
});

export const { useValidateStaffImportMutation, useCommitStaffImportMutation } = staffImportApi;
