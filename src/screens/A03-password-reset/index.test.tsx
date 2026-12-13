import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '../../test/utils';
import PasswordResetScreen from '.';

function open(path = '/forgot-password') {
  return renderWithProviders(
    <Routes>
      <Route path="/forgot-password" element={<PasswordResetScreen />} />
      <Route path="/login" element={<p>landed at login</p>} />
    </Routes>,
    { route: path },
  );
}

describe('A03 password reset', () => {
  it('shows the complete Figma form and its three actions', () => {
    open();
    expect(screen.getByRole('heading', { name: 'שכחתי סיסמה ואיפוס' })).toBeInTheDocument();
    expect(screen.getByLabelText(/אימייל/)).toBeInTheDocument();
    expect(screen.getByLabelText(/סיסמה חדשה/)).toBeInTheDocument();
    expect(screen.getByLabelText(/אימות סיסמה/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'שלח קישור' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'שמור סיסמה' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'חזרה להתחברות' })).toBeInTheDocument();
  });

  it('requires an email reset link before saving a password', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'שמור סיסמה' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('פתחו את קישור האיפוס');
  });

  it('requests a reset with the same success message', async () => {
    open();
    await userEvent.type(screen.getByLabelText(/אימייל/), 'unknown@school.example');
    await userEvent.click(screen.getByRole('button', { name: 'שלח קישור' }));
    expect(await screen.findByText('בדקו את תיבת המייל')).toBeInTheDocument();
    expect(screen.getByText(/אם כתובת המייל קיימת במערכת/)).toBeInTheDocument();
  });

  it('shows validation for an invalid email', async () => {
    open();
    await userEvent.type(screen.getByLabelText(/אימייל/), 'invalid');
    await userEvent.click(screen.getByRole('button', { name: 'שלח קישור' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('כתובת אימייל תקינה');
  });

  it('blocks a weak password and a mismatched confirmation', async () => {
    open('/forgot-password?token=demo-valid');
    await userEvent.type(screen.getByLabelText(/סיסמה חדשה/), 'abc');
    await userEvent.type(screen.getByLabelText(/אימות סיסמה/), 'different');
    await userEvent.click(screen.getByRole('button', { name: 'שמור סיסמה' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('הסיסמה חלשה מדי');
  });

  it('rejects a mismatched password confirmation', async () => {
    open('/forgot-password?token=demo-valid');
    await userEvent.type(screen.getByLabelText(/סיסמה חדשה/), 'Abcdef12');
    await userEvent.type(screen.getByLabelText(/אימות סיסמה/), 'Abcdef13');
    await userEvent.click(screen.getByRole('button', { name: 'שמור סיסמה' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('הסיסמאות אינן תואמות');
  });

  it('resets with a valid token and password', async () => {
    open('/forgot-password?token=demo-valid');
    await userEvent.type(screen.getByLabelText(/סיסמה חדשה/), 'Abcdef12');
    await userEvent.type(screen.getByLabelText(/אימות סיסמה/), 'Abcdef12');
    await userEvent.click(screen.getByRole('button', { name: 'שמור סיסמה' }));
    expect(await screen.findByText('הסיסמה עודכנה')).toBeInTheDocument();
  });

  it('rejects an expired or used token', async () => {
    open('/forgot-password?token=demo-expired');
    await userEvent.type(screen.getByLabelText(/סיסמה חדשה/), 'Abcdef12');
    await userEvent.type(screen.getByLabelText(/אימות סיסמה/), 'Abcdef12');
    await userEvent.click(screen.getByRole('button', { name: 'שמור סיסמה' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('פג תוקף');
  });
});
