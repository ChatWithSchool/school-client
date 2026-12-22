import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { useGetMeQuery } from '../../api/authApi';
import { errorMessage, fieldErrors } from '../../api/errors';
import {
  useGetStaffProfileQuery,
  useUpdateStaffMutation,
  type StaffProfileDetail,
  type StaffUpdate,
} from '../../api/staffApi';
import { useListClassesQuery, useListSubjectsQuery } from '../../api/subjectsAssignmentsApi';
import { useGetMyTeachingQuery } from '../../api/teachingApi';
import type { RoleKey } from '../../api/types';
import { useAppSelector } from '../../app/hooks';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingSkeleton,
  NotFoundState,
} from '../../components/StateViews';
import {
  Alert,
  Badge,
  Button,
  DatePicker,
  PageHeader,
  Table,
  Tabs,
  TextField,
  useToast,
} from '../../components/ui';
import { usePermission } from '../../features/auth/usePermission';

const ROLE_LABELS: Record<RoleKey, string> = {
  management: 'הנהלה',
  coordinator: 'רכז/ת',
  secretary: 'מזכירות',
  homeroom: 'מחנך/ת',
  teacher: 'מורה',
  parent: 'הורה',
  student: 'תלמיד/ה',
};

const STATUS: Record<
  StaffProfileDetail['status'],
  { label: string; tone: 'success' | 'neutral' | 'warning' }
> = {
  active: { label: 'פעיל/ה', tone: 'success' },
  disabled: { label: 'מושבת/ת', tone: 'neutral' },
  invited: { label: 'הוזמן/ה', tone: 'warning' },
};

const BREADCRUMBS = [{ label: 'צוות' }, { label: 'פרופיל מורה' }];

/** The editable fields of the details form. */
type Form = { firstName: string; lastName: string; phone: string; startDate: string };
type Field = keyof Form;

const PHONE = /^[0-9+\- ]{7,20}$/;

const toForm = (p: StaffProfileDetail): Form => ({
  firstName: p.firstName,
  lastName: p.lastName,
  phone: p.phone ?? '',
  startDate: p.startDate ?? '',
});

/** 'YYYY-MM-DD' as a local Date (for the DatePicker), and back */
const toDate = (d: string) => {
  if (!d) return null;
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day);
};
const fromDate = (d: Date | null) =>
  d
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    : '';

/** 'YYYY-MM-DD' as dd.mm.yyyy */
const showDate = (d: string | null) => (d ? d.split('-').reverse().join('.') : '—');

/** The status of an RTK Query error, e.g. 403 or 404. */
const statusOf = (e: unknown) => (e as { status?: number | string } | undefined)?.status;

