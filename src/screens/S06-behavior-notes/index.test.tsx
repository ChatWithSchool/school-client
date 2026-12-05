import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { resetStudentNotes } from '../../mocks/studentNotes';
import { server } from '../../mocks/server';
import { shared } from '../../mocks/shared';
import { renderWithProviders } from '../../test/utils';
import Screen from './index';

const MANAGER = 'mock.yuval.mizrahi@school.example';
const PARENT = 'mock.amit.biton@school.example';

// the first student has three notes, the second has none (see mocks/studentNotes.ts)
const withNotes = () => `/students/s06?student=${shared.students[0].id}`;
const withoutNotes = () => `/students/s06?student=${shared.students[1].id}`;

const dayAndMonth = new Intl.DateTimeFormat('he-IL', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'Asia/Jerusalem',
});
const today = () => {
  const parts = dayAndMonth.formatToParts(new Date());
  const part = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${part('day')}.${part('month')}`;
};

describe('S06 behavior notes screen', () => {
  beforeEach(() => resetStudentNotes());

  it('shows the list with its columns and the new-note form', async () => {
    renderWithProviders(<Screen />, { token: MANAGER, route: withNotes() });

    expect(await screen.findByText('מור דהן')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'הערות התנהגות', level: 1 })).toBeInTheDocument();
    for (const name of ['תאריך', 'סוג', 'חומרה', 'נכתב ע"י', 'נראה להורה']) {
      expect(screen.getByRole('columnheader', { name })).toBeInTheDocument();
    }
    expect(await screen.findByRole('combobox', { name: /סוג/ })).toBeInTheDocument();
    expect(screen.getByLabelText(/תיאור/)).toHaveAttribute('placeholder', 'הקלידו כאן');
  });

  it('shows the empty state for a student without notes', async () => {
    renderWithProviders(<Screen />, { token: MANAGER, route: withoutNotes() });
    expect(await screen.findByText('עוד לא נרשמו הערות התנהגות')).toBeInTheDocument();
  });

  it('asks for a type and a description before saving', async () => {
    renderWithProviders(<Screen />, { token: MANAGER, route: withNotes() });
    await userEvent.click(await screen.findByRole('button', { name: 'שמירת הערה' }));
    expect(await screen.findByText('יש לבחור סוג הערה')).toBeInTheDocument();
    expect(screen.getByText('חובה תיאור')).toBeInTheDocument();
  });

  it('saves a note with its author and date, and keeps it in the list', async () => {
    renderWithProviders(<Screen />, { token: MANAGER, route: withNotes() });

    await userEvent.click(await screen.findByRole('combobox', { name: /סוג/ }));
    await userEvent.click(screen.getByRole('option', { name: 'משמעת' }));
    await userEvent.type(screen.getByLabelText(/תיאור/), 'הפרעה בשיעור');
    await userEvent.click(screen.getByRole('button', { name: 'שמירת הערה' }));

    // the header row and now four notes, the newest first
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(5));
    const newest = screen.getAllByRole('row')[1];
    expect(within(newest).getByText('יובל מזרחי')).toBeInTheDocument(); // the signed-in user
    expect(within(newest).getByText(today())).toBeInTheDocument();
    expect(within(newest).getByText('משמעת')).toBeInTheDocument();
    expect(screen.getByLabelText(/תיאור/)).toHaveValue(''); // the form is clear again
  });

  it('hides the form and the add button from a user with read permission only', async () => {
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({
          user: { id: 'u1', firstName: 'יובל', lastName: 'מזרחי', email: 'y@school.example', roles: ['management'] },
          permissions: { S06: 'read' },
          landing: 'S06',
        }),
      ),
    );
    renderWithProviders(<Screen />, { token: MANAGER, route: withNotes() });

    expect(await screen.findByText('מור דהן')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'הוספת הערה' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'שמירת הערה' })).not.toBeInTheDocument();
  });

  it('shows "no permission" to a role without the screen', async () => {
    renderWithProviders(<Screen />, { token: PARENT, route: withNotes() });
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });

  it('shows an error with a retry button when the server fails', async () => {
    server.use(
      http.get('*/api/students/:id/notes', () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'שגיאת שרת' } }, { status: 500 }),
      ),
    );
    renderWithProviders(<Screen />, { token: MANAGER, route: withNotes() });
    expect(await screen.findByText('שגיאת שרת')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'נסי שוב' })).toBeInTheDocument();
  });

  it('asks to open the notes from the student card when no student is chosen', async () => {
    renderWithProviders(<Screen />, { token: MANAGER, route: '/students/s06' });
    expect(await screen.findByText('לא נבחר תלמיד')).toBeInTheDocument();
  });
});


