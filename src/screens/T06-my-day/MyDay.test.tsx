import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../mocks/server';
import { renderWithProviders } from '../../test/utils';
import MyDay from '.';

const MANAGER = 'mock.yuval.mizrahi@school.example';
const TEACHER = 'mock.mor.dahan@school.example';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-23T08:10:00')); // a Wednesday
});
afterEach(() => vi.useRealTimers());

const answer = (body: object) =>
  server.use(
    http.get('*/api/me/today', () =>
      HttpResponse.json({
        date: '2026-12-23',
        isDayOff: false,
        dayOffTitle: null,
        lessons: [],
        ...body,
      }),
    ),
  );

describe('T06 my day screen', () => {
  it('shows the lessons of the teacher with names, not ids', async () => {
    renderWithProviders(<MyDay />, { token: TEACHER });
    expect(await screen.findByText('שיעורי היום')).toBeInTheDocument();
    expect(screen.getAllByText('אנגלית').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'נוכחות' }).length).toBeGreaterThan(0);
  });

  it('shows a message on a day without lessons', async () => {
    answer({});
    renderWithProviders(<MyDay />, { token: TEACHER });
    expect(await screen.findByText('אין לך שיעורים היום.')).toBeInTheDocument();
  });

  it('shows the name of the vacation on a day off', async () => {
    answer({ isDayOff: true, dayOffTitle: 'חופשת חנוכה' });
    renderWithProviders(<MyDay />, { token: TEACHER });
    expect(await screen.findByText('חופשת חנוכה')).toBeInTheDocument();
  });

  it('shows "no permission" to a manager', async () => {
    renderWithProviders(<MyDay />, { token: MANAGER });
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });
});
