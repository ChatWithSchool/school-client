import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { err } from '../../mocks/http';
import { server } from '../../mocks/server';
import { renderWithProviders } from '../../test/utils';
import Screen from '.';

const MANAGER = 'mock.yuval.mizrahi@school.example';
const PARENT = 'mock.amit.biton@school.example';
const rowOf = (text: string) => screen.getByText(text).closest('tr')!;

describe('A09 roles and privacy', () => {
  it('lists the roles and marks the coordinator as a custom role', async () => {
    renderWithProviders(<Screen />, { token: MANAGER });
    expect(await screen.findByText('רכז/ת')).toBeInTheDocument();
    expect(within(rowOf('רכז/ת')).getByText('מותאם')).toBeInTheDocument();
    expect(within(rowOf('מזכירות')).getByText('מובנה')).toBeInTheDocument();
  });

  it('opens the visibility tab from ?tab=visibility, with notes hidden from students', async () => {
    renderWithProviders(<Screen />, { token: MANAGER, route: '/?tab=visibility' });
    expect(await screen.findByText('הערות')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'נראות מידע' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(within(rowOf('הערות')).getByText('מוסתר')).toBeInTheDocument();
    expect(within(rowOf('ציונים')).queryByText('מוסתר')).not.toBeInTheDocument();
  });

  it('shows no access to a parent', async () => {
    renderWithProviders(<Screen />, { token: PARENT });
    expect(
      await screen.findByRole('heading', { name: 'אין לך הרשאה לצפות בעמוד זה' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('רכז/ת')).not.toBeInTheDocument();
  });

  it('shows an error when the roles fail to load, and retry loads them', async () => {
    server.use(http.get('*/api/roles', () => err(500, 'INTERNAL', 'שגיאת שרת'), { once: true }));
    renderWithProviders(<Screen />, { token: MANAGER });
    expect(await screen.findByText('קוד תקלה: INTERNAL')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'נסי שוב' }));
    expect(await screen.findByText('רכז/ת')).toBeInTheDocument();
  });
});
