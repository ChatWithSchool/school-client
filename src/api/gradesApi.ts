import { apiSlice } from './apiSlice';

/** GET /students/{id}/grades → StudentGrades ב-openapi.yaml */
export type Trend = 'up' | 'down' | 'flat';

export type SubjectGradeItem = {
  assessmentId: string;
  title: string;
  /** YYYY-MM-DD; null = בלי תאריך */
  date: string | null;
  /** 0 עד 100; null = עוד לא הוזן (לא אותו דבר כמו 0) */
  score: number | null;
};

export type SubjectFeedback = {
  text: string;
  authorId: string;
  createdAt: string;
};

export type SubjectGrades = {
  subjectId: string;
  /** null = אין עדיין ציונים לחישוב */
  average: number | null;
  /** null = אין מספיק ציונים לחישוב מגמה */
  trend: Trend | null;
  grades: SubjectGradeItem[];
  feedback: SubjectFeedback[];
};

export type StudentGrades = {
  studentId: string;
  termId: string | null;
  subjects: SubjectGrades[];
};

export const gradesApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    // G02 · גיליון ציונים של תלמיד
    getStudentGrades: build.query<StudentGrades, { studentId: string; term?: string }>({
      query: ({ studentId, term }) => ({
        url: `/students/${studentId}/grades`,
        params: term ? { term } : undefined,
      }),
      providesTags: ['Grades'],
    }),

    // G05 - שליפת סטטיסטיקות עבור הערכה ספציפית
    getAssessmentStats: build.query<any, string>({
      query: (assessmentId) => `/assessments/${assessmentId}/stats`,
    }),
  }),
});

export const { useGetStudentGradesQuery, useGetAssessmentStatsQuery } = gradesApi;