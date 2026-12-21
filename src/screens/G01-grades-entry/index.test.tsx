import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/utils';
import Screen from './index';

const TEACHER = 'mock.amit.cohen@school.example'; // G01: scoped (can enter grades)
const MANAGER = 'mock.yuval.mizrahi@school.example'; // G01: read (view only)
const PARENT = 'mock.amit.biton@school.example'; // no G01

function renderScreen(props: ComponentProps<typeof Screen> = {}, token = TEACHER) {
  return renderWithProviders(<Screen {...props} />, { token });
}

/** The grade cells open for typing once the user's permissions have arrived. */
async function editableGrade(name: string) {
  const input = await screen.findByRole('textbox', { name: `ציון עבור ${name}` });
  await waitFor(() => expect(input).not.toHaveAttribute('readonly'));
  return input;
}

describe('G01 grades entry screen', () => {
  it('shows the forbidden state to a role without access (parent)', async () => {
    renderScreen({}, PARENT);

    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('lets management view the grades without changing them', async () => {
    renderScreen({}, MANAGER);

    expect(await screen.findByText(/צפייה בלבד/)).toBeInTheDocument();
    const gradeInput = screen.getByRole('textbox', { name: 'ציון עבור אורי כהן' });
    expect(gradeInput).toHaveAttribute('readonly');
    expect(screen.getByRole('textbox', { name: 'הערה לתלמיד אורי כהן' })).toHaveAttribute(
      'readonly',
    );
    fireEvent.change(gradeInput, { target: { value: '10' } });
    expect(gradeInput).toHaveValue('84');
  });

  it('says that a non-numeric grade must be a number', async () => {
    renderScreen();

    const gradeInput = await editableGrade('שירה דוד');
    fireEvent.change(gradeInput, { target: { value: 'abc' } });

    expect(gradeInput).toHaveAttribute('aria-invalid', 'true');
    expect(gradeInput).toHaveAccessibleDescription('הציון חייב להיות מספר');
  });

  it.each(['1e2', '0x1F', '.5', '5.'])('does not take %s as a grade', async (value) => {
    renderScreen();

    const gradeInput = await editableGrade('שירה דוד');
    fireEvent.change(gradeInput, { target: { value } });

    expect(gradeInput).toHaveAccessibleDescription('הציון חייב להיות מספר');
  });

  it('keeps the range message for a negative grade and takes a decimal one', async () => {
    renderScreen();

    const gradeInput = await editableGrade('שירה דוד');
    fireEvent.change(gradeInput, { target: { value: '-5' } });
    expect(gradeInput).toHaveAccessibleDescription('הציון חייב להיות בין 0 ל-100');

    fireEvent.change(gradeInput, { target: { value: '87.5' } });
    expect(gradeInput).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('renders the grade entry header and updates the class average immediately', async () => {
    renderScreen();

    expect(screen.getByRole('heading', { name: 'הזנת ציונים ומשוב' })).toBeInTheDocument();
    expect(screen.getByText('ממוצע כיתתי')).toBeInTheDocument();

    const averageNode = screen.getByTestId('average-metric');
    await screen.findByText('81.2');
    expect(averageNode).toHaveTextContent('81.2');

    const gradeInput = await editableGrade('אורי כהן');
    await userEvent.clear(gradeInput);
    await userEvent.type(gradeInput, '95');

    expect(averageNode).toHaveTextContent('83.4');
    expect(screen.getByRole('textbox', { name: 'הערה לתלמיד אורי כהן' })).toBeInTheDocument();
  });

  it('keeps an out-of-range draft visible, marks the cell invalid, and excludes it from the average', async () => {
    renderScreen();

    const averageNode = screen.getByTestId('average-metric');
    const gradeInput = await editableGrade('שירה דוד');
    fireEvent.change(gradeInput, { target: { value: '101' } });

    expect(gradeInput).toHaveValue('101');
    expect(gradeInput).toHaveAttribute('aria-invalid', 'true');
    expect(averageNode).toHaveTextContent('81.2');
  });

  it('uses the shared loading, empty, and retryable error states', async () => {
    const neverLoaded = new Promise<never[]>(() => {});
    const loading = renderScreen({ loadRows: () => neverLoaded });
    expect(screen.getByRole('status', { name: 'טוען' })).toBeInTheDocument();
    loading.unmount();

    renderScreen({ loadRows: async () => [] });
    expect(await screen.findByText('אין תלמידים להצגה')).toBeInTheDocument();
  });

  it('shows a retryable load error and retries the mock request', async () => {
    const loadRows = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
    renderScreen({ loadRows });

    expect(await screen.findByRole('alert')).toHaveTextContent('אירעה שגיאה, נסי שוב');
    await userEvent.click(screen.getByRole('button', { name: 'נסי שוב' }));

    expect(await screen.findByText('אין תלמידים להצגה')).toBeInTheDocument();
    expect(loadRows).toHaveBeenCalledTimes(2);
  });

  it('marks a failed save and retries it from the grade cell', async () => {
    const saveGrade = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined);
    renderScreen({ saveGrade });

    const gradeInput = await editableGrade('שירה דוד');
    await userEvent.type(gradeInput, '95');

    const retry = await screen.findByRole('button', { name: 'נסי שוב' });
    expect(gradeInput).toHaveAttribute('aria-invalid', 'true');
    await userEvent.click(retry);

    await waitFor(() => expect(saveGrade).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'נסי שוב' })).not.toBeInTheDocument(),
    );
    expect(gradeInput).not.toHaveAttribute('aria-invalid');
  });
});
