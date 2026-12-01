import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGetMeQuery } from '../../api/authApi';
import { errorMessage } from '../../api/errors';
import {
  useCommitStudentsImportMutation,
  useValidateStudentsImportMutation,
  type ImportJob,
} from '../../api/studentsImportApi';
import { useAppSelector } from '../../app/hooks';
import { ErrorState, ForbiddenState, LoadingSkeleton } from '../../components/StateViews';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  FileDropzone,
  MetricCard,
  PageHeader,
  Pagination,
  Stepper,
  Table,
  type TableColumn,
} from '../../components/ui';
import { canWrite, usePermission } from '../../features/auth/usePermission';
import {
  MAX_CSV_LENGTH,
  TEMPLATE_CSV,
  errorReportCsv,
  readFileText,
  readStudentRows,
  type CsvStudentRow,
} from './csv';

const STEPS = ['תבנית', 'העלאה', 'בדיקה', 'אישור'];
const PAGE_SIZE = 20;

type CheckRow = CsvStudentRow & { problems: string[] };

/** The file being imported: its text is sent again on commit (the server checks it again). */
type Upload = { fileName: string; csv: string; rows: CsvStudentRow[]; job: ImportJob };

/** Saves text as a file. The BOM makes Excel open the Hebrew correctly. */
function download(fileName: string, text: string) {
  const url = URL.createObjectURL(new Blob(['﻿', text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/** The number of distinct rows with at least one error: the rows that are rejected. */
const rejectedOf = (job: ImportJob) => new Set(job.errors.map((e) => e.row)).size;

const COLUMNS: TableColumn<CheckRow>[] = [
  { key: 'row', header: 'שורה', numeric: true, cell: (r) => r.row },
  {
    key: 'name',
    header: 'שם',
    cell: (r) => {
      const name = `${r.firstName} ${r.lastName}`.trim();
      return (
        <span className="flex items-center gap-2">
          <Avatar name={name || '?'} size="S" />
          <span className="text-body-strong text-fg">{name || '—'}</span>
        </span>
      );
    },
  },
  { key: 'class', header: 'כיתה', cell: (r) => r.className || '—' },
  {
    key: 'status',
    header: 'סטטוס',
    cell: (r) =>
      r.problems.length ? (
        <Badge tone="danger" size="S">
          שגיאה
        </Badge>
      ) : (
        <Badge tone="success" size="S">
          תקין
        </Badge>
      ),
  },
  {
    key: 'error',
    header: 'שגיאה',
    cell: (r) =>
      r.problems.length ? (
        <span className="text-danger-700">{r.problems.join(' · ')}</span>
      ) : (
        <span className="text-fg-muted">—</span>
      ),
  },
];

export default function StudentsImport() {
  const token = useAppSelector((s) => s.auth.token);
  const {
    isLoading: loadingMe,
    error: meError,
    refetch: refetchMe,
  } = useGetMeQuery(undefined, { skip: !token });
  const level = usePermission('S05');
  const navigate = useNavigate();

  const [validate, { error: validateError, reset: resetValidate }] =
    useValidateStudentsImportMutation();
  const [commit, { isLoading: committing, error: commitError, reset: resetCommit }] =
    useCommitStudentsImportMutation();

  const [templateDone, setTemplateDone] = useState(false);
  const [reading, setReading] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [result, setResult] = useState<ImportJob | null>(null);
  const [page, setPage] = useState(1);

  const checkRows = useMemo<CheckRow[]>(() => {
    if (!upload) return [];
    const byRow = new Map<number, string[]>();
    for (const e of upload.job.errors) byRow.set(e.row, [...(byRow.get(e.row) ?? []), e.message]);
    return upload.rows.map((r) => ({ ...r, problems: byRow.get(r.row) ?? [] }));
  }, [upload]);

  const forbidden = [validateError, commitError].some(
    (e) => (e as { status?: number } | undefined)?.status === 403,
  );
  if (loadingMe) return <LoadingSkeleton />;
  if (meError) return <ErrorState message={errorMessage(meError)} onRetry={refetchMe} />;
  if (!level || forbidden) return <ForbiddenState />;
  const writable = canWrite(level);

  function startOver() {
    setUpload(null);
    setResult(null);
    setFileError(null);
    setReading(null);
    setPage(1);
    resetValidate();
    resetCommit();
  }

  async function onFile(file: File) {
    startOver();
    if (file.size > MAX_CSV_LENGTH) {
      setFileError('הקובץ גדול מדי. אפשר לייבא קובץ עד 2MB.');
      return;
    }
    setReading(file.name);
    try {
      // the file is read without blocking the page; the table shows one page at a time
      const csv = await readFileText(file);
      const { rows, missing } = readStudentRows(csv);
      if (missing.length) {
        setFileError(`חסרות עמודות בקובץ: ${missing.join(', ')}. הורידו את התבנית ונסו שוב.`);
        return;
      }
      if (!rows.length) {
        setFileError('אין בקובץ שורות תלמידים.');
        return;
      }
      const job = await validate({ fileName: file.name, csv }).unwrap();
      setUpload({ fileName: file.name, csv, rows, job });
    } catch (e) {
      setFileError(errorMessage(e));
    } finally {
      setReading(null);
    }
  }

  async function onCommit() {
    if (!upload) return;
    try {
      const job = await commit({
        jobId: upload.job.id,
        fileName: upload.fileName,
        csv: upload.csv,
      }).unwrap();
      setResult(job);
    } catch {
      /* shown below from commitError */
    }
  }

  const current = result ? STEPS.length + 1 : upload ? 3 : templateDone ? 2 : 1;
  const pageCount = Math.max(1, Math.ceil(checkRows.length / PAGE_SIZE));
  const shown = checkRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const valid = upload ? upload.job.toCreate + upload.job.toUpdate : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="ייבוא תלמידים מקובץ"
        subtitle="קליטת תלמידים רבים בבת אחת, עם בדיקה לפני האישור"
        breadcrumbs={[{ label: 'תלמידים', to: '/students/s01' }, { label: 'ייבוא מקובץ' }]}
      />

      <Card className="space-y-6">
        <Stepper steps={STEPS} current={current} />

        {!writable && (
          <Alert tone="info" title="צפייה בלבד">
            אין לך הרשאה לייבא תלמידים.
          </Alert>
        )}

        {writable && !upload && !result && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-body text-fg-secondary">
                עמודות הקובץ: שם פרטי, שם משפחה, תעודת זהות, כיתה ותאריך לידה (לא חובה). תעודת זהות
                שכבר קיימת במערכת תעדכן את פרטי התלמיד.
              </p>
              <Button
                variant="secondary"
                icon="leading"
                iconName="download"
                onClick={() => {
                  download('תבנית-ייבוא-תלמידים.csv', TEMPLATE_CSV);
                  setTemplateDone(true);
                }}
              >
                הורדת תבנית
              </Button>
            </div>
            <FileDropzone
              accept=".csv,text/csv"
              hint="קובץ CSV, עד 2MB"
              state={reading ? 'uploading' : fileError ? 'error' : 'idle'}
              fileName={reading ?? undefined}
              progress={reading ? 50 : 0}
              error={fileError ?? undefined}
              onFiles={([f]) => void onFile(f)}
              onReject={() =>
                setFileError('אפשר לייבא רק קובץ CSV. ב-Excel: שמירה בשם, CSV UTF-8.')
              }
            />
          </>
        )}

        {upload && !result && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <MetricCard label="יתווספו" trendText="תלמידים חדשים" value={upload.job.toCreate} />
              <MetricCard
                label="יעודכנו"
                trendText="תעודת הזהות כבר קיימת"
                value={upload.job.toUpdate}
              />
              <MetricCard
                label="יידחו"
                trendText="שורות עם שגיאה, לא ייובאו"
                value={rejectedOf(upload.job)}
                tone={upload.job.errors.length ? 'warning' : 'neutral'}
              />
            </div>

            <Table
              caption={`בדיקת הקובץ ${upload.fileName}`}
              columns={COLUMNS}
              rows={shown}
              getRowId={(r) => String(r.row)}
            />
            {pageCount > 1 && (
              <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />
            )}

            {commitError && <Alert tone="danger">{errorMessage(commitError)}</Alert>}
            {valid === 0 && (
              <Alert tone="warning">אין בקובץ שורות תקינות לייבוא. תקנו את הקובץ והעלו שוב.</Alert>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3">
              <Button variant="ghost" onClick={startOver}>
                ביטול
              </Button>
              <Button
                variant="secondary"
                icon="leading"
                iconName="download"
                disabled={!upload.job.errors.length}
                onClick={() => download('דוח-שגיאות-ייבוא.csv', errorReportCsv(upload.job.errors))}
              >
                הורד דוח שגיאות
              </Button>
              <Button loading={committing} disabled={valid === 0} onClick={onCommit}>
                {`ייבא ${valid} תקינות`}
              </Button>
            </div>
          </>
        )}

        {result && (
          <>
            <Alert tone="success" title="הייבוא הסתיים">
              {`הקובץ ${result.fileName} יובא.`}
            </Alert>
            <div className="grid gap-4 sm:grid-cols-3">
              <MetricCard label="נוספו" trendText="תלמידים חדשים" value={result.toCreate} />
              <MetricCard label="עודכנו" trendText="פרטי תלמידים קיימים" value={result.toUpdate} />
              <MetricCard
                label="נדחו"
                trendText="שורות עם שגיאה"
                value={rejectedOf(result)}
                tone={result.errors.length ? 'warning' : 'neutral'}
              />
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3">
              {result.errors.length > 0 && (
                <Button
                  variant="secondary"
                  icon="leading"
                  iconName="download"
                  onClick={() => download('דוח-שגיאות-ייבוא.csv', errorReportCsv(result.errors))}
                >
                  הורד דוח שגיאות
                </Button>
              )}
              <Button variant="secondary" onClick={startOver}>
                ייבוא קובץ נוסף
              </Button>
              <Button onClick={() => navigate('/students/s01')}>לרשימת התלמידים</Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
