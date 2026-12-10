import { apiSlice } from './apiSlice';
import type { GradeChange, List } from './types';

/* ===== G05 · סטטיסטיקות והשוואות ===== */

/** GET /assessments/{id}/stats → AssessmentStats */
export type AssessmentStats = {
  assessmentId: string;
  /** כמה ציונים הוזנו (בלי null) */
  count: number;
  average: number | null;
  median: number | null;
  stdDev: number | null;
  /** false כשיש פחות מ-5 תלמידים */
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

export const gradesApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    getGradeHistory: build.query<List<GradeChange>, string>({
      query: (gradeId) => `/grades/${gradeId}/history`,
    }),

    // G05 · מדדים למבחן
    getAssessmentStats: build.query<AssessmentStats, string>({
      query: (assessmentId) => `/assessments/${assessmentId}/stats`,
      providesTags: ['Grades'],
    }),

    // G05 · השוואה בין כיתות
    compareStats: build.query<{ items: ClassComparison[] }, CompareParams>({
      query: ({ classIds, ...rest }) => ({
        url: '/stats/compare',
        params: { ...rest, ...(classIds?.length ? { classIds: classIds.join(',') } : {}) },
      }),
      providesTags: ['Grades'],
    }),
  }),
});

export const { useGetGradeHistoryQuery, useGetAssessmentStatsQuery, useCompareStatsQuery } =
  gradesApi;