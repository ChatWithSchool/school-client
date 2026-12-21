import { apiSlice } from './apiSlice';

/** GET /assessments/{id}/stats → AssessmentStats */
export type AssessmentStats = {
  assessmentId: string;
  /** כמה ציונים הוזנו (בלי null) */
  count: number;
  average: number | null;
  median: number | null;
  stdDev: number | null;
  /** false כשיש פחות מ-5 ציונים */
  representative: boolean;
};

/** GET /stats/compare → ClassComparisonList.items */
export type ClassComparison = {
  classId: string;
  average: number | null;
  median: number | null;
  studentCount: number;
  representative: boolean;
};

export type CompareParams = {
  assessmentId?: string;
  subjectId?: string;
  classIds?: string[];
  termId?: string;
};

/** G05 · סטטיסטיקות והשוואות */
export const gradeStatsApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    getAssessmentStats: build.query<AssessmentStats, string>({
      query: (assessmentId) => `/assessments/${assessmentId}/stats`,
      providesTags: ['Grades'],
    }),
    compareStats: build.query<{ items: ClassComparison[] }, CompareParams>({
      query: ({ classIds, ...rest }) => ({
        url: '/stats/compare',
        params: { ...rest, ...(classIds?.length ? { classIds: classIds.join(',') } : {}) },
      }),
      providesTags: ['Grades'],
    }),
  }),
});

export const { useGetAssessmentStatsQuery, useCompareStatsQuery } = gradeStatsApi;
