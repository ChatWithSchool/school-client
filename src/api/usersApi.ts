import { apiSlice } from './apiSlice';
import type { Page, RoleKey } from './types';

export type UserStatus = 'active' | 'disabled' | 'invited';

/** UserAccount in openapi.yaml */
export type UserAccount = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  roles: RoleKey[];
  status: UserStatus;
  lastLoginAt: string | null;
};

export type ListUsersParams = {
  role?: string;
  status?: string;
  q?: string;
  page?: number;
  size?: number;
};

/** A04: the users of the institution. */
export const usersApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    listUsers: build.query<Page<UserAccount>, ListUsersParams | void>({
      query: (params) => ({ url: '/users', params: params ?? undefined }),
      providesTags: ['Users'],
    }),
    updateUserRoles: build.mutation<void, { id: string; roles: RoleKey[] }>({
      query: ({ id, roles }) => ({ url: `/users/${id}`, method: 'PATCH', body: { roles } }),
      invalidatesTags: ['Users'],
    }),
    deactivateUser: build.mutation<void, string>({
      query: (id) => ({ url: `/users/${id}/deactivate`, method: 'POST' }),
      invalidatesTags: ['Users'],
    }),
  }),
});

export const { useListUsersQuery, useUpdateUserRolesMutation, useDeactivateUserMutation } =
  usersApi;
