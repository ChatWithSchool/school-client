import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/utils';
import Screen from './index';

const MANAGER = 'mock.yuval.mizrahi@school.example';
const PARENT = 'mock.amit.biton@school.example';
const route = `/students/s09?q=${encodeURIComponent('כהן')}`;

describe('S09 global search', () => {
  it('shows grouped results from the API', async () => {
    renderWithProviders(<Screen />, { token: MANAGER, route });
    expect(await screen.findByRole('heading', { name: 'תלמידים' })).toBeInTheDocument();
  });

  it('shows forbidden to a parent', async () => {
    renderWithProviders(<Screen />, { token: PARENT, route });
    expect(await screen.findByText(/אין.*הרשאה/)).toBeInTheDocument();
  });
});
