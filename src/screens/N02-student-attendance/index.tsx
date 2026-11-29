import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  PageHeader,
  MetricCard,
  Card,
  Table,
  AttendanceChip,
  Select,
} from '../../components/ui';
import type { TableColumn } from '../../components/ui';

import {
  useGetStudentAttendanceQuery,
} from '../../api/studentAttendanceApi';
import type { StudentAttendance } from '../../api/studentAttendanceApi';

import { usePermission } from '../../features/auth/usePermission';
import { useGetMeQuery } from '../../api/authApi';
import { useAppSelector } from '../../app/hooks';
import { errorMessage } from '../../api/errors';

import {
  LoadingSkeleton,
  EmptyState,
  ErrorState,
  ForbiddenState,
} from '../../components/StateViews';

type AttendanceRow = StudentAttendance['records'][number];

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function getMonthRange(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();

  return {
    from: toIsoDate(new Date(year, month, 1)),
    to: toIsoDate(new Date(year, month + 1, 0)),
  };
}

function formatDate(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

const columns: TableColumn<AttendanceRow>[] = [
  {
    key: 'date',
    header: 'תאריך',
    cell: (row) => formatDate(row.date),
  },
  {
    key: 'period',
    header: 'שיעור',
    cell: (row) => row.period ?? 'יום מלא',
  },
  {
    key: 'status',
    header: 'סטטוס',
    cell: (row) => (
      <AttendanceChip status={row.status} size="M" />
    ),
  },
  {
    key: 'note',
    header: 'הערה',
    cell: (row) => row.note ?? '—',
  },
];

const periodOptions = [
  { value: 'month', label: 'חודש' },
  { value: 'semester', label: 'מחצית', disabled: true },
  { value: 'year', label: 'שנה', disabled: true },
];

export default function Screen() {
  const [period, setPeriod] = useState('month');

  const [searchParams] = useSearchParams();
  const studentId = searchParams.get('id');

  const level = usePermission('N02');

  const token = useAppSelector((s) => s.auth.token);

  const me = useGetMeQuery(undefined, {
    skip: !token,
  });

  const dateRange = getMonthRange(new Date());

  const {
    currentData: data,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useGetStudentAttendanceQuery(
    {
      id: studentId ?? '',
      from: dateRange.from,
      to: dateRange.to,
    },
    {
      skip: !studentId || !level || !token,
    },
  );

  if (me.isLoading) {
    return <LoadingSkeleton />;
  }

  if (me.isError) {
    return (
      <ErrorState
        message={errorMessage(me.error)}
        onRetry={me.refetch}
      />
    );
  }

  if (
    !level ||
    (error as { status?: number } | undefined)?.status === 403
  ) {
    return <ForbiddenState />;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="היסטוריית נוכחות של תלמיד" />

      {!studentId ? (
        <EmptyState
          title="לא נבחר תלמיד"
          text="יש לבחור תלמיד כדי לצפות בהיסטוריית הנוכחות שלו."
        />
      ) : (
        <>
          <div className="w-full sm:w-64">
            <Select
              label="תקופת תצוגה"
              options={periodOptions}
              value={period}
              onValueChange={setPeriod}
            />
          </div>

          {(isLoading || isFetching) && (
            <LoadingSkeleton />
          )}

          {isError && (
            <ErrorState
              message={errorMessage(error)}
              onRetry={refetch}
            />
          )}

          {!isLoading && !isFetching && !isError && data && (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <MetricCard
                  label="איחורים"
                  value={String(data.lates)}
                />

                <MetricCard
                  label="ימי היעדרות"
                  value={String(data.absences)}
                />

                <MetricCard
                  label="אחוז נוכחות"
                  value={
                    data.percent === null
                      ? '—'
                      : `${data.percent}%`
                  }
                />
              </div>

              <Card padding="L" className="space-y-4">
                <h2 className="text-lg font-semibold">
                  פירוט
                </h2>

                <Table<AttendanceRow>
                  columns={columns}
                  rows={data.records}
                  getRowId={(row) =>
                    `${row.date}-${row.period}`
                  }
                  caption="פירוט נוכחות של תלמיד"
                  empty={
                    <EmptyState
                      title="אין נתוני נוכחות"
                      text="לא נמצאו רשומות נוכחות בתקופה זו."
                    />
                  }
                />
              </Card>
            </>
          )}
        </>
      )}
    </div>
  )}
