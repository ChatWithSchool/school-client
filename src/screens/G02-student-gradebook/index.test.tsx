import { screen, within } from '@testing-library/react';
import { STAFF, STAFF_ID, shared } from '../../mocks/shared';
import { renderWithProviders } from '../../test/utils';
import StudentGradebook from '.';

const MANAGER = 'mock.yuval.mizrahi@school.example';
const STUDENT = 'mock.yuval.klein@school.example'; // stu-2
const PARENT = 'mock.amit.biton@school.example'; // הורה של stu-17
const SECRETARY = 'mock.or.barak@school.example'; // אין לה G02

const setup = (token: string, query = '') =>
  renderWithProviders(<StudentGradebook />, { route: `/grades/g02${query}`, token });

const nameOf = (id: string) => {
  const s = shared.students.find((x) => x.id === id)!;
  return `${s.firstName} ${s.lastName}`;
};

/** הציון של התלמיד במבחן אחד, מהנתונים המשותפים */
const scoreOf = (studentId: string, assessmentId: string) =>
  shared.grades.find((g) => g.studentId === studentId && g.assessmentId === assessmentId)!.score;

describe('G02 student gradebook', () => {
  it('shows management the student name, the subjects and the averages', async () => {
    setup(MANAGER, '?student=stu-17');
    expect(
      await screen.findByRole('heading', { name: `ציונים: ${nameOf('stu-17')}`, level: 1 }),
    ).toBeInTheDocument();
    // stu-17 (ח1): מבחן אחד במתמטיקה (asm-1) ואחד באנגלית (asm-2), אז הממוצע הוא הציון
    const math = screen.getByRole('row', { name: /מתמטיקה/ });
    const eng = screen.getByRole('row', { name: /אנגלית/ });
    expect(within(math).getAllByRole('cell')[2]).toHaveTextContent(
      String(scoreOf('stu-17', 'asm-1')),
    );
    expect(within(eng).getAllByRole('cell')[2]).toHaveTextContent(
      String(scoreOf('stu-17', 'asm-2')),
    );
  });

  it('shows a student her own grades without ?student=', async () => {
    setup(STUDENT);
    expect(
      await screen.findByRole('heading', { name: `ציונים: ${nameOf('stu-2')}`, level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /עברית/ })).toBeInTheDocument();
  });

  it('shows a parent the grades of the child without ?student=', async () => {
    setup(PARENT);
    expect(
      await screen.findByRole('heading', { name: `ציונים: ${nameOf('stu-17')}`, level: 1 }),
    ).toBeInTheDocument();
  });

  it('shows the teachers feedback with the author name', async () => {
    setup(MANAGER, '?student=stu-17');
    const feedback = await screen.findByRole('region', { name: 'משוב מורים' });
    const author = STAFF.find((s) => s.id === STAFF_ID.mathH1)!;
    expect(within(feedback).getByText(/עבודה מסודרת/)).toBeInTheDocument();
    expect(
      within(feedback).getByText(new RegExp(`${author.firstName} ${author.lastName}`)),
    ).toBeInTheDocument();
  });

  it('shows "no permission" to a role without the screen', async () => {
    setup(SECRETARY);
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });
});
