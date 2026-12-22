import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../mocks/server';
import { renderWithProviders } from '../../test/utils';
import Substitutes from '.';

const MANAGER = 'mock.yuval.mizrahi@school.example';
const TEACHER = 'mock.mor.dahan@school.example';

// a Wednesday, so there are lessons on any day the tests run
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-23T08:10:00'));
});
afterEach(() => vi.useRealTimers());

const lessonsCard = () => screen.findByRole('region', { name: 'השיעורים בשעה זו' });

describe('T03 substitutes screen', () => {
  it('sends a real date and slot, and shows the available teachers', async () => {
    let query = '';
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/staff/available')) query = new URL(request.url).search;
    });
    renderWithProviders(<Substitutes />, { token: MANAGER });
    expect((await screen.findAllByRole('button', { name: 'שבץ' })).length).toBeGreaterThan(0);
    expect(query).toBe('?date=2026-12-23&slot=1');
    server.events.removeAllListeners();
  });

  it('shows "no permission" to a teacher', async () => {
    renderWithProviders(<Substitutes />, { token: TEACHER });
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });

  it('assigns a substitute, who is not available any more', async () => {
    renderWithProviders(<Substitutes />, { token: MANAGER });
    const choose = await within(await lessonsCard()).findAllByRole('button', { name: 'בחירה' });
    await userEvent.click(choose[0]);
    const before = (await screen.findAllByRole('button', { name: 'שבץ' })).length;
    await userEvent.click(screen.getAllByRole('button', { name: 'שבץ' })[0]);
    expect(await screen.findByText(/השיבוץ של .* נשמר/)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'שבץ' })).toHaveLength(before - 1),
    );
  });

  it('shows the message of the server when the lesson already has a substitute', async () => {
    renderWithProviders(<Substitutes />, { token: MANAGER });
    const choose = await within(await lessonsCard()).findAllByRole('button', { name: 'בחירה' });
    await userEvent.click(choose[0]);
    await userEvent.click((await screen.findAllByRole('button', { name: 'שבץ' }))[0]);
    await screen.findByText(/השיבוץ של .* נשמר/);
    await userEvent.click(screen.getAllByRole('button', { name: 'שבץ' })[1]);
    expect(await screen.findByText('לשיעור כבר שובץ ממלא מקום בתאריך זה')).toBeInTheDocument();
  });

  it('hides the action column from a read-only user', async () => {
    // the same manager, but the server says the level on T03 is "read"
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({
          user: { id: 'u1', firstName: 'יובל', lastName: 'מזרחי', roles: ['management'] },
          permissions: { T03: 'read' },
          landing: 'T03',
        }),
      ),
    );
    renderWithProviders(<Substitutes />, { token: MANAGER });
    expect(await screen.findByRole('columnheader', { name: 'שם' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'פעולה' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'שבץ' })).not.toBeInTheDocument();
  });
});
