// src/screens/I01-institution-structure/I01.test.tsx
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { server } from '../../mocks/server';
import { renderWithProviders } from '../../test/utils';
import Screen from './index';

// כמו ב-Announcements.test.tsx: הטוקנים מוגדרים בקובץ הבדיקה עצמו

const MANAGER = 'mock.yuval.mizrahi@school.example';
const PARENT = 'mock.amit.biton@school.example';

const EMPTY_PREVIEW = /יש לבחור שכבה אחת לפחות/;
const TYPE_HINT = 'יש לבחור קודם סוג מוסד';

type User = ReturnType<typeof userEvent.setup>;

// המשתמש נטען אסינכרונית (GET me), לכן מחכים עד שהטופס מופיע
async function renderScreen() {
  renderWithProviders(<Screen />, { token: MANAGER });
  await screen.findByRole('textbox', { name: /שם המוסד/ });
}

const heading = (name: RegExp) => screen.getByRole('heading', { name });

async function chooseType(user: User, label: string) {
  await user.click(screen.getByRole('combobox', { name: /סוג מוסד/ }));
  await user.click(screen.getByRole('option', { name: label }));
}

async function chooseLevels(user: User, labels: string[]) {
  await user.click(screen.getByRole('combobox', { name: /שכבות לימוד/ }));
  for (const label of labels) {
    await user.click(screen.getByRole('checkbox', { name: label }));
  }
  await user.keyboard('{Escape}');
}

async function fillValidForm(user: User) {
  await user.type(screen.getByRole('textbox', { name: /שם המוסד/ }), 'תל-אביב');
  await chooseType(user, 'בית ספר יסודי');
  await chooseLevels(user, ["ז'"]);
}

async function goToConfirm(user: User) {
  await fillValidForm(user);
  await user.click(screen.getByRole('button', { name: /המשך/ }));
}

// שורות הנתונים בטבלת התצוגה המקדימה (בלי שורת הכותרת)
function previewRows() {
  const table = screen.getByRole('table', { name: /תצוגה מקדימה/ });
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    );
}

