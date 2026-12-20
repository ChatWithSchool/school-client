import { useState } from 'react';
import { useListAssessmentsQuery } from '../../api/assessmentsApi';
import { useGetMeQuery } from '../../api/authApi';
import { errorMessage } from '../../api/errors';
import {
  useCompareStatsQuery,
  useGetAssessmentStatsQuery,
  type ClassComparison,
} from '../../api/gradeStatsApi';
import { useListTermsQuery } from '../../api/institutionApi';
import { useListClassesQuery, useListSubjectsQuery } from '../../api/subjectsAssignmentsApi';
import { useGetMyTeachingQuery } from '../../api/teachingApi';
import { ErrorState, ForbiddenState } from '../../components/StateViews';
import {
  EmptyState,
  MetricCard,
  PageHeader,
  Select,
  Table,
  type TableColumn,
} from '../../components/ui';
import { usePermission } from '../../features/auth/usePermission';
import { card, cx, text } from '../../styles/recipes';

const fmt = (n: number | null | undefined) => (n == null ? '—' : n.toFixed(1));

/** "כל השנה" = בלי סינון לפי מחצית */
const ALL_TERMS = 'all';

/** G05 · סטטיסטיקות והשוואות */
export default function GradeStats() {
  const level = usePermission('G05');
  const { data: me } = useGetMeQuery();
  const scoped = level === 'scoped';

  const [termId, setTermId] = useState(ALL_TERMS);
  const [assessmentId, setAssessmentId] = useState('');
  const [classIds, setClassIds] = useState<string[]>([]);

  const list = useListAssessmentsQuery();
  const terms = useListTermsQuery();
  // שמות: הנהלה מ-/subjects ומ-/classes, מורה מהכרטיסים שלה (כמו ב-G04)
  const subjects = useListSubjectsQuery(undefined, { skip: scoped });
  const classes = useListClassesQuery(undefined, { skip: scoped });
  const { data: teaching } = useGetMyTeachingQuery(undefined, { skip: !scoped });
  const cards = teaching?.items ?? [];
  const subjectName = (id: string) =>
    subjects.data?.items.find((s) => s.id === id)?.name ??
    cards.find((c) => c.subjectId === id)?.subjectName ??
    id;
  const className = (id: string) =>
    classes.data?.items.find((c) => c.id === id)?.name ??
    cards.find((c) => c.classId === id)?.className ??
    id;

  const term = termId === ALL_TERMS ? undefined : termId;
  // מורה רואה רק את המבחנים שלה, הנהלה את כולם
  const mine = (list.data?.items ?? []).filter((a) => !scoped || a.teacherId === me?.user.id);
  const assessments = mine.filter((a) => !term || a.termId === term);
  const selected = assessments.find((a) => a.id === assessmentId);

  const stats = useGetAssessmentStatsQuery(assessmentId, { skip: !assessmentId });
  // משווים את כל הכיתות שנבחנו באותו מקצוע
  const compare = useCompareStatsQuery(
    { subjectId: selected?.subjectId, classIds, termId: term },
    { skip: !selected },
  );

  // אין הרשאה למסך עצמו
  if ((list.error as { status?: number } | undefined)?.status === 403 || (me && !level))
    return <ForbiddenState />;

  // הכיתות שנבחנו במקצוע של המבחן (של המורה בלבד, כי הרשימה כבר מסוננת)
  const classOptions = selected
    ? [
        ...new Set(
          assessments.filter((a) => a.subjectId === selected.subjectId).map((a) => a.classId),
        ),
      ].map((id) => ({ value: id, label: className(id) }))
    : [];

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

  const notRepresentative = stats.data && !stats.data.representative;
  // השורה התחתונה בכרטיס: על כמה ציונים החישוב מבוסס
  const basis = stats.data
    ? `מתוך ${stats.data.count} ציונים${notRepresentative ? ' · לא מייצג' : ''}`
    : '';
  // אצל מורה הסינון תלוי ב-me, אז לא קובעים "אין מבחנים" לפני שהוא חזר
  const ready = list.data !== undefined && (!scoped || me !== undefined);
  // אין מבחנים בכלל, לעומת יש מבחנים אבל לא במחצית שנבחרה
  const noAssessments = ready && mine.length === 0;
  const noTermAssessments = ready && mine.length > 0 && assessments.length === 0;

  return (
    <div className="space-y-6">
      <PageHeader title="סטטיסטיקות והשוואות" />

      <section aria-label="סינון" className={cx(card, 'flex flex-wrap items-end gap-4')}>
        <Select
          label="מחצית"
          options={[
            { value: ALL_TERMS, label: 'כל השנה' },
            ...(terms.data?.items ?? []).map((t) => ({ value: t.id, label: t.name })),
          ]}
          value={termId}
          onValueChange={(v) => {
            setTermId(v);
            setAssessmentId('');
            setClassIds([]);
          }}
          disabled={terms.isError}
          hint={terms.isError ? 'לא הצלחנו לטעון את המחציות' : undefined}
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
          disabled={list.isLoading || noAssessments}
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

      {noAssessments && (
        <EmptyState variant="first-use" title="עוד אין מבחנים" text="מבחנים שייווצרו יופיעו כאן." />
      )}

      {noTermAssessments && (
        <EmptyState
          variant="no-results"
          title="אין מבחנים במחצית הזו"
          text="אפשר לבחור מחצית אחרת או את כל השנה."
        />
      )}

      {!noAssessments && !noTermAssessments && !assessmentId && !list.isError && (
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
                    variant="no-results"
                    title="אין נתונים להשוואה"
                    text="לא נמצאו ציונים לכיתות שנבחרו."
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
