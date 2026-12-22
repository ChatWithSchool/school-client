import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useGetMeQuery } from '../../api/authApi';
import { errorMessage, fieldErrors } from '../../api/errors';
import {
  useGetTransferStudentQuery,
  useTransferStudentMutation,
} from '../../api/studentTransferApi';
import { useListClassesQuery } from '../../api/subjectsAssignmentsApi';
import { useAppSelector } from '../../app/hooks';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingSkeleton,
} from '../../components/StateViews';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  DatePicker,
  PageHeader,
  Select,
  TextArea,
} from '../../components/ui';
import { canWrite, usePermission } from '../../features/auth/usePermission';

/** The first day of the school year: an earlier effective date is rejected. */
const YEAR_START = '2026-09-01';

type DoneTransfer = { id: string; from: string; to: string; effectiveDate: string; reason: string };

/** A Date as YYYY-MM-DD in local time. */
function isoDate(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const heDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('he-IL');

export default function StudentTransfer() {
  const token = useAppSelector((s) => s.auth.token);
  const {
    isLoading: loadingMe,
    error: meError,
    refetch: refetchMe,
  } = useGetMeQuery(undefined, { skip: !token });
  const level = usePermission('S07');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // The student comes from ?student=<id> (from S01 or the student card)
  const studentId = params.get('student') ?? '';

  const allowed = Boolean(level) && Boolean(studentId);
  const student = useGetTransferStudentQuery(studentId, { skip: !allowed });
  const classes = useListClassesQuery(undefined, { skip: !allowed });
  const [transfer, { isLoading: saving, error: saveError, reset: resetSave }] =
    useTransferStudentMutation();

  const [toClassId, setToClassId] = useState('');
  const [effectiveDate, setEffectiveDate] = useState<Date | null>(null);
  const [reason, setReason] = useState('');
  const [confirmGrade, setConfirmGrade] = useState(false);
  const [localError, setLocalError] = useState<Partial<Record<string, string>>>({});
  const [done, setDone] = useState<DoneTransfer[]>([]);

  // "still loading" is not "no permission": wait for the user's permissions first
  if (loadingMe) return <LoadingSkeleton rows={6} />;
  if (meError) return <ErrorState message={errorMessage(meError)} onRetry={refetchMe} />;
  if (!level) return <ForbiddenState />;
  if (!studentId)
    return (
      <EmptyState
        title="לא נבחר תלמיד"
        text="בחרו תלמיד מרשימת התלמידים כדי להעביר אותו לכיתה אחרת."
        action={<Button onClick={() => navigate('/students/s01')}>לרשימת התלמידים</Button>}
      />
    );
  if ((student.error as { status?: number } | undefined)?.status === 403) return <ForbiddenState />;
  if (student.isLoading || classes.isLoading) return <LoadingSkeleton rows={6} />;
  if (student.isError || classes.isError || !student.data || !classes.data)
    return (
      <ErrorState
        message={errorMessage(student.error ?? classes.error)}
        onRetry={() => {
          void student.refetch();
          void classes.refetch();
        }}
      />
    );

  const s = student.data;
  const classList = classes.data.items;
  const current = classList.find((c) => c.id === s.classId);
  const target = classList.find((c) => c.id === toClassId);
  const otherGrade = Boolean(current && target && current.grade !== target.grade);
  const writable = canWrite(level);
  const server = fieldErrors(saveError);
  const fieldError = (f: string) => localError[f] ?? server[f];

  function reset() {
    setToClassId('');
    setEffectiveDate(null);
    setReason('');
    setConfirmGrade(false);
    setLocalError({});
    resetSave();
  }

  async function onSubmit() {
    const errors: Record<string, string> = {};
    if (!toClassId) errors.toClassId = 'חובה לבחור כיתה חדשה';
    if (!effectiveDate) errors.effectiveDate = 'חובה לבחור תאריך תחולה';
    else if (isoDate(effectiveDate) < YEAR_START)
      errors.effectiveDate = 'תאריך התחולה לא יכול להיות לפני תחילת השנה';
    if (otherGrade && !confirmGrade) errors.confirmGradeChange = 'יש לאשר העברה לכיתה בשכבה אחרת';
    setLocalError(errors);
    if (Object.keys(errors).length) return;

    const date = isoDate(effectiveDate!);
    try {
      await transfer({
        studentId: s.id,
        toClassId,
        effectiveDate: date,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
        ...(otherGrade ? { confirmGradeChange: true } : {}),
      }).unwrap();
      setDone((prev) => [
        {
          id: `${Date.now()}`,
          from: current?.name ?? '—',
          to: target?.name ?? '—',
          effectiveDate: date,
          reason: reason.trim() || '—',
        },
        ...prev,
      ]);
      reset();
    } catch {
      /* shown below from saveError */
    }
  }

  const name = `${s.firstName} ${s.lastName}`;
  const last = done[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="העברת תלמיד בין כיתות"
        subtitle={name}
        breadcrumbs={[{ label: 'תלמידים', to: '/students/s01' }, { label: 'העברה בין כיתות' }]}
      />

      <Card className="space-y-5">
        <div className="flex items-center gap-3">
          <p className="text-body-strong text-fg">{name}</p>
          <Badge tone="primary">{current?.name ?? '—'}</Badge>
        </div>

        {!writable && (
          <Alert tone="info" title="צפייה בלבד">
            אין לך הרשאה להעביר תלמידים.
          </Alert>
        )}

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <Select
            label="כיתה נוכחית"
            options={current ? [{ value: current.id, label: current.name }] : []}
            value={current?.id}
            disabled
          />
          <Select
            label="כיתה חדשה"
            required
            placeholder="בחרו כיתה"
            options={classList
              .filter((c) => c.id !== s.classId)
              .map((c) => ({ value: c.id, label: c.name }))}
            value={toClassId}
            onValueChange={(v) => {
              setToClassId(v);
              setConfirmGrade(false);
              setLocalError({});
            }}
            error={fieldError('toClassId')}
            disabled={!writable}
          />
          <DatePicker
            label="תאריך תחולה"
            required
            hint={`לא לפני ${heDate(YEAR_START)}`}
            value={effectiveDate}
            onChange={(v) => {
              setEffectiveDate(v);
              setLocalError({});
            }}
            error={fieldError('effectiveDate')}
            disabled={!writable}
          />
        </div>

        <TextArea
          label="סיבה"
          rows={3}
          value={reason}
          maxLength={500}
          onChange={(e) => setReason(e.target.value)}
          placeholder="הסיבה למעבר (לא חובה)"
          disabled={!writable}
        />

        {otherGrade && (
          <div className="space-y-1">
            <Checkbox
              label={`אני מאשר/ת העברה לשכבה אחרת (מ-${current?.grade} ל-${target?.grade})`}
              checked={confirmGrade}
              onCheckedChange={(v) => {
                setConfirmGrade(v === true);
                setLocalError({});
              }}
            />
            {fieldError('confirmGradeChange') && (
              <p className="text-caption text-danger-700" role="alert">
                {fieldError('confirmGradeChange')}
              </p>
            )}
          </div>
        )}

        <Alert tone="info" title="מה יקרה לנוכחות ולציונים עד היום?">
          נוכחות וציונים קיימים נשארים משויכים לכיתה הנוכחית עד תאריך התחולה. מהתאריך שנבחר התלמיד
          שייך לכיתה החדשה בלבד.
        </Alert>

        {saveError && !Object.keys(server).length && (
          <Alert tone="danger">{errorMessage(saveError)}</Alert>
        )}
        {last && (
          <Alert tone="success" title="ההעברה נשמרה" aria-live="polite">
            {`${name} עובר/ת ל-${last.to} מ-${heDate(last.effectiveDate)}.`}
          </Alert>
        )}

        {writable && (
          <div className="flex items-center justify-end gap-3 border-t border-line pt-5">
            <Button variant="secondary" onClick={() => navigate('/students/s01')}>
              בטל
            </Button>
            <Button loading={saving} onClick={onSubmit}>
              אשר העברה
            </Button>
          </div>
        )}
      </Card>

      {done.length > 0 && (
        <Card className="space-y-3">
          <h2 className="text-h3 text-fg">העברות שבוצעו בביקור הנוכחי</h2>
          <ul className="space-y-2">
            {done.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 text-body text-fg">
                <span className="text-body-strong">{`${t.from} ← ${t.to}`}</span>
                <span className="text-fg-secondary">{`מ-${heDate(t.effectiveDate)}`}</span>
                <span className="text-fg-muted">{t.reason}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
