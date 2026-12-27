import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useGetMeQuery } from '../../api/authApi';
import { errorMessage } from '../../api/errors';
import { useListTermsQuery } from '../../api/institutionApi';
import {
  useGetStudentGradesQuery,
  type SubjectGrades,
  type Trend,
} from '../../api/studentGradesApi';
import { ErrorState, ForbiddenState } from '../../components/StateViews';
import { EmptyState, PageHeader, Select, Table, type TableColumn } from '../../components/ui';
import { usePermission } from '../../features/auth/usePermission';
import { card, cx, text } from '../../styles/recipes';

/** מגמה במילים ובחץ, לא רק בצבע (לפי SPEC) */
const TREND_LABEL: Record<Trend, string> = {
  up: '↑ עולה',
  down: '↓ יורד',
  flat: '→ יציב',
};

/** "כל השנה" = בלי term */
const ALL_TERMS = 'all';

/** כמה ציונים אחרונים מוצגים בטבלה */
const RECENT = 3;

/** null = עוד לא הוזן, ולא 0 */
const formatScore = (score: number | null) => (score === null ? '—' : String(score));

/** מהחדש לישן; ציון בלי תאריך בסוף */
function recentGrades(s: SubjectGrades) {
  const sorted = [...s.grades].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  return (
    sorted
      .slice(0, RECENT)
      .map((g) => formatScore(g.score))
      .join(' · ') || '—'
  );
}

const columns: TableColumn<SubjectGrades>[] = [
  { key: 'subject', header: 'מקצוע', cell: (s) => s.subjectName },
  { key: 'recent', header: 'ציונים אחרונים', cell: recentGrades },
  {
    key: 'average',
    header: 'ממוצע',
    numeric: true,
    cell: (s) => (s.average === null ? '—' : String(s.average)),
  },
  {
    key: 'trend',
    header: 'מגמה',
    cell: (s) => (s.trend ? TREND_LABEL[s.trend] : 'אין מספיק ציונים'),
  },
];

/** G02 · גיליון ציונים של תלמיד */
export default function StudentGradebook() {
  const level = usePermission('G02');
  const { data: me } = useGetMeQuery();
  const [params] = useSearchParams();
  const [termId, setTermId] = useState(ALL_TERMS);

  // קודם ?student= מהכתובת, אחר כך התלמיד הראשון של המשתמש (תלמידה עצמה, או ילד של הורה)
  const studentId = params.get('student') ?? me?.user.students[0]?.id ?? '';
  const term = termId === ALL_TERMS ? undefined : termId;

  const terms = useListTermsQuery();
  const grades = useGetStudentGradesQuery({ studentId, term }, { skip: !studentId || !level });

  // אין הרשאה למסך עצמו. 403 על תלמיד מסוים מוצג בתוך האזור, למטה
  if (me && !level) return <ForbiddenState />;

  const { data, error, isError, isFetching, refetch } = grades;
  const forbiddenStudent = (error as { status?: number } | undefined)?.status === 403;
  const withFeedback = data?.subjects.filter((s) => s.feedback.length > 0) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={data ? `ציונים: ${data.studentName}` : 'ציונים'} />

      <section aria-label="סינון" className={cx(card, 'flex flex-wrap items-end gap-4')}>
        <Select
          label="מחצית"
          options={[
            { value: ALL_TERMS, label: 'כל השנה' },
            ...(terms.data?.items ?? []).map((t) => ({ value: t.id, label: t.name })),
          ]}
          value={termId}
          onValueChange={setTermId}
          disabled={terms.isError}
          hint={terms.isError ? 'לא הצלחנו לטעון את המחציות' : undefined}
          className="w-40"
        />
      </section>

      {/* "לא נבחר תלמיד" רק אחרי ש-me חזר, כי ממנו מגיע התלמיד כשאין ?student= */}
      {me && !studentId && (
        <EmptyState
          variant="first-use"
          title="לא נבחר תלמיד"
          text="פתחי את הגיליון מכרטיס התלמיד."
        />
      )}

      {studentId && (
        <section aria-labelledby="grades-title" className="space-y-3">
          <h2 id="grades-title" className={text.h3}>
            ציונים לפי מקצוע
          </h2>
          {isError ? (
            <ErrorState
              message={
                forbiddenStudent ? 'אין לך הרשאה לצפות בציונים של התלמיד הזה.' : errorMessage(error)
              }
              onRetry={forbiddenStudent ? undefined : refetch}
            />
          ) : (
            <Table
              caption="ציונים לפי מקצוע"
              columns={columns}
              rows={data?.subjects}
              getRowId={(s) => s.subjectId}
              loading={isFetching}
              empty={
                <EmptyState
                  variant={term ? 'no-results' : 'first-use'}
                  title={term ? 'אין ציונים במחצית הזו' : 'אין עדיין ציונים'}
                  text={term ? 'אפשר לבחור מחצית אחרת או את כל השנה.' : 'ציונים שיוזנו יופיעו כאן.'}
                />
              }
            />
          )}
        </section>
      )}

      {!isError && withFeedback.length > 0 && (
        <section className={cx(card, 'space-y-4')} aria-labelledby="feedback-title">
          <h2 id="feedback-title" className={text.h3}>
            משוב מורים
          </h2>
          {withFeedback.map((s) => (
            <div key={s.subjectId} className="space-y-2">
              <h3 className={text.h3}>{s.subjectName}</h3>
              <ul className="space-y-2">
                {s.feedback.map((f, i) => (
                  <li key={`${f.createdAt}-${f.authorId}-${i}`}>
                    <p>{f.text}</p>
                    <p className={text.muted}>
                      {f.authorName} · {new Date(f.createdAt).toLocaleDateString('he-IL')}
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
