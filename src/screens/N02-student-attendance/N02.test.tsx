import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/utils';
import Screen from '.';

const MANAGER = 'mock.yuval.mizrahi@school.example';

const ROUTE = '/attendance/n02?id=stu-4';

describe('N02 - Student Attendance History', () => {
  it('renders the attendance history screen', async () => {
    renderWithProviders(<Screen />, {
      token: MANAGER,
      route: ROUTE,
    });

    expect(
      await screen.findByText('היסטוריית נוכחות של תלמיד'),
    ).toBeInTheDocument();

    expect(
      screen.getByText('תקופת תצוגה'),
    ).toBeInTheDocument();
  });

  it('shows an empty state when no student is selected', async () => {
    renderWithProviders(<Screen />, {
      token: MANAGER,
      route: '/attendance/n02',
    });

    expect(
      await screen.findByText('לא נבחר תלמיד'),
    ).toBeInTheDocument();
  });

  it('allows switching to yearly attendance history', async () => {
    renderWithProviders(<Screen />, {
      token: MANAGER,
      route: ROUTE,
    });

    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('combobox'),
    );

    await user.click(
      await screen.findByRole('option', { name: 'שנה' }),
    );

    expect(
      await screen.findByText('20/10/2026'),
    ).toBeInTheDocument();

    expect(
      screen.getByText('21/10/2026'),
    ).toBeInTheDocument();

    expect(
      screen.getByText('22/10/2026'),
    ).toBeInTheDocument();
  });

  it('shows an error when the student does not exist', async () => {
    renderWithProviders(<Screen />, {
      token: MANAGER,
      route: '/attendance/n02?id=unknown-student',
    });

    expect(
      await screen.findByText('התלמיד לא נמצא'),
    ).toBeInTheDocument();
  });
});