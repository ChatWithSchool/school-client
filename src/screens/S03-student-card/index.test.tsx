import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { server } from '../../mocks/server';
import { shared } from '../../mocks/shared';
import { resetStudentNotes } from '../../mocks/studentNotes';
import { renderWithProviders } from '../../test/utils';
import Screen from './index';

const MANAGER = 'mock.yuval.mizrahi@school.example';
const SECRETARY = 'mock.or.barak@school.example';
const PARENT = 'mock.amit.biton@school.example';
const HOMEROOM = 'mock.amit.cohen@school.example'; // homeroom teacher and teacher

// stu-1 (class ז1) has attendance, a grade and behavior notes; stu-5 has two tags;
// stu-29 (class ח2) has no attendance and no grades. See mocks/shared and mocks/studentNotes.ts.
const student = (id: string) => shared.students.find((s) => s.id === id)!;
const nameOf = (id: string) => `${student(id).firstName} ${student(id).lastName}`;

// Renders the card of one student as the given user.
const renderCard = (token: string, id: string, query = '') =>
  renderWithProviders(
    <Routes>
      <Route path="/students/s03/:id" element={<Screen />} />
    </Routes>,
    { token, route: `/students/s03/${id}${query}` },
  );

describe('S03 student card', () => {
  beforeEach(() => resetStudentNotes());

  it('shows the header, the summary from the server and the details tab first', async () => {
    renderCard(MANAGER, 'stu-1');

    expect(
      await screen.findByRole('heading', { name: nameOf('stu-1'), level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByText('ז1', { selector: 'span' })).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'תמצית' });
    expect(within(summary).getByText('נוכחות החודש')).toBeInTheDocument();
    expect(within(summary).getByText('ממוצע ציונים')).toBeInTheDocument();
    expect(within(summary).getByText('הערות פתוחות')).toBeInTheDocument();
    expect(await within(summary).findByText('100%')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'פרטים', selected: true })).toBeInTheDocument();
    expect(screen.getByText('פרטים אישיים')).toBeInTheDocument();
    expect(screen.getByText(student('stu-1').nationalId)).toBeInTheDocument();
  });

  it('adds a tag from the header and removes it', async () => {
    const user = userEvent.setup();
    renderCard(MANAGER, 'stu-5');

    expect(await screen.findByText('תגבור קריאה')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'הוספת תגית' }));
    await user.type(screen.getByLabelText('תגית חדשה'), 'חדשה');
    await user.click(screen.getByRole('button', { name: 'הוספה' }));

    expect(await screen.findByRole('button', { name: 'הסרת חדשה' })).toBeInTheDocument();
    expect(student('stu-5').tags).toContain('חדשה');

    await user.click(screen.getByRole('button', { name: 'הסרת חדשה' }));
    await waitFor(() => expect(screen.queryByText('חדשה')).not.toBeInTheDocument());
    expect(student('stu-5').tags).not.toContain('חדשה');
  });

  it('shows a message next to the field for an empty tag', async () => {
    const user = userEvent.setup();
    renderCard(MANAGER, 'stu-5');

    await user.click(await screen.findByRole('button', { name: 'הוספת תגית' }));
    await user.click(screen.getByRole('button', { name: 'הוספה' }));
    expect(screen.getByText('חובה תגית')).toBeInTheDocument();
  });

  it('S03.1: the attendance tab shows the totals and the records', async () => {
    renderCard(MANAGER, 'stu-1', '?tab=attendance');

    expect(await screen.findByRole('tab', { name: 'נוכחות', selected: true })).toBeInTheDocument();
    expect(await screen.findByText('אחוז נוכחות')).toBeInTheDocument();
    expect(screen.getByText('פירוט')).toBeInTheDocument();
    expect((await screen.findAllByText('יום שלם')).length).toBeGreaterThan(0);
  });

  it('S03.2: the grades tab shows the grades by subject', async () => {
    renderCard(MANAGER, 'stu-1', '?tab=grades');

    expect(await screen.findByText('ציונים לפי מקצוע')).toBeInTheDocument();
    expect(await screen.findByText('עברית')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'מגמה' })).toBeInTheDocument();
  });

  it('an empty tab explains and offers the matching add button', async () => {
    // Two users: the attendance tab needs N02, which only the homeroom role has, and the grades
    // of a student (G02) are given only to a teacher of the student's class. No mock user is
    // both for one class, so each tab is checked with its own user.

    // attendance: a homeroom teacher may mark attendance (N01); stu-29 (ח2) has no attendance
    const { unmount } = renderCard(HOMEROOM, 'stu-29', '?tab=attendance');
    expect(await screen.findByText('עוד לא נרשמה נוכחות לתלמיד')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'רישום נוכחות' })).toBeInTheDocument();
    unmount();

    // grades: mor.dahan teaches English in ז2 and may enter grades (G01); ז2 has no assessments
    renderCard('mock.mor.dahan@school.example', 'stu-9', '?tab=grades');
    expect(await screen.findByText('עוד אין ציונים לתלמיד')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'הזנת ציונים' })).toBeInTheDocument();
  });

  it('S03.3: the behavior notes tab shows S06 with its add button', async () => {
    const user = userEvent.setup();
    renderCard(MANAGER, 'stu-1', '?tab=notes');

    expect(await screen.findByText('מור דהן')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'הוספת הערה' }));
    expect(screen.getByLabelText(/תיאור/)).toBeInTheDocument();
  });

  it('hides a tab the user may not read and does not request its data', async () => {
    const requested: string[] = [];
    server.events.on('request:start', ({ request }) => {
      requested.push(new URL(request.url).pathname);
    });
    renderCard(PARENT, 'stu-17');

    expect(
      await screen.findByRole('heading', { name: nameOf('stu-17'), level: 1 }),
    ).toBeInTheDocument();
    // the grades tab shows only after the permissions are loaded (a parent has G02)
    expect(await screen.findByRole('tab', { name: 'ציונים' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'הערות התנהגות' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'הוספת תגית' })).not.toBeInTheDocument();
    expect(requested.some((p) => p.endsWith('/notes'))).toBe(false);
    server.events.removeAllListeners();
  });

  it('the secretary sees details and attendance, without grades and notes', async () => {
    renderCard(SECRETARY, 'stu-1');

    expect(await screen.findByRole('tab', { name: 'נוכחות' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'ציונים' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'הערות התנהגות' })).not.toBeInTheDocument();
  });

  it('shows the error state with a retry when the summary fails', async () => {
    server.use(
      http.get('*/api/students/:id/summary', () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
    );
    renderCard(MANAGER, 'stu-1');

    expect(await screen.findByText('לא הצלחנו לטעון את התמצית')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'נסי שוב' })).toBeInTheDocument();
  });

  it('shows the forbidden state on 403 and not-found for an unknown student', async () => {
    server.use(
      http.get('*/api/students/:id', () =>
        HttpResponse.json({ error: { code: 'FORBIDDEN', message: 'x' } }, { status: 403 }),
      ),
    );
    const { unmount } = renderCard(MANAGER, 'stu-1');
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
    unmount();
    server.resetHandlers();

    renderCard(MANAGER, 'unknown');
    expect(await screen.findByText('העמוד לא נמצא')).toBeInTheDocument();
  });

  it('a parent sees the tags but cannot add or remove them', async () => {
    student('stu-17').tags = ['מעקב'];
    renderCard(PARENT, 'stu-17');

    expect(await screen.findByRole('tab', { name: 'ציונים' })).toBeInTheDocument();
    expect(screen.getByText('מעקב')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'הוספת תגית' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'הסרת מעקב' })).not.toBeInTheDocument();
  });

  it('a parent who lands on /students/s03/:id gets the card of their child', async () => {
    renderCard(PARENT, ':id');

    expect(
      await screen.findByRole('heading', { name: nameOf('stu-17'), level: 1 }),
    ).toBeInTheDocument();
  });

  it('a teacher sees the class name from student.className', async () => {
    renderCard(HOMEROOM, 'stu-1');

    expect(
      await screen.findByRole('heading', { name: nameOf('stu-1'), level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('ז1', { selector: 'span' })).toBeInTheDocument();
  });
});
