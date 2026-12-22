import { apiSlice } from './apiSlice';

/** GET /students/{id}/grades → StudentGrades ב-openapi.yaml */
export type Trend = 'up' | 'down' | 'flat';

export type SubjectGradeItem = {
  assessmentId: string;
  title: string;
  /** YYYY-MM-DD; null = בלי תאריך */
  date: string | null;
  /** null = עוד לא הוזן (לא אותו דבר כמו 0) */
  score: number | null;
};

export type SubjectFeedback = {
  text: string;
  authorId: string;
  /** שם פרטי ושם משפחה של כותב המשוב. השרת מצרף אותו */
  authorName: string;
  /** date-time */
  createdAt: string;
};

export type SubjectGrades = {
  subjectId: string;
  /** השרת מצרף אותו, כי לתלמיד ולהורה אין גישה ל-GET /subjects */
  subjectName: string;
  /** null = אין עדיין ציונים לחישוב */
  average: number | null;
  /** null = אין מספיק ציונים לחישוב מגמה */
  trend: Trend | null;
  grades: SubjectGradeItem[];
  feedback: SubjectFeedback[];
};

export type StudentGrades = {
  studentId: string;
  /** לכותרת המסך. לתלמיד ולהורה אין גישה ל-GET /students/{id} */
  studentName: string;
  termId: string | null;
  subjects: SubjectGrades[];
};

export type StudentGradesParams = {
  studentId: string;
  /** בלי term = כל השנה */
  term?: string;
};

/** G02 · גיליון ציונים של תלמיד */
export const studentGradesApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    getStudentGrades: build.query<StudentGrades, StudentGradesParams>({
      query: ({ studentId, term }) => ({
        url: `/students/${encodeURIComponent(studentId)}/grades`,
        params: term ? { term } : undefined,
      }),
      providesTags: ['Grades'],
    }),
  }),
});

export const { useGetStudentGradesQuery } = studentGradesApi;
