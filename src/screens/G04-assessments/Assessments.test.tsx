import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import type { Assessment } from '../../api/types';
import { server } from '../../mocks/server';
import { shared } from '../../mocks/shared';
import { renderWithProviders } from '../../test/utils';
import Assessments from '.';

const TEACHER = 'mock.mor.dahan@school.example'; // English in ז1, ז2 and ח1
const MANAGER = 'mock.yuval.mizrahi@school.example';
const PARENT = 'mock.amit.biton@school.example';

function Where() {
  const { pathname, search } = useLocation();
  return <p>{`${pathname}${search}`}</p>;
}

function setup(token: string, route = '/grades/g04') {
  return renderWithProviders(
    <Routes>
      <Route path="/grades/g04" element={<Assessments />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { route, token },
  );
}

const rowOf = async (title: string) =>
  (await screen.findByText(title)).closest('tr') as HTMLElement;

async function choose(label: RegExp, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name: label }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

describe('G04 assessments', () => {
  it('lists only the assessments of the teacher, with the graded count of the class', async () => {
    setup(TEACHER);
    const row = await rowOf('בוחן אוצר מילים');
    const h1 = shared.students.filter((s) => s.classId === 'cls-h1').length;
    expect(within(row).getByText('בוחן')).toBeInTheDocument();
    expect(within(row).getByText('21.10')).toBeInTheDocument();
    expect(within(row).getByText('10%')).toBeInTheDocument();
    expect(await within(row).findByText(`${h1 - 2}/${h1}`)).toBeInTheDocument();
    expect(screen.getByText('מבחן אמצע')).toBeInTheDocument();
    expect(screen.queryByText('מבחן בשברים')).not.toBeInTheDocument();
  });

  it('warns when the weights of a class and subject do not add up to 100', async () => {
    setup(TEACHER);
    expect(await screen.findByText('סכום המשקלים צריך להיות 100%')).toBeInTheDocument();
    expect(await screen.findByText(/ח1 · אנגלית: כרגע/)).toBeInTheDocument();
  });

  it('creates an assessment that is ready for grades at once', async () => {
    setup(TEACHER, '/grades/g04?classId=cls-h1&subjectId=sub-eng');
    // the class and subject chosen in G08 ("מבחן חדש")
    const classBox = await screen.findByRole('combobox', { name: /כיתה \/ קבוצה/ });
    await waitFor(() => expect(classBox).toHaveTextContent('ח1'));
    expect(screen.getByRole('combobox', { name: /מקצוע/ })).toHaveTextContent('אנגלית');
    await userEvent.type(screen.getByLabelText(/^שם/), 'מבחן סוף פרק');
    await choose(/^סוג/, 'מבחן');
    await userEvent.type(screen.getByLabelText('משקל %'), '90');
    await userEvent.click(screen.getByRole('button', { name: 'יצירה' }));

    expect(await screen.findByText('מבחן סוף פרק')).toBeInTheDocument();
    // 10 + 90: ח1 English is no longer in the warning
    await waitFor(() => expect(screen.queryByText(/ח1 · אנגלית: כרגע/)).not.toBeInTheDocument());
    const created = shared.assessments.find((a) => a.title === 'מבחן סוף פרק')!;
    expect(shared.grades.filter((g) => g.assessmentId === created.id).length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole('button', { name: 'להזנת ציונים' }));
    expect(
      await screen.findByText(
        `/grades/g01?classId=cls-h1&subjectId=sub-eng&assessmentId=${created.id}`,
      ),
    ).toBeInTheDocument();
  });

  it('checks the required fields before sending', async () => {
    setup(TEACHER);
    await screen.findByText('מבחן אמצע');
    await userEvent.click(screen.getByRole('button', { name: 'יצירה' }));
    expect(screen.getByText('חובה לבחור כיתה')).toBeInTheDocument();
    expect(screen.getByText('חובה שם (לפחות 2 תווים)')).toBeInTheDocument();
    expect(screen.getByText('חובה לבחור סוג')).toBeInTheDocument();
    expect(screen.getByText('חובה לבחור מקצוע')).toBeInTheDocument();
  });

  it('edits an assessment from its row', async () => {
    setup(TEACHER);
    await userEvent.click(await rowOf('מבחן אמצע'));
    expect(screen.getByRole('heading', { name: 'עריכה' })).toBeInTheDocument();
    const weight = within(screen.getByRole('dialog')).getByLabelText('משקל %');
    expect(weight).toHaveValue('30');
    await userEvent.clear(weight);
    await userEvent.type(weight, '45');
    await userEvent.click(screen.getByRole('button', { name: 'שמירת שינויים' }));
    expect(await within(await rowOf('מבחן אמצע')).findByText('45%')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'יצירה' })).toBeInTheDocument();
  });

  it('opens the edit in a dialog, with the class and subject locked after grades', async () => {
    setup(TEACHER);
    await userEvent.type(await screen.findByLabelText(/^שם/), 'טיוטה');
    await userEvent.click(await rowOf('בוחן אוצר מילים'));
    const dialog = screen.getByRole('dialog', { name: 'עריכה' });
    expect(within(dialog).getByLabelText(/^שם/)).toHaveValue('בוחן אוצר מילים');
    expect(within(dialog).getByRole('combobox', { name: /כיתה \/ קבוצה/ })).toBeDisabled();
    expect(within(dialog).getByRole('combobox', { name: /מקצוע/ })).toBeDisabled();

    await userEvent.click(within(dialog).getByRole('button', { name: 'ביטול' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // the edit does not touch what was already typed in the create form
    expect(screen.getByLabelText(/^שם/)).toHaveValue('טיוטה');
  });

  it('keeps the dialog open and shows the reason when the edit is not saved', async () => {
    server.use(
      http.put('*/api/assessments/:id', () =>
        HttpResponse.json(
          { error: { code: 'CONFLICT', message: 'כבר הוזנו ציונים למבחן' } },
          { status: 409 },
        ),
      ),
    );
    setup(TEACHER);
    await userEvent.click(await rowOf('מבחן אמצע'));
    const dialog = screen.getByRole('dialog', { name: 'עריכה' });
    const title = within(dialog).getByLabelText(/^שם/);
    await userEvent.clear(title);
    await userEvent.click(within(dialog).getByRole('button', { name: 'שמירת שינויים' }));
    expect(within(dialog).getByText('חובה שם (לפחות 2 תווים)')).toBeInTheDocument();

    await userEvent.type(title, 'שם חדש');
    await userEvent.click(within(dialog).getByRole('button', { name: 'שמירת שינויים' }));
    expect(await within(dialog).findByText('כבר הוזנו ציונים למבחן')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'עריכה' })).toBeInTheDocument();
  });

  it('keeps the class and subject when the edit opens before the class list arrives', async () => {
    // the list of the teacher's classes (/me/teaching) answers only after the click
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.get('*/api/me/teaching', async () => {
        await gate; // then the regular mock handler answers
      }),
    );
    setup(TEACHER);
    await userEvent.click(await rowOf('מבחן אמצע'));
    expect(screen.getByRole('heading', { name: 'עריכה' })).toBeInTheDocument();
    release();

    const classBox = screen.getByRole('combobox', { name: /כיתה \/ קבוצה/ });
    await waitFor(() => expect(classBox).toHaveTextContent('ז1'));
    expect(screen.getByRole('combobox', { name: /מקצוע/ })).toHaveTextContent('אנגלית');
    await userEvent.click(screen.getByRole('button', { name: 'שמירת שינויים' }));
    expect(await screen.findByRole('heading', { name: 'יצירה' })).toBeInTheDocument();
    expect(screen.queryByText('חובה לבחור כיתה')).not.toBeInTheDocument();
  });

  it('shows the class and subject of each assessment in the list', async () => {
    setup(TEACHER);
    const row = await rowOf('מבחן אמצע');
    expect(await within(row).findByText('ז1 · אנגלית')).toBeInTheDocument();
  });

  it('shows management all the assessments, without the form', async () => {
    setup(MANAGER);
    expect(await screen.findByText('מבחן בשברים')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'יצירת חדש' })).not.toBeInTheDocument();
  });

  it('reads every page of a real server before adding up the weights', async () => {
    // as the server answers: 40 classes, 20 + 30 + 50 each, newest first (the exams on page 1)
    const all: Assessment[] = [50, 30, 20].flatMap((weight, k) =>
      Array.from({ length: 40 }, (_, i) => ({
        id: `p-${k}-${i}`,
        title: `מבחן ${k}-${i}`,
        type: 'exam' as const,
        classId: `c-${i}`,
        groupId: null,
        subjectId: 's-1',
        teacherId: 't-1',
        termId: null,
        date: null,
        weight,
        gradedCount: 0,
      })),
    );
    server.use(
      http.get('*/api/assessments', ({ request }) => {
        const url = new URL(request.url);
        const page = Number(url.searchParams.get('page') ?? 1);
        const size = Number(url.searchParams.get('size') ?? 25);
        const items = all.slice((page - 1) * size, page * size);
        return HttpResponse.json({ items, total: all.length, page, size });
      }),
    );
    setup(MANAGER);
    // the last assessment is on page 2
    expect(await screen.findByText('מבחן 2-39')).toBeInTheDocument();
    expect(screen.queryByText('סכום המשקלים צריך להיות 100%')).not.toBeInTheDocument();
  });

  it('shows "no permission" to a role without the screen', async () => {
    setup(PARENT);
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });
});
