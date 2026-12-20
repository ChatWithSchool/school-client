import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { server } from '../../mocks/server';
import { shared } from '../../mocks/shared';
import { renderWithProviders } from '../../test/utils';
import MySubjects from '.';

const TEACHER = 'mock.mor.dahan@school.example'; // English in ז1, ז2 and ח1
const MANAGER = 'mock.yuval.mizrahi@school.example';

function Where() {
  const { pathname, search } = useLocation();
  return <p>{`${pathname}${search}`}</p>;
}

function setup(token: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/grades/g08" element={<MySubjects />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { route: '/grades/g08', token },
  );
}

describe('G08 my subjects', () => {
  // the term selector starts on the current term: November is the first term
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-01T09:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('shows one block for each class and subject of the teacher', async () => {
    setup(TEACHER);
    const h1 = await screen.findByRole('region', { name: 'ח1 · אנגלית' });
    expect(within(h1).getByText('מבחנים פתוחים').nextSibling).toHaveTextContent('1');
    expect(within(h1).getByText('תלמידים ללא ציון').nextSibling).toHaveTextContent('2');
    expect(screen.getByRole('region', { name: 'ז1 · אנגלית' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'ז2 · אנגלית' })).toBeInTheDocument();
  });

  it('loads the terms from /terms and counts the assessments of the chosen one', async () => {
    const asked: (string | null)[] = [];
    server.events.on('request:start', ({ request }) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith('/me/teaching')) asked.push(url.searchParams.get('termId'));
    });
    setup(TEACHER);
    // November: the first term of GET /terms (t1) is the current one
    const term = await screen.findByRole('combobox', { name: 'מחצית' });
    expect(term).toHaveTextContent("מחצית א'");
    const first = await screen.findByRole('region', { name: 'ח1 · אנגלית' });
    expect(within(first).getByText('מבחנים פתוחים').nextSibling).toHaveTextContent('1');
    expect(asked).toEqual(['t1']);

    await userEvent.click(term);
    await userEvent.click(await screen.findByRole('option', { name: "מחצית ב'" }));
    await waitFor(() => {
      const h1 = screen.getByRole('region', { name: 'ח1 · אנגלית' });
      expect(within(h1).getByText('מבחנים פתוחים').nextSibling).toHaveTextContent('0');
    });
    expect(asked).toEqual(['t1', 't2']);
    server.events.removeAllListeners();
  });

  it('shows the counts of the whole year when there are no terms', async () => {
    server.use(http.get('*/api/terms', () => HttpResponse.json({ items: [] })));
    setup(TEACHER);
    const h1 = await screen.findByRole('region', { name: 'ח1 · אנגלית' });
    expect(within(h1).getByText('מבחנים פתוחים').nextSibling).toHaveTextContent('1');
    expect(screen.queryByRole('combobox', { name: 'מחצית' })).not.toBeInTheDocument();
  });

  it('keeps the class and subject when a shortcut is used', async () => {
    setup(TEACHER);
    const h1 = await screen.findByRole('region', { name: 'ח1 · אנגלית' });
    await userEvent.click(within(h1).getByRole('button', { name: 'הזנת ציונים' }));
    expect(
      await screen.findByText('/grades/g01?classId=cls-h1&subjectId=sub-eng'),
    ).toBeInTheDocument();
  });

  it('says so when the teacher has no classes', async () => {
    shared.teachingAssignments = [];
    setup(TEACHER);
    expect(await screen.findByText('עוד לא שויכת לכיתה')).toBeInTheDocument();
  });

  it('shows "no permission" to a role without the screen', async () => {
    setup(MANAGER);
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });
});
