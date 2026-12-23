import React, { useEffect, useState } from 'react';

interface MetricCardItem {
  id: string;
  title: string;
  value: string;
  subtitle: string;
  subtitleClass: string;
  targetPath: string;
}

interface ActionItem {
  id: string;
  title: string;
  countLabel: string;
  badgeClass: string;
  targetPath: string;
}

interface TrendDay {
  day: number;
  pct: number;
}

interface ClassReportRow {
  id: string;
  className: string;
  homeroomTeacher: string;
  attendanceToday: string;
  status: 'נוכח' | 'איחור' | 'לא דווח';
}

interface DashboardData {
  updatedAt: string;
  metrics: MetricCardItem[];
  actionItems: ActionItem[];
  trend14Days: TrendDay[];
  classReports: ClassReportRow[];
}

const INITIAL_DASHBOARD_DATA: DashboardData = {
  updatedAt: '08:30',
  metrics: [
    {
      id: 'attendance',
      title: 'נוכחות היום',
      value: '94%',
      subtitle: '↑ עלייה של 2% מאתמול',
      subtitleClass: 'text-emerald-600 font-medium',
      targetPath: '/attendance',
    },
    {
      id: 'alerts',
      title: 'תלמידים עם התראה',
      value: '7',
      subtitle: '3 חדשות היום',
      subtitleClass: 'text-slate-500',
      targetPath: '/students/alerts',
    },
    {
      id: 'missing-grades',
      title: 'מבחנים ללא ציונים',
      value: '2',
      subtitle: 'ממתינים להזנה',
      subtitleClass: 'text-slate-500',
      targetPath: '/grades',
    },
    {
      id: 'missing-teachers',
      title: 'שיעורים ללא מורה',
      value: '1',
      subtitle: '↓ נדרש ממלא מקום',
      subtitleClass: 'text-rose-600 font-medium',
      targetPath: '/schedule',
    },
  ],
  actionItems: [
    {
      id: 'repeated-absence',
      title: 'התראת היעדרות חוזרת',
      countLabel: '3 תלמידים',
      badgeClass: 'bg-amber-50 text-amber-700 border border-amber-200',
      targetPath: '/attendance/repeated',
    },
    {
      id: 'pending-exits',
      title: 'אישורי יציאה ממתינים',
      countLabel: '2 בקשות',
      badgeClass: 'bg-blue-50 text-blue-700 border border-blue-200',
      targetPath: '/exits/pending',
    },
    {
      id: 'unapproved-invites',
      title: 'הזמנות שלא אושרו',
      countLabel: '4 משתמשים',
      badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
      targetPath: '/users/invites',
    },
  ],
  trend14Days: [
    { day: 14, pct: 92 },
    { day: 13, pct: 94 },
    { day: 12, pct: 93 },
    { day: 11, pct: 90 },
    { day: 10, pct: 82 },
    { day: 9, pct: 92 },
    { day: 8, pct: 94 },
    { day: 7, pct: 95 },
    { day: 6, pct: 93 },
    { day: 5, pct: 80 },
    { day: 4, pct: 91 },
    { day: 3, pct: 94 },
    { day: 2, pct: 93 },
    { day: 1, pct: 94 },
  ],
  classReports: [
    {
      id: 'h1',
      className: 'ח1',
      homeroomTeacher: 'עמית כהן',
      attendanceToday: '96%',
      status: 'נוכח',
    },
    {
      id: 'h2',
      className: 'ח2',
      homeroomTeacher: 'אופק שפירא',
      attendanceToday: '88%',
      status: 'איחור',
    },
    {
      id: 'h3',
      className: 'ח3',
      homeroomTeacher: 'רז אברהמי',
      attendanceToday: '—',
      status: 'לא דווח',
    },
    {
      id: 't1',
      className: 'ט1',
      homeroomTeacher: 'נועם גולדשטיין',
      attendanceToday: '93%',
      status: 'נוכח',
    },
  ],
};

function SectionCard({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      {title ? (
        <h2 className="mb-4 text-base font-bold text-slate-900">{title}</h2>
      ) : null}
      {children}
    </div>
  );
}

