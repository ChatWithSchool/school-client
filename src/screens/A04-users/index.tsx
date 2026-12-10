import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGetMeQuery } from '../../api/authApi';
import { errorMessage } from '../../api/errors';
import type { RoleKey } from '../../api/types';
import {
  useDeactivateUserMutation,
  useListUsersQuery,
  useUpdateUserRolesMutation,
  type UserAccount,
  type UserStatus,
} from '../../api/usersApi';
import { ErrorState, ForbiddenState } from '../../components/StateViews';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Modal,
  PageHeader,
  SearchField,
  Select,
  Table,
  type BadgeTone,
  type TableColumn,
} from '../../components/ui';
import { canWrite, usePermission } from '../../features/auth/usePermission';

const ROLE_LABEL: Record<RoleKey, string> = {
  management: 'הנהלה',
  coordinator: 'רכז/ת',
  secretary: 'מזכירות',
  homeroom: 'מחנך/ת',
  teacher: 'מורה מקצועי',
  parent: 'הורה',
  student: 'תלמיד',
};
const ROLE_OPTIONS = (Object.keys(ROLE_LABEL) as RoleKey[]).map((k) => ({
  value: k,
  label: ROLE_LABEL[k],
}));

const STATUS: Record<UserStatus, { label: string; tone: BadgeTone }> = {
  active: { label: 'פעיל', tone: 'success' },
  disabled: { label: 'מושבת', tone: 'neutral' },
  invited: { label: 'ממתין', tone: 'info' },
};

const ALL = 'all';
type ErrorArg = Parameters<typeof errorMessage>[0];

