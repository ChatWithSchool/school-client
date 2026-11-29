import { apiSlice } from './apiSlice';
import type { Page, SchoolClass, Student } from './types';

function isStudentPage(value: unknown): value is Page<Student> {
  if (typeof value !== 'object' || value === null || !('items' in value)) return false;
  if (!Array.isArray(value.items) || !('total' in value) || typeof value.total !== 'number') {
    return false;
  }
  if (!('page' in value) || typeof value.page !== 'number') return false;
  if (!('size' in value) || typeof value.size !== 'number') return false;

  return value.items.every(
    (item) =>
      typeof item === 'object' &&
      item !== null &&
      'id' in item &&
      typeof item.id === 'string' &&
      'firstName' in item &&
      typeof item.firstName === 'string' &&
      'lastName' in item &&
      typeof item.lastName === 'string' &&
      'nationalId' in item &&
      typeof item.nationalId === 'string',
  );
}

export const selectionApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    listClasses: build.query<Page<SchoolClass>, void>({
      query: () => '/classes',
      providesTags: ['Classes'],
    }),
    listStudents: build.query<Student[], { classId: string }>({
      async queryFn({ classId }, _api, _extraOptions, baseQuery) {
        const pageSize = 25;
        const students: Student[] = [];
        let total = Number.POSITIVE_INFINITY;
        let page = 1;

        while (students.length < total) {
          const result = await baseQuery({
            url: '/students',
            params: { class: classId, page, size: pageSize },
          });
          if (result.error) return { error: result.error };
          if (!isStudentPage(result.data)) {
            return {
              error: {
                status: 'CUSTOM_ERROR',
                error: 'GET /students returned an invalid paginated response',
              },
            };
          }

          students.push(...result.data.items);
          total = result.data.total;
          if (students.length < total && result.data.items.length === 0) {
            return {
              error: {
                status: 'CUSTOM_ERROR',
                error: 'GET /students returned an incomplete paginated response',
              },
            };
          }
          page += 1;
        }

        return { data: students };
      },
      providesTags: ['Students'],
    }),
  }),
});

export const { useListClassesQuery, useListStudentsQuery } = selectionApi;
