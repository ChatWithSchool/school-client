import {
  PageHeader,
  MetricCard,
  Card,
  Table,
  AttendanceChip,
} from '../../components/ui';
import type { TableColumn } from '../../components/ui';
import type { StudentAttendance } from '../../api/studentAttendanceApi';

type AttendanceRow = StudentAttendance['records'][number];

const columns: TableColumn<AttendanceRow>[] = [
  {
    key: 'date',
    header: 'תאריך',
    cell: (row) => row.date,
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

export default function Screen() {
  return (
    <div className="space-y-6">
      <PageHeader title="היסטוריית נוכחות של תלמיד" />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <MetricCard label="איחורים" value="—" />
        <MetricCard label="ימי היעדרות" value="—" />
        <MetricCard label="אחוז נוכחות" value="—" />
      </div>

      <Card padding="L" className="space-y-4">
        <h2 className="text-lg font-semibold">פירוט</h2>

        <Table<AttendanceRow>
          columns={columns}
          rows={[]}
          getRowId={(row) => `${row.date}-${row.period}`}
          caption="פירוט נוכחות של תלמיד"
        />
      </Card>
    </div>
  );
}