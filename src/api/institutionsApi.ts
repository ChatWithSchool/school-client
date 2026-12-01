import { apiSlice } from './apiSlice';

/** שכבה אחת בגוף של POST /institutions/{id}/structure (openapi.yaml) */
export type GradeLevelInput = {
  /** ערך השכבה בלי גרש: "ז", "יא" */
  name: string;
  /** המיקום ברשימת השכבות של סוג המוסד, החל מ-1 */
  order: number;
  classCount: number;
  /** שמות כיתות ערוכים. אם חסר, השרת יוצר ז1, ז2... */
  classNames?: string[];
};

export type CreateInstitutionStructureInput = {
  gradeLevels: GradeLevelInput[];
};

export const institutionsApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    createInstitutionStructure: build.mutation<
      { id: string },
      { institutionId: string; body: CreateInstitutionStructureInput }
    >({
      query: ({ institutionId, body }) => ({
        url: `/institutions/${institutionId}/structure`,
        method: 'POST',
        body,
      }),
    }),
  }),
});

export const { useCreateInstitutionStructureMutation } = institutionsApi;
