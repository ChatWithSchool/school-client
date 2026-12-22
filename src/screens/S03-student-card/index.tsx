import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  useAddStudentCardTagMutation,
  useGetStudentCardAttendanceQuery,
  useGetStudentCardGradesQuery,
  useGetStudentCardQuery,
  useGetStudentCardSummaryQuery,
  useRemoveStudentCardTagMutation,
  type StudentAttendanceStatus,
  type StudentCard,
  type StudentCardGrades,
} from '../../api/studentCardApi';
import { useGetMeQuery } from '../../api/authApi';
import { Icon, type IconName } from '../../components/Icon';
import {
  ErrorState,
  ForbiddenState,
  LoadingSkeleton,
  NotFoundState,
} from '../../components/StateViews';
import {
  AttendanceChip,
  Avatar,
  Badge,
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  Select,
  MetricCard,
  Table,
  Tabs,
  Tag,
  TextField,
  useToast,
  type TabItem,
} from '../../components/ui';
import { useAppSelector } from '../../app/hooks';
import { canWrite, usePermission } from '../../features/auth/usePermission';
import { pathFor } from '../../routes/screens';
import { cx, text } from '../../styles/recipes';
import BehaviorNotes from '../S06-behavior-notes';
import { behaviorNotesPath, studentCardPath } from './paths';

/**
 * S03 - student card: header with tags, three summary cards and the tabs
 * details / attendance (S03.1) / grades (S03.2) / behavior notes (S03.3, S06 inside).
 * Route: /students/s03/:id. The active tab is kept in ?tab=.
 * A tab is shown only when the user may read its data (N02, G02, S06), so a hidden tab sends
 * no request. Each tab loads its data only when it is opened.
 */

/** The goal of the attendance card (Figma: "מתחת ליעד של 85%"). */
const ATTENDANCE_TARGET = 85;

// The HTTP status of an RTK Query error (undefined for a network error).
const statusOf = (error: unknown) => (error as { status?: unknown } | undefined)?.status;

// 'YYYY-MM-DD' -> 'dd.MM.yyyy' (or 'dd.MM' when short).
function formatDate(day: string | null | undefined, short = false) {
  if (!day) return '—';
  const [y, m, d] = day.slice(0, 10).split('-');
  return short ? `${d}.${m}` : `${d}.${m}.${y}`;
}

const fullName = (s: Pick<StudentCard, 'firstName' | 'lastName'>) => `${s.firstName} ${s.lastName}`;

// The signed-in user (GET /auth/me): roles and, for a parent, the children.
function useMe() {
  const token = useAppSelector((st) => st.auth.token);
  return useGetMeQuery(undefined, { skip: !token }).data;
}

/** Tags are a tool of the staff: a parent (scoped on S03) sees them but may not change them. */
const STAFF_ROLES = ['management', 'secretary', 'homeroom', 'teacher'];
const isStaff = (roles: string[] | undefined) => !!roles?.some((r) => STAFF_ROLES.includes(r));

// No student in the URL: one child opens their card, several children get a choice.
function ChooseStudent() {
  const me = useMe();
  const navigate = useNavigate();
  const students = me?.user.students ?? [];
  const only = students.length === 1 ? students[0].id : undefined;

  useEffect(() => {
    if (only) navigate(studentCardPath(only), { replace: true });
  }, [only, navigate]);

  if (!me || only) return <LoadingSkeleton rows={6} />;
  if (!students.length)
    return (
      <EmptyState
        title="לא נבחר תלמיד"
        text={
          isStaff(me.user.roles)
            ? 'כרטיס תלמיד נפתח מרשימת התלמידים.'
            : 'לא נמצאו תלמידים שמקושרים לחשבון שלך. אם זו טעות, פני למזכירות.'
        }
      />
    );
  return (
    <Card className="max-w-md">
      <h1 className={cx(text.h2, 'mb-4')}>כרטיס תלמיד</h1>
      <Select
        label="בחירת תלמיד"
        placeholder="בחירה"
        value=""
        onValueChange={(v) => navigate(studentCardPath(v))}
        options={students.map((s) => ({ value: s.id, label: `${s.firstName} ${s.lastName}` }))}
      />
    </Card>
  );
}