export default function TeacherProfileScreen() {
  const { id = '' } = useParams();
  const token = useAppSelector((s) => s.auth.token);
  const { data: me, isLoading: meLoading } = useGetMeQuery(undefined, { skip: !token });
  const level = usePermission('I05');
  const toast = useToast();

  // a teacher ("scoped") sees and edits only her own card, and only her name and phone
  const scoped = level === 'scoped';
  const ownCard = me?.user.id === id;
  const allowed = level === 'full' || (scoped && ownCard);

  const profileQuery = useGetStaffProfileQuery(id, { skip: !allowed || !id });
  // the names of the subjects and classes: management reads the lists (I06, S04); a teacher has
  // no access to them and reads her own classes from /me/teaching (G08), which carries the names
  const subjectsQuery = useListSubjectsQuery(undefined, { skip: level !== 'full' });
  const classesQuery = useListClassesQuery(undefined, { skip: level !== 'full' });
  const myTeachingQuery = useGetMyTeachingQuery(undefined, { skip: !scoped || !ownCard });

  const [updateStaff, { isLoading: saving }] = useUpdateStaffMutation();
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [saveError, setSaveError] = useState<string | null>(null);

  // ===== מצבי מסך =====
  if (meLoading) return <LoadingSkeleton />;
  if (!allowed) return <ForbiddenState />;

  const header = (title: string, profile?: StaffProfileDetail, actions?: ReactNode) => (
    <PageHeader
      title={title}
      breadcrumbs={BREADCRUMBS}
      subtitle={
        profile && (
          <span className="flex flex-wrap items-center gap-2">
            <span>{profile.roles.map((r) => ROLE_LABELS[r] ?? r).join(' · ')}</span>
            <Badge tone={STATUS[profile.status].tone}>{STATUS[profile.status].label}</Badge>
          </span>
        )
      }
      actions={actions}
    />
  );

  if (profileQuery.isLoading)
    return (
      <div className="space-y-6">
        {header('פרופיל מורה')}
        <LoadingSkeleton rows={6} />
      </div>
    );

  if (profileQuery.isError) {
    const status = statusOf(profileQuery.error);
    if (status === 403) return <ForbiddenState />;
    if (status === 404) return <NotFoundState />;
    return (
      <div className="space-y-6">
        {header('פרופיל מורה')}
        <ErrorState
          message={errorMessage(profileQuery.error)}
          onRetry={() => profileQuery.refetch()}
        />
      </div>
    );
  }

  const profile = profileQuery.data;
  if (!profile) return <NotFoundState />;

  const editing = form !== null;
  const canEditStartDate = level === 'full';

  const startEdit = () => {
    setForm(toForm(profile));
    setErrors({});
    setSaveError(null);
  };
  const cancelEdit = () => {
    setForm(null);
    setErrors({});
    setSaveError(null);
  };
  const change = (field: Field, value: string) => {
    setForm((f) => (f ? { ...f, [field]: value } : f));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const save = async () => {
    if (!form) return;
    const found: Partial<Record<Field, string>> = {};
    if (!form.firstName.trim()) found.firstName = 'חובה שם פרטי';
    if (!form.lastName.trim()) found.lastName = 'חובה שם משפחה';
    // the contract has no way to remove a phone (PATCH only sets one), so an emptied phone is an
    // error and not a silent "nothing changed"
    if (!form.phone.trim() && profile.phone) found.phone = 'אי אפשר למחוק טלפון, אפשר רק לעדכן';
    else if (form.phone.trim() && !PHONE.test(form.phone.trim()))
      found.phone = 'מספר טלפון לא תקין';
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }

    // only what changed: PATCH needs at least one field, and a teacher may not send the others
    const before = toForm(profile);
    const body: StaffUpdate = {};
    if (form.firstName.trim() !== before.firstName) body.firstName = form.firstName.trim();
    if (form.lastName.trim() !== before.lastName) body.lastName = form.lastName.trim();
    if (form.phone.trim() && form.phone.trim() !== before.phone) body.phone = form.phone.trim();
    if (canEditStartDate && form.startDate && form.startDate !== before.startDate)
      body.startDate = form.startDate;
    if (!Object.keys(body).length) {
      cancelEdit();
      return;
    }

    try {
      await updateStaff({ id, body }).unwrap();
      setForm(null);
      toast({ tone: 'success', message: 'הפרטים נשמרו' });
    } catch (e) {
      const fields = fieldErrors(e) as Partial<Record<Field, string>>;
      setErrors(fields);
      setSaveError(Object.keys(fields).length ? null : errorMessage(e));
    }
  };

  const actions = editing ? (
    <div className="flex gap-2">
      <Button type="button" variant="secondary" onClick={cancelEdit} disabled={saving}>
        ביטול
      </Button>
      <Button type="button" variant="primary" onClick={save} disabled={saving}>
        {saving ? 'שומרת…' : 'שמירה'}
      </Button>
    </div>
  ) : (
    <Button type="button" variant="primary" onClick={startEdit}>
      עריכה
    </Button>
  );

  // ===== מקצועות וכיתות =====
  const subjectName = (subjectId: string) =>
    subjectsQuery.data?.items.find((s) => s.id === subjectId)?.name ??
    myTeachingQuery.data?.items.find((t) => t.subjectId === subjectId)?.subjectName ??
    '—';
  const className = (classId: string) =>
    classesQuery.data?.items.find((c) => c.id === classId)?.name ??
    myTeachingQuery.data?.items.find((t) => t.classId === classId)?.className ??
    '—';
  const rows = profile.teaching.map((t) => ({
    id: `${t.classId}-${t.subjectId}`,
    subject: subjectName(t.subjectId),
    className: className(t.classId),
    hoursPerWeek: t.hoursPerWeek,
  }));

  const values = form ?? toForm(profile);

  return (
    <div className="space-y-6">
      {header(`${profile.firstName} ${profile.lastName}`, profile, actions)}

      {saveError && (
        <Alert tone="danger" title="השמירה נכשלה">
          {saveError}
        </Alert>
      )}

      <Tabs
        label="פרופיל מורה"
        items={[
          {
            value: 'details',
            label: 'פרטים',
            content: (
              <section className="grid grid-cols-1 gap-6 rounded-lg border border-line bg-surface p-6 md:grid-cols-2">
                <TextField
                  label="שם פרטי"
                  value={values.firstName}
                  readOnly={!editing}
                  error={errors.firstName}
                  onChange={(e) => change('firstName', e.target.value)}
                />
                <TextField
                  label="שם משפחה"
                  value={values.lastName}
                  readOnly={!editing}
                  error={errors.lastName}
                  onChange={(e) => change('lastName', e.target.value)}
                />
                <TextField label="אימייל" value={profile.email} readOnly dir="ltr" />
                <TextField
                  label="טלפון"
                  type="tel"
                  dir="ltr"
                  value={values.phone}
                  readOnly={!editing}
                  error={errors.phone}
                  onChange={(e) => change('phone', e.target.value)}
                />
                {editing && canEditStartDate ? (
                  <DatePicker
                    label="תאריך תחילת עבודה"
                    value={toDate(values.startDate)}
                    error={errors.startDate}
                    onChange={(d) => change('startDate', fromDate(d))}
                  />
                ) : (
                  <TextField
                    label="תאריך תחילת עבודה"
                    value={showDate(profile.startDate)}
                    readOnly
                  />
                )}
              </section>
            ),
          },
          {
            value: 'classes',
            label: 'מקצועות וכיתות',
            content:
              rows.length === 0 ? (
                <EmptyState
                  title="אין שיוכי הוראה"
                  text="השיוך למקצועות ולכיתות נעשה במסך מקצועות ושיוכי הוראה (I06)."
                />
              ) : (
                <Table
                  caption="המקצועות והכיתות של איש הצוות"
                  rows={rows}
                  getRowId={(row) => row.id}
                  columns={[
                    { key: 'subject', header: 'מקצוע', cell: (row) => row.subject },
                    { key: 'className', header: 'כיתה', cell: (row) => row.className },
                    {
                      key: 'hoursPerWeek',
                      header: 'שעות בשבוע',
                      numeric: true,
                      cell: (row) => row.hoursPerWeek,
                    },
                  ]}
                />
              ),
          },
        ]}
      />
    </div>
  );
}
