import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { err } from '../../mocks/http';
import { server } from '../../mocks/server';
import { STAFF } from '../../mocks/shared';
import { renderWithProviders } from '../../test/utils';
import TeacherProfileScreen from './index';

// the staff ids of the mock are their emails
const MOR = 'mor.dahan@school.example'; // English teacher, ז1 ז2 ח1
const COLLEAGUE = 'amit.cohen@school.example';
const MOR_STAFF = STAFF.find((s) => s.id === MOR)!;

const token = (email: string) => `mock.${email}`;
const MANAGER = token('yuval.mizrahi@school.example');
const TEACHER = token(MOR);

function renderCard(id: string, as: string) {
  const user = userEvent.setup();
  renderWithProviders(
    <Routes>
      <Route path="/staff/i05/:id" element={<TeacherProfileScreen />} />
    </Routes>,
    { route: `/staff/i05/${id}`, token: as },
  );
  return user;
}

/** Records the bodies of PATCH /staff/:id, and lets the mock answer. */
function recordPatches() {
  const bodies: unknown[] = [];
  server.events.on('request:start', async ({ request }) => {
    if (request.method === 'PATCH' && request.url.includes('/api/staff/'))
      bodies.push(await request.clone().json());
  });
  return bodies;
}

describe('I05 · teacher profile', () => {
  afterEach(() => server.events.removeAllListeners());

  test('management sees the card from GET /staff/{id}', async () => {
    renderCard(MOR, MANAGER);
    expect(
      await screen.findByRole('heading', { name: `${MOR_STAFF.firstName} ${MOR_STAFF.lastName}` }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('אימייל')).toHaveValue(MOR);
    expect(screen.getByLabelText('טלפון')).toHaveValue('050-1234508');
    expect(screen.getByText('פעיל/ה')).toBeInTheDocument();
  });

  test('the subjects and classes tab shows names and weekly hours', async () => {
    const user = renderCard(MOR, MANAGER);
    await user.click(await screen.findByRole('tab', { name: 'מקצועות וכיתות' }));
    const table = await screen.findByRole('table');
    expect(within(table).getAllByText('אנגלית')).toHaveLength(3);
    for (const c of ['ז1', 'ז2', 'ח1']) expect(within(table).getByText(c)).toBeInTheDocument();
  });

  test('management changes the phone and the start date; the card shows them after saving', async () => {
    const bodies = recordPatches();
    const user = renderCard(MOR, MANAGER);
    await user.click(await screen.findByRole('button', { name: 'עריכה' }));

    const phone = screen.getByLabelText('טלפון');
    await user.clear(phone);
    await user.type(phone, '052-7654321');
    // the DatePicker opens on the current start date (the 1st of September): a week later
    await user.click(screen.getByRole('combobox', { name: /תאריך תחילת עבודה/ }));
    await user.keyboard('{ArrowDown}{Enter}');
    await user.click(screen.getByRole('button', { name: 'שמירה' }));

    expect(await screen.findByText('הפרטים נשמרו')).toBeInTheDocument();
    expect(bodies).toHaveLength(1);
    const sent = bodies[0] as { phone: string; startDate: string };
    expect(sent.phone).toBe('052-7654321');
    expect(sent.startDate).toMatch(/^\d{4}-09-08$/);
    await waitFor(() => expect(screen.getByLabelText('טלפון')).toHaveValue('052-7654321'));
    expect(screen.getByLabelText('תאריך תחילת עבודה')).toHaveValue(
      sent.startDate.split('-').reverse().join('.'),
    );
  });

  test('a teacher edits her own phone; the start date stays read-only and is not sent', async () => {
    const bodies = recordPatches();
    const user = renderCard(MOR, TEACHER);
    await user.click(await screen.findByRole('button', { name: 'עריכה' }));

    expect(screen.getByLabelText('תאריך תחילת עבודה')).toHaveAttribute('readonly');
    const phone = screen.getByLabelText('טלפון');
    await user.clear(phone);
    await user.type(phone, '054-1111111');
    await user.click(screen.getByRole('button', { name: 'שמירה' }));

    expect(await screen.findByText('הפרטים נשמרו')).toBeInTheDocument();
    expect(bodies).toEqual([{ phone: '054-1111111' }]);
  });

  test("a teacher's own classes get their names from /me/teaching (she cannot read /subjects)", async () => {
    const user = renderCard(MOR, TEACHER);
    await user.click(await screen.findByRole('tab', { name: 'מקצועות וכיתות' }));
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('ח1')).toBeInTheDocument();
    expect(within(table).getAllByText('אנגלית')).toHaveLength(3);
  });

  test('cancel puts the values back, and an invalid phone is caught before sending', async () => {
    const bodies = recordPatches();
    const user = renderCard(MOR, MANAGER);
    await user.click(await screen.findByRole('button', { name: 'עריכה' }));
    const phone = screen.getByLabelText('טלפון');
    await user.clear(phone);
    await user.type(phone, 'abc');
    await user.click(screen.getByRole('button', { name: 'שמירה' }));
    expect(await screen.findByText('מספר טלפון לא תקין')).toBeInTheDocument();
    expect(bodies).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'ביטול' }));
    expect(screen.getByLabelText('טלפון')).toHaveValue('050-1234508');
  });

  test('emptying an existing phone is an error next to the field, and editing stays open', async () => {
    const bodies = recordPatches();
    const user = renderCard(MOR, MANAGER);
    await user.click(await screen.findByRole('button', { name: 'עריכה' }));
    await user.clear(screen.getByLabelText('טלפון'));
    await user.click(screen.getByRole('button', { name: 'שמירה' }));

    expect(await screen.findByText('אי אפשר למחוק טלפון, אפשר רק לעדכן')).toBeInTheDocument();
    expect(bodies).toEqual([]);
    // still editing: the save button is there and the field is still empty
    expect(screen.getByRole('button', { name: 'שמירה' })).toBeInTheDocument();
    expect(screen.getByLabelText('טלפון')).toHaveValue('');
  });

  test('a save error that is not about a field is shown in a danger alert above the form', async () => {
    server.use(http.patch('*/api/staff/:id', () => err(500, 'INTERNAL', 'שגיאת שרת, נסו שוב')));
    const user = renderCard(MOR, MANAGER);
    await user.click(await screen.findByRole('button', { name: 'עריכה' }));
    await user.type(screen.getByLabelText('שם משפחה'), 'א');
    await user.click(screen.getByRole('button', { name: 'שמירה' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('השמירה נכשלה');
    expect(alert).toHaveTextContent('שגיאת שרת, נסו שוב');
    expect(screen.getByRole('button', { name: 'שמירה' })).toBeInTheDocument();
  });

  test('a field error from the server (400) is shown next to the field', async () => {
    server.use(
      http.patch('*/api/staff/:id', () =>
        err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', [
          { field: 'lastName', message: 'שם המשפחה ארוך מדי' },
        ]),
      ),
    );
    const user = renderCard(MOR, MANAGER);
    await user.click(await screen.findByRole('button', { name: 'עריכה' }));
    await user.type(screen.getByLabelText('שם משפחה'), 'א');
    await user.click(screen.getByRole('button', { name: 'שמירה' }));
    expect(await screen.findByText('שם המשפחה ארוך מדי')).toBeInTheDocument();
  });

  test("a teacher cannot open a colleague's card", async () => {
    renderCard(COLLEAGUE, TEACHER);
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });

  test('a role without access sees "no permission"', async () => {
    renderCard(MOR, token('or.barak@school.example'));
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });

  test('an id that is not a staff member: not found', async () => {
    renderCard('nobody@school.example', MANAGER);
    expect(await screen.findByText('העמוד לא נמצא')).toBeInTheDocument();
  });

  test('a server error shows a message and a retry button', async () => {
    server.use(http.get('*/api/staff/:id', () => err(500, 'INTERNAL', 'שגיאת שרת')));
    renderCard(MOR, MANAGER);
    expect(await screen.findByText('שגיאת שרת')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'נסי שוב' })).toBeInTheDocument();
  });
});
