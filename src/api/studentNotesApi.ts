import { apiSlice } from './apiSlice';
import type { List } from './types';

export type NoteType = 'positive' | 'discipline' | 'other';
export type NoteSeverity = 'low' | 'medium' | 'high';

/** StudentNote in openapi.yaml. authorName is the optional field that was added to the contract. */
export type StudentNote = {
  id: string;
  studentId: string;
  authorId: string;
  authorName?: string;
  type: NoteType;
  /** null when the note has no severity */
  severity: NoteSeverity | null;
  /** the description */
  text: string;
  visibleToParent: boolean;
  /** date-time; the date shown in the list */
  createdAt: string;
};

export type CreateNoteArgs = {
  studentId: string;
  type: NoteType;
  severity?: NoteSeverity | null;
  text: string;
  visibleToParent?: boolean;
};

export const studentNotesApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    /** GET /students/{id}/notes: StudentNoteList, the newest note first (no paging). */
    listStudentNotes: build.query<List<StudentNote>, string>({
      query: (studentId) => `/students/${studentId}/notes`,
      providesTags: (_result, _error, studentId) => [
        { type: 'Students', id: `notes-${studentId}` },
      ],
    }),
    createStudentNote: build.mutation<{ id: string }, CreateNoteArgs>({
      query: ({ studentId, ...body }) => ({
        url: `/students/${studentId}/notes`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, _error, { studentId }) => [
        { type: 'Students', id: `notes-${studentId}` },
      ],
    }),
  }),
});

export const { useListStudentNotesQuery, useCreateStudentNoteMutation } = studentNotesApi;
