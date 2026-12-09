import { useGetMeQuery } from '../../api/authApi';
import { errorMessage } from '../../api/errors';
import {
  useListRolesQuery,
  useListVisibilityQuery,
  type InfoType,
  type RoleSummary,
  type VisibilitySetting,
} from '../../api/rolesApi';
import { ErrorState, ForbiddenState } from '../../components/StateViews';
import { Badge, EmptyState, PageHeader, Table, Tabs, type TableColumn } from '../../components/ui';
import { usePermission } from '../../features/auth/usePermission';

const INFO_LABEL: Record<InfoType, string> = {
  attendance: 'נוכחות',
  grades: 'ציונים',
  notes: 'הערות',
  timetable: 'מערכת שעות',
};

// the server answers 403 when the role has no access to this screen
const is403 = (e: unknown) => (e as { status?: number } | undefined)?.status === 403;

function Visible({ on }: { on: boolean }) {
  return on ? (
    <Badge tone="success" size="S">
      גלוי
    </Badge>
  ) : (
    <Badge tone="neutral" size="S">
      מוסתר
    </Badge>
  );
}

const roleColumns: TableColumn<RoleSummary>[] = [
  { key: 'name', header: 'שם', cell: (r) => r.name },
  {
    key: 'type',
    header: 'סוג',
    cell: (r) =>
      r.builtIn ? (
        <Badge tone="neutral" size="S">
          מובנה
        </Badge>
      ) : (
        <Badge tone="primary" size="S">
          מותאם
        </Badge>
      ),
  },
  { key: 'users', header: 'מספר משתמשים', cell: (r) => r.userCount, numeric: true },
];

const visibilityColumns: TableColumn<VisibilitySetting>[] = [
  { key: 'info', header: 'סוג מידע', cell: (v) => INFO_LABEL[v.infoType] ?? v.infoType },
  { key: 'parent', header: 'הורה', cell: (v) => <Visible on={v.parent} /> },
  { key: 'student', header: 'תלמיד', cell: (v) => <Visible on={v.student} /> },
  { key: 'teacher', header: 'מורה', cell: (v) => <Visible on={v.teacher} /> },
];

export default function Screen() {
  const level = usePermission('A09');
  const { data: me } = useGetMeQuery(undefined);
  // wait for the permissions; without A09 the screen sends no requests
  const skip = !me || !level;
  const roles = useListRolesQuery(undefined, { skip });
  const visibility = useListVisibilityQuery(undefined, { skip });

  if ((me && !level) || is403(roles.error) || is403(visibility.error)) return <ForbiddenState />;

  const rolesTab = roles.isError ? (
    <ErrorState message={errorMessage(roles.error)} onRetry={roles.refetch} />
  ) : (
    <Table
      caption="התפקידים במוסד"
      columns={roleColumns}
      rows={roles.data?.items}
      getRowId={(r) => r.id}
      loading={skip || roles.isLoading}
      empty={
        <EmptyState
          variant="first-use"
          title="אין עדיין תפקידים"
          text="התפקידים של המוסד יופיעו כאן."
        />
      }
    />
  );

  const visibilityTab = visibility.isError ? (
    <ErrorState message={errorMessage(visibility.error)} onRetry={visibility.refetch} />
  ) : (
    <Table
      caption="נראות מידע לפי תפקיד"
      columns={visibilityColumns}
      rows={visibility.data?.items}
      getRowId={(v) => v.id}
      loading={skip || visibility.isLoading}
      empty={
        <EmptyState
          variant="first-use"
          title="אין עדיין הגדרות נראות"
          text="ברירות המחדל יופיעו כאן."
        />
      }
    />
  );

  return (
    <div className="space-y-6">
      <PageHeader title="תפקידים ופרטיות" subtitle="התפקידים במוסד, ומי רואה איזה מידע" />
      <Tabs
        label="תפקידים ופרטיות"
        items={[
          { value: 'roles', label: 'תפקידים', content: rolesTab },
          { value: 'visibility', label: 'נראות מידע', content: visibilityTab },
        ]}
      />
    </div>
  );
}