describe('I01 institution structure wizard', () => {
  beforeEach(() => {
    // מקפיאים רק את התאריך, כדי שהשנה הנוכחית (תשפ"ז) לא תשתנה עם הזמן
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-20T10:00:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the first setup step and key fields', async () => {
    await renderScreen();

    expect(heading(/אשף הקמת מוסד: מבנה בית הספר/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /המשך/ })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /שם המוסד/ })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /סוג מוסד/ })).toBeInTheDocument();
  });

  it('shows the breadcrumbs from the settings module to the current step', async () => {
    await renderScreen();

    const crumbs = within(screen.getByRole('navigation', { name: 'פירורי לחם' }));
    expect(crumbs.getByText('הגדרות')).toBeInTheDocument();
    expect(crumbs.getByText('אשף הקמת מוסד: מבנה בית הספר')).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('selects the current school year by default', async () => {
    await renderScreen();

    expect(screen.getByRole('combobox', { name: /שנת לימודים נוכחית/ })).toHaveTextContent('תשפ"ז');
  });

  it('shows validation errors when continuing with empty required fields', async () => {
    const user = userEvent.setup();
    await renderScreen();

    await user.click(screen.getByRole('button', { name: /המשך/ }));

    expect(screen.getAllByText('שדה חובה').length).toBeGreaterThan(0);
    expect(heading(/אשף הקמת מוסד: מבנה בית הספר/)).toBeInTheDocument();
  });

  it('reduces the number of required-field errors after one field is filled', async () => {
    const user = userEvent.setup();
    await renderScreen();

    // השנה מלאה כברירת מחדל, ולכן נשארות שלוש שגיאות
    await user.click(screen.getByRole('button', { name: /המשך/ }));
    expect(screen.getAllByText('שדה חובה')).toHaveLength(3);

    await user.type(screen.getByRole('textbox', { name: /שם המוסד/ }), 'תל-אביב');

    expect(screen.getAllByText('שדה חובה')).toHaveLength(2);
  });

  it('updates the preview when the number of classes changes', async () => {
    const user = userEvent.setup();
    await renderScreen();

    await chooseType(user, 'חטיבת ביניים');
    await chooseLevels(user, ["ז'"]);

    await user.click(screen.getByRole('combobox', { name: /מספר כיתות בכל שכבה/ }));
    await user.click(screen.getByRole('option', { name: '3' }));

    expect(previewRows()).toEqual([["שכבה ז'", 'ז1, ז2, ז3']]);
  });

  it('shows an empty state in the preview until a level is chosen', async () => {
    const user = userEvent.setup();
    await renderScreen();

    expect(screen.getByText(EMPTY_PREVIEW)).toBeInTheDocument();

    await chooseType(user, 'בית ספר יסודי');
    expect(screen.getByText(EMPTY_PREVIEW)).toBeInTheDocument();

    await chooseLevels(user, ["א'"]);

    expect(screen.queryByText(EMPTY_PREVIEW)).not.toBeInTheDocument();
  });

  it('offers different levels for each institution type, and none before a type is chosen', async () => {
    const user = userEvent.setup();
    await renderScreen();

    // לפני בחירת סוג מוסד: hint ואין אפשרויות
    expect(screen.getByText(TYPE_HINT)).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: /שכבות לימוד/ }));
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    await user.keyboard('{Escape}');

    // הסוגים של Institution.type בחוזה
    await user.click(screen.getByRole('combobox', { name: /סוג מוסד/ }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'בית ספר יסודי',
      'חטיבת ביניים',
      'תיכון',
      'בית ספר משולב',
    ]);
    await user.keyboard('{Escape}');

    const levelsByType: [string, string[]][] = [
      ['בית ספר יסודי', ["א'", "ב'", "ג'", "ד'", "ה'", "ו'", "ז'", "ח'"]],
      ['חטיבת ביניים', ["ז'", "ח'", "ט'"]],
      ['תיכון', ["ט'", "י'", 'י"א', 'י"ב']],
      ['בית ספר משולב', ["א'", "ב'", "ג'", "ד'", "ה'", "ו'", "ז'", "ח'", "ט'", "י'", 'י"א', 'י"ב']],
    ];

    for (const [type, expected] of levelsByType) {
      await chooseType(user, type);
      expect(screen.queryByText(TYPE_HINT)).not.toBeInTheDocument();

      await user.click(screen.getByRole('combobox', { name: /שכבות לימוד/ }));
      const group = screen.getByRole('group', { name: 'שכבות לימוד' });
      expect(within(group).getAllByRole('checkbox')).toHaveLength(expected.length);
      for (const label of expected) {
        expect(within(group).getByRole('checkbox', { name: label })).toBeInTheDocument();
      }
      await user.keyboard('{Escape}');
    }
  });

  it('orders the preview rows by the level order and not by the order of choosing', async () => {
    const user = userEvent.setup();
    await renderScreen();

    await chooseType(user, 'בית ספר משולב');
    // נבחרות בסדר הפוך מסדר השכבות
    await chooseLevels(user, ['י"ב', "א'"]);

    expect(previewRows()).toEqual([
      ["שכבה א'", 'א1, א2'],
      ['שכבה י"ב', 'יב1, יב2'],
    ]);
  });

  it('resets the chosen levels when the institution type changes', async () => {
    const user = userEvent.setup();
    await renderScreen();

    await chooseType(user, 'חטיבת ביניים');
    await chooseLevels(user, ["ט'"]);
    expect(previewRows()).toEqual([["שכבה ט'", 'ט1, ט2']]);

    await chooseType(user, 'תיכון');

    expect(screen.getByText(EMPTY_PREVIEW)).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: /שכבות לימוד/ }));
    expect(screen.getByRole('checkbox', { name: "ט'" })).not.toBeChecked();
  });

  it('moves to the confirmation step with a summary when the form is valid', async () => {
    const user = userEvent.setup();
    await renderScreen();

    await goToConfirm(user);

    expect(heading(/אשף הקמת מוסד: אישור/)).toBeInTheDocument();
    expect(screen.getByText('תל-אביב')).toBeInTheDocument();
    expect(screen.getByText('בית ספר יסודי')).toBeInTheDocument();
    expect(screen.getByText('תשפ"ז')).toBeInTheDocument();
    expect(screen.getByText("שכבה ז'")).toBeInTheDocument();
    expect(screen.getByText('ז1, ז2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'אישור' })).toBeInTheDocument();
  });

  it('returns to the form with the entered values when pressing back', async () => {
    const user = userEvent.setup();
    await renderScreen();

    await goToConfirm(user);
    await user.click(screen.getByRole('button', { name: /חזרה/ }));

    expect(heading(/אשף הקמת מוסד: מבנה בית הספר/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /שם המוסד/ })).toHaveValue('תל-אביב');
  });

  it('sends the structure of the current institution in the contract shape, then shows success', async () => {
    const user = userEvent.setup();
    const requests: { id: unknown; body: unknown }[] = [];
    let institutionCalls = 0;

    server.use(
      // POST /institutions נדחה מגרסה 1: האשף לא אמור לקרוא לו
      http.post('*/institutions', () => {
        institutionCalls += 1;
        return HttpResponse.json({ id: 'other' }, { status: 201 });
      }),
      http.post('*/institutions/:id/structure', async ({ request, params }) => {
        requests.push({ id: params.id, body: await request.clone().json() });
        // בלי תשובה: הבקשה ממשיכה ל-handler של ה-mock, שבודק את הגוף מול החוזה
        return undefined;
      }),
    );

    await renderScreen();

    await fillValidForm(user);
    // נבחרות בסדר הפוך: order לפי סדר השכבות של סוג המוסד, ולא לפי סדר הבחירה
    await chooseLevels(user, ["ב'"]);
    await user.click(screen.getByRole('button', { name: /המשך/ }));
    await user.click(screen.getByRole('button', { name: 'אישור' }));

    expect(await screen.findByText('מבנה המוסד נשמר בהצלחה.')).toBeInTheDocument();
    expect(institutionCalls).toBe(0);
    expect(requests).toEqual([
      {
        id: 'inst-1',
        body: {
          gradeLevels: [
            { name: 'ב', order: 2, classCount: 2 },
            { name: 'ז', order: 7, classCount: 2 },
          ],
        },
      },
    ]);
  });

  it('shows an error and allows retry when saving the structure fails', async () => {
    const user = userEvent.setup();
    let calls = 0;

    server.use(
      http.post('*/institutions/:id/structure', () => {
        calls += 1;
        return calls === 1
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json({ id: 'inst-1' }, { status: 201 });
      }),
    );

    await renderScreen();

    await goToConfirm(user);
    await user.click(screen.getByRole('button', { name: 'אישור' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('אירעה שגיאה בשמירה');
    expect(screen.getByRole('button', { name: 'אישור' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'אישור' }));

    expect(await screen.findByText('מבנה המוסד נשמר בהצלחה.')).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it('shows the forbidden state and no form for a user without write permission', async () => {
    renderWithProviders(<Screen />, { token: PARENT });

    expect(await screen.findByText(/אין לך הרשאה/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /שם המוסד/ })).not.toBeInTheDocument();
  });

  it('shows the forbidden state for a visitor without a token', () => {
    renderWithProviders(<Screen />);

    expect(screen.getByText(/אין לך הרשאה/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /שם המוסד/ })).not.toBeInTheDocument();
  });
});
