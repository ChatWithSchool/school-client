import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { err } from '../../mocks/http';
import { server } from '../../mocks/server';
import { STAFF } from '../../mocks/shared';
import { renderWithProviders } from '../../test/utils';
import TimetableEditScreen from './index';

const MANAGER = 'mock.yuval.mizrahi@school.example';
const TEACHER = 'mock.mor.dahan@school.example';
const PARENT = 'mock.amit.biton@school.example';

// From the seed in mocks/shared: classes ז1 and ח1 have lessons on Sunday to Thursday, periods
// 1 to 4; ט1 has none. On Sunday, period 1, ח1 has English with the English teacher in כיתה 201.
const fullName = (i: number) => `${STAFF[i].firstName} ${STAFF[i].lastName}`;
const ENG_TEACHER = fullName(8); // teaches ח1 on Sunday, period 1
const FREE_TEACHER = fullName(7); // science, no lessons in the seed

type User = ReturnType<typeof userEvent.setup>;

async function renderScreen() {
  const user = userEvent.setup();
  renderWithProviders(<TimetableEditScreen />, { token: MANAGER });
  await screen.findByRole('table');
  return user;
}

/** Choosing in a Radix Select: open the combobox, then click the option. */
async function choose(user: User, field: RegExp, option: string) {
  await user.click(screen.getByRole('combobox', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
}

async function showClass(user: User, name: string) {
  await choose(user, /מערכת של/, `כיתה ${name}`);
}

/** Opens a new lesson on Sunday, period 1 of class ט1 (an empty week). */
async function newLessonInEmptyClass(user: User) {
  await showClass(user, 'ט1');
  await user.click(screen.getByRole('button', { name: /יום ראשון, שיעור 1: משבצת פנויה/ }));
}

async function fillLesson(user: User, v: { subject: string; teacher: string; room: string }) {
  await choose(user, /מקצוע/, v.subject);
  await choose(user, /מורה/, v.teacher);
  await choose(user, /חדר/, v.room);
}

const save = (user: User) => user.click(screen.getByRole('button', { name: /^שמירת/ }));

describe('TimetableEditScreen (T02)', () => {
  test('shows the header, the grid and the lesson form', async () => {
    await renderScreen();
    expect(screen.getByRole('heading', { level: 1, name: 'עריכת מערכת שעות' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'שיעור חדש' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'שמירת שיעור' })).toBeInTheDocument();
  });

  test('publish is disabled (it is left out of v1-lite)', async () => {
    await renderScreen();
    expect(screen.getByRole('button', { name: 'פרסום' })).toBeDisabled();
  });

  test('shows the lessons of the chosen class', async () => {
    const user = await renderScreen();
    await showClass(user, 'ח1');
    expect(screen.getByRole('button', { name: /יום ראשון, שיעור 1: אנגלית/ })).toBeInTheDocument();
  });

  test('shows the empty state for a class without lessons', async () => {
    const user = await renderScreen();
    await showClass(user, 'ט1');
    expect(screen.getByText(/עדיין אין שיעורים לכיתה ט1/)).toBeInTheDocument();

    // the button opens a new lesson on Sunday, period 1, and the grid stays visible
    await user.click(screen.getByRole('button', { name: 'הוספת שיעור' }));
    expect(screen.getByRole('button', { name: /יום ראשון, שיעור 1: משבצת פנויה/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('shows a validation error when required fields are missing', async () => {
    const user = await renderScreen();
    await save(user);
    expect(screen.getByRole('alert')).toHaveTextContent('נא למלא את כל שדות החובה');
  });

  test('detects a teacher conflict', async () => {
    const user = await renderScreen();
    await newLessonInEmptyClass(user);
    await fillLesson(user, { subject: 'מדעים', teacher: ENG_TEACHER, room: 'אולם' });
    await save(user);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('התנגשות מורה');
    expect(alert).toHaveTextContent('כיתה ח1');
  });

  test('detects a room conflict', async () => {
    const user = await renderScreen();
    await newLessonInEmptyClass(user);
    await fillLesson(user, { subject: 'מדעים', teacher: FREE_TEACHER, room: 'כיתה 201' });
    await save(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('התנגשות חדר');
  });

  test('detects a class conflict', async () => {
    const user = await renderScreen();
    await newLessonInEmptyClass(user);
    await choose(user, /כיתה \/ קבוצה/, 'כיתה ח1');
    await fillLesson(user, { subject: 'מדעים', teacher: FREE_TEACHER, room: 'אולם' });
    await save(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('התנגשות כיתה');
  });

  test('an inactive room cannot be chosen', async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole('combobox', { name: /חדר/ }));
    expect(await screen.findByRole('option', { name: 'כיתה 302 (מושבת)' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  test('saves a new lesson and shows it in the grid', async () => {
    const user = await renderScreen();
    await newLessonInEmptyClass(user);
    await fillLesson(user, { subject: 'מדעים', teacher: FREE_TEACHER, room: 'אולם' });
    await save(user);
    expect(
      await screen.findByRole('button', { name: /יום ראשון, שיעור 1: מדעים/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('edits a lesson', async () => {
    const user = await renderScreen();
    await showClass(user, 'ח1');
    await user.click(screen.getByRole('button', { name: /יום ראשון, שיעור 1: אנגלית/ }));
    expect(screen.getByRole('heading', { name: 'עריכת שיעור' })).toBeInTheDocument();

    await choose(user, /חדר/, 'אולם');
    await user.click(screen.getByRole('button', { name: 'שמירת שינויים' }));

    expect(
      await screen.findByRole('button', { name: /יום ראשון, שיעור 1: אנגלית, .*אולם/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'שיעור חדש' })).toBeInTheDocument();
  });

  test('deletes a lesson after confirming', async () => {
    const user = await renderScreen();
    await showClass(user, 'ח1');
    await user.click(screen.getByRole('button', { name: /יום ראשון, שיעור 1: אנגלית/ }));
    await user.click(screen.getByRole('button', { name: 'מחיקת שיעור' }));

    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'מחיקה' }));

    expect(
      await screen.findByRole('button', { name: /יום ראשון, שיעור 1: משבצת פנויה/ }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  test('the teacher picker reads GET /teachers, not /staff (a coordinator has no access to I04)', async () => {
    // /staff belongs to I04: a coordinator gets 403 there. The picker must still be filled.
    server.use(http.get('*/api/staff', () => err(403, 'FORBIDDEN', 'אין הרשאה לפעולה זו')));
    const user = await renderScreen();
    await user.click(screen.getByRole('combobox', { name: /מורה/ }));
    expect(await screen.findByRole('option', { name: ENG_TEACHER })).toBeInTheDocument();
  });

  test('without the room list (GET /rooms fails) the grid still loads, with a warning', async () => {
    server.use(http.get('*/api/rooms', () => err(404, 'NOT_FOUND', 'הנתיב לא נמצא')));
    await renderScreen();
    expect(
      screen.getByText('רשימת החדרים לא זמינה כרגע. אפשר לצפות במערכת ולשבץ שיעורים ללא חדר.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('הנתיב לא נמצא')).not.toBeInTheDocument();
  });

  test('shows "no permission" to a parent', async () => {
    renderWithProviders(<TimetableEditScreen />, { token: PARENT });
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });

  test('shows "no permission" to a teacher', async () => {
    renderWithProviders(<TimetableEditScreen />, { token: TEACHER });
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });
});
