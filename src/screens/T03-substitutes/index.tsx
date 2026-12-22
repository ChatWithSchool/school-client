import { useState } from 'react';
import { errorMessage } from '../../api/errors';
import { useListLessonTeachersQuery, useListLessonsQuery } from '../../api/lessonsApi';
import { useListClassesQuery, useListSubjectsQuery } from '../../api/subjectsAssignmentsApi';
import {
  useAssignSubstituteMutation,
  useListAvailableTeachersQuery,
  type AvailableTeacher,
} from '../../api/substitutesApi';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingSkeleton,
} from '../../components/StateViews';
import { Alert, Button, Card, DatePicker, PageHeader, Select, Table } from '../../components/ui';
import type { TableColumn } from '../../components/ui';
import { canWrite, usePermission } from '../../features/auth/usePermission';

const SLOT_OPTIONS = Array.from({ length: 10 }, (_, i) => ({
  value: String(i + 1),
  label: `שיעור ${i + 1}`,
}));

/** The day as 'YYYY-MM-DD' in local time, the format the server expects. */
const toDay = (d: Date) => d.toLocaleDateString('en-CA');

export default function Screen() {
  const level = usePermission('T03');
  const [day, setDay] = useState(() => new Date());
  const [slot, setSlot] = useState('1');
  const [lessonId, setLessonId] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [assignError, setAssignError] = useState<string | null>(null);

  const date = toDay(day);
  const teachersQuery = useListAvailableTeachersQuery(
    { date, slot },
    { refetchOnMountOrArgChange: true },
  );
  const lessonsQuery = useListLessonsQuery();
  // the server returns ids: these three lists give the names
  const { data: classes } = useListClassesQuery();
  const { data: subjects } = useListSubjectsQuery();
  const { data: staff } = useListLessonTeachersQuery();
  const [assign, { isLoading: assigning }] = useAssignSubstituteMutation();

  const className = (id: string) => classes?.items.find((c) => c.id === id)?.name ?? '';
  const subjectName = (id: string) => subjects?.items.find((s) => s.id === id)?.name ?? '';
  const teacherName = (id: string) => {
    const t = staff?.items.find((s) => s.id === id);
    return t ? `${t.firstName} ${t.lastName}` : '';
  };

  const teachers = teachersQuery.data?.items ?? [];
  // the weekly lessons that take place on the chosen day and hour
  const lessons = (lessonsQuery.data?.items ?? []).filter(
    (l) => l.dayOfWeek === day.getDay() && l.period === Number(slot),
  );
  const selectedId = lessons.some((l) => l.id === lessonId) ? lessonId : '';

  const status = (teachersQuery.error as { status?: number } | undefined)?.status;
  if (status === 403) return <ForbiddenState />;

  function clearMessages() {
    setNotice(null);
    setAssignError(null);
  }

  async function onAssign(teacher: AvailableTeacher) {
    clearMessages();
    try {
      await assign({
        lessonId: selectedId,
        date,
        substituteTeacherId: teacher.teacherId,
      }).unwrap();
      setNotice(`השיבוץ של ${teacher.firstName} ${teacher.lastName} נשמר.`);
      // the substitute is busy in this hour now, so the server leaves her out of the list
      teachersQuery.refetch();
    } catch (e) {
      setAssignError(errorMessage(e));
    }
  }

  const columns: TableColumn<AvailableTeacher>[] = [
    { key: 'name', header: 'שם', cell: (t) => `${t.firstName} ${t.lastName}` },
    {
      key: 'subjects',
      header: 'מקצועות',
      cell: (t) => t.subjectIds.map(subjectName).filter(Boolean).join(', '),
    },
    { key: 'hours', header: 'שעות באותו יום', numeric: true, cell: (t) => t.lessonsThatDay },
    // read-only users do not get the action column at all
    ...(canWrite(level)
      ? [
          {
            key: 'action',
            header: 'פעולה',
            cell: (t: AvailableTeacher) => (
              <Button disabled={!selectedId || assigning} onClick={() => onAssign(t)}>
                שבץ
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="ממלא מקום ומורים זמינים" />

      <section aria-label="סינון" className="flex gap-4">
        <DatePicker
          label="יום"
          value={day}
          onChange={(d) => {
            if (d) setDay(d);
            clearMessages();
          }}
        />
        <Select
          label="שעה"
          options={SLOT_OPTIONS}
          value={slot}
          onValueChange={(v) => {
            setSlot(v);
            clearMessages();
          }}
        />
      </section>

      {notice && <Alert tone="success">{notice}</Alert>}
      {assignError && <Alert tone="danger">{assignError}</Alert>}

      <Card>
        <section aria-label="השיעורים בשעה זו" className="flex flex-col gap-3">
          <h2 className="text-h3">השיעורים בשעה זו</h2>
          <p>בחרי את השיעור של המורה הנעדר.</p>
          {lessonsQuery.isLoading && <LoadingSkeleton rows={2} />}
          {lessonsQuery.isError && (
            <ErrorState message={errorMessage(lessonsQuery.error)} onRetry={lessonsQuery.refetch} />
          )}
          {lessonsQuery.data && lessons.length === 0 && <EmptyState title="אין שיעורים בשעה זו" />}
          {lessons.map((l) => (
            <div key={l.id} className="flex items-center justify-between border-b border-line py-2">
              <span>
                {className(l.classId)} · {subjectName(l.subjectId)} · {teacherName(l.teacherId)}
              </span>
              {canWrite(level) && (
                <Button
                  variant={l.id === selectedId ? 'primary' : 'secondary'}
                  size="S"
                  aria-pressed={l.id === selectedId}
                  onClick={() => {
                    setLessonId(l.id);
                    clearMessages();
                  }}
                >
                  {l.id === selectedId ? 'נבחר' : 'בחירה'}
                </Button>
              )}
            </div>
          ))}
        </section>
      </Card>

      <Card>
        <section aria-label="מורים זמינים" className="flex flex-col gap-3">
          <h2 className="text-h3">מורים זמינים</h2>
          {teachersQuery.isLoading && <LoadingSkeleton />}
          {teachersQuery.isError && (
            <ErrorState
              message={errorMessage(teachersQuery.error)}
              onRetry={teachersQuery.refetch}
            />
          )}
          {teachersQuery.data && teachers.length === 0 && (
            <EmptyState title="אין מורים פנויים" text="בשעה שנבחרה כל המורים משובצים." />
          )}
          {teachers.length > 0 && (
            <Table
              caption="מורים זמינים"
              columns={columns}
              rows={teachers}
              getRowId={(t) => t.teacherId}
            />
          )}
        </section>
      </Card>
    </div>
  );
}