export function Screen() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedLayer, setSelectedLayer] = useState<string>('כל השכבות');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setData(INITIAL_DASHBOARD_DATA);
      setIsLoading(false);
    }, 150);

    return () => window.clearTimeout(timer);
  }, []);

  const handleNavigate = (path: string) => {
    if (!path) return;
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleExport = () => {
    window.print();
  };

  if (isLoading || !data) {
    return (
      <div dir="rtl" className="space-y-6 p-6 text-right">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-6 p-6 text-right">
      {/* כותרת וכפתורים */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">דשבורד ההנהלה</h1>
          <p className="text-sm text-slate-500">
            תמונת מצב ליום הנוכחי · עדכון אחרון: {data.updatedAt}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-2xs hover:bg-slate-50"
          >
            <span>ייצוא</span>
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('/attendance/mark')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-2xs hover:bg-blue-700"
          >
            <span>✓ סימון נוכחות</span>
          </button>
        </div>
      </header>

      {/* 4 כרטיסי מדדים עליונים */}
      <section
        aria-label="מדדים עיקריים"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {data.metrics.map((metric) => (
          <div
            key={metric.id}
            onClick={() => handleNavigate(metric.targetPath)}
            className="cursor-pointer transition-transform hover:-translate-y-0.5"
          >
            <SectionCard>
              <div className="space-y-1.5">
                <p className="text-sm font-medium text-slate-600">{metric.title}</p>
                <p className="text-3xl font-bold text-slate-900">{metric.value}</p>
                <p className={`text-xs ${metric.subtitleClass}`}>{metric.subtitle}</p>
              </div>
            </SectionCard>
          </div>
        ))}
      </section>

      {/* שורה אמצעית: דורש טיפול + מגמת נוכחות */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <SectionCard title="דורש טיפול">
            <ul className="divide-y divide-slate-100">
              {data.actionItems.map((item) => (
                <li
                  key={item.id}
                  onClick={() => handleNavigate(item.targetPath)}
                  className="flex cursor-pointer items-center justify-between py-3.5 hover:bg-slate-50"
                >
                  <span className="font-medium text-slate-800">{item.title}</span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${item.badgeClass}`} > {item.countLabel} </span> <span className="text-slate-400" aria-hidden="true"> ‹ </span> </div> </li> ))} </ul> </SectionCard> </div>  <div className="lg:col-span-8"> <SectionCard title="מגמת נוכחות: 14 ימים אחרונים"> <div className="mb-3 flex items-center justify-between"> <button type="button" onClick={() => setSelectedLayer((prev) => prev === 'כל השכבות' ? 'חטיבת ביניים' : 'כל השכבות' ) } className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100" > {selectedLayer} </button> </div>  <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] items-end gap-2 pt-2"> {data.trend14Days.map((bar) => { const isLow = bar.pct < 85; const barHeightPx = Math.max(Math.round((bar.pct - 65) * 3.2), 20); return ( <div key={bar.day} className="flex flex-col items-center gap-1.5"> <div className="flex h-32 w-full items-end justify-center"> <div title={`יום ${bar.day}: ${bar.pct}\%`} style={{ height: `${barHeightPx}px` }}
                        className={`w-full max-w-5 rounded-t ${
                          isLow ? 'bg-amber-500' : 'bg-blue-600'
                        }`}
                      />
                    </div>
                    <span className="text-xs text-slate-600">{bar.day}</span>
                  </div>
                );
              })}
            </div>

            <p className="mt-3 text-xs text-slate-500">
              עמודות כתומות: ימים מתחת ל-85%
            </p>
          </SectionCard>
        </div>
      </section>

      {/* טבלת מצב הדיווח לפי כיתה */}
      <section aria-label="מצב הדיווח לפי כיתה">
        <SectionCard title="מצב הדיווח לפי כיתה">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-sm text-slate-600">
                  <th className="px-3 py-2.5 font-medium">כיתה</th>
                  <th className="px-3 py-2.5 font-medium">מחנכ/ת</th>
                  <th className="px-3 py-2.5 font-medium">נוכחות היום</th>
                  <th className="px-3 py-2.5 font-medium">סטטוס דיווח</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data.classReports.map((row) => {
                  const statusStyle =
                    row.status === 'נוכח'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : row.status === 'איחור'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200';

                  return (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="px-3 py-3 font-semibold text-slate-900">
                        {row.className}
                      </td>
                      <td className="px-3 py-3 text-slate-700">{row.homeroomTeacher}</td>
                      <td className="px-3 py-3 text-slate-800">{row.attendanceToday}</td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusStyle}`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </section>
    </div>
  );
}

export default Screen;