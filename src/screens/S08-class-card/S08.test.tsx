import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '../../test/utils';
import Screen from './index';

const MANAGER = 'mock.yuval.mizrahi@school.example';
const PARENT = 'mock.amit.biton@school.example';

const render = (token: string) =>
  renderWithProviders(
    <Routes>
      <Route path="/students/s08/:id" element={<Screen />} />
    </Routes>,
    { token, route: '/students/s08/cls-h1' },
  );

describe('S08 class card', () => {
  it('shows the class from the API', async () => {
    render(MANAGER);
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByText('כיתה ח1')).toBeInTheDocument();
  });

  it('shows forbidden to a parent', async () => {
    render(PARENT);
    expect(await screen.findByText(/אין.*הרשאה/)).toBeInTheDocument();
  });
});