// The route of the screen: reads :id and shows the card or the matching state.
export default function Screen() {
  const { id = '' } = useParams();
  // The landing page of a parent is S03, so the route can arrive as '/students/s03/:id' itself
  const hasId = Boolean(id) && !id.startsWith(':');
  const { data, isLoading, isError, error, refetch } = useGetStudentCardQuery(id, {
    skip: !hasId,
  });

  if (!hasId) return <ChooseStudent />;
  if (isLoading) return <LoadingSkeleton rows={6} />;
  if (isError) {
    const status = statusOf(error);
    if (status === 403) return <ForbiddenState />;
    if (status === 404 || status === 400) return <NotFoundState />;
    return <ErrorState message="לא הצלחנו לטעון את כרטיס התלמיד" onRetry={refetch} />;
  }
  if (!data) return <NotFoundState />;
  return <StudentCardView student={data} />;
}

// The whole card of one student.
function StudentCardView({ student }: { student: StudentCard }) {
  const name = fullName(student);
  const canReadAttendance = Boolean(usePermission('N02'));
  const canReadGrades = Boolean(usePermission('G02'));
  const canReadNotes = Boolean(usePermission('S06'));

  const tabs: TabItem[] = [
    {
      value: 'details',
      label: 'פרטים',
      content: <DetailsTab student={student} showAttendance={canReadAttendance} />,
    },
  ];
  if (canReadAttendance)
    tabs.push({ value: 'attendance', label: 'נוכחות', content: <AttendanceTab id={student.id} /> });
  if (canReadGrades)
    tabs.push({ value: 'grades', label: 'ציונים', content: <GradesTab id={student.id} /> });
  if (canReadNotes)
    tabs.push({
      value: 'notes',
      label: 'הערות התנהגות',
      content: <BehaviorNotes studentId={student.id} embedded />,
    });

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: 'תלמידים', to: pathFor('S01') }, { label: name }]} />
      <Header student={student} />
      <Summary id={student.id} />
      <Tabs label="לשוניות כרטיס התלמיד" items={tabs} />
    </div>
  );
}

/* --------------------------------- header --------------------------------- */

// Name, class, tags (added and removed right here) and the actions.
function Header({ student }: { student: StudentCard }) {
  const navigate = useNavigate();
  const name = fullName(student);
  const me = useMe();
  const writable = canWrite(usePermission('S03')) && isStaff(me?.user.roles);
  const canEdit = canWrite(usePermission('S02'));
  const canTransfer = canWrite(usePermission('S07'));
  const canNotes = Boolean(usePermission('S06'));
  // the other screens get the student in ?student=
  const goTo = (screenId: string) => navigate(`${pathFor(screenId)}?student=${student.id}`);

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={name} size="L" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h1 className={text.h1}>{name}</h1>
          <div className="flex flex-wrap items-center gap-2">
            {student.className && <Badge tone="info">{student.className}</Badge>}
            <Tags id={student.id} tags={student.tags ?? []} writable={writable} />
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {canNotes && (
            <Button variant="secondary" onClick={() => navigate(behaviorNotesPath(student.id))}>
              הערות התנהגות
            </Button>
          )}
          {canTransfer && (
            <Button variant="secondary" onClick={() => goTo('S07')}>
              העברת כיתה
            </Button>
          )}
          {canEdit && (
            <Button icon="trailing" iconName="pencil" onClick={() => goTo('S02')}>
              עריכה
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

// The tags of the student: remove with the x, add with a short form.
function Tags({ id, tags, writable }: { id: string; tags: string[]; writable: boolean }) {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [addTag, { isLoading: saving }] = useAddStudentCardTagMutation();
  const [removeTag] = useRemoveStudentCardTagMutation();

  // Closes the form and clears it.
  const close = () => {
    setAdding(false);
    setValue('');
    setFieldError(undefined);
  };

  // Checks the tag as the server does, then sends it.
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const tag = value.trim();
    if (!tag) return setFieldError('חובה תגית');
    if (tag.length > 30) return setFieldError('התגית ארוכה מדי (עד 30 תווים)');
    try {
      await addTag({ id, tag }).unwrap();
      close();
    } catch (err) {
      const details = (err as { data?: { error?: { details?: { message: string }[] } } }).data
        ?.error?.details;
      setFieldError(details?.[0]?.message ?? 'לא הצלחנו להוסיף את התגית');
    }
  };

  // Removes one tag; a failure is shown as a toast.
  const remove = async (tag: string) => {
    try {
      await removeTag({ id, tag }).unwrap();
    } catch {
      toast({ tone: 'danger', message: 'לא הצלחנו להסיר את התגית' });
    }
  };

  return (
    <>
      {tags.map((t) =>
        writable ? <Tag key={t} label={t} onRemove={() => remove(t)} /> : <Tag key={t} label={t} />,
      )}
      {writable && !adding && (
        <Button
          size="S"
          variant="secondary"
          icon="leading"
          iconName="plus"
          onClick={() => setAdding(true)}
        >
          הוספת תגית
        </Button>
      )}
      {writable && adding && (
        <form onSubmit={submit} noValidate className="flex flex-wrap items-start gap-2">
          <TextField
            label="תגית חדשה"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setFieldError(undefined);
            }}
            error={fieldError}
            maxLength={30}
            autoFocus
          />
          <div className="flex gap-2 pt-6">
            <Button type="submit" size="S" loading={saving}>
              הוספה
            </Button>
            <Button type="button" size="S" variant="secondary" onClick={close}>
              ביטול
            </Button>
          </div>
        </form>
      )}
    </>
  );
}

