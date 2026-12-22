import type { Me } from '../api/types';

const API = import.meta.env.VITE_API_URL;

async function me(email: string) {
  const res = await fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer mock.${email}` } });
  return (await res.json()) as Me;
}

describe('mock /auth/me', () => {
  it('returns the student herself in students', async () => {
    const body = await me('yuval.klein@school.example');
    expect(body.landing).toBe('G02');
    expect(body.user.students).toEqual([{ id: 'stu-2', firstName: 'יובל', lastName: 'קליין' }]);
  });

  it("returns a parent's children", async () => {
    const body = await me('amit.biton@school.example');
    expect(body.user.students).toEqual([{ id: 'stu-17', firstName: 'נועם', lastName: 'ביטון' }]);
  });

  it('returns no students for staff, and the institution id', async () => {
    const body = await me('mor.dahan@school.example');
    expect(body.user.students).toEqual([]);
    expect(body.user.institutionId).toBe('inst-1');
  });
});
