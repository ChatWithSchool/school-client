import { http, HttpResponse } from 'msw';
import type { CreateInstitutionStructureInput } from '../api/institutionsApi';
import { authz, err } from './http';

export const institutionHandlers = [
  // I01: the structure of an existing institution (POST /institutions is out of v1).
  http.post('*/api/institutions/:id/structure', async ({ params, request }) => {
    const a = authz(request, 'I01', 'write');
    if (a.res) return a.res;

    // the body as openapi.yaml defines it: { gradeLevels: [{ name, order, classCount, classNames? }] }
    const body = (await request.json()) as Partial<CreateInstitutionStructureInput>;
    const gradeLevels = Array.isArray(body.gradeLevels) ? body.gradeLevels : [];
    const details: { field: string; message: string }[] = [];

    if (!gradeLevels.length) {
      details.push({ field: 'gradeLevels', message: 'חובה לבחור שכבה אחת לפחות' });
    }
    gradeLevels.forEach((level, i) => {
      if (!level.name?.trim())
        details.push({ field: `gradeLevels[${i}].name`, message: 'חובה שם שכבה' });
      if (!Number.isInteger(level.order))
        details.push({ field: `gradeLevels[${i}].order`, message: 'חובה מיקום שכבה' });
      if (!Number.isInteger(level.classCount) || level.classCount < 1)
        details.push({ field: `gradeLevels[${i}].classCount`, message: 'לפחות כיתה אחת' });
    });

    if (details.length) return err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', details);

    return HttpResponse.json({ id: String(params.id) }, { status: 201 });
  }),
];
