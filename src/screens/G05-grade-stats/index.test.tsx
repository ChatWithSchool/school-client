import { screen, waitFor, within  } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../mocks/server';
import { shared } from '../../mocks/shared';
import { renderWithProviders } from '../../test/utils';
import GradeStats from '.';

const TEACHER = 'mock.mor.dahan@school.example'; // אנגלית ב-ז1, ז2 ו-ח1
const MANAGER = 'mock.yuval.mizrahi@school.example';
const PARENT = 'mock.amit.biton@school.example';

const setup = (token: string) =>
  renderWithProviders(<GradeStats />, { route: '/grades/g05', token });

async function openAssessments() {
  const box = await screen.findByRole('combobox', { name: /^מבחן/ });
  await waitFor(() => expect(box).toBeEnabled());
  await userEvent.click(box);
}

async function chooseAssessment(title: RegExp) {
  await openAssessments();
  await userEvent.click(await screen.findByRole('option', { name: title }));
}

describe('G05 grade stats', () => {
  it('shows management the average, median and standard deviation of an assessment', async () => {
    setup(MANAGER);
    await chooseAssessment(/בוחן אוצר מילים/);
    const scores = shared.grades
      .filter((g) => g.assessmentId === 'asm-2' && g.score !== null)
      .map((g) => g.score as number);
    expect(await screen.findAllByText(`מתוך ${scores.length} ציונים`)).toHaveLength(3);
        const metrics = screen.getByRole('region', { name: 'מדדים' });
    expect(within(metrics).getByText('ממוצע')).toBeInTheDocument();
    expect(within(metrics).getByText('חציון')).toBeInTheDocument();
    expect(within(metrics).getByText('סטיית תקן')).toBeInTheDocument();
  });

  it('marks the metrics as not representative with fewer than 5 grades', async () => {
    server.use(
      http.get('*/api/assessments/:id/stats', ({ params }) =>
        HttpResponse.json({
          assessmentId: params.id,
          count: 3,
          average: 80,
          median: 80,
          stdDev: 5,
          representative: false,
        }),
      ),
    );
    setup(MANAGER);
    await chooseAssessment(/בוחן אוצר מילים/);
    expect(await screen.findAllByText('מתוך 3 ציונים · לא מייצג')).toHaveLength(3);
  });

  it('shows a teacher only her own assessments', async () => {
    setup(TEACHER);
    await openAssessments();
    expect(await screen.findByRole('option', { name: /בוחן אוצר מילים/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /מבחן בשברים/ })).not.toBeInTheDocument();
  });

  it('shows "no permission" to a role without the screen', async () => {
    setup(PARENT);
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });
});