/* --------------------------------- summary -------------------------------- */

// The three cards: attendance this month, grade average and open notes.
function Summary({ id }: { id: string }) {
  const { data, isLoading, isError, refetch } = useGetStudentCardSummaryQuery(id);
  if (isError) return <ErrorState message="לא הצלחנו לטעון את התמצית" onRetry={refetch} />;

  const percent = data?.attendanceMonthPercent ?? null;
  const belowTarget = percent !== null && percent < ATTENDANCE_TARGET;
  return (
    <section aria-label="תמצית" className="grid gap-4 md:grid-cols-3">
      <MetricCard
        label="נוכחות החודש"
        loading={isLoading}
        value={percent === null ? '—' : `${percent}%`}
        tone={belowTarget ? 'warning' : 'neutral'}
        trend={belowTarget ? 'down' : 'none'}
        trendText={
          percent === null
            ? 'אין עדיין נתונים החודש'
            : belowTarget
              ? `מתחת ליעד של ${ATTENDANCE_TARGET}%`
              : 'בהתאם ליעד'
        }
      />
      <MetricCard
        label="ממוצע ציונים"
        loading={isLoading}
        value={data?.gradeAverage ?? '—'}
        trendText={data?.gradeAverage == null ? 'אין עדיין ציונים' : ''}
      />
      <MetricCard
        label="הערות פתוחות"
        loading={isLoading}
        value={data?.openNotes ?? 0}
        trendText={data?.openNotes ? '' : 'אין הערות פתוחות'}
      />
    </section>
  );
}

/* ------------------------------- details tab ------------------------------- */

// Personal details, and the attendance of the last days when the user may read it.
function DetailsTab({
  student,
  showAttendance,
}: {
  student: StudentCard;
  showAttendance: boolean;
}) {
  const guardian = student.guardians?.[0];
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className={showAttendance ? 'lg:col-span-2' : 'lg:col-span-3'}>
        <h2 className={cx(text.h3, 'mb-4')}>פרטים אישיים</h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
          <Field label="שם פרטי" value={student.firstName} />
          <Field label="שם משפחה" value={student.lastName} />
          <Field label="תעודת זהות" value={<span className="num">{student.nationalId}</span>} />
          <Field
            label="תאריך לידה"
            value={<span className="num">{formatDate(student.birthDate)}</span>}
          />
          <Field label="כיתה" value={student.className ?? '—'} />
          <Field label="טלפון הורה" value={<span className="num">{guardian?.phone ?? '—'}</span>} />
          <Field label="כתובת" value={student.address || '—'} />
          <Field
            label="אימייל הורה"
            value={<span className="num">{guardian?.email ?? '—'}</span>}
          />
        </dl>
      </Card>

      {showAttendance && (
        <Card>
          <h2 className={cx(text.h3, 'mb-4')}>נוכחות: 30 ימים אחרונים</h2>
          <AttendanceStrip id={student.id} />
        </Card>
      )}
    </div>
  );
}

// One label and value of the details list.
function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-caption text-fg-secondary">{label}</dt>
      <dd className="text-body-strong text-fg">{value}</dd>
    </div>
  );
}

const DAY_STYLE: Record<StudentAttendanceStatus, { icon: IconName; tone: string; label: string }> =
  {
    present: { icon: 'check', tone: 'bg-success-50 text-success-700', label: 'נוכח' },
    absent: { icon: 'x', tone: 'bg-danger-50 text-danger-700', label: 'נעדר' },
    late: { icon: 'clock', tone: 'bg-warning-50 text-warning-700', label: 'איחור' },
  };

// The query of the attendance tab and the strip (no range: the server's default period).
const useAttendance = (id: string) => useGetStudentCardAttendanceQuery({ id });

// Up to 30 day squares (oldest first), a legend and the absences of the last 10 days.
function AttendanceStrip({ id }: { id: string }) {
  const { data, isLoading, isError, refetch } = useAttendance(id);
  if (isLoading) return <LoadingSkeleton rows={3} />;
  if (isError) return <ErrorState message="לא הצלחנו לטעון את הנוכחות" onRetry={refetch} />;

  const days = (data?.records ?? [])
    .filter((r) => r.period === null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-30);
  if (!days.length) return <p className="text-body text-fg-secondary">עוד לא נרשמה נוכחות.</p>;

  const last10 = days.slice(-10);
  const absences = last10.filter((d) => d.status === 'absent').length;
  return (
    <div className="space-y-4">
      <ul className="grid grid-cols-10 gap-1.5" aria-label="נוכחות בימים האחרונים">
        {days.map((d) => {
          const s = DAY_STYLE[d.status];
          return (
            <li
              key={d.date}
              role="img"
              aria-label={`${formatDate(d.date, true)}: ${s.label}`}
              className={cx('flex h-7 items-center justify-center rounded-md', s.tone)}
            >
              <Icon name={s.icon} size={14} />
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-2">
        <AttendanceChip status="present" size="S" />
        <AttendanceChip status="absent" size="S" />
        <AttendanceChip status="late" size="S" />
      </div>
      <p className="text-body text-fg-secondary">
        {absences} היעדרויות מתוך {last10.length} ימי לימוד אחרונים
      </p>
    </div>
  );
}

/* ----------------------------- S03.1 · attendance ---------------------------- */

type AttendanceRow = {
  id: string;
  date: string;
  lesson: string;
  status: StudentAttendanceStatus;
  note: string;
};

// The totals and the records of the student; an empty tab explains and links to N01.
function AttendanceTab({ id }: { id: string }) {
  const navigate = useNavigate();
  const canMark = canWrite(usePermission('N01'));
  const { data, isLoading, isError, error, refetch } = useAttendance(id);

  if (isError) {
    if (statusOf(error) === 403) return <ForbiddenState />;
    return <ErrorState message="לא הצלחנו לטעון את הנוכחות" onRetry={refetch} />;
  }

  const rows: AttendanceRow[] | undefined = data?.records.map((r) => ({
    id: `${r.date}-${r.period ?? 'day'}`,
    date: formatDate(r.date, true),
    lesson: r.period === null ? 'יום שלם' : `שיעור ${r.period}`,
    status: r.status,
    note: r.note || '—',
  }));

  if (data && !data.records.length)
    return (
      <EmptyState
        title="עוד לא נרשמה נוכחות לתלמיד"
        text="כשהמחנכת או המורים ירשמו נוכחות, היא תופיע כאן."
        action={
          canMark && (
            <Button iconName="plus" icon="leading" onClick={() => navigate(pathFor('N01'))}>
              רישום נוכחות
            </Button>
          )
        }
      />
    );

  return (
    <div className="space-y-6">
      <section aria-label="סיכום נוכחות" className="grid gap-4 md:grid-cols-3">
        <MetricCard label="איחורים" loading={isLoading} value={data?.lates ?? 0} trendText="" />
        <MetricCard
          label="ימי היעדרות"
          loading={isLoading}
          value={data?.absences ?? 0}
          trendText=""
        />
        <MetricCard
          label="אחוז נוכחות"
          loading={isLoading}
          value={data?.percent == null ? '—' : `${data.percent}%`}
          trendText=""
        />
      </section>

      <Card>
        <h2 className={cx(text.h3, 'mb-4')}>פירוט</h2>
        <Table<AttendanceRow>
          caption="פירוט נוכחות של התלמיד"
          rows={rows}
          loading={isLoading}
          getRowId={(row) => row.id}
          columns={[
            { key: 'date', header: 'תאריך', numeric: true, cell: (row) => row.date },
            { key: 'lesson', header: 'שיעור', cell: (row) => row.lesson },
            {
              key: 'status',
              header: 'סטטוס',
              cell: (row) => <AttendanceChip status={row.status} />,
            },
            { key: 'note', header: 'הערה', cell: (row) => row.note },
          ]}
        />
      </Card>
    </div>
  );
}

/* ------------------------------- S03.2 · grades ------------------------------ */

type SubjectRow = StudentCardGrades['subjects'][number];

const TREND: Record<'up' | 'down' | 'flat', { label: string; icon?: IconName; tone: string }> = {
  up: { label: 'עלייה', icon: 'trending-up', tone: 'text-success-700' },
  down: { label: 'ירידה', icon: 'trending-down', tone: 'text-warning-700' },
  flat: { label: 'יציב', tone: 'text-fg-secondary' },
};

// The grades by subject and the teachers' feedback; an empty tab explains and links to G01.
function GradesTab({ id }: { id: string }) {
  const navigate = useNavigate();
  const canGrade = canWrite(usePermission('G01'));
  const { data, isLoading, isError, error, refetch } = useGetStudentCardGradesQuery(id);

  if (isError) {
    if (statusOf(error) === 403) return <ForbiddenState />;
    return <ErrorState message="לא הצלחנו לטעון את הציונים" onRetry={refetch} />;
  }
  if (data && !data.subjects.length)
    return (
      <EmptyState
        title="עוד אין ציונים לתלמיד"
        text="כשהמורים יזינו ציונים, הם יופיעו כאן לפי מקצוע."
        action={
          canGrade && (
            <Button iconName="plus" icon="leading" onClick={() => navigate(pathFor('G01'))}>
              הזנת ציונים
            </Button>
          )
        }
      />
    );

  const feedback = (data?.subjects ?? []).flatMap((s) =>
    s.feedback.map((f) => ({ ...f, subjectName: s.subjectName })),
  );

  return (
    <div className="space-y-6">
      <Card>
        <h2 className={cx(text.h3, 'mb-4')}>ציונים לפי מקצוע</h2>
        <Table<SubjectRow>
          caption="ציוני התלמיד לפי מקצוע"
          rows={data?.subjects}
          loading={isLoading}
          getRowId={(row) => row.subjectId}
          columns={[
            {
              key: 'subject',
              header: 'מקצוע',
              cell: (row) => <span className="text-body-strong">{row.subjectName}</span>,
            },
            {
              key: 'recent',
              header: 'ציונים אחרונים',
              numeric: true,
              cell: (row) =>
                row.grades
                  .filter((g) => g.score !== null)
                  .slice(0, 3)
                  .map((g) => g.score)
                  .join(' · ') || '—',
            },
            {
              key: 'average',
              header: 'ממוצע',
              numeric: true,
              cell: (row) => <span className="text-body-strong">{row.average ?? '—'}</span>,
            },
            {
              key: 'trend',
              header: 'מגמה',
              cell: (row) => {
                if (!row.trend) return '—';
                const t = TREND[row.trend];
                return (
                  <span className={cx('inline-flex items-center gap-1', t.tone)}>
                    {t.icon && <Icon name={t.icon} size={14} />}
                    {t.label}
                  </span>
                );
              },
            },
          ]}
        />
      </Card>

      {feedback.length > 0 && (
        <Card>
          <h2 className={cx(text.h3, 'mb-4')}>משוב מורים</h2>
          <ul className="divide-y divide-line">
            {feedback.map((f, i) => (
              <li
                key={`${f.subjectName}-${f.authorId}-${f.createdAt}-${i}`}
                className="py-3 text-body text-fg"
              >
                <span className="text-body-strong">{f.subjectName}:</span> {f.text}
                <span className="text-caption text-fg-secondary"> · {f.authorName}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
