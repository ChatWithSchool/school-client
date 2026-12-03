import { useEffect, useState } from 'react';
import { useAppSelector } from '../../app/hooks';
import { useGetMeQuery } from '../../api/authApi';
import { useGetGradingWeightsQuery, usePutGradingWeightsMutation } from '../../api/gradingApi';
import { useListTermsQuery } from '../../api/institutionApi';
import { useListClassesQuery, useListSubjectsQuery } from '../../api/subjectsAssignmentsApi';
import type { WeightEntry } from '../../api/gradingApi';
import { errorMessage } from '../../api/errors';
import { canWrite } from '../../features/auth/usePermission';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Select,
  Table,
  TextField,
  type TableColumn,
  useToast,
} from '../../components/ui';
import { ErrorState, ForbiddenState, LoadingSkeleton } from '../../components/StateViews';

const TYPE_LABELS: Record<WeightEntry['type'], string> = {
  exam: 'מבחן',
  quiz: 'בוחן',
  assignment: 'עבודה / מטלה',
};

type WeightRow = { type: WeightEntry['type']; label: string; percent: number };

export default function G06GradeWeights() {
  const toast = useToast();
  const token = useAppSelector((s) => s.auth.token);
  const me = useGetMeQuery(undefined, { skip: !token });
  const permission = me.data?.permissions['G06'];
  const terms = useListTermsQuery(undefined, { skip: !token || !permission });
  const subjects = useListSubjectsQuery(undefined, { skip: !token || !permission });
  const classes = useListClassesQuery(undefined, { skip: !token || !permission });
  const editable = canWrite(permission);

  const [gradeLevel, setGradeLevel] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [termId, setTermId] = useState('');
  const [rows, setRows] = useState<WeightRow[]>([]);
  const [validationError, setValidationError] = useState('');

  const gradeLevels = [...new Set((classes.data?.items ?? []).map((c) => c.grade))].sort((a, b) =>
    a.localeCompare(b, 'he'),
  );
  const gradeOptions = gradeLevels.map((grade) => ({ value: grade, label: `שכבה ${grade}׳` }));
  const availableSubjects = subjects.data?.items ?? [];
  const gradeSubjects = availableSubjects.filter((subject) => subject.grades.includes(gradeLevel));
  const subjectOptions = gradeSubjects.map((subject) => ({
    value: subject.id,
    label: subject.name,
  }));
  const availableTerms = terms.data?.items ?? [];
  const termOptions = availableTerms.map((term) => ({ value: term.id, label: term.name }));

  useEffect(() => {
    const items = terms.data?.items ?? [];
    if (!items.length) return;
    setTermId((current) => (items.some((term) => term.id === current) ? current : items[0].id));
  }, [terms.data]);

  const skip = !gradeLevel || !subjectId || !termId;
  const { data, isLoading, isError, error, refetch } = useGetGradingWeightsQuery(undefined, {
    skip,
  });

  const [putWeights, { isLoading: isSaving }] = usePutGradingWeightsMutation();

  const isClosed = availableTerms.find((term) => term.id === termId)?.status === 'closed';

  useEffect(() => {
    if (!data) return;
    const item = data.items.find(
      (w) => w.gradeLevel === gradeLevel && w.subjectId === subjectId && w.termId === termId,
    );
    if (!item) {
      setRows([]);
      return;
    }
    setRows(
      item.weights.map((w) => ({
        type: w.type,
        label: TYPE_LABELS[w.type],
        percent: w.percent,
      })),
    );
    setValidationError('');
  }, [data, gradeLevel, subjectId, termId]);

  const total = rows.reduce((s, r) => s + r.percent, 0);

  function handleGradeChange(grade: string) {
    setGradeLevel(grade);
    const taught = availableSubjects.some(
      (subject) => subject.id === subjectId && subject.grades.includes(grade),
    );
    if (!taught) setSubjectId('');
  }

  function handleChange(type: WeightEntry['type'], value: string) {
    const num = Math.max(0, Math.min(100, Number(value) || 0));
    setRows((prev) => prev.map((r) => (r.type === type ? { ...r, percent: num } : r)));
    setValidationError('');
  }

  async function handleSave() {
    if (total !== 100) {
      setValidationError(`סכום המשקלים הוא ${total}% – חייב להיות בדיוק 100%`);
      return;
    }
    try {
      await putWeights({
        gradeLevel,
        subjectId,
        termId,
        weights: rows.map(({ type, percent }) => ({ type, percent })),
      }).unwrap();
      toast({ tone: 'success', message: 'המשקלים נשמרו בהצלחה' });
    } catch {
      toast({ tone: 'danger', message: 'שגיאה בשמירת המשקלים' });
    }
  }

  const columns: TableColumn<WeightRow>[] = [
    { key: 'label', header: 'סוג הערכה', cell: (row) => row.label },
    {
      key: 'percent',
      header: 'משקל %',
      numeric: true,
      className: 'w-36',
      cell: (row) =>
        isClosed || !editable ? (
          <span>{row.percent}%</span>
        ) : (
          <TextField
            type="number"
            label="משקל"
            min={0}
            max={100}
            value={String(row.percent)}
            onChange={(e) => handleChange(row.type, e.target.value)}
            className="w-24"
          />
        ),
    },
  ];

  if (!token || me.isLoading) return <LoadingSkeleton />;
  if (me.isError)
    return <ErrorState message={errorMessage(me.error)} onRetry={() => void me.refetch()} />;
  if (!permission) return <ForbiddenState />;
  if (subjects.isError)
    return (
      <ErrorState message={errorMessage(subjects.error)} onRetry={() => void subjects.refetch()} />
    );
  if (terms.isError)
    return <ErrorState message={errorMessage(terms.error)} onRetry={() => void terms.refetch()} />;
  if (classes.isError)
    return (
      <ErrorState message={errorMessage(classes.error)} onRetry={() => void classes.refetch()} />
    );
  if (terms.isLoading || subjects.isLoading || classes.isLoading) return <LoadingSkeleton />;
  if (!availableTerms.length)
    return <EmptyState variant="first-use" title="לא הוגדרו מחציות לשנת הלימודים." text="" />;
  if (!availableSubjects.length)
    return <EmptyState variant="first-use" title="לא הוגדרו מקצועות במערכת." text="" />;
  if (!gradeOptions.length)
    return <EmptyState variant="first-use" title="לא הוגדרו כיתות במערכת." text="" />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="משקלים לציון סופי"
        breadcrumbs={[{ label: 'ציונים' }, { label: 'משקלים לציון סופי' }]}
      />

      <div className="flex flex-wrap gap-4">
        <Select
          label="שכבה"
          options={gradeOptions}
          value={gradeLevel}
          onValueChange={handleGradeChange}
          placeholder="בחרו שכבה"
          className="w-40"
        />
        <Select
          label="מקצוע"
          options={subjectOptions}
          value={subjectId}
          onValueChange={setSubjectId}
          placeholder="בחרו מקצוע"
          className="w-48"
        />
        <Select
          label="מחצית"
          options={termOptions}
          value={termId}
          onValueChange={setTermId}
          className="w-48"
        />
      </div>

      {!skip && isError && (
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      )}

      {skip && (
        <p className="text-body text-fg-secondary">בחרו שכבה, מקצוע ומחצית כדי לראות את המשקלים.</p>
      )}

      {!skip && isLoading && <LoadingSkeleton rows={4} />}

      {!skip && !isLoading && !isError && rows.length === 0 && (
        <EmptyState variant="no-results" title="לא נמצאו משקלים לבחירה זו." text="" />
      )}

      {!skip && !isLoading && !isError && rows.length > 0 && (
        <>
          {isClosed && (
            <Alert tone="info" title="מחצית סגורה">
              המחצית נעולה לעריכה. לא ניתן לשנות משקלים.
            </Alert>
          )}

          <Card padding="M" className="flex flex-col gap-4">
            <p className="text-h3 text-fg">משקלים</p>
            <Table
              caption="טבלת משקלים לציון סופי"
              columns={columns}
              rows={rows}
              getRowId={(r) => r.type}
            />
            <Alert tone="info">סה״כ: {total}%</Alert>
          </Card>

          {validationError && <Alert tone="danger">{validationError}</Alert>}

          {!isClosed && editable && (
            <div className="flex gap-3">
              <Button onClick={handleSave} loading={isSaving}>
                שמור
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
