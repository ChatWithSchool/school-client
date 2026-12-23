import { http, HttpResponse } from 'msw';
import { authz } from './http';
import { permissionsFor } from './permissions';
import { CLASSES, STAFF, shared } from './shared';

const ROLE_LABEL: Record<string, string> = {
  management: 'הנהלה',
  coordinator: 'רכז/ת',
  secretary: 'מזכירות',
  homeroom: 'מחנך/ת',
  teacher: 'מורה',
};

const normalize = (text: string) =>
  text
    .replace(/[-'"׳״]/g, '')
    .trim()
    .toLowerCase();

/** S09: GET /search?q=&types= */
export const searchHandlers = [
  http.get('*/api/search', ({ request }) => {
    const a = authz(request, 'S09', 'read');
    if (a.res) return a.res;

    const params = new URL(request.url).searchParams;
    const q = params.get('q') ?? '';
    const types = params.get('types')?.split(',');
    const term = normalize(q);
    // the search starts after two letters
    if (term.length < 2) return HttpResponse.json({ q, items: [] });

    // a teacher or a homeroom teacher does not find students outside her classes
    const ownClasses = STAFF.find((s) => s.id === a.user.email)?.classIds ?? [];
    const scoped = permissionsFor(a.user.roles).S09 === 'scoped';
    const className = (id: string) => CLASSES.find((c) => c.id === id)?.name ?? '';

    const items = [
      ...shared.students
        .filter((s) => s.status === 'active' && (!scoped || ownClasses.includes(s.classId)))
        .map((s) => ({
          type: 'student',
          id: s.id,
          name: `${s.firstName} ${s.lastName}`,
          detail: `כיתה ${className(s.classId)}`,
        })),
      ...STAFF.filter((s) => s.status === 'active').map((s) => ({
        type: 'staff',
        id: s.id,
        name: `${s.firstName} ${s.lastName}`,
        detail: s.roles.map((r) => ROLE_LABEL[r] ?? r).join(', '),
      })),
      ...CLASSES.filter((c) => !scoped || ownClasses.includes(c.id)).map((c) => ({
        type: 'class',
        id: c.id,
        name: `כיתה ${c.name}`,
        detail: `שכבה ${c.grade}`,
      })),
    ].filter(
      (item) =>
        (!types || types.includes(item.type)) &&
        (normalize(item.name).includes(term) || normalize(item.detail).includes(term)),
    );

    return HttpResponse.json({ q, items });
  }),
];
