import { useNavigate, useParams } from 'react-router-dom';
import { useGetMeQuery } from '../../api/authApi';
import { useGetClassOverviewQuery, type ClassOverviewStudent } from '../../api/classOverviewApi';
import { useAppSelector } from '../../app/hooks';
import { ErrorState, ForbiddenState, LoadingSkeleton } from '../../components/StateViews';
import {
  Avatar,
  Button,
  EmptyState,
  MetricCard,
  PageHeader,
  Table,
  Tag,
} from '../../components/ui';
import type { TableColumn } from '../../components/ui';
import { usePermission } from '../../features/auth/usePermission';
import { pathFor } from '../../routes/screens';

const percent = (value: number | null) => (value === null ? '—' : `${value}%`);
const score = (value: number | null) => (value === null ? '—' : String(value));

export default function ClassCardPage() {
  const { id: classId = '' } = useParams();
  const navigate = useNavigate();

  const level = usePermission('S08');
  const token = useAppSelector((s) => s.auth.token);
  // level is undefined both while loading and without permission
  const { isLoading: loadingPermissions } = useGetMeQuery(undefined, { skip: !token });

  const {
    data: overview,
    isLoading,
    error,
    refetch,
  } = useGetClassOverviewQuery(classId, { skip: !level || !classId });

  if (loadingPermissions || isLoading) return <LoadingSkeleton rows={5} />;
  if (!level || (error && 'status' in error && error.status === 403)) return <ForbiddenState />;
  if (error)
    return <ErrorState message="אירעה שגיאה בטעינת נתוני הכיתה" onRetry={() => void refetch()} />;
  if (!overview) return <EmptyState variant="first-use" title="אין נתונים להצגה עבור כיתה זו" />;

  const columns: TableColumn<ClassOverviewStudent>[] = [
    {
      key: 'name',
      header: 'שם',
      cell: (student) => (
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-2 font-medium text-fg hover:underline"
          onClick={() => navigate(pathFor('S03').replace(':id', student.studentId))}
        >
          <Avatar name={`${student.firstName} ${student.lastName}`} size="S" />
          <span>
            {student.firstName} {student.lastName}
          </span>
        </button>
      ),
    },
    {
      key: 'attendance',
      header: 'נוכחות',
      cell: (student) => (
        <span className="tabular-nums" dir="ltr">
          {percent(student.attendancePercent)}
        </span>
      ),
    },
    {
      key: 'average',
      header: 'ממוצע',
      cell: (student) => (
        <span className="tabular-nums" dir="ltr">
          {score(student.average)}
        </span>
      ),
    },
    {
      key: 'tags',
      header: 'תגיות',
      cell: (student) => (
        <div className="inline-flex flex-wrap justify-center gap-1">
          {student.tags.map((tag) => (
            <Tag key={tag} label={tag} />
          ))}
        </div>
      ),
    },
  ];

  const teacher = overview.homeroomTeacherName;
  const subtitle = `${teacher ? `מחנך/ת: ${teacher} · ` : ''}${overview.studentCount} תלמידים`;
  const goTo = (screenId: string) => navigate(`${pathFor(screenId)}?classId=${overview.classId}`);

  return (
    <div className="flex flex-col gap-6 p-6">
      <PageHeader
        title={`כיתה ${overview.name}`}
        subtitle={subtitle}
        actions={
          <div className="flex flex-wrap gap-2" aria-label="פעולות כיתה">
            <Button variant="secondary" size="S" onClick={() => goTo('N01')}>
              סימון נוכחות
            </Button>
            <Button variant="secondary" size="S" onClick={() => goTo('G01')}>
              הזנת ציונים
            </Button>
            <Button variant="primary" size="S" onClick={() => goTo('T01')}>
              מערכת שעות הכיתה
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <MetricCard label="נוכחות החודש" value={percent(overview.attendanceMonthPercent)} />
        <MetricCard label="ממוצע ציונים" value={score(overview.gradeAverage)} />
        <MetricCard label="תלמידים עם התראה" value={String(overview.studentsWithAlert)} />
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-h2 font-semibold text-fg">תלמידי הכיתה</h2>
        <Table
          caption={`תלמידי כיתה ${overview.name}`}
          columns={columns}
          rows={overview.students}
          getRowId={(student) => student.studentId}
          empty={<EmptyState variant="first-use" title="אין תלמידים רשומים בכיתה זו" />}
        />
      </section>
    </div>
  );
}
