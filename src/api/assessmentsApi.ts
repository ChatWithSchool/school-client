import { apiSlice } from './apiSlice';
import type { Assessment, Page } from './types';

/** What the G04 form sends: the fields of Assessment that the teacher chooses. */
export type AssessmentInput = Pick<
  Assessment,
  'title' | 'type' | 'classId' | 'subjectId' | 'date'
> & {
  weight?: number;
};

/** The server's largest page; MAX_PAGES of them is far more than one institution has. */
const PAGE_SIZE = 100;
const MAX_PAGES = 50;

/**
 * G04 · Assessments. The contract has GET and POST /assessments only; PUT /assessments/{id}
 * (editing, part of v1-lite) is not in it yet, so for now only the mock answers it.
 */
export const assessmentsApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    /**
     * Every assessment, not only the first page: G04 adds up the weights of each class and subject,
     * and a sum over part of the list is wrong (80% when the 20% quiz is on page 2). It asks page
     * after page (100 each, the server's maximum) until it has `total` of them.
     */
    listAssessments: build.query<Page<Assessment>, void>({
      async queryFn(_arg, _api, _extra, baseQuery) {
        const items: Assessment[] = [];
        for (let page = 1; ; page++) {
          const res = await baseQuery(`/assessments?page=${page}&size=${PAGE_SIZE}`);
          if (res.error) return { error: res.error };
          const p = res.data as Page<Assessment>;
          items.push(...p.items);
          // stop after the last page; also when an answer is not the page asked for (the mock
          // has no paging and always answers page 1), and after MAX_PAGES as a safety net
          if (items.length >= p.total || !p.items.length || p.page !== page || page >= MAX_PAGES)
            return { data: { items, total: p.total, page: 1, size: items.length } };
        }
      },
      providesTags: ['Grades'],
    }),
    createAssessment: build.mutation<{ id: string }, AssessmentInput>({
      query: (body) => ({ url: '/assessments', method: 'POST', body }),
      invalidatesTags: ['Grades'],
    }),
    updateAssessment: build.mutation<{ id: string }, AssessmentInput & { id: string }>({
      query: ({ id, ...body }) => ({ url: `/assessments/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Grades'],
    }),
  }),
});

export const { useListAssessmentsQuery, useCreateAssessmentMutation, useUpdateAssessmentMutation } =
  assessmentsApi;
