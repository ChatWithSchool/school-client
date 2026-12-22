import { useSearchParams } from 'react-router-dom';
import { useListAssessmentsQuery } from '../../api/assessmentsApi';
import { useGetMeQuery } from '../../api/authApi';
import { useGetGradeHistoryQuery } from '../../api/gradesApi';
import { useGetMyTeachingQuery } from '../../api/teachingApi';
import type { GradeChange } from '../../api/types';
import { useAppSelector } from '../../app/hooks';
import { ErrorState, ForbiddenState, LoadingSkeleton } from '../../components/StateViews';
import { Avatar, Card, EmptyState, PageHeader, Table, type TableColumn } from '../../components/ui';
import { pathFor } from '../../routes/screens';

/** 16.10 11:20 */
function formatChangeDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const columns: TableColumn<GradeChange>[] = [
  {
    key: 'createdAt',
    header: 'תאריך ושעה',
    // the wide column in Figma: it takes the free space
    cell: (row) => <span className="text-body text-fg">{formatChangeDate(row.createdAt)}</span>,
  },
  {
    key: 'changedBy',
    header: 'מי שינה',
    className: 'w-40',
    cell: (row) => {
      // changedByName is not in the contract yet: without it, show the id
      const name = row.changedByName ?? row.changedBy;
      return (
        <span className="flex items-center gap-2.5">
          {/* first in RTL = on the right, as in Figma; the name is already read from the text */}
          <Avatar size="M" name={name} aria-hidden="true" />
          <span className="text-body-strong text-fg">{name}</span>
        </span>
      );
    },
  },
  {
    key: 'oldScore',
    header: 'ערך קודם',
    className: 'w-36',
    cell: (row) => <span className="text-body text-fg">{row.oldScore ?? '—'}</span>,
  },
  {
    key: 'newScore',
    header: 'ערך חדש',
    className: 'w-40',
    cell: (row) => <span className="text-body text-fg">{row.newScore ?? '—'}</span>,
  },
  {
    key: 'reason',
    header: 'סיבה',
    className: 'w-40',
    cell: (row) => <span className="text-body text-fg">{row.reason ?? '—'}</span>,
  },
];

/** G03 · Grade history: who changed a grade, when, and what it was before. */
export default function Screen() {
  const [params] = useSearchParams();
  const gradeId = params.get('gradeId');

  const token = useAppSelector((state) => state.auth.token);
  const { data: me, isLoading: meLoading } = useGetMeQuery(undefined, { skip: !token });
  const level = me?.permissions.G03;
  const forbidden = !meLoading && !level;
  const { data, isLoading, isError, error, refetch } = useGetGradeHistoryQuery(gradeId ?? '', {
    skip: !gradeId || meLoading || forbidden,
  });

  // the title area: the assessment and the subject of the grade
  const change = data?.items[0];
  const { data: assessments } = useListAssessmentsQuery(undefined, { skip: !change || forbidden });
  const { data: teaching } = useGetMyTeachingQuery(undefined, { skip: level !== 'scoped' });
  const assessment = assessments?.items.find((a) => a.id === change?.assessmentId);
  const subjectName =
    change?.subjectName ??
    teaching?.items.find((c) => c.subjectId === assessment?.subjectId)?.subjectName ??
    assessment?.subjectId;
  const subtitle = [
    change?.studentName ?? change?.studentId,
    subjectName,
    assessment?.title ?? change?.assessmentId,
  ]
    .filter(Boolean)
    .join(' · ');

  if (forbidden || (error as { status?: number } | undefined)?.status === 403)
    return <ForbiddenState />;

  const loading = meLoading || isLoading;

  return (
    <div className="space-y-6">
      <PageHeader
        title="היסטוריית ציון"
        subtitle={subtitle}
        breadcrumbs={[{ label: 'ציונים', to: pathFor('G01') }, { label: 'היסטוריית ציון' }]}
      />

      {/* Card has no title prop: the section head is built here (Figma SectionHead, h3) */}
      <Card className="!p-0 overflow-hidden">
        <h2 className="px-5 py-4 text-h3 text-fg">שינויים</h2>
        {!gradeId ? (
          // the card has no padding now, so the states get their own
          <div className="p-6">
            <EmptyState
              title="לא נבחר ציון"
              text="כדי לראות היסטוריה, לחצי על 'היסטוריה' ליד ציון במסך הזנת הציונים."
            />
          </div>
        ) : (
          <>
            {(loading || isError) && (
              <div className="p-6">
                {loading && <LoadingSkeleton rows={4} />}
                {isError && <ErrorState message="לא ניתן לטעון את ההיסטוריה." onRetry={refetch} />}
              </div>
            )}
            {!loading && !isError && (
              <Table
                caption="היסטוריית שינויי ציון"
                rows={data?.items ?? []}
                getRowId={(row) => row.id}
                columns={columns}
                className="w-full"
                // flush with the card, as in Figma: only a top line under the section head
                wrapperClassName="!rounded-none !border-x-0 !border-b-0"
                // the default text offers to add an item, and the history is read-only
                empty={
                  <EmptyState title="אין נתוני היסטוריה להצגה." text="הציון לא שונה מאז שהוזן." />
                }
              />
            )}
          </>
        )}
      </Card>
    </div>
  );
}