export default function Screen() {
  const level = usePermission('A04');
  const writable = canWrite(level);
  const navigate = useNavigate();
  const { data: me } = useGetMeQuery(undefined);

  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [role, setRole] = useState(ALL);
  const [status, setStatus] = useState(ALL);

  // waits until typing stops, so not every key press sends a request
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isError, error, refetch } = useListUsersQuery({
    q: q || undefined,
    role: role === ALL ? undefined : role,
    status: status === ALL ? undefined : status,
    // the server returns 25 rows by default; the screen shows the whole list
    size: 100,
  });

  const [updateRoles] = useUpdateUserRolesMutation();
  const [deactivate] = useDeactivateUserMutation();

  const [roleTarget, setRoleTarget] = useState<UserAccount | null>(null);
  const [newRoles, setNewRoles] = useState<string[]>([]);
  const [roleError, setRoleError] = useState('');
  const [offTarget, setOffTarget] = useState<UserAccount | null>(null);
  const [offError, setOffError] = useState('');

  // the server answers 403 when the role has no access to this screen
  if ((error as { status?: number } | undefined)?.status === 403) return <ForbiddenState />;

  const filtersOn = q !== '' || role !== ALL || status !== ALL;
  const isMe = (u: UserAccount) => me?.user.email === u.email;

  function openRoles(u: UserAccount) {
    setRoleTarget(u);
    setNewRoles(u.roles);
    setRoleError('');
  }

  async function saveRoles(): Promise<boolean> {
    if (!roleTarget) return false;
    if (newRoles.length === 0) {
      setRoleError('יש לבחור לפחות תפקיד אחד');
      return false;
    }
    try {
      await updateRoles({ id: roleTarget.id, roles: newRoles as RoleKey[] }).unwrap();
      return true;
    } catch (e) {
      setRoleError(errorMessage(e as ErrorArg));
      return false;
    }
  }

  async function confirmDeactivate(): Promise<boolean> {
    if (!offTarget) return false;
    try {
      await deactivate(offTarget.id).unwrap();
      return true;
    } catch (e) {
      setOffError(errorMessage(e as ErrorArg));
      return false;
    }
  }

  const columns: TableColumn<UserAccount>[] = [
    { key: 'name', header: 'שם', cell: (u) => `${u.firstName} ${u.lastName}` },
    { key: 'email', header: 'אימייל', cell: (u) => u.email },
    {
      key: 'roles',
      header: 'תפקיד',
      cell: (u) => u.roles.map((r) => ROLE_LABEL[r] ?? r).join(', '),
    },
    {
      key: 'status',
      header: 'סטטוס',
      cell: (u) => (
        <Badge tone={STATUS[u.status].tone} size="S">
          {STATUS[u.status].label}
        </Badge>
      ),
    },
    {
      key: 'lastLogin',
      header: 'כניסה אחרונה',
      cell: (u) => (u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString('he-IL') : '—'),
    },
  ];

  if (writable) {
    columns.push({
      key: 'actions',
      header: 'פעולות',
      cell: (u) => (
        <div className="flex gap-2">
          <Button size="S" variant="secondary" onClick={() => openRoles(u)}>
            שינוי תפקיד
          </Button>
          {/* a manager cannot deactivate themselves (the server blocks it too) */}
          {u.status !== 'disabled' && !isMe(u) && (
            <Button
              size="S"
              variant="ghost"
              onClick={() => {
                setOffTarget(u);
                setOffError('');
              }}
            >
              השבתה
            </Button>
          )}
        </div>
      ),
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="משתמשים"
        subtitle="המשתמשים של המוסד, התפקידים והסטטוס שלהם"
        actions={
          writable ? (
            <Button onClick={() => navigate('/settings/a07')}>הזמנת משתמש</Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <SearchField
          label="חיפוש בשם או אימייל"
          placeholder="חיפוש בשם או אימייל"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-72"
        />
        <Select
          label="תפקיד"
          options={[{ value: ALL, label: 'כל התפקידים' }, ...ROLE_OPTIONS]}
          value={role}
          onValueChange={setRole}
          className="w-48"
        />
        <Select
          label="סטטוס"
          options={[
            { value: ALL, label: 'כל הסטטוסים' },
            { value: 'active', label: 'פעיל' },
            { value: 'disabled', label: 'מושבת' },
            { value: 'invited', label: 'ממתין' },
          ]}
          value={status}
          onValueChange={setStatus}
          className="w-48"
        />
      </div>

      {isError ? (
        <ErrorState message={errorMessage(error)} onRetry={refetch} />
      ) : (
        <Table
          caption="משתמשי המוסד"
          columns={columns}
          rows={data?.items}
          getRowId={(u) => u.id}
          loading={isLoading}
          empty={
            filtersOn ? undefined : (
              <EmptyState variant="first-use" title="אין עדיין משתמשים" text="הזמיני את הראשון." />
            )
          }
        />
      )}

      {data && data.items.length > 0 && (
        <p className="text-body text-fg-secondary">{`מוצגים ${data.items.length} מתוך ${data.total} משתמשים`}</p>
      )}

      <Modal
        open={roleTarget !== null}
        onOpenChange={(o) => {
          if (!o) setRoleTarget(null);
        }}
        title="שינוי תפקיד"
        description={
          roleTarget
            ? `${roleTarget.firstName} ${roleTarget.lastName}: ההרשאות במערכת נקבעות לפי התפקידים. השינוי ייכנס לתוקף בכניסה הבאה של המשתמש.`
            : undefined
        }
        confirmLabel="שמירה"
        onConfirm={saveRoles}
      >
        <Select
          multi
          label="תפקידים"
          options={ROLE_OPTIONS}
          value={newRoles}
          onValueChange={(v) => {
            setNewRoles(v);
            setRoleError('');
          }}
          error={roleError || undefined}
        />
      </Modal>

      <Modal
        open={offTarget !== null}
        onOpenChange={(o) => {
          if (!o) setOffTarget(null);
        }}
        title="השבתת משתמש"
        description={
          offTarget
            ? `להשבית את ${offTarget.firstName} ${offTarget.lastName}? ההשבתה מנתקת מיד את כל הסשנים של המשתמש.`
            : undefined
        }
        confirmLabel="השבתה"
        confirmVariant="danger"
        onConfirm={confirmDeactivate}
      >
        {offError && <Alert tone="danger">{offError}</Alert>}
      </Modal>
    </div>
  );
}
