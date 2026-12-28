import { useAppSelector } from '../../app/hooks';
import { useGetMeQuery } from '../../api/authApi';
import { useListTermsQuery } from '../../api/institutionApi';
import { useGetTranscriptQuery } from '../../api/reportsApi';
import type { Transcript } from '../../api/types';
import { errorMessage } from '../../api/errors';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, EmptyState, PageHeader, Select } from '../../components/ui';
import { ErrorState, ForbiddenState, LoadingSkeleton } from '../../components/StateViews';
import { canPrintTranscript, getMissingGrades, missingGradeLabel } from './missingGrades';
import { useListStudentsQuery } from '../../api/selectionApi';
import { useListClassesQuery, useListSubjectsQuery } from '../../api/subjectsAssignmentsApi';

function TranscriptPreview({
  data,
  studentName,
  className,
  termName,
  subjectNames,
}: {
  data: Transcript;
  studentName: string;
  className: string;
  termName: string;
  subjectNames: Record<string, string>;
}) {
  return (
    <div className="transcript-preview mx-auto w-full max-w-2xl rounded-xl border border-line bg-surface p-8 shadow-sm print:break-after-page print:border-none print:shadow-none">
      <div className="mb-6 text-center">
        <h2 className="text-h2 text-fg">בית ספר לדוגמה</h2>
        <p className="text-body text-fg-secondary">תעודת הישגים</p>
      </div>

      <div className="mb-6 flex justify-between text-body text-fg">
        <span>
          <strong>שם תלמיד/ה:</strong> {studentName}
        </span>
        <span>
          <strong>כיתה:</strong> {className}
        </span>
        <span>
          <strong>מחצית:</strong> {termName}
        </span>
      </div>

      <table className="w-full border-collapse text-body text-fg">
        <thead>
          <tr className="border-b border-line bg-subtle">
            <th className="py-2 pe-4 text-start text-label font-semibold">מקצוע</th>
            <th className="py-2 text-center text-label font-semibold">ציון</th>
          </tr>
        </thead>
        <tbody>
          {data.subjects.map((row) => (
            <tr key={row.subjectId} className="border-b border-line last:border-0">
              <td className="py-2 pe-4">
                {subjectNames[row.subjectId] ?? row.subjectName ?? row.subjectId}
              </td>
              <td className="py-2 text-center">
                {row.finalScore !== null ? (
                  row.finalScore
                ) : (
                  <span className="text-fg-muted">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-8 flex flex-col gap-6 text-body text-fg">
        <div className="flex flex-col gap-2">
          <span className="text-label text-fg-secondary">הערת מחנך/ת</span>
          {data.homeroomTeacher && (
            <span className="text-label text-fg-secondary">{data.homeroomTeacher}</span>
          )}
          {data.homeroomNote ? (
            <p>{data.homeroomNote}</p>
          ) : (
            <div className="flex h-20 flex-col justify-center gap-8">
              <div className="h-px w-full bg-line" />
              <div className="h-px w-full bg-line" />
            </div>
          )}
        </div>
        <div className="flex gap-8">
          <div className="flex flex-1 flex-col gap-2">
            <span className="text-label text-fg-secondary">חתימת מחנך/ת</span>
            <div className="h-12 border-b border-line" />
          </div>
          <div className="flex flex-1 flex-col gap-2">
            <span className="text-label text-fg-secondary">חתימת מנהל/ת</span>
            <div className="h-12 border-b border-line" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** 404: no report card was generated for the student in this term. */
function isNotIssuedError(error: unknown) {
  return (error as { status?: unknown } | undefined)?.status === 404;
}

const resultKey = (studentId: string, termId: string) => `${studentId}:${termId}`;

function SingleTranscript({
  studentId,
  termId,
  onLoaded,
  onNotIssued,
  studentName,
  className,
  termName,
  subjectNames,
}: {
  studentId: string;
  termId: string;
  onLoaded: (data: Transcript) => void;
  /** Class view: a student without a report card is reported here and shows nothing. */
  onNotIssued?: (studentId: string, termId: string) => void;
  studentName: string;
  className: string;
  termName: string;
  subjectNames: Record<string, string>;
}) {
  const { data, isLoading, isError, error, refetch } = useGetTranscriptQuery({ studentId, termId });

  useEffect(() => {
    if (data) onLoaded(data);
  }, [data, onLoaded]);

  const notIssued = isError && isNotIssuedError(error);
  useEffect(() => {
    if (notIssued) onNotIssued?.(studentId, termId);
  }, [notIssued, onNotIssued, studentId, termId]);

  if (isLoading) return <LoadingSkeleton rows={6} />;
  if (notIssued && onNotIssued) return null;
  if (isError) return <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />;
  if (!data) return null;
  return (
    <TranscriptPreview
      data={data}
      studentName={studentName}
      className={className}
      termName={termName}
      subjectNames={subjectNames}
    />
  );
}

export default function G07Transcripts() {
  const token = useAppSelector((s) => s.auth.token);
  const me = useGetMeQuery(undefined, { skip: !token });
  const permission = me.data?.permissions['G07'];

  const [chosenTermId, setChosenTermId] = useState('');
  const [classId, setClassId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [transcriptResults, setTranscriptResults] = useState<Record<string, Transcript>>({});
  const [notIssuedKeys, setNotIssuedKeys] = useState<Record<string, true>>({});
  const terms = useListTermsQuery(undefined, { skip: !token || !permission });
  // GET /subjects needs I06, which homeroom teachers do not have.
  const subjects = useListSubjectsQuery(undefined, {
    skip: !token || !permission || !me.data?.permissions['I06'],
  });
  const classes = useListClassesQuery(undefined, { skip: !token || !permission });
  const students = useListStudentsQuery({ classId }, { skip: !classId || !token || !permission });

  const handleTranscriptLoaded = useCallback((data: Transcript) => {
    setTranscriptResults((current) =>
      current[data.studentId] === data ? current : { ...current, [data.studentId]: data },
    );
  }, []);

  const handleNotIssued = useCallback((student: string, term: string) => {
    const key = resultKey(student, term);
    setNotIssuedKeys((current) => (current[key] ? current : { ...current, [key]: true }));
  }, []);

  const availableTerms = terms.data?.items ?? [];
  const termOptions = availableTerms.map((term) => ({ value: term.id, label: term.name }));
  const defaultTerm = availableTerms.find((term) => term.status === 'open') ?? availableTerms[0];
  const termId = chosenTermId || (defaultTerm?.id ?? '');
  const subjectNames = Object.fromEntries(
    (subjects.data?.items ?? []).map((subject) => [subject.id, subject.name]),
  );
  const classOptions =
    classes.data?.items.map((c) => ({ value: c.id, label: `כיתה ${c.name}` })) ?? [];
  const classStudents = classId ? (students.data ?? []) : [];
  const studentOptions = classStudents.map((student) => ({
    value: student.id,
    label: `${student.firstName} ${student.lastName}`,
  }));
  const selectedClass = classes.data?.items.find((c) => c.id === classId);
  const selectedStudent = classStudents.find((student) => student.id === studentId);
  const selectedTerm = availableTerms.find((term) => term.id === termId);

  if (!token || me.isLoading) return <LoadingSkeleton />;
  if (me.isError)
    return <ErrorState message={errorMessage(me.error)} onRetry={() => void me.refetch()} />;
  if (!permission) return <ForbiddenState />;
  if (terms.isLoading || subjects.isLoading) return <LoadingSkeleton rows={4} />;
  if (terms.isError)
    return <ErrorState message={errorMessage(terms.error)} onRetry={() => void terms.refetch()} />;
  if (!availableTerms.length)
    return <EmptyState variant="first-use" title="לא הוגדרו מחציות לשנת הלימודים." text="" />;
  if (classes.isLoading || (classId && students.isLoading)) return <LoadingSkeleton rows={4} />;
  if (classes.isError)
    return (
      <ErrorState message={errorMessage(classes.error)} onRetry={() => void classes.refetch()} />
    );
  if (classId && students.isError)
    return (
      <ErrorState message={errorMessage(students.error)} onRetry={() => void students.refetch()} />
    );

  const isStudent = Boolean(studentId);
  const isClass = Boolean(classId && !studentId);
  const transcripts = Object.values(transcriptResults).filter(
    (data) =>
      data.termId === termId &&
      data.classId === classId &&
      (isStudent ? data.studentId === studentId : isClass),
  );
  // In the class view only the report cards that were generated are shown and printed.
  const issuedStudents = classStudents.filter(
    (student) =>
      !notIssuedKeys[resultKey(student.id, termId)] ||
      transcripts.some((transcript) => transcript.studentId === student.id),
  );
  const expectedCount = isStudent ? 1 : isClass ? issuedStudents.length : 0;
  const noneIssued = isClass && issuedStudents.length === 0;
  const skippedStudents = classStudents.filter((student) => !issuedStudents.includes(student));
  // Only after every request of the class has finished, so the count does not jump.
  const showSkipped =
    isClass && !noneIssued && skippedStudents.length > 0 && transcripts.length === expectedCount;
  const allMissing = transcripts.flatMap((transcript) =>
    getMissingGrades(transcript.subjects, subjectNames).map((missing) => {
      const student = classStudents.find((item) => item.id === transcript.studentId);
      return {
        studentName: isClass
          ? student
            ? `${student.firstName} ${student.lastName}`
            : transcript.studentId
          : undefined,
        ...missing,
      };
    }),
  );
  const canPrint = canPrintTranscript(transcripts.length, expectedCount, allMissing.length);

  return (
    <>
      <div className="flex flex-col gap-6">
        <PageHeader
          title="הפקת תעודות"
          breadcrumbs={[{ label: 'ציונים' }, { label: 'הפקת תעודות' }]}
          className="print:hidden"
        />

        <div className="print:hidden flex flex-wrap gap-4">
          <Select
            label="מחצית"
            options={termOptions}
            value={termId}
            onValueChange={(value) => {
              setTranscriptResults({});
              setChosenTermId(value);
            }}
            className="w-48"
          />
          <Select
            label="כיתה"
            options={classOptions}
            value={classId}
            onValueChange={(value) => {
              setTranscriptResults({});
              setClassId(value);
              setStudentId('');
            }}
            placeholder="בחרו כיתה"
            className="w-64"
          />
          {classId && (
            <Select
              label="תלמיד"
              options={[{ value: 'all', label: 'כל תלמידי הכיתה' }, ...studentOptions]}
              value={studentId || 'all'}
              onValueChange={(value) => {
                setTranscriptResults({});
                setStudentId(value === 'all' ? '' : value);
              }}
              className="w-64"
            />
          )}
        </div>

        {!classId && (
          <p className="text-body text-fg-secondary">בחרו מחצית וכיתה כדי לראות תצוגה מקדימה.</p>
        )}

        {isStudent && (
          <SingleTranscript
            studentId={studentId}
            termId={termId}
            onLoaded={handleTranscriptLoaded}
            studentName={
              selectedStudent
                ? `${selectedStudent.firstName} ${selectedStudent.lastName}`
                : studentId
            }
            className={selectedClass?.name ?? ''}
            termName={selectedTerm?.name ?? ''}
            subjectNames={subjectNames}
          />
        )}

        {isClass &&
          classStudents.map((s) => (
            <SingleTranscript
              key={s.id}
              studentId={s.id}
              termId={termId}
              onLoaded={handleTranscriptLoaded}
              onNotIssued={handleNotIssued}
              studentName={`${s.firstName} ${s.lastName}`}
              className={selectedClass?.name ?? ''}
              termName={selectedTerm?.name ?? ''}
              subjectNames={subjectNames}
            />
          ))}

        {noneIssued && (
          <EmptyState
            variant="no-results"
            title="לא הופקו עדיין תעודות לכיתה זו במחצית זו."
            text=""
          />
        )}

        {allMissing.length > 0 && (
          <Alert tone="warning" title="בדיקות לפני הפקה – ציונים חסרים" className="print:hidden">
            <ul className="mt-1 list-disc ps-4 text-body">
              {allMissing.map((missing) => (
                <li key={`${missing.studentName ?? ''}-${missing.subjectName}`}>
                  {missing.studentName && <strong>{missing.studentName}: </strong>}
                  {missingGradeLabel(missing.subjectName, missing.missingCount)}
                </li>
              ))}
            </ul>
          </Alert>
        )}

        {showSkipped && (
          <Alert tone="info" className="print:hidden">
            הופקו {issuedStudents.length} מתוך {classStudents.length} תעודות. עדיין לא הופקה תעודה
            ל: {skippedStudents.map((s) => `${s.firstName} ${s.lastName}`).join(', ')}.
          </Alert>
        )}

        {classId && !noneIssued && (
          <div className="print:hidden flex gap-3">
            <Button
              onClick={() => window.print()}
              disabled={!canPrint}
              title={!canPrint ? 'לא ניתן להפיק תעודה לפני השלמת הציונים' : undefined}
            >
              {isClass ? 'הדפס תעודות לכיתה' : 'הדפס תעודה'}
            </Button>
            <Button variant="secondary" disabled>
              הפק לכל הכיתה (קובץ מאוחד)
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
