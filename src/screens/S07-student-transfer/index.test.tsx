import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { shared } from '../../mocks/shared';
import { renderWithProviders } from '../../test/utils';
import StudentTransfer from './index';

const SECRETARY = 'mock.or.barak@school.example';
const TEACHER = 'mock.mor.dahan@school.example';

describe('S07 student transfer screen', () => {
  it('loads the student and the current class from the API', async () => {
    const s = shared.students[0];
    renderWithProviders(<StudentTransfer />, { token: SECRETARY, route: `/?student=${s.id}` });
    expect(
      await screen.findByRole('heading', { name: 'העברת תלמיד בין כיתות' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(`${s.firstName} ${s.lastName}`).length).toBeGreaterThan(0);
    expect(screen.getByText('כיתה חדשה')).toBeInTheDocument();
    expect(screen.getByText('תאריך תחולה')).toBeInTheDocument();
  });

  it('asks to pick a student when there is no ?student= in the address', async () => {
    renderWithProviders(<StudentTransfer />, { token: SECRETARY });
    expect(await screen.findByText('לא נבחר תלמיד')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'לרשימת התלמידים' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'אשר העברה' })).not.toBeInTheDocument();
  });

  it('requires a new class and an effective date', async () => {
    renderWithProviders(<StudentTransfer />, {
      token: SECRETARY,
      route: `/?student=${shared.students[0].id}`,
    });
    await userEvent.click(await screen.findByRole('button', { name: 'אשר העברה' }));
    expect(await screen.findByText('חובה לבחור כיתה חדשה')).toBeInTheDocument();
    expect(screen.getByText('חובה לבחור תאריך תחולה')).toBeInTheDocument();
  });

  it('shows "no permission" to a teacher', async () => {
    renderWithProviders(<StudentTransfer />, { token: TEACHER });
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });
});
