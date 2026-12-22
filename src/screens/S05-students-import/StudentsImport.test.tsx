import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { shared } from '../../mocks/shared';
import { renderWithProviders } from '../../test/utils';
import StudentsImport from '.';
import { isValidNationalId, parseCsv, readStudentRows } from './csv';

const SECRETARY = 'mock.or.barak@school.example';
const TEACHER = 'mock.mor.dahan@school.example';

const csvFile = (text: string, name = 'students.csv') =>
  new File([text], name, { type: 'text/csv' });

describe('S05 csv helpers', () => {
  it('reads quoted cells and CRLF lines', () => {
    expect(parseCsv('a,"b, c","d ""e"""\r\n1,2,3')).toEqual([
      ['a', 'b, c', 'd "e"'],
      ['1', '2', '3'],
    ]);
  });

  it('maps Hebrew or English headers and reports missing columns', () => {
    const ok = readStudentRows('firstName,lastName,nationalId,class\nנועה,כהן,123456782,ז1');
    expect(ok.rows[0]).toMatchObject({ row: 2, firstName: 'נועה', className: 'ז1' });
    expect(readStudentRows('שם פרטי,כיתה\nנועה,ז1').missing).toEqual(['שם משפחה', 'תעודת זהות']);
  });

  it('checks the id check digit', () => {
    expect(isValidNationalId('123456782')).toBe(true);
    expect(isValidNationalId('123456789')).toBe(false);
  });
});

describe('S05 students import screen', () => {
  it('checks a file, shows the counts and imports the valid rows', async () => {
    const existing = shared.students[0];
    const before = shared.students.length;
    const csv = [
      'שם פרטי,שם משפחה,תעודת זהות,כיתה,תאריך לידה',
      'נועה,כהן,123456782,ז1,2013-04-12',
      `${existing.firstName},שם-חדש,${existing.nationalId},ז1,`,
      'שי,סבן,123456782,ט9,',
    ].join('\n');

    renderWithProviders(<StudentsImport />, { token: SECRETARY });
    await screen.findByRole('button', { name: 'הורדת תבנית' });
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    await userEvent.upload(input, csvFile(csv));

    expect(
      await screen.findByText('תעודת הזהות מופיעה פעמיים בקובץ · כיתה לא קיימת'),
    ).toBeInTheDocument();
    // one new student and one update (the id already exists); the third row is rejected
    await userEvent.click(screen.getByRole('button', { name: 'ייבא 2 תקינות' }));
    expect(await screen.findByText('נוספו')).toBeInTheDocument();
    expect(shared.students).toHaveLength(before + 1);
    expect(shared.students[0].lastName).toBe('שם-חדש');
  });

  it('rejects a file without the required columns', async () => {
    renderWithProviders(<StudentsImport />, { token: SECRETARY });
    await screen.findByRole('button', { name: 'הורדת תבנית' });
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    await userEvent.upload(input, csvFile('שם,כיתה\nנועה,ז1'));
    expect(await screen.findByText(/חסרות עמודות בקובץ/)).toBeInTheDocument();
  });

  it('shows "no permission" to a teacher', async () => {
    renderWithProviders(<StudentsImport />, { token: TEACHER });
    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });
});
