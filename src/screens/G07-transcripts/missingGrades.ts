import type { TranscriptSubject } from '../../api/types';

export function missingGradeLabel(subjectName: string, missingCount: number) {
  if (missingCount === 0) return `${subjectName} – לא הוזנו ציונים`;
  if (missingCount === 1) return `${subjectName} – ציון אחד חסר`;
  return `${subjectName} – ${missingCount} ציונים חסרים`;
}

export function getMissingGrades(
  subjects: TranscriptSubject[],
  subjectNames: Record<string, string> = {},
) {
  return subjects
    .map((subject) => ({
      subjectName: subjectNames[subject.subjectId] ?? subject.subjectName ?? subject.subjectId,
      missingCount: subject.missingCount ?? (subject.finalScore === null ? 1 : 0),
    }))
    .filter((subject) => subject.missingCount > 0);
}

export function canPrintTranscript(
  transcriptCount: number,
  expectedCount: number,
  missingCount: number,
) {
  return transcriptCount === expectedCount && expectedCount > 0 && missingCount === 0;
}
