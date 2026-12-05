import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { errorMessage, fieldErrors } from '../../api/errors';
import {
  useCreateStudentNoteMutation,
  useListStudentNotesQuery,
  type NoteSeverity,
  type NoteType,
  type StudentNote,
} from '../../api/studentNotesApi';
import { Icon } from '../../components/Icon';
import { ErrorState, ForbiddenState } from '../../components/StateViews';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  PageHeader,
  Select,
  Table,
  TextArea,
  useToast,
} from '../../components/ui';
import { canWrite, usePermission } from '../../features/auth/usePermission';
import { pathFor } from '../../routes/screens';
import { btn, text } from '../../styles/recipes';

const TYPE_LABEL: Record<NoteType, string> = {
  positive: 'חיובי',
  discipline: 'משמעת',
  other: 'אחר',
};
const TYPE_TONE: Record<NoteType, 'success' | 'warning' | 'neutral'> = {
  positive: 'success',
  discipline: 'warning',
  other: 'neutral',
};
const SEVERITY_LABEL: Record<NoteSeverity, string> = {
  low: 'נמוכה',
  medium: 'בינונית',
  high: 'גבוהה',
};

const dayAndMonth = new Intl.DateTimeFormat('he-IL', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'Asia/Jerusalem',
});
/** 2026-10-16T08:00:00Z -> 16.10 (the date of the note is its creation date) */
function shortDate(iso: string): string {
  const parts = dayAndMonth.formatToParts(new Date(iso));
  const part = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${part('day')}.${part('month')}`;
}

type Props = {
  /** Set by the student card (S03) when this screen is shown inside its "behavior notes" tab. */
  studentId?: string;
  /** Inside S03: no page header (S03 already has the h1 and the breadcrumbs). */
  embedded?: boolean;
};

/**
 * S06 - behavior notes of one student: the list of notes and the "new note" form.
 * Stand-alone route: /students/s06?student=<id>. Inside S03 it is the "behavior notes" tab.
 */
export default function Screen({ studentId, embedded = false }: Props) {
  const [params] = useSearchParams();
  const id = studentId ?? params.get('student');
  if (!id) {
    return (
      <EmptyState
        variant="first-use"
        title="לא נבחר תלמיד"
        text="הערות התנהגות נפתחות מכרטיס התלמיד."
        action={
          <Link to={pathFor('S01')} className={btn.secondary}>
            לרשימת התלמידים
          </Link>
        }
      />
    );
  }
  // key: switching to another student starts from that student's notes and an empty form
  return <BehaviorNotes key={id} studentId={id} embedded={embedded} />;
}

function BehaviorNotes({ studentId, embedded }: { studentId: string; embedded: boolean }) {
  const toast = useToast();
  const level = usePermission('S06');
  const writable = canWrite(level);
  const { data, isLoading, isError, error, refetch } = useListStudentNotesQuery(studentId);
  const [create, { isLoading: saving, error: saveError }] = useCreateStudentNoteMutation();
  const serverErrors = fieldErrors(saveError);

  const [type, setType] = useState<NoteType | ''>('');
  const [severity, setSeverity] = useState<NoteSeverity | ''>('');
  const [description, setDescription] = useState('');
  const [visibleToParent, setVisibleToParent] = useState(false);
  const [clientErrors, setClientErrors] = useState<{ type?: string; text?: string }>({});
  // stand-alone (S06): the form is always shown. Inside S03 (S03.3): it opens with the add button
  const [formOpen, setFormOpen] = useState(!embedded);

  const formRef = useRef<HTMLFormElement>(null);
  const typeRef = useRef<HTMLButtonElement>(null);

  const goToForm = () => {
    setFormOpen(true);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    typeRef.current?.focus();
  };
  // the form of the embedded version is not in the page until it is opened
  useEffect(() => {
    if (embedded && formOpen) typeRef.current?.focus();
  }, [embedded, formOpen]);

  const reset = () => {
    setType('');
    setSeverity('');
    setDescription('');
    setVisibleToParent(false);
    setClientErrors({});
    if (embedded) setFormOpen(false);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof clientErrors = {};
    if (!type) next.type = 'יש לבחור סוג הערה';
    if (!description.trim()) next.text = 'חובה תיאור';
    setClientErrors(next);
    if (next.type || next.text || !type) return;
    try {
      await create({
        studentId,
        type,
        severity: severity || null,
        text: description.trim(),
        visibleToParent,
      }).unwrap();
      reset();
      toast({ tone: 'success', message: 'ההערה נשמרה' });
    } catch {
      /* the field errors and the message are shown from saveError */
    }
  }

  // the server answers 403 when the role has no access to this screen
  if ((error as { status?: number } | undefined)?.status === 403) return <ForbiddenState />;

  const addButton = writable && !(embedded && formOpen) && (
    <Button icon="trailing" iconName="plus" onClick={goToForm}>
      הוספת הערה
    </Button>
  );

  return (
    <div className="space-y-6">
      {!embedded && (
        <PageHeader
          breadcrumbs={[{ label: 'תלמידים', to: pathFor('S01') }, { label: 'הערות התנהגות' }]}
          title="הערות התנהגות"
          actions={addButton}
        />
      )}

      <Card>
        <h2 className={`${text.h3} mb-4`}>{embedded ? 'הערות התנהגות' : 'רשימה'}</h2>
        {isError ? (
          <ErrorState message={errorMessage(error)} onRetry={refetch} />
        ) : (
          <Table<StudentNote>
            caption="רשימת הערות התנהגות"
            rows={data?.items}
            loading={isLoading}
            getRowId={(row) => row.id}
            empty={
              <EmptyState
                variant="first-use"
                title="עוד לא נרשמו הערות התנהגות"
                text="הערה ראשונה שתתועד תופיע כאן."
              />
            }
            columns={[
              { key: 'date', header: 'תאריך', numeric: true, cell: (row) => shortDate(row.createdAt) },
              {
                key: 'type',
                header: 'סוג',
                cell: (row) => <Badge tone={TYPE_TONE[row.type]}>{TYPE_LABEL[row.type]}</Badge>,
              },
              {
                key: 'severity',
                header: 'חומרה',
                cell: (row) => (row.severity ? SEVERITY_LABEL[row.severity] : '—'),
              },
              {
                key: 'author',
                header: 'נכתב ע"י',
                cell: (row) =>
                  row.authorName ? (
                    <span className="flex items-center gap-2">
                      <Avatar name={row.authorName} size="S" />
                      <span className="text-body-strong">{row.authorName}</span>
                    </span>
                  ) : (
                    '—'
                  ),
              },
              {
                key: 'visible',
                header: 'נראה להורה',
                cell: (row) =>
                  row.visibleToParent ? (
                    <Icon name="check" className="text-success-700" label="כן" />
                  ) : (
                    <span aria-label="לא">—</span>
                  ),
              },
            ]}
          />
        )}
      </Card>

      {embedded && addButton && <div className="flex justify-end">{addButton}</div>}

      {writable && formOpen && (
        <Card>
          <form ref={formRef} onSubmit={submit} noValidate aria-label="הערה חדשה">
            <h2 className={`${text.h3} mb-4`}>הערה חדשה</h2>
            {saveError && !Object.keys(serverErrors).length && (
              <div className="mb-4">
                <ErrorState message={errorMessage(saveError)} />
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              <Select
                label="חומרה"
                placeholder="בחירה"
                value={severity}
                onValueChange={(v) => setSeverity(v as NoteSeverity)}
                error={serverErrors.severity}
                options={(Object.keys(SEVERITY_LABEL) as NoteSeverity[]).map((s) => ({
                  value: s,
                  label: SEVERITY_LABEL[s],
                }))}
              />
              <Select
                ref={typeRef}
                label="סוג"
                required
                placeholder="בחירה"
                value={type}
                onValueChange={(v) => {
                  setType(v as NoteType);
                  setClientErrors((cur) => ({ ...cur, type: undefined }));
                }}
                error={clientErrors.type ?? serverErrors.type}
                options={(Object.keys(TYPE_LABEL) as NoteType[]).map((t) => ({
                  value: t,
                  label: TYPE_LABEL[t],
                }))}
              />
              <TextArea
                className="md:col-span-2"
                label="תיאור"
                required
                rows={3}
                placeholder="הקלידו כאן"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setClientErrors((cur) => ({ ...cur, text: undefined }));
                }}
                error={clientErrors.text ?? serverErrors.text}
              />
              <Checkbox
                className="md:col-span-2"
                label="נראה להורה"
                checked={visibleToParent}
                onCheckedChange={(v) => setVisibleToParent(v === true)}
              />
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="secondary" onClick={reset}>
                {embedded ? 'ביטול' : 'ניקוי'}
              </Button>
              <Button type="submit" disabled={saving}>
                שמירת הערה
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
