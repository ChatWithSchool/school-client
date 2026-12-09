import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { mockUsers, resetUsers } from '../../mocks/users';
import { server } from '../../mocks/server';
import { renderWithProviders } from '../../test/utils';
import Screen from '.';

const MANAGER = 'mock.yuval.mizrahi@school.example';
const render = () => renderWithProviders(<Screen />, { token: MANAGER });
const rowOf = (name: string) => screen.getByText(name).closest('tr')!;

afterEach(() => resetUsers());

describe('A04 users', () => {
  it('lists the users, and search with a role filter narrows the list', async () => {
    render();
    expect(await screen.findByText('נועה כהן')).toBeInTheDocument();
    expect(screen.getByText('דנה לוי')).toBeInTheDocument();

    await userEvent.type(screen.getByRole('searchbox', { name: 'חיפוש בשם או אימייל' }), 'כהן');
    await waitFor(() => expect(screen.queryByText('דנה לוי')).not.toBeInTheDocument());
    expect(screen.getByText('נועה כהן')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('combobox', { name: 'תפקיד' }));
    await userEvent.click(await screen.findByRole('option', { name: 'מזכירות' }));
    await waitFor(() => expect(screen.queryByText('נועה כהן')).not.toBeInTheDocument());
  });

  it('blocks deactivating the last active manager with the server message (409)', async () => {
    // the signed-in user is no longer a manager, so Noa is the last active one
    mockUsers.find((u) => u.id === 'u1')!.roles = ['secretary'];
    render();
    await screen.findByText('נועה כהן');
    await userEvent.click(within(rowOf('נועה כהן')).getByRole('button', { name: 'השבתה' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'השבתה' }));
    expect(
      await within(dialog).findByText('אי אפשר להשבית את המנהל הפעיל האחרון במוסד'),
    ).toBeInTheDocument();
  });

  it('shows an error and sends no request when no role is chosen', async () => {
    let patched = false;
    server.use(
      http.patch('*/api/users/:id', () => {
        patched = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    render();
    await screen.findByText('דנה לוי');
    await userEvent.click(within(rowOf('דנה לוי')).getByRole('button', { name: 'שינוי תפקיד' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'תפקידים' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: 'מזכירות' }));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(within(dialog).getByRole('button', { name: 'שמירה' }));
    expect(await screen.findByText('יש לבחור לפחות תפקיד אחד')).toBeInTheDocument();
    expect(patched).toBe(false);
  });

  it('hides deactivate in the row of the signed-in user', async () => {
    render();
    await screen.findByText('נועה כהן');
    // the other rows show the button once the permissions have loaded
    expect(
      await within(rowOf('נועה כהן')).findByRole('button', { name: 'השבתה' }),
    ).toBeInTheDocument();
    expect(
      within(rowOf('יובל מזרחי')).queryByRole('button', { name: 'השבתה' }),
    ).not.toBeInTheDocument();
  });

  it('hides the actions column from a user without write permission', async () => {
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({
          user: {
            id: 'yuval.mizrahi@school.example',
            firstName: 'יובל',
            lastName: 'מזרחי',
            email: 'yuval.mizrahi@school.example',
            roles: ['management'],
          },
          permissions: { A04: 'read' },
          landing: 'X03',
        }),
      ),
    );
    render();
    expect(await screen.findByText('נועה כהן')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'פעולות' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'שינוי תפקיד' })).not.toBeInTheDocument();
  });
});
