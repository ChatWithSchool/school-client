import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../mocks/server';
import { renderWithProviders } from '../../test/utils';
import Screen from './index';

const MANAGER = 'mock.yuval.mizrahi@school.example';
const PARENT = 'mock.amit.biton@school.example';
const GRADE_ID = 'grd-asm-1-stu-17';

describe('G03 grade history screen', () => {
  it('renders the grade history title and rows with author information', async () => {
    renderWithProviders(<Screen />, {
      token: MANAGER,
      route: `/grades/history?gradeId=${GRADE_ID}`,
    });

    expect(screen.getByRole('heading', { name: 'היסטוריית ציון' })).toBeInTheDocument();
    expect(await screen.findByText(/נועם ביטון · מתמטיקה · מבחן בשברים/)).toBeInTheDocument();

    const updatedRow = await screen.findByRole('row', { name: /85/ });
    expect(within(updatedRow).getByText('עמית כהן')).toBeInTheDocument();
    expect(within(updatedRow).getByText('78')).toBeInTheDocument();
    expect(within(updatedRow).getByText('85')).toBeInTheDocument();
  });

  it('shows an empty state when the grade has no history', async () => {
    server.use(http.get('*/grades/:gradeId/history', () => HttpResponse.json({ items: [] })));
    renderWithProviders(<Screen />, {
      token: MANAGER,
      route: `/grades/history?gradeId=${GRADE_ID}`,
    });

    expect(await screen.findByText('אין נתוני היסטוריה להצגה.')).toBeInTheDocument();
    expect(screen.getByText('הציון לא שונה מאז שהוזן.')).toBeInTheDocument();
    // the history is read-only, so nothing here offers to add an item
    expect(screen.queryByText(/אפשר להוסיף/)).not.toBeInTheDocument();
  });

  it('explains that a grade must be selected when the URL has no gradeId', () => {
    renderWithProviders(<Screen />, { token: MANAGER });

    expect(screen.getByText('לא נבחר ציון')).toBeInTheDocument();
    expect(screen.getByText(/לחצי על 'היסטוריה' ליד ציון/)).toBeInTheDocument();
  });

  it('shows an error state when the server fails', async () => {
    server.use(
      http.get('*/grades/:gradeId/history', () => new HttpResponse(null, { status: 500 })),
    );
    renderWithProviders(<Screen />, {
      token: MANAGER,
      route: `/grades/history?gradeId=${GRADE_ID}`,
    });

    expect(await screen.findByText('לא ניתן לטעון את ההיסטוריה.')).toBeInTheDocument();
  });

  it('shows a forbidden state when the user has no permission', async () => {
    renderWithProviders(<Screen />, {
      token: PARENT,
      route: `/grades/history?gradeId=${GRADE_ID}`,
    });

    expect(await screen.findByText('אין לך הרשאה לצפות בעמוד זה')).toBeInTheDocument();
  });
});
