import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../mocks/server';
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
    await screen.findByRole('heading', { name: 'תלמיד חדש' });

    await userEvent.click(screen.getByRole('button', { name: 'שמור' }));

    const errors = await screen.findAllByText('שדה חובה');
    expect(errors.length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'תלמיד חדש' })).toBeInTheDocument();
  });

  it('shows an error when the national id already exists', async () => {
    open();
    await screen.findByRole('heading', { name: 'תלמיד חדש' });

    // 123456782 שייך לתלמיד שכבר קיים במוק (studentForm.ts)
    await userEvent.type(screen.getByLabelText(/תעודת זהות/), '123456782');
    await userEvent.tab();

    expect(
      await screen.findByText('תלמיד עם תעודת זהות זו כבר קיים במערכת'),
    ).toBeInTheDocument();
  });
});