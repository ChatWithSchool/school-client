import { apiSlice } from './apiSlice';
import type { List, SchoolEvent } from './types';

/** EventInput בחוזה: אותו גוף ב-POST וב-PUT */
export type EventBody = Omit<SchoolEvent, 'id'>;

export const eventsApi = apiSlice.enhanceEndpoints({ addTagTypes: ['Events'] }).injectEndpoints({
  endpoints: (build) => ({
    listEvents: build.query<List<SchoolEvent>, { from?: string; to?: string } | void>({
      query: (params) => ({ url: '/events', params: params ?? undefined }),
      providesTags: ['Events'],
    }),
    createEvent: build.mutation<{ id: string }, EventBody>({
      query: (body) => ({ url: '/events', method: 'POST', body }),
      invalidatesTags: ['Events'],
    }),
    updateEvent: build.mutation<void, { id: string; body: EventBody }>({
      query: ({ id, body }) => ({ url: `/events/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Events'],
    }),
    deleteEvent: build.mutation<void, string>({
      query: (id) => ({ url: `/events/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Events'],
    }),
  }),
});

export const {
  useListEventsQuery,
  useCreateEventMutation,
  useUpdateEventMutation,
  useDeleteEventMutation,
} = eventsApi;
