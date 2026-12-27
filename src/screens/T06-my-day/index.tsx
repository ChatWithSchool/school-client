import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { errorMessage } from '../../api/errors';
import { Alert, Button, Card, EmptyState, LessonBlock, PageHeader } from '../../components/ui';
import { ErrorState, ForbiddenState, LoadingSkeleton } from '../../components/StateViews';
import { useGetMyDayQuery, type MyDayLesson } from '../../api/myDayApi';
import { useGetMyTeachingQuery } from '../../api/teachingApi';
import type { LessonTone } from '../../components/ui';

/**
 * T06 · My day (teacher). v1-lite: today's lessons, each with a link to attendance (N01).
 * GET /me/today returns ids only, so the class and subject names come from GET /me/teaching.
 */

/** The hours of each lesson. The server sends only the lesson number (period). */
const HOURS: Record<number, { start: string; end: string }> = {
  1: { start: '08:00', end: '08:45' },
  2: { start: '08:50', end: '09:35' },
  3: { start: '09:50', end: '10:35' },
  4: { start: '10:40', end: '11:25' },
  5: { start: '11:40', end: '12:25' },
  6: { start: '12:30', end: '13:15' },
};

const TONES: LessonTone[] = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' });

export default function MyDayScreen() {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useGetMyDayQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const { data: teaching, isLoading: namesLoading } = useGetMyTeachingQuery();
  const cards = teaching?.items ?? [];

  // re-evaluate "current lesson" and "next" once a minute
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  // the server answers 403 when the role has no access to this screen
  if ((error as { status?: number } | undefined)?.status === 403) return <ForbiddenState />;

  const lessons = data?.lessons ?? [];
  const isNow = (l: MyDayLesson) => {
    const h = HOURS[l.period];
    return !!h && toMinutes(h.start) <= nowMin && nowMin < toMinutes(h.end);
  };
  const next = lessons.find((l) => HOURS[l.period] && toMinutes(HOURS[l.period].start) > nowMin);

  // a lesson she covers may be in a class or a subject she does not teach: then there is no name
  const className = (id: string) => cards.find((c) => c.classId === id)?.className;
  const subjectName = (id: string) => cards.find((c) => c.subjectId === id)?.subjectName;
  const subjectIds = [...new Set(lessons.map((l) => l.subjectId))];
  const toneOf = (id: string) => TONES[subjectIds.indexOf(id) % TONES.length];

  // 'נוכחות' opens N01 with the class and lesson already selected
  const openAttendance = (lesson: MyDayLesson) =>
    navigate(
      `/attendance/n01?classId=${lesson.classId}&lessonId=${lesson.lessonId}&date=${data?.date}`,
    );

  const subtitle = data
    ? [
        formatDate(data.date),
        next &&
          ['הבא בתור: שיעור ' + next.period, subjectName(next.subjectId), className(next.classId)]
            .filter(Boolean)
            .join(' · '),
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  return (
    <div className="space-y-6">
      <PageHeader title="היום שלי (מורה)" subtitle={subtitle} />

      {(isLoading || namesLoading) && <LoadingSkeleton />}
      {isError && <ErrorState message={errorMessage(error)} onRetry={refetch} />}

      {data?.isDayOff && (
        <Alert tone="info" title={data.dayOffTitle ?? 'יום חופשה'}>
          אין שיעורים היום.
        </Alert>
      )}

      {data && !data.isDayOff && lessons.length === 0 && (
        <EmptyState variant="first-use" title="אין לך שיעורים היום." />
      )}

      {data && !data.isDayOff && !namesLoading && lessons.length > 0 && (
        <Card padding="L">
          <h2 className="text-h3 text-fg mb-4">שיעורי היום</h2>
          <ul className="divide-y divide-ink-100">
            {lessons.map((lesson) => {
              const isCurrent = isNow(lesson);
              return (
                <li
                  key={lesson.lessonId}
                  aria-current={isCurrent ? 'true' : undefined}
                  className={`flex items-center gap-4 py-3 ${isCurrent ? 'bg-primary-50 rounded-md px-3' : ''}`}
                >
                  <span className="text-bodyStrong text-fg w-24 shrink-0">
                    שיעור {lesson.period} · {HOURS[lesson.period]?.start}
                  </span>
                  <div className="flex-1">
                    <LessonBlock
                      subject={subjectName(lesson.subjectId) ?? 'שיעור של מורה אחר'}
                      meta={className(lesson.classId)}
                      tone={toneOf(lesson.subjectId)}
                      state={lesson.substituteTeacherId ? 'substitute' : 'normal'}
                    />
                  </div>
                  <Button variant="secondary" size="S" onClick={() => openAttendance(lesson)}>
                    נוכחות
                  </Button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
