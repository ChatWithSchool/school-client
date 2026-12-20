import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, vi } from 'vitest';
import { useGetMeQuery } from '../../api/authApi';
import { useGetGradingWeightsQuery } from '../../api/gradingApi';
import { useListTermsQuery } from '../../api/institutionApi';
import { useListClassesQuery, useListSubjectsQuery } from '../../api/subjectsAssignmentsApi';
import type { Me } from '../../api/types';
import { renderWithProviders } from '../../test/utils';
import G06GradeWeights from '.';

vi.mock('../../api/authApi', () => ({ useGetMeQuery: vi.fn() }));
vi.mock('../../api/gradingApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/gradingApi')>()),
  useGetGradingWeightsQuery: vi.fn(),
}));
vi.mock('../../api/institutionApi', () => ({ useListTermsQuery: vi.fn() }));
vi.mock('../../api/subjectsAssignmentsApi', () => ({
  useListSubjectsQuery: vi.fn(),
  useListClassesQuery: vi.fn(),
}));

const MANAGER = 'mock.yuval.mizrahi@school.example';
const manager: Me = {
  user: {
    id: 'yuval.mizrahi@school.example',
    firstName: 'Yuval',
    lastName: 'Mizrahi',
    email: 'yuval.mizrahi@school.example',
    institutionId: 'inst-1',
    roles: ['management'],
    students: [],
  },
  permissions: { G06: 'full' },
  landing: 'G06',
};
const terms = {
  items: [
    {
      id: 't1',
      name: "מחצית א'",
      startDate: '2026-09-01',
      endDate: '2027-01-31',
      status: 'closed',
    },
    {
      id: 't2',
      name: "מחצית ב'",
      startDate: '2027-02-01',
      endDate: '2027-06-30',
      status: 'open',
    },
  ],
};
const subjects = {
  items: [
    { id: 'sub-math', name: 'מתמטיקה', code: 'MATH', grades: ['ז', 'ח', 'ט'] },
    { id: 'sub-geo', name: 'גיאוגרפיה', code: 'GEO', grades: ['ט'] },
  ],
  total: 2,
  page: 1,
  size: 2,
};
const classes = {
  items: [
    { id: 'cls-t1', name: 'ט1', grade: 'ט' },
    { id: 'cls-z1', name: 'ז1', grade: 'ז' },
    { id: 'cls-z2', name: 'ז2', grade: 'ז' },
  ],
  total: 3,
  page: 1,
  size: 3,
};
function weight(gradeLevel: string, subjectId: string, termId: string, exam: number) {
  return {
    id: `gw-${gradeLevel}-${subjectId}-${termId}`,
    gradeLevel,
    subjectId,
    termId,
    weights: [
      { type: 'exam', percent: exam },
      { type: 'quiz', percent: (100 - exam) / 2 },
      { type: 'assignment', percent: (100 - exam) / 2 },
    ],
  };
}
// GET /grading/weights takes no parameters and returns every record.
const weights = {
  items: [
    weight('ט', 'sub-math', 't2', 80),
    weight('ז', 'sub-math', 't1', 70),
    weight('ז', 'sub-math', 't2', 60),
  ],
};
function meResult(data: Me | undefined = manager, isLoading = false) {
  return {
    data,
    isLoading,
    isError: false,
    error: undefined,
    refetch: vi.fn(),
  } as ReturnType<typeof useGetMeQuery>;
}

function queryResult<T>(data: T) {
  return {
    data,
    isLoading: false,
    isError: false,
    error: undefined,
    refetch: vi.fn(),
  };
}

beforeEach(() => {
  vi.mocked(useGetMeQuery).mockReturnValue(meResult());
  vi.mocked(useListTermsQuery).mockReturnValue(
    queryResult(terms) as ReturnType<typeof useListTermsQuery>,
  );
  vi.mocked(useListSubjectsQuery).mockReturnValue(
    queryResult(subjects) as ReturnType<typeof useListSubjectsQuery>,
  );
  vi.mocked(useListClassesQuery).mockReturnValue(
    queryResult(classes) as ReturnType<typeof useListClassesQuery>,
  );
  vi.mocked(useGetGradingWeightsQuery).mockReturnValue(
    queryResult(weights) as ReturnType<typeof useGetGradingWeightsQuery>,
  );
});

async function choose(label: string, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name: label }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

async function chooseGradeAndSubject() {
  await choose('שכבה', 'שכבה ז׳');
  await choose('מקצוע', 'מתמטיקה');
}

describe('G06 grade weights screen', () => {
  it('shows an error when the weights do not total 100%', async () => {
    renderWithProviders(<G06GradeWeights />, { token: MANAGER });
    await chooseGradeAndSubject();
    await choose('מחצית', "מחצית ב'");

    const [exam] = await screen.findAllByRole('spinbutton', { name: 'משקל' });
    await userEvent.clear(exam);
    await userEvent.type(exam, '50');
    await userEvent.click(screen.getByRole('button', { name: 'שמור' }));

    expect(await screen.findByText(/חייב להיות בדיוק 100%/)).toBeInTheDocument();
  });

  it('locks editing when the selected term is closed', async () => {
    renderWithProviders(<G06GradeWeights />, { token: MANAGER });
    await chooseGradeAndSubject();
    await choose('מחצית', "מחצית א'");

    expect(await screen.findByText('מחצית סגורה')).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: 'משקל' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'שמור' })).not.toBeInTheDocument();
  });

  it('shows the record of the chosen grade, subject and term', async () => {
    renderWithProviders(<G06GradeWeights />, { token: MANAGER });
    await chooseGradeAndSubject();
    await choose('מחצית', "מחצית ב'");

    const [exam] = await screen.findAllByRole('spinbutton', { name: 'משקל' });
    expect(exam).toHaveValue(60);

    await choose('מחצית', "מחצית א'");
    expect(await screen.findByText('70%')).toBeInTheDocument();
  });

  it('shows an empty state when no record matches the selection', async () => {
    vi.mocked(useGetGradingWeightsQuery).mockReturnValue(
      queryResult({ items: [weight('ט', 'sub-math', 't2', 80)] }) as ReturnType<
        typeof useGetGradingWeightsQuery
      >,
    );
    renderWithProviders(<G06GradeWeights />, { token: MANAGER });
    await chooseGradeAndSubject();

    expect(await screen.findByText('לא נמצאו משקלים לבחירה זו.')).toBeInTheDocument();
  });

  it('lists grades from the classes and only the subjects taught in the chosen grade', async () => {
    renderWithProviders(<G06GradeWeights />, { token: MANAGER });

    await userEvent.click(screen.getByRole('combobox', { name: 'שכבה' }));
    const grades = await screen.findAllByRole('option');
    expect(grades.map((option) => option.textContent)).toEqual(['שכבה ז׳', 'שכבה ט׳']);
    await userEvent.click(screen.getByRole('option', { name: 'שכבה ז׳' }));

    await userEvent.click(screen.getByRole('combobox', { name: 'מקצוע' }));
    expect(await screen.findByRole('option', { name: 'מתמטיקה' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'גיאוגרפיה' })).not.toBeInTheDocument();
  });

  it('shows forbidden state for users without G06 access', () => {
    vi.mocked(useGetMeQuery).mockReturnValue(meResult({ ...manager, permissions: {} }));
    renderWithProviders(<G06GradeWeights />, { token: MANAGER });

    expect(screen.getByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });
});
