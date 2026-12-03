import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForgotPasswordMutation, useResetPasswordMutation } from '../../api/authApi';
import { errorMessage, fieldErrors } from '../../api/errors';
import { Alert, Button, Stepper, TextField } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { missingInPassword } from '../A02-join-invite/password';

const STEPS = ['בקשת קישור', 'בדיקת מייל', 'סיסמה חדשה', 'הושלם'];

function Card({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-6" dir="rtl">
      <div className="w-full max-w-lg rounded-xl border border-line bg-surface p-8 shadow-md">
        <div className="mb-6 flex items-center justify-end gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600 text-white">
            <Icon name="check" size={22} />
          </span>
          <span className="text-h2 text-fg">ניהול פדגוגי</span>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function PasswordResetScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [forgot, forgotState] = useForgotPasswordMutation();
  const [reset, resetState] = useResetPasswordMutation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [validationError, setValidationError] = useState('');
  const [requested, setRequested] = useState(false);
  const [completed, setCompleted] = useState(false);

  const forgotFields = fieldErrors(forgotState.error);
  const resetFields = fieldErrors(resetState.error);
  const missing = missingInPassword(password);

  async function onForgot() {
    setValidationError('');
    if (!email.trim() || !email.includes('@')) {
      setValidationError('נא להזין כתובת אימייל תקינה');
      return;
    }
    try {
      await forgot({ email: email.trim() }).unwrap();
      setRequested(true);
    } catch {
      /* The API alert is rendered below. */
    }
  }

  async function onReset(e: FormEvent) {
    e.preventDefault();
    setValidationError('');
    if (!token) {
      setValidationError('כדי לשמור סיסמה חדשה, פתחו את קישור האיפוס שנשלח למייל.');
      return;
    }
    if (missing.length) {
      setValidationError(`הסיסמה חלשה מדי. חסר בה: ${missing.join(', ')}.`);
      return;
    }
    if (password !== confirmPassword) {
      setValidationError('הסיסמאות אינן תואמות.');
      return;
    }
    try {
      await reset({ token, password }).unwrap();
      setCompleted(true);
    } catch {
      /* The API alert is rendered below. */
    }
  }

  let current = 1;
  if (requested && !token) current = 2;
  if (token && !completed) current = 3;
  if (completed) current = 4;

  return (
    <Card>
      <h1 className="mb-5 text-h1 text-fg">שכחתי סיסמה ואיפוס</h1>
      <Stepper steps={STEPS} current={current} className="mb-6 justify-center" />

      {completed ? (
        <div className="space-y-4">
          <Alert tone="success">
            הסיסמה החדשה נשמרה. כל המכשירים האחרים נותקו מהחשבון.
          </Alert>
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={() => navigate('/login')}
          >
            חזרה להתחברות
          </Button>
        </div>
      ) : (
        <>
          {requested && !token && (
            <Alert tone="success" className="mb-4">
              אם כתובת המייל קיימת במערכת, נשלח אליה קישור לאיפוס הסיסמה.
            </Alert>
          )}
          {validationError && (
            <Alert tone="danger" className="mb-4">
              {validationError}
            </Alert>
          )}
          {forgotState.error && !Object.keys(forgotFields).length && (
            <Alert tone="danger" className="mb-4">
              {errorMessage(forgotState.error)}
            </Alert>
          )}
          {resetState.error && !Object.keys(resetFields).length && (
            <Alert tone="danger" className="mb-4">
              {errorMessage(resetState.error)}
            </Alert>
          )}

          <form onSubmit={onReset} className="flex flex-col gap-4" noValidate>
            <TextField
              label="אימייל *"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="הקלידו כאן"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={forgotFields.email}
              aria-required="true"
            />
            <TextField
              label="סיסמה חדשה עם מד חוזק *"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="הקלידו כאן"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={resetFields.password}
              hint={missing.length ? `חוזק חלש — חסר: ${missing.join(', ')}` : 'הסיסמה עומדת במדיניות'}
              aria-required="true"
            />
            <TextField
              label="אימות סיסמה *"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              placeholder="הקלידו כאן"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              aria-required="true"
            />

            <div className="mt-1 flex flex-col gap-2">
              <Button
                type="button"
                variant="primary"
                className="w-full"
                loading={forgotState.isLoading}
                onClick={onForgot}
              >
                שלח קישור
              </Button>
              <Button
                type="submit"
                variant="secondary"
                className="w-full"
                loading={resetState.isLoading}
              >
                שמור סיסמה
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => navigate('/login')}
              >
                חזרה להתחברות
              </Button>
            </div>
          </form>
        </>
      )}
    </Card>
  );
}
