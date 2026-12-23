import { apiSlice } from './apiSlice';

export type SearchResultType = 'student' | 'staff' | 'class';

/** SearchResults in openapi.yaml. */
export type SearchResults = {
  q: string;
  items: { type: SearchResultType; id: string; name: string; detail: string }[];
};

export const searchApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    search: build.query<SearchResults, string>({
      query: (q) => ({ url: '/search', params: { q } }),
      providesTags: ['Students', 'Staff', 'Classes'],
    }),
  }),
});

export const { useSearchQuery } = searchApi;
