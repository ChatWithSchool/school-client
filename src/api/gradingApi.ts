import { apiSlice } from './apiSlice';

export type WeightEntry = { type: 'exam' | 'quiz' | 'assignment'; percent: number };

export type GradingWeight = {
  id: string;
  gradeLevel: string;
  subjectId: string;
  /** null = the whole school year. */
  termId: string | null;
  weights: WeightEntry[];
};

export type PutGradingWeightsBody = {
  gradeLevel: string;
  subjectId: string;
  termId: string | null;
  weights: WeightEntry[];
};

export const gradingApi = apiSlice
  .enhanceEndpoints({ addTagTypes: ['GradingWeights'] })
  .injectEndpoints({
    endpoints: (build) => ({
      // The contract takes no query parameters: GET returns every record.
      getGradingWeights: build.query<{ items: GradingWeight[] }, void>({
        query: () => '/grading/weights',
        providesTags: ['GradingWeights'],
      }),
      putGradingWeights: build.mutation<void, PutGradingWeightsBody>({
        query: (body) => ({ url: '/grading/weights', method: 'PUT', body }),
        invalidatesTags: ['GradingWeights'],
      }),
    }),
  });

export const { useGetGradingWeightsQuery, usePutGradingWeightsMutation } = gradingApi;
