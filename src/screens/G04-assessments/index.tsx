import { useRef, useState, type FormEvent, type Ref } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  useCreateAssessmentMutation,
  useListAssessmentsQuery,
  useUpdateAssessmentMutation,
  type AssessmentInput,
} from '../../api/assessmentsApi';
import { useGetMeQuery } from '../../api/authApi';
import { errorMessage, fieldErrors } from '../../api/errors';
import { useGetMyTeachingQuery, type TeachingCard } from '../../api/teachingApi';
import type { Assessment } from '../../api/types';
import { ErrorState, ForbiddenState } from '../../components/StateViews';
import {
  Alert,
  Badge,
  Button,
  Card,
  DatePicker,
  EmptyState,
  Modal,
  PageHeader,
  Select,
  Table,
  TextField,
  useToast,
  type BadgeTone,
  type TableColumn,
} from '../../components/ui';
import { canWrite, usePermission } from '../../features/auth/usePermission';
import { pathFor } from '../../routes/screens';

type Kind = Assessment['type'];

const KIND: Record<Kind, { label: string; tone: BadgeTone }> = {
  exam: { label: 'מבחן', tone: 'primary' },
  quiz: { label: 'בוחן', tone: 'neutral' },
  assignment: { label: 'מטלה', tone: 'neutral' },
};
const KIND_OPTIONS = (Object.keys(KIND) as Kind[]).map((k) => ({ value: k, label: KIND[k].label }));

type Form = {
  classId: string;
  title: string;
  type: Kind | '';
  subjectId: string;
  weight: string;
  date: Date | null;
};
const EMPTY: Form = { classId: '', title: '', type: '', subjectId: '', weight: '', date: null };

/** yyyy-mm-dd of the local day, and back. */
const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
/** "10.10": the day and the month, as in the Figma table. */
const shortDate = (s: string) => s.split('-').reverse().slice(0, 2).join('.');

const nameOf = (cards: TeachingCard[], classId: string, subjectId: string) => {
  const c = cards.find((x) => x.classId === classId && x.subjectId === subjectId);
  return [c?.className ?? classId, c?.subjectName ?? subjectId].join(' · ');
};

/** The checks of the form before it is sent; the server checks them again. */
function validate(f: Form) {
  const out: Record<string, string> = {};
  if (!f.classId) out.classId = 'חובה לבחור כיתה';
  if (f.title.trim().length < 2) out.title = 'חובה שם (לפחות 2 תווים)';
  if (!f.type) out.type = 'חובה לבחור סוג';
  if (!f.subjectId) out.subjectId = 'חובה לבחור מקצוע';
  const w = Number(f.weight);
  if (f.weight.trim() && !(Number.isFinite(w) && w >= 0 && w <= 100))
    out.weight = 'משקל בין 0 ל-100';
  return out;
}

/** The state of one form. Creating and editing each have their own, so an edit keeps the draft. */
function useAssessmentForm(initial: () => Form) {
  const [form, setForm] = useState<Form>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const reset = (next: Form) => {
    setForm(next);
    setErrors({});
    setFormError('');
  };
  return { form, setForm, errors, setErrors, formError, setFormError, reset };
}
type FormState = ReturnType<typeof useAssessmentForm>;

/** The fields of an assessment, the same in the create card and in the edit dialog. */
function AssessmentFields({
  state: { form, setForm, errors, setErrors, formError },
  cards,
  locked = false,
  first,
}: {
  state: FormState;
  cards: TeachingCard[];
  /** After grades were entered the assessment stays in its class and subject. */
  locked?: boolean;
  first?: Ref<HTMLButtonElement>;
}) {
  const classOptions = [...new Map(cards.map((c) => [c.classId, c.className ?? c.classId]))].map(
    ([value, label]) => ({ value, label }),
  );
  const subjectOptions = [
    ...new Map(
      cards
        .filter((c) => !form.classId || c.classId === form.classId)
        .map((c) => [c.subjectId, c.subjectName ?? c.subjectId]),
    ),
  ].map(([value, label]) => ({ value, label }));

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors(({ [key]: _, ...rest }) => rest);
  };

  // A Select whose value is not in its options yet (the form opened before /me/teaching
  // answered) sends '' by itself; that is not a choice, and would empty the class and subject.
  const chooseClass = (classId: string) => {
    if (!classId) return;
    const keeps = cards.some((c) => c.classId === classId && c.subjectId === form.subjectId);
    setForm((f) => ({ ...f, classId, subjectId: keeps ? f.subjectId : '' }));
    setErrors(({ classId: _, ...rest }) => rest);
  };

  return (
    <>
      {formError && <ErrorState message={formError} />}
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <Select
          ref={first}
          label="כיתה / קבוצה"
          required
          placeholder="בחירה"
          options={classOptions}
          value={form.classId}
          onValueChange={chooseClass}
          disabled={locked}
          hint={locked ? 'כבר הוזנו ציונים, אי אפשר להחליף כיתה' : undefined}
          error={errors.classId}
        />
        <TextField
          label="שם"
          required
          placeholder="הקלידו כאן"
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          error={errors.title}
        />
        <Select
          label="סוג"
          required
          placeholder="בחירה"
          options={KIND_OPTIONS}
          value={form.type}
          onValueChange={(v) => set('type', v as Kind)}
          error={errors.type}
        />
        <Select
          label="מקצוע"
          required
          placeholder="בחירה"
          options={subjectOptions}
          value={form.subjectId}
          onValueChange={(v) => v && set('subjectId', v)}
          disabled={locked}
          error={errors.subjectId}
        />
        <TextField
          label="משקל %"
          placeholder="הקלידו כאן"
          inputMode="numeric"
          value={form.weight}
          onChange={(e) => set('weight', e.target.value)}
          error={errors.weight}
        />
        <DatePicker
          label="תאריך"
          value={form.date}
          onChange={(d) => set('date', d)}
          error={errors.date}
        />
      </div>
    </>
  );
}

/** G04 · Assessments: the teacher's tests and assignments, and a form to create or edit one. */
export default function Assessments() {
  const level = usePermission('G04');
  const { data: me } = useGetMeQuery();
  const { data, isError, error, refetch } = useListAssessmentsQuery();
  // a teacher chooses only her own classes and subjects (management has no G08)
  const { data: teaching } = useGetMyTeachingQuery(undefined, { skip: level !== 'scoped' });
  const cards = teaching?.items ?? [];

  const [create, { isLoading: creating }] = useCreateAssessmentMutation();
  const [update, { isLoading: updating }] = useUpdateAssessmentMutation();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const first = useRef<HTMLButtonElement>(null);

  const [editing, setEditing] = useState<Assessment | null>(null);
  // from G08 ("מבחן חדש") the class and subject come already chosen
  const createForm = useAssessmentForm(() => ({
    ...EMPTY,
    classId: params.get('classId') ?? '',
    subjectId: params.get('subjectId') ?? '',
  }));
  const editForm = useAssessmentForm(() => EMPTY);
  const [saved, setSaved] = useState<{ id: string; classId: string; subjectId: string } | null>(
    null,
  );

  // the server answers 403; the role's permissions also say so before the list arrives
  if ((error as { status?: number } | undefined)?.status === 403 || (me && !level))
    return <ForbiddenState />;

  // a teacher sees her own assessments, management sees all of them
  const rows = data?.items.filter((a) => level !== 'scoped' || a.teacherId === me?.user.id);
  const writable = canWrite(level) && level === 'scoped';
  const studentsOf = (classId: string) => cards.find((c) => c.classId === classId)?.studentCount;

  // the weights of each class and subject must add up to 100 (before the report cards);
  // only over the whole list: a sum over part of it would warn about a class that is fine
  const complete = data !== undefined && data.items.length >= data.total;
  const sums = new Map<string, { classId: string; subjectId: string; total: number }>();
  for (const a of complete ? (rows ?? []) : []) {
    const key = `${a.classId}|${a.subjectId}`;
    const s = sums.get(key) ?? { classId: a.classId, subjectId: a.subjectId, total: 0 };
    s.total += a.weight ?? 0;
    sums.set(key, s);
  }
  const offWeights = [...sums.values()].filter((s) => s.total !== 100);

  const startNew = () => {
    createForm.reset(EMPTY);
    first.current?.focus();
  };

  const startEdit = (a: Assessment) => {
    setEditing(a);
    editForm.reset({
      classId: a.classId,
      title: a.title,
      type: a.type,
      subjectId: a.subjectId,
      weight: a.weight === undefined ? '' : String(a.weight),
      date: a.date ? fromIso(a.date) : null,
    });
    setSaved(null);
  };

  /** Checks the form and sends it. False when it was not saved: the form shows why. */
  async function submit(state: FormState, send: (body: AssessmentInput) => Promise<void>) {
    const { form } = state;
    const found = validate(form);
    state.setErrors(found);
    state.setFormError('');
    if (Object.keys(found).length) return false;
    try {
      await send({
        title: form.title.trim(),
        type: form.type as Kind,
        classId: form.classId,
        subjectId: form.subjectId,
        date: form.date ? toIso(form.date) : null,
        weight: form.weight.trim() ? Number(form.weight) : undefined,
      });
      return true;
    } catch (err) {
      const fields = fieldErrors(err);
      if (Object.keys(fields).length) state.setErrors(fields);
      else state.setFormError(errorMessage(err));
      return false;
    }
  }

  function onCreate(e: FormEvent) {
    e.preventDefault();
    void submit(createForm, async (body) => {
      const { id } = await create(body).unwrap();
      toast({ tone: 'success', message: 'המבחן נוצר' });
      setSaved({ id, classId: body.classId, subjectId: body.subjectId });
      createForm.reset(EMPTY);
    });
  }

  const saveEdit = (id: string) =>
    submit(editForm, async (body) => {
      await update({ id, ...body }).unwrap();
      toast({ tone: 'success', message: 'השינויים נשמרו' });
      setEditing(null);
    });

  const columns: TableColumn<Assessment>[] = [
    {
      key: 'title',
      header: 'שם',
      cell: (a) => <span className="text-body-strong">{a.title}</span>,
    },
    // the names come from /me/teaching, so only a teacher has them (management: a later task)
    ...(level === 'scoped'
      ? [
          {
            key: 'class',
            header: 'כיתה · מקצוע',
            // until /me/teaching answers there is no name, and an id says nothing
            cell: (a: Assessment) =>
              cards.some((c) => c.classId === a.classId && c.subjectId === a.subjectId)
                ? nameOf(cards, a.classId, a.subjectId)
                : '—',
          },
        ]
      : []),
    {
      key: 'type',
      header: 'סוג',
      cell: (a) => (
        <Badge tone={KIND[a.type].tone} size="S">
          {KIND[a.type].label}
        </Badge>
      ),
      className: 'w-28',
    },
    {
      key: 'date',
      header: 'תאריך',
      cell: (a) => (a.date ? shortDate(a.date) : '—'),
      numeric: true,
      className: 'w-28',
    },
    {
      key: 'weight',
      header: 'משקל',
      cell: (a) => `${a.weight ?? 0}%`,
      numeric: true,
      className: 'w-28',
    },
    {
      key: 'graded',
      header: 'ציונים הוזנו',
      cell: (a) => {
        const total = studentsOf(a.classId);
        return total === undefined ? (a.gradedCount ?? 0) : `${a.gradedCount ?? 0}/${total}`;
      },
      numeric: true,
      className: 'w-28',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="ניהול מבחנים ומטלות"
        actions={
          writable && (
            <Button icon="leading" iconName="plus" onClick={startNew}>
              יצירת חדש
            </Button>
          )
        }
      />

      <Card padding="M" className="space-y-4">
        <h2 className="text-h3 text-fg">רשימה</h2>
        {offWeights.length > 0 && (
          <Alert tone="warning" title="סכום המשקלים צריך להיות 100%">
            <ul>
              {offWeights.map((s) => (
                <li key={`${s.classId}|${s.subjectId}`}>
                  {nameOf(cards, s.classId, s.subjectId)}: כרגע{' '}
                  <span className="num">{s.total}%</span>
                </li>
              ))}
            </ul>
          </Alert>
        )}
        {isError ? (
          <ErrorState message={errorMessage(error)} onRetry={refetch} />
        ) : (
          <Table
            caption="מבחנים ומטלות"
            columns={columns}
            rows={rows}
            getRowId={(a) => a.id}
            onRowClick={writable ? startEdit : undefined}
            empty={<EmptyState title="עוד אין מבחנים" text="מבחן שתיצרי יופיע כאן." />}
            wrapperClassName="-mx-4 -mb-4"
          />
        )}
      </Card>

      {writable && (
        <Card padding="M">
          <form onSubmit={onCreate} noValidate className="space-y-4" aria-labelledby="g04-form">
            <h2 id="g04-form" className="text-h3 text-fg">
              יצירה
            </h2>
            {saved && (
              <Alert tone="success" dismissible onDismiss={() => setSaved(null)}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>המבחן נוצר, ואפשר להזין לו ציונים.</span>
                  <Button
                    size="S"
                    variant="secondary"
                    onClick={() =>
                      navigate(
                        `${pathFor('G01')}?${new URLSearchParams({
                          classId: saved.classId,
                          subjectId: saved.subjectId,
                          assessmentId: saved.id,
                        })}`,
                      )
                    }
                  >
                    להזנת ציונים
                  </Button>
                </div>
              </Alert>
            )}
            <AssessmentFields state={createForm} cards={cards} first={first} />
            <Button type="submit" loading={creating}>
              יצירה
            </Button>
          </form>
        </Card>
      )}

      <Modal
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        title="עריכה"
        size="M"
        confirmLabel="שמירת שינויים"
        confirmLoading={updating}
        onConfirm={() => (editing ? saveEdit(editing.id) : undefined)}
      >
        <div className="space-y-4">
          <AssessmentFields state={editForm} cards={cards} locked={Boolean(editing?.gradedCount)} />
        </div>
      </Modal>
    </div>
  );
}
