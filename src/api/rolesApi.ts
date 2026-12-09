import { apiSlice } from './apiSlice';
import type { List } from './types';

/** RoleSummary in openapi.yaml */
export type RoleSummary = {
  id: string;
  key: string;
  name: string;
  /** true = a built-in role, which is never deleted */
  builtIn: boolean;
  userCount: number;
};

export type InfoType = 'attendance' | 'grades' | 'notes' | 'timetable';

/** VisibilitySetting in openapi.yaml */
export type VisibilitySetting = {
  id: string;
  infoType: InfoType;
  parent: boolean;
  student: boolean;
  teacher: boolean;
};

/** A09: the roles of the institution and the information visibility defaults. */
export const rolesApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    listRoles: build.query<List<RoleSummary>, void>({
      query: () => '/roles',
    }),
    listVisibility: build.query<List<VisibilitySetting>, void>({
      query: () => '/settings/visibility',
    }),
  }),
});

export const { useListRolesQuery, useListVisibilityQuery } = rolesApi;
