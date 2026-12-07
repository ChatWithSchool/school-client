import { useSearchParams } from 'react-router-dom';
import { errorMessage } from '../../api/errors';
import { useGetStudentGradesQuery, type SubjectGrades, type Trend } from '../../api/gradesApi';
import { ErrorState, ForbiddenState } from '../../components/StateViews';
import { EmptyState, PageHeader, Table, type TableColumn } from '../../components/ui';
import { card, cx, text } from '../../styles/recipes';

/** מגמה במילים ובחץ, לא רק בצבע (לפי SPEC) */
const TREND_LABEL: Record<Trend, string> = {
  up: '↑ עולה',
  down: '↓ יורד',
  flat: '→ יציב',
};

/** כמה ציונים אחרונים מוצגים בטבלה */
const RECENT = 3;

/** null = עוד לא הוזן, ולא 0 */
const formatScore = (score: number | null) => (score === null ? '—' : String(score));

function recentGrades(s: SubjectGrades) {
  const sorted = [...s.grades].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  return sorted.slice(-RECENT).map((g) => formatScore(g.score)).join(' · ') || '—';
}

const columns: TableColumn<SubjectGrades>[] = [
  // TODO: שם המקצוע במקום המזהה (שאלה פתוחה)
  { key: 'subject', header: 'מקצוע', cell: (s) => s.subjectId },
  { key: 'recent', header: 'ציונים אחרונים', cell: recentGrades },
  {
    key: 'average',
    header: 'ממוצע',
    numeric: true,
    cell: (s) => (s.average === null ? '—' : s.average.toFixed(1)),
  },
  {
    key: 'trend',
    header: 'מגמה',
    cell: (s) => (s.trend ? TREND_LABEL[s.trend] : 'אין מספיק ציונים'),
  },
];

export default function StudentGradebook() {
  // TODO: מקור ה-ID של התלמיד (שאלה פתוחה). בינתיים: /grades/g02?student=stu-17
  const [params] = useSearchParams();
  const studentId = params.get('student') ?? '';

  const { data, isLoading, isError, error, refetch } = useGetStudentGradesQuery(
    { studentId },
    { skip: !studentId },
  );

  // השרת עונה 403 כשאין הרשאה לתלמיד הזה
  if ((error as { status?: number } | undefined)?.status === 403) return <ForbiddenState />;

  const withFeedback = data?.subjects.filter((s) => s.feedback.length > 0) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="גיליון ציונים" />

      {!studentId && (
        <EmptyState variant="first-use" title="לא נבחר תלמיד" text="פתחי את הגיליון מכרטיס התלמיד." />
      )}

      {isError && <ErrorState message={errorMessage(error)} onRetry={refetch} />}

      {studentId && !isError && (
        <Table
          caption="ציונים לפי מקצוע"
          columns={columns}
          rows={data?.subjects}
          getRowId={(s) => s.subjectId}
          loading={isLoading}
          empty={
            <EmptyState variant="first-use" title="אין עדיין ציונים" text="ציונים שיוזנו יופיעו כאן." />
          }
        />
      )}

      {withFeedback.length > 0 && (
        <section className={cx(card, 'space-y-4')} aria-labelledby="feedback-title">
          <h2 id="feedback-title" className={text.h3}>
            משוב מורים
          </h2>
          {withFeedback.map((s) => (
            <div key={s.subjectId} className="space-y-2">
              <h3 className={text.h3}>{s.subjectId}</h3>
              <ul className="space-y-2">
                {s.feedback.map((f) => (
                  <li key={`${f.authorId}-${f.createdAt}`}>
                    <p>{f.text}</p>
                    <p className={text.muted}>
                      {new Date(f.createdAt).toLocaleDateString('he-IL')}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}