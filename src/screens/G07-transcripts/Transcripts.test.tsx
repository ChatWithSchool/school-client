import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { Transcript } from '../../api/types';
import { server } from '../../mocks/server';
import { shared } from '../../mocks/shared';
import { renderWithProviders } from '../../test/utils';
import G07Transcripts from './index';

const MANAGEMENT = 'mock.yuval.mizrahi@school.example';
const PARENT = 'mock.amit.biton@school.example';
const CLASS_NAME = 'כיתה ח1';

async function choose(label: string, option: string) {
  await userEvent.click(await screen.findByRole('combobox', { name: label }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

async function chooseClassAndStudent(studentId: string) {
  const student = shared.students.find((item) => item.id === studentId);
  if (!student) throw new Error(`Missing test student: ${studentId}`);

  await choose('כיתה', CLASS_NAME);
  await choose('תלמיד', `${student.firstName} ${student.lastName}`);
}

describe('G07 transcripts', () => {
  it('shows a transcript preview for a selected student', async () => {
    renderWithProviders(<G07Transcripts />, { token: MANAGEMENT });
    await chooseClassAndStudent('stu-17');

    expect(await screen.findByText('תעודת הישגים')).toBeInTheDocument();
    const student = shared.students.find((item) => item.id === 'stu-17')!;
    expect(await screen.findAllByText(`${student.firstName} ${student.lastName}`)).not.toHaveLength(
      0,
    );
    expect(screen.getByRole('button', { name: 'הדפס תעודה' })).toBeEnabled();
  });

  it('uses the term ids of the server and names the subjects of a contract-only response', async () => {
    const termId = '65f000000000000000000001';
    const requestedTerms: (string | null)[] = [];
    server.use(
      http.get('*/api/terms', () =>
        HttpResponse.json({
          items: [
            {
              id: termId,
              name: 'מחצית א',
              startDate: '2026-09-01',
              endDate: '2027-01-31',
              status: 'open',
            },
          ],
        }),
      ),
      http.get('*/api/reports/transcript/:studentId', ({ params, request }) => {
        requestedTerms.push(new URL(request.url).searchParams.get('term'));
        return HttpResponse.json({
          id: 'tr-1',
          studentId: params.studentId,
          classId: 'cls-h1',
          termId,
          version: 1,
          subjects: [{ subjectId: 'sub-math', finalScore: 90 }],
          homeroomNote: 'הערה לדוגמה',
          generatedBy: 'user-1',
          createdAt: '2026-11-01T00:00:00.000Z',
        });
      }),
    );
    renderWithProviders(<G07Transcripts />, { token: MANAGEMENT });
    await chooseClassAndStudent('stu-17');

    expect(await screen.findByRole('cell', { name: 'מתמטיקה' })).toBeInTheDocument();
    expect(screen.getByText('הערה לדוגמה')).toBeInTheDocument();
    expect(screen.queryByText('sub-math')).not.toBeInTheDocument();
    expect(new Set(requestedTerms)).toEqual(new Set([termId]));
    expect(screen.getByRole('button', { name: 'הדפס תעודה' })).toBeEnabled();
  });

  it.each([
    { second: 'open', expected: 'מחצית ב' },
    { second: 'closed', expected: 'מחצית א' },
  ])(
    'selects $expected by default when the second term is $second',
    async ({ second, expected }) => {
      const dates = { startDate: '2026-09-01', endDate: '2027-01-31' };
      server.use(
        http.get('*/api/terms', () =>
          HttpResponse.json({
            items: [
              { id: 'first', name: 'מחצית א', status: 'closed', ...dates },
              { id: 'second', name: 'מחצית ב', status: second, ...dates },
            ],
          }),
        ),
      );
      renderWithProviders(<G07Transcripts />, { token: MANAGEMENT });

      expect(await screen.findByRole('combobox', { name: 'מחצית' })).toHaveTextContent(expected);
    },
  );

  describe('students without a report card', () => {
    const NOT_ISSUED = 'לא הופקה תעודה לתלמיד במחצית זו';
    const serveOnly = (issued: string[], status = 404) =>
      server.use(
        http.get('*/api/reports/transcript/:studentId', ({ params, request }) => {
          const studentId = String(params.studentId);
          if (!issued.includes(studentId))
            return HttpResponse.json(
              { error: { code: status === 404 ? 'NOT_FOUND' : 'INTERNAL', message: NOT_ISSUED } },
              { status },
            );
          return HttpResponse.json({
            id: `tr-${studentId}`,
            studentId,
            classId: 'cls-h1',
            termId: new URL(request.url).searchParams.get('term'),
            version: 1,
            subjects: [{ subjectId: 'sub-math', finalScore: 90 }],
            homeroomNote: null,
            generatedBy: 'user-1',
            createdAt: '2026-11-01T00:00:00.000Z',
          });
        }),
      );

    it('shows and prints only the generated report cards of a class', async () => {
      serveOnly(['stu-17', 'stu-18']);
      renderWithProviders(<G07Transcripts />, { token: MANAGEMENT });
      await choose('כיתה', CLASS_NAME);

      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'הדפס תעודות לכיתה' })).toBeEnabled(),
      );
      expect(screen.getAllByText('תעודת הישגים')).toHaveLength(2);
      expect(screen.queryByText(NOT_ISSUED)).not.toBeInTheDocument();

      const note = screen.getByText(/הופקו 2 מתוך 12 תעודות/);
      const nameOf = (id: string) => {
        const student = shared.students.find((item) => item.id === id)!;
        return `${student.firstName} ${student.lastName}`;
      };
      expect(note).toHaveTextContent(nameOf('stu-19'));
      expect(note).not.toHaveTextContent(nameOf('stu-17'));
    });

    it('shows one message when the class has no report cards', async () => {
      serveOnly([]);
      renderWithProviders(<G07Transcripts />, { token: MANAGEMENT });
      await choose('כיתה', CLASS_NAME);

      expect(
        await screen.findByText('לא הופקו עדיין תעודות לכיתה זו במחצית זו.'),
      ).toBeInTheDocument();
      expect(screen.queryByText(NOT_ISSUED)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'הדפס תעודות לכיתה' })).not.toBeInTheDocument();
    });

    it('explains it when that student is selected', async () => {
      serveOnly(['stu-17']);
      renderWithProviders(<G07Transcripts />, { token: MANAGEMENT });
      await chooseClassAndStudent('stu-18');

      expect(await screen.findByText(NOT_ISSUED)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'הדפס תעודה' })).toBeDisabled();
    });

    it('still shows other errors in the class view and blocks printing', async () => {
      serveOnly(['stu-17'], 500);
      renderWithProviders(<G07Transcripts />, { token: MANAGEMENT });
      await choose('כיתה', CLASS_NAME);

      expect((await screen.findAllByText(NOT_ISSUED)).length).toBeGreaterThan(0);
      expect(screen.getByRole('button', { name: 'הדפס תעודות לכיתה' })).toBeDisabled();
    });
  });

  it('keeps printing disabled and shows the missing-grades warning', async () => {
    renderWithProviders(<G07Transcripts />, { token: MANAGEMENT });
    await chooseClassAndStudent('stu-20');

    expect(await screen.findByText('בדיקות לפני הפקה – ציונים חסרים')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'הדפס תעודה' })).toBeDisabled();
  });

  it('preserves the missing-grades warning after switching from a loaded class to one student', async () => {
    renderWithProviders(<G07Transcripts />, { token: MANAGEMENT });
    await choose('כיתה', CLASS_NAME);

    expect(await screen.findAllByText('תעודת הישגים')).toHaveLength(12);
    expect(screen.queryByText(/עדיין לא הופקה תעודה/)).not.toBeInTheDocument();
    await choose('תלמיד', 'טל מזרחי');

    expect(await screen.findByText('בדיקות לפני הפקה – ציונים חסרים')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'הדפס תעודה' })).toBeDisabled();

    await choose('תלמיד', 'כל תלמידי הכיתה');
    await waitFor(() => {
      expect(screen.getAllByText('תעודת הישגים')).toHaveLength(12);
    });
  });

  it('loads all students when a class spans multiple API pages', async () => {
    shared.students.push(
      ...Array.from({ length: 26 }, (_, index) => ({
        id: `stu-extra-${index + 1}`,
        firstName: `Extra${index + 1}`,
        lastName: 'Student',
        classId: 'cls-h1',
        nationalId: String(900000000 + index),
        status: 'active' as const,
        tags: [],
        guardians: [],
      })),
    );
    renderWithProviders(<G07Transcripts />, { token: MANAGEMENT });
    await choose('כיתה', CLASS_NAME);
    await userEvent.click(await screen.findByRole('combobox', { name: 'תלמיד' }));

    expect(await screen.findByRole('option', { name: 'Extra26 Student' })).toBeInTheDocument();
  });

  it('shows the forbidden state to a user without G07 permission', async () => {
    renderWithProviders(<G07Transcripts />, { token: PARENT });

    expect(
      await screen.findByRole('heading', { name: 'אין לך הרשאה לצפות בעמוד זה' }),
    ).toBeInTheDocument();
  });

  it('returns a transcript in the OpenAPI contract shape', async () => {
    const response = await fetch(
      `${import.meta.env.VITE_API_URL}/reports/transcript/stu-20?term=t1`,
      { headers: { Authorization: `Bearer ${MANAGEMENT}` } },
    );
    const transcript = (await response.json()) as Transcript;

    expect(response.status).toBe(200);
    expect(transcript).toMatchObject({
      id: 'transcript-stu-20-t1',
      studentId: 'stu-20',
      classId: 'cls-h1',
      termId: 't1',
      version: 1,
      homeroomNote: null,
      generatedBy: 'yuval.mizrahi@school.example',
    });
    expect(transcript.subjects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ subjectId: 'sub-math', finalScore: null }),
      ]),
    );
    expect(transcript).not.toHaveProperty('term');
    expect(transcript.subjects[0]).not.toHaveProperty('finalGrade');
  });
});
