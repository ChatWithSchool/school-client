import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../mocks/server';
import { shared } from '../../mocks/shared';
import { renderWithProviders } from '../../test/utils';
import StudentFormPage from '.';

// משתמשת הדגמה עם הרשאת כתיבה ב-S02 (הנהלה)
const MANAGEMENT_TOKEN = 'mock.yuval.mizrahi@school.example';

const open = () => renderWithProviders(<StudentFormPage />, { token: MANAGEMENT_TOKEN });

describe('S02 student form', () => {
  beforeEach(() => {
    // זמני: עד ש-#32 יוסיף handler ל-GET /classes
    server.use(http.get('*/api/classes', () => HttpResponse.json({ items: [] })));
  });

  it('shows required-field errors when saving an empty form', async () => {
    open();
    // מחכים שהטופס ייטען (הכותרת מופיעה כבר בזמן הטעינה)
    const saveButton = await screen.findByRole('button', { name: 'שמור' });

    await userEvent.click(saveButton);

    const errors = await screen.findAllByText('שדה חובה');
    expect(errors.length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'שמור' })).toBeInTheDocument();
  });

  it('shows an error when the national id already exists', async () => {
    open();
    const idField = await screen.findByLabelText(/תעודת זהות/);

    // ת"ז של תלמיד שכבר קיים ברשימה המשותפת
    await userEvent.type(idField, shared.students[0].nationalId);
    await userEvent.tab();

    expect(
      await screen.findByText('תלמיד עם תעודת זהות זו כבר קיים במערכת'),
    ).toBeInTheDocument();
  });
});