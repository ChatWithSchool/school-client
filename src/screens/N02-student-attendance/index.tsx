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

import { useListTermsQuery } from '../../api/institutionApi';
import type { TermDto } from '../../api/institutionApi';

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

function getDateRange(
  period: string,
  date: Date,
  terms: TermDto[],
) {
  if (period === 'month') {
    return getMonthRange(date);
  }

  const today = toIsoDate(date);

  if (period === 'semester') {
    const currentTerm = terms.find(
      (term) =>
        term.startDate <= today &&
        term.endDate >= today,
    );

    if (!currentTerm) return null;

    return {
      from: currentTerm.startDate,
      to: currentTerm.endDate,
    };
  }

  if (period === 'year') {
    if (terms.length === 0) return null;

    const startDates = terms
      .map((term) => term.startDate)
      .sort();

    const endDates = terms
      .map((term) => term.endDate)
      .sort();

    return {
      from: startDates[0],
      to: endDates[endDates.length - 1],
    };
  }

  return null;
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
  { value: 'semester', label: 'מחצית' },
  { value: 'year', label: 'שנה' },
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

  const needsTerms = period !== 'month';

  const termsQuery = useListTermsQuery(undefined, {
    skip: !token || !level || !studentId || !needsTerms,
  });

  const terms = termsQuery.currentData?.items ?? [];

  const dateRange = getDateRange(
    period,
    new Date(),
    terms,
  );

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
      from: dateRange?.from,
      to: dateRange?.to,
    },
    {
      skip:
        !studentId ||
        !level ||
        !token ||
        !dateRange ||
        (needsTerms &&
          (termsQuery.isFetching || termsQuery.isError)),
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
    (error as { status?: number } | undefined)?.status === 403 ||
    (needsTerms &&
      (termsQuery.error as { status?: number } | undefined)?.status === 403)
  ) {
    return <ForbiddenState />;
  }

  const termsLoading =
    needsTerms &&
    (termsQuery.isLoading || termsQuery.isFetching);

  const termsError = needsTerms && termsQuery.isError;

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

          {termsLoading ? (
            <LoadingSkeleton />
          ) : termsError ? (
            <ErrorState
              message={errorMessage(termsQuery.error)}
              onRetry={termsQuery.refetch}
            />
          ) : !dateRange ? (
            <EmptyState
              title="לא נמצאה תקופת לימודים"
              text="לא נמצאו תאריכים עבור התקופה שנבחרה."
            />
          ) : isLoading || isFetching ? (
            <LoadingSkeleton />
          ) : isError ? (
            <ErrorState
              message={errorMessage(error)}
              onRetry={refetch}
            />
          ) : data ? (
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
          ) : null}
        </>
      )}
    </div>
  );
}