import { apiSlice } from './apiSlice';
import type { Transcript } from './types';

export const reportsApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    getTranscript: build.query<Transcript, { studentId: string; termId: string }>({
      query: ({ studentId, termId }) => ({
        url: `/reports/transcript/${studentId}`,
        params: { term: termId },
      }),
    }),
  }),
});

export const { useGetTranscriptQuery } = reportsApi;
