import { PageHeader, MetricCard } from '../../components/ui';

export default function Screen() {
  return (
    <div className="space-y-6">
      <PageHeader title="היסטוריית נוכחות של תלמיד" />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <MetricCard label="איחורים" value="—" />
        <MetricCard label="ימי היעדרות" value="—" />
        <MetricCard label="אחוז נוכחות" value="—" />
      </div>
    </div>
  );
}