import { useState } from 'react';
import {
  useCommitStaffImportMutation,
  useValidateStaffImportMutation,
} from '../../api/staffImportApi';
import type { StaffImportRow } from '../../api/staffImportApi';
import { errorMessage } from '../../api/errors';
import { ErrorState, ForbiddenState } from '../../components/StateViews';
import {
  Badge,
  Button,
  FileDropzone,
  PageHeader,
  Stepper,
  Table,
  type TableColumn,
} from '../../components/ui';
import { canWrite, usePermission } from '../../features/auth/usePermission';

const STEPS = ['הורדת תבנית', 'העלאה', 'בדיקה', 'אישור'];
const TEMPLATE_URL = '/templates/staff-import-template.csv';
// placeholder until we know the real limit (open question for the team lead)
const MAX_ROWS = 500;

const STATUS_LABEL: Record<StaffImportRow['status'], string> = {
  new: 'תקין',
  update: 'עדכון',
  error: 'שגיאה',
};
const STATUS_TONE = { new: 'success', update: 'info', error: 'danger' } as const;

const COLUMNS: TableColumn<StaffImportRow>[] = [
  { key: 'row', header: 'שורה', cell: (r) => r.row, numeric: true },
  { key: 'name', header: 'שם', cell: (r) => r.name || '—' },
  { key: 'email', header: 'אימייל', cell: (r) => r.email || '—' },
  {
    key: 'status',
    header: 'סטטוס',
    // the status is also text, not only color
    cell: (r) => (
      <Badge tone={STATUS_TONE[r.status]} size="S">
        {STATUS_LABEL[r.status]}
      </Badge>
    ),
  },
  { key: 'error', header: 'שגיאה', cell: (r) => r.error ?? '—' },
];

// builds a CSV of the failed rows and downloads it; \uFEFF makes Excel show Hebrew correctly
function downloadErrorReport(rows: StaffImportRow[]) {
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = [
    ['שורה', 'שם', 'אימייל', 'שגיאה'].map(cell).join(','),
    ...rows.map((r) => [String(r.row), r.name, r.email, r.error ?? ''].map(cell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'staff-import-errors.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export default function Screen() {
  const level = usePermission('I02');
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [rejectMessage, setRejectMessage] = useState<string | null>(null);
  const [validate, { data: check, isLoading, error, reset }] = useValidateStaffImportMutation();
  const [commit, { data: result, isLoading: committing, error: commitError, reset: resetCommit }] =
    useCommitStaffImportMutation();

  const okRows = check?.rows.filter((r) => r.status !== 'error');
  const errorRows = check?.rows.filter((r) => r.status === 'error');

  // the server answers 403 when the role has no access to this screen
  const status = ((error ?? commitError) as { status?: number } | undefined)?.status;
  if (status === 403) return <ForbiddenState />;

  async function runCheck() {
    if (!file) return;
    try {
      await validate(file).unwrap();
      setStep(3);
    } catch {
      /* shown below from error */
    }
  }

  async function runCommit() {
    if (!file) return;
    try {
      await commit(file).unwrap();
      setStep(4);
    } catch {
      /* shown below from commitError */
    }
  }

  function startOver() {
    reset();
    resetCommit();
    setFile(null);
    setRejectMessage(null);
    setStep(2);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="ייבוא צוות הוראה מקובץ" />
      <Stepper steps={STEPS} current={step} />

      {step === 1 && (
        <section className="space-y-4">
          <p className="text-body text-fg-secondary">
            הורידי את התבנית, מלאי בה את פרטי אנשי הצוות, ואז המשיכי להעלאה.
          </p>
          <div className="flex items-center gap-2">
            <a href={TEMPLATE_URL} download>
              <Button variant="secondary">הורדת תבנית</Button>
            </a>
            <Button onClick={() => setStep(2)}>המשך</Button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-4">
          <FileDropzone
            accept=".csv"
            hint={`CSV בלבד, עד ${MAX_ROWS} שורות`}
            state={file ? 'done' : rejectMessage ? 'error' : 'idle'}
            fileName={file?.name}
            error={rejectMessage ?? undefined}
            onFiles={(files) => {
              setRejectMessage(null);
              setFile(files[0]);
            }}
            onReject={() => {
              setFile(null);
              setRejectMessage('אפשר להעלות קובץ CSV בלבד.');
            }}
          />
          {error && <ErrorState message={errorMessage(error)} onRetry={runCheck} />}
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => setStep(1)}>
              חזרה
            </Button>
            <Button disabled={!file} loading={isLoading} onClick={runCheck}>
              המשך לבדיקה
            </Button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="space-y-4">
          <h2 className="text-h3 text-fg">תוצאות בדיקה</h2>
          <p className="text-body text-fg-secondary">
            {`נבדקו ${check?.totalRows ?? 0} שורות: ${okRows?.length ?? 0} תקינות, ${
              errorRows?.length ?? 0
            } שגויות. שורות שגויות לא ייקלטו.`}
          </p>

          <h3 className="text-body-strong text-fg">שורות תקינות</h3>
          <Table
            caption="שורות תקינות"
            columns={COLUMNS}
            rows={okRows}
            getRowId={(r) => String(r.row)}
            empty={<p className="text-body text-fg-secondary">אין שורות תקינות בקובץ.</p>}
          />

          <h3 className="text-body-strong text-fg">שורות שגויות</h3>
          <Table
            caption="שורות שגויות"
            columns={COLUMNS}
            rows={errorRows}
            getRowId={(r) => String(r.row)}
            empty={<p className="text-body text-fg-secondary">לא נמצאו שגיאות.</p>}
          />

          {commitError && <ErrorState message={errorMessage(commitError)} onRetry={runCommit} />}

          <div className="flex items-center gap-2">
            {canWrite(level) && (
              <Button loading={committing} disabled={!okRows?.length} onClick={runCommit}>
                אשר ויבא שורות תקינות
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={!errorRows?.length}
              onClick={() => errorRows && downloadErrorReport(errorRows)}
            >
              הורד דוח שגיאות
            </Button>
            <Button variant="ghost" onClick={startOver}>
              ביטול
            </Button>
          </div>
        </section>
      )}

      {step === 4 && (
        <section className="space-y-4">
          <h2 className="text-h3 text-fg">הייבוא הסתיים</h2>
          <p role="status" className="text-body text-fg">
            {`נקלטו ${(result?.created ?? 0) + (result?.updated ?? 0)} אנשי צוות, נדחו ${
              result?.failed ?? 0
            }.`}
          </p>
          <Button onClick={startOver}>ייבוא קובץ נוסף</Button>
        </section>
      )}
    </div>
  );
}
