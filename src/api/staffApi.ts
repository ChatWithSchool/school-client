import { apiSlice } from './apiSlice';
import type { RoleKey } from './types';

/** StaffProfileDetail.teaching in openapi.yaml: a class and subject the staff member teaches. */
export type StaffTeaching = { subjectId: string; classId: string; hoursPerWeek: number };

/** StaffProfileDetail in openapi.yaml: GET /staff/{id} (I05). */
export type StaffProfileDetail = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  roles: RoleKey[];
  status: 'active' | 'disabled' | 'invited';
  /** 'YYYY-MM-DD' */
  startDate: string | null;
  teaching: StaffTeaching[];
};

/**
 * StaffUpdate in openapi.yaml: PATCH /staff/{id}. Send only what changed (at least one field).
 * A teacher on her own card may send only firstName, lastName and phone.
 */
export type StaffUpdate = Partial<{
  firstName: string;
  lastName: string;
  phone: string;
  startDate: string;
  roles: RoleKey[];
  status: 'active' | 'disabled';
}>;

/** I05 (and I04): one staff member's card. */
export const staffApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    getStaffProfile: build.query<StaffProfileDetail, string>({
      query: (id) => `/staff/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Staff', id }],
    }),
    updateStaff: build.mutation<void, { id: string; body: StaffUpdate }>({
      query: ({ id, body }) => ({ url: `/staff/${id}`, method: 'PATCH', body }),
      // the card, and the staff lists (I04, the teacher pickers) that show the name
      invalidatesTags: ['Staff'],
    }),
  }),
});

export const { useGetStaffProfileQuery, useUpdateStaffMutation } = staffApi;
