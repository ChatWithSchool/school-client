import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { errorMessage } from '../../api/errors';
import { useListTermsQuery, type TermDto } from '../../api/institutionApi';
import { useGetMyTeachingQuery, type TeachingCard } from '../../api/teachingApi';
import { ErrorState, ForbiddenState, LoadingSkeleton } from '../../components/StateViews';
import { Button, EmptyState, MetricCard, PageHeader, Select } from '../../components/ui';
import { canWrite, usePermission } from '../../features/auth/usePermission';
import { pathFor } from '../../routes/screens';

/** The empty line under each number: the cards keep the height of the Figma frame. */
const NO_TREND = ' ';

/** Today as YYYY-MM-DD, in local time (the dates of the terms are days, not instants). */
function today() {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
}

/** The term of today; between terms the open one, else the first. */
function currentTerm(terms: TermDto[]) {
  const day = today();
  return (
    terms.find((t) => t.startDate <= day && day <= t.endDate) ??
    terms.find((t) => t.status === 'open') ??
    terms[0]
  );
}

/** G08 · My subjects: one block per class and subject the teacher teaches, with shortcuts. */
export default function MySubjects() {
  const level = usePermission('G08');
  // the terms come from GET /terms; the current one first, the counts are of the chosen term
  const { data: termList, isError: noTerms } = useListTermsQuery();
  const terms = termList?.items ?? [];
  const [chosen, setChosen] = useState<string>();
  const termId = chosen ?? currentTerm(terms)?.id;
  // wait for the terms, so the first counts are already of the current term; without terms
  // (none, or /terms failed) the counts are of the whole year
  const termsReady = termList !== undefined || noTerms;
  const { data, isLoading, isFetching, isError, error, refetch } = useGetMyTeachingQuery(
    termId ? { termId } : undefined,
    { skip: !termsReady },
  );

  if ((error as { status?: number } | undefined)?.status === 403) return <ForbiddenState />;

  return (
    <div className="space-y-8" aria-busy={isFetching || undefined}>
      <PageHeader
        title="המקצועות שלי (מורה)"
        actions={
          terms.length > 0 && (
            <Select
              label="מחצית"
              className="w-40"
              options={terms.map((t) => ({ value: t.id, label: t.name }))}
              value={termId}
              onValueChange={setChosen}
            />
          )
        }
      />

      {(isLoading || !termsReady) && <LoadingSkeleton />}
      {isError && <ErrorState message={errorMessage(error)} onRetry={refetch} />}
      {data && data.items.length === 0 && (
        <EmptyState title="עוד לא שויכת לכיתה" text="פני להנהלה." />
      )}
      {data &&
        level &&
        data.items.map((card) => (
          <TeachingBlock key={`${card.classId}-${card.subjectId}`} card={card} />
        ))}
    </div>
  );
}

function TeachingBlock({ card }: { card: TeachingCard }) {
  const navigate = useNavigate();
  const grades = usePermission('G01');
  const assessments = usePermission('G04');
  const stats = usePermission('G05');
  const name = [card.className, card.subjectName].filter(Boolean).join(' · ') || card.classId;
  // the shortcuts open the screen with the class and subject already chosen
  const go = (screen: string) =>
    navigate(
      `${pathFor(screen)}?${new URLSearchParams({ classId: card.classId, subjectId: card.subjectId })}`,
    );

  return (
    <section aria-label={name} className="space-y-6">
      <div className="grid grid-cols-3 gap-4">
        <MetricCard label="שם כיתה ומקצוע" value={name} trendText={NO_TREND} />
        <MetricCard label="מבחנים פתוחים" value={card.openAssessments} trendText={NO_TREND} />
        <MetricCard
          label="תלמידים ללא ציון"
          value={card.studentsWithoutGrade}
          trendText={NO_TREND}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {canWrite(grades) && <Button onClick={() => go('G01')}>הזנת ציונים</Button>}
        {canWrite(assessments) && (
          <Button variant="secondary" onClick={() => go('G04')}>
            מבחן חדש
          </Button>
        )}
        {stats && (
          <Button variant="secondary" onClick={() => go('G05')}>
            סטטיסטיקות
          </Button>
        )}
      </div>
    </section>
  );
}
