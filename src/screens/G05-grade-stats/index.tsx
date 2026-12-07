import { useMemo, useState } from 'react';
import { useListAssessmentsQuery } from '../../api/assessmentsApi';
import { errorMessage } from '../../api/errors';
import {
  useCompareStatsQuery,
  useGetAssessmentStatsQuery,
  type ClassComparison,
} from '../../api/gradesApi';
import { useListClassesQuery, useListSubjectsQuery } from '../../api/subjectsAssignmentsApi';
import { TERMS } from '../../api/teachingApi';
import { ErrorState, ForbiddenState } from '../../components/StateViews';
import {
  EmptyState,
  MetricCard,
  PageHeader,
  Select,
  Table,
  type TableColumn,
} from '../../components/ui';
import { card, cx, text } from '../../styles/recipes';

const fmt = (n: number | null | undefined) => (n == null ? '—' : n.toFixed(1));
const is403 = (e: unknown) => (e as { status?: number } | undefined)?.status === 403;

/** "כל השנה" = בלי סינון לפי מחצית */
const ALL_TERMS = 'all';

export default function GradeStats() {
  const [termId, setTermId] = useState(ALL_TERMS);
  const [assessmentId, setAssessmentId] = useState('');
  const [classIds, setClassIds] = useState<string[]>([]);

  const list = useListAssessmentsQuery();
  // שמות בלבד: מורה מקבלת 403 על /subjects ועל /classes, ואז מוצג המזהה
  const subjects = useListSubjectsQuery();
  const classes = useListClassesQuery();
  const subjectName = (id: string) => subjects.data?.items.find((s) => s.id === id)?.name ?? id;
  const className = (id: string) => classes.data?.items.find((c) => c.id === id)?.name ?? id;

  const term = termId === ALL_TERMS ? undefined : termId;
  const assessments = (list.data?.items ?? []).filter((a) => !term || a.termId === term);
  const selected = assessments.find((a) => a.id === assessmentId);

  const stats = useGetAssessmentStatsQuery(assessmentId, { skip: !assessmentId });
  // משווים את כל הכיתות שנבחנו באותו מקצוע
  const compare = useCompareStatsQuery(
    { subjectId: selected?.subjectId, classIds, termId: term },
    { skip: !selected },
  );

  const classOptions = useMemo(() => {
    if (!selected) return [];
    const ids = [
      ...new Set(
        assessments.filter((a) => a.subjectId === selected.subjectId).map((a) => a.classId),
      ),
    ];
    return ids.map((id) => ({ value: id, label: className(id) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assessments, selected, classes.data]);

  const columns: TableColumn<ClassComparison>[] = [
    { key: 'class', header: 'כיתה', cell: (c) => className(c.classId) },
    { key: 'average', header: 'ממוצע', numeric: true, cell: (c) => fmt(c.average) },
    { key: 'median', header: 'חציון', numeric: true, cell: (c) => fmt(c.median) },
    { key: 'count', header: 'מספר תלמידים', numeric: true, cell: (c) => c.studentCount },
    {
      key: 'representative',
      header: 'מייצג',
      cell: (c) => (c.representative ? 'כן' : 'לא מייצג (פחות מ-5)'),
    },
  ];

  if (is403(list.error) || is403(stats.error) || is403(compare.error)) return <ForbiddenState />;

  const notRepresentative = stats.data && !stats.data.representative;
  // השורה התחתונה בכרטיס: על כמה ציונים החישוב מבוסס (במקום "ללא שינוי")
  const basis = stats.data
    ? `מתוך ${stats.data.count} ציונים${notRepresentative ? ' · לא מייצג' : ''}`
    : '';

  return (
    <div className="space-y-6">
      <PageHeader title="סטטיסטיקות והשוואות" />

      <section aria-label="סינון" className={cx(card, 'flex flex-wrap items-end gap-4')}>
        <Select
          label="מחצית"
          options={[
            { value: ALL_TERMS, label: 'כל השנה' },
            ...TERMS.map((t) => ({ value: t.id, label: t.name })),
          ]}
          value={termId}
          onValueChange={(v) => {
            setTermId(v);
            setAssessmentId('');
            setClassIds([]);
          }}
          className="w-40"
        />
        <Select
          label="מבחן"
          placeholder="בחרי מבחן"
          options={assessments.map((a) => ({
            value: a.id,
            label: `${a.title} · ${subjectName(a.subjectId)} · ${className(a.classId)}`,
          }))}
          value={assessmentId}
          onValueChange={(v) => {
            setAssessmentId(v);
            setClassIds([]);
          }}
          disabled={list.isLoading}
          className="w-80"
        />
        <Select
          multi
          label="כיתות להשוואה"
          placeholder="כל הכיתות"
          options={classOptions}
          value={classIds}
          onValueChange={setClassIds}
          disabled={!selected}
          className="w-64"
        />
      </section>

      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={list.refetch} />}

      {!assessmentId && !list.isError && (
        <EmptyState
          variant="first-use"
          title="בחרי מבחן"
          text="המדדים וההשוואה בין הכיתות יופיעו כאן."
        />
      )}

      {assessmentId && (
        <>
          {stats.isError ? (
            <ErrorState message={errorMessage(stats.error)} onRetry={stats.refetch} />
          ) : (
            <section aria-label="מדדים" className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <MetricCard
                label="ממוצע"
                value={fmt(stats.data?.average)}
                trendText={basis}
                loading={stats.isFetching}
                tone={notRepresentative ? 'warning' : 'neutral'}
              />
              <MetricCard
                label="חציון"
                value={fmt(stats.data?.median)}
                trendText={basis}
                loading={stats.isFetching}
                tone={notRepresentative ? 'warning' : 'neutral'}
              />
              <MetricCard
                label="סטיית תקן"
                value={fmt(stats.data?.stdDev)}
                trendText={basis}
                loading={stats.isFetching}
                tone={notRepresentative ? 'warning' : 'neutral'}
              />
            </section>
          )}

          <section aria-labelledby="compare-title" className="space-y-3">
            <h2 id="compare-title" className={text.h3}>
              השוואה בין כיתות
              {selected && ` · ${subjectName(selected.subjectId)}`}
            </h2>
            {compare.isError ? (
              <ErrorState message={errorMessage(compare.error)} onRetry={compare.refetch} />
            ) : (
              <Table
                caption="השוואה בין כיתות"
                columns={columns}
                rows={compare.data?.items}
                getRowId={(c) => c.classId}
                loading={compare.isFetching}
                empty={
                  <EmptyState
                    variant="first-use"
                    title="אין נתונים להשוואה"
                    text="עוד לא הוזנו ציונים במקצוע הזה."
                  />
                }
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}