import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  PageHeader,
  Button,
  TextField,
  TextArea,
  Select,
  DatePicker,
  Tag,
  Modal,
  useToast,
} from '../../components/ui';
import { ErrorState, ForbiddenState, LoadingSkeleton } from '../../components/StateViews';
import { canWrite, usePermission } from '../../features/auth/usePermission';
import { useGetMeQuery } from '../../api/authApi';
import { useListClassesQuery } from '../../api/subjectsAssignmentsApi';
import { pathFor } from '../../routes/screens';
import {
  useCreateStudentMutation,
  useGetStudentQuery,
  useLazyCheckStudentDuplicateQuery,
  useUpdateStudentMutation,
} from '../../api/studentsApi';
import type {
  Student,
  StudentGuardian,
  StudentGuardianInput,
  StudentInput,
} from '../../api/studentsApi';
import type { ApiErrorBody } from '../../api/types';

export interface FormData {
  firstName: string;
  lastName: string;
  nationalId: string;
  birthDate: Date | null;
  classId: string;
  parentName: string;
  phone: string;
  phoneExtra: string;
  parentEmail: string;
  address: string;
  notes: string;
  tags: string[];
}

interface FormErrors {
  firstName?: string;
  lastName?: string;
  nationalId?: string;
  birthDate?: string;
  classId?: string;
  parentName?: string;
  phone?: string;
  phoneExtra?: string;
  parentEmail?: string;
}

const EMPTY_FORM: FormData = {
  firstName: '',
  lastName: '',
  nationalId: '',
  birthDate: null,
  classId: '',
  parentName: '',
  phone: '',
  phoneExtra: '',
  parentEmail: '',
  address: '',
  notes: '',
  tags: [],
};

// זמני: GET /student-tags לא קיים בחוזה. רשימה קבועה עד שיוגדר endpoint.
const STUDENT_TAGS = ['חדש', 'מעקב', 'תגבור קריאה'];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^0\d{1,2}-?\d{3}-?\d{4}$/;

const DUPLICATE_ID_MESSAGE = 'תלמיד עם תעודת זהות זו כבר קיים במערכת';

// בדיקת תעודת זהות ישראלית כולל ספרת ביקורת
function isValidIsraeliId(id: string): boolean {
  const cleaned = id.trim();
  if (!/^\d{9}$/.test(cleaned)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let digit = Number(cleaned[i]) * ((i % 2) + 1);
    if (digit > 9) digit -= 9;
    sum += digit;
  }

  return sum % 10 === 0;
}

function isValidPhone(phone: string): boolean {
  return PHONE_REGEX.test(phone.replace(/\s/g, ''));
}

function formatDateInput(date: Date | null): string {
  if (!date) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateInput(isoDate: string): Date | null {
  if (!isoDate) return null;
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

// Student מהחוזה -> שדות הטופס
// guardians[0]: ההורה הראשי (שם, טלפון, אימייל). guardians[1]: הטלפון הנוסף.
function toFormData(student: Student): FormData {
  const [firstGuardian, secondGuardian] = student.guardians;
  return {
    firstName: student.firstName,
    lastName: student.lastName,
    nationalId: student.nationalId,
    birthDate: parseDateInput(student.birthDate ?? ''),
    classId: student.classId,
    parentName: firstGuardian?.name ?? '',
    phone: firstGuardian?.phone ?? '',
    phoneExtra: secondGuardian?.phone ?? '',
    parentEmail: firstGuardian?.email ?? '',
    address: student.address ?? '',
    notes: student.notes ?? '',
    tags: student.tags ?? [],
  };
}

// הורה קיים -> Guardian לשליחה, עם כל השדות שלו (כולל userId, כדי לא לנתק את הקישור)
function toGuardianInput(guardian: StudentGuardian): StudentGuardianInput {
  return {
    name: guardian.name,
    relation: guardian.relation,
    phone: guardian.phone,
    email: guardian.email,
    userId: guardian.userId,
  };
}

// שדות הטופס -> StudentInput מהחוזה (הכיוון ההפוך של toFormData)
function toStudentInput(form: FormData, previous?: Student): StudentInput {
  const [prevFirst, prevSecond, ...prevOthers] = previous?.guardians ?? [];
  const parentName = form.parentName.trim();
  const phoneExtra = form.phoneExtra.trim();

  // הורה ראשי: שומרים את השדות הקיימים (relation, userId) ומעדכנים מהטופס
  const guardians: StudentGuardianInput[] = [
    {
      ...(prevFirst ? toGuardianInput(prevFirst) : {}),
      name: parentName,
      phone: form.phone.trim(),
      email: form.parentEmail.trim() || undefined,
    },
  ];

  // טלפון נוסף: נשמר כהורה שני, רק כשהשדה מלא
  if (phoneExtra) {
    guardians.push({
      ...(prevSecond ? toGuardianInput(prevSecond) : {}),
      name: parentName,
      phone: phoneExtra,
    });
  } else if (prevSecond?.userId) {
    // השדה רוקן, אבל ההורה השני מקושר למשתמש: לא מנתקים אותו, רק מסירים את הטלפון
    guardians.push({ ...toGuardianInput(prevSecond), phone: undefined });
  }

  // שאר ההורים נשארים כמו שהם
  guardians.push(...prevOthers.map(toGuardianInput));

  return {
    firstName: form.firstName.trim(),
    lastName: form.lastName.trim(),
    nationalId: form.nationalId.trim(),
    birthDate: formatDateInput(form.birthDate),
    classId: form.classId,
    address: form.address.trim() || undefined,
    notes: form.notes.trim() || undefined,
    tags: form.tags,
    guardians,
  };
}

// מחלץ את הודעת השגיאה מתשובת השרת ({ error: { code, message } }) או מחזיר ברירת מחדל
function getErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null && 'data' in error) {
    const message = (error as { data?: Partial<ApiErrorBody> }).data?.error?.message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return fallback;
}

export default function StudentFormPage() {
  const level = usePermission('S02');
  const hasWriteAccess = canWrite(level);
  const { isLoading: isMeLoading } = useGetMeQuery();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('id');
  const isEdit = Boolean(editId);

  const [form, setForm] = useState<FormData>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isDirty, setIsDirty] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [hydratedId, setHydratedId] = useState<string | null>(null);
  const [isCheckingDuplicates, setIsCheckingDuplicates] = useState(false);

  const navigate = useNavigate();
  const toast = useToast();

  // הערך העדכני של הטופס, לשימוש אחרי await (מונע תוצאת בדיקה ישנה על ערך שהשתנה)
  const latestForm = useRef(form);
  latestForm.current = form;

  const {
    data: student,
    error: studentError,
    refetch: refetchStudent,
  } = useGetStudentQuery(editId ?? '', {
    skip: !editId || !hasWriteAccess,
    refetchOnMountOrArgChange: true,
  });
  const { data: classesData } = useListClassesQuery(undefined, { skip: !hasWriteAccess });
  const [checkDuplicate] = useLazyCheckStudentDuplicateQuery();
  const [createStudent, { isLoading: isCreating }] = useCreateStudentMutation();
  const [updateStudent, { isLoading: isUpdating }] = useUpdateStudentMutation();
  const isSubmitting = isCreating || isUpdating;

  const classOptions = useMemo(
    () => [
      { value: '', label: 'בחרו כיתה' },
      ...(classesData?.items ?? []).map((c) => ({ value: c.id, label: c.name })),
    ],
    [classesData],
  );

  const loadError = studentError
    ? getErrorMessage(studentError, 'שגיאה בטעינת נתוני התלמיד')
    : null;

  // מילוי הטופס פעם אחת כשנתוני התלמיד מגיעים (מצב עריכה)
  useEffect(() => {
    if (!student || hydratedId === student.id) return;
    setForm(toFormData(student));
    setIsDirty(false);
    setHydratedId(student.id);
  }, [student, hydratedId]);

  // אזהרה בסגירת טאב / רענון כשיש שינויים שלא נשמרו
  useEffect(() => {
    if (!isDirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const listPath = pathFor('S01');
  const pageTitle = isEdit ? 'עריכת תלמיד' : 'תלמיד חדש';
  const header = (
    <PageHeader
      title={pageTitle}
      breadcrumbs={[{ label: 'תלמידים', to: listPath }, { label: pageTitle }]}
    />
  );

  // עד שהמשתמשת נטענה אי אפשר לדעת אם יש הרשאה - לא מציגים "אין הרשאה" בטעות
  if (isMeLoading) {
    return (
      <div className="flex flex-col gap-6 p-6 max-w-3xl mx-auto">
        {header}
        <LoadingSkeleton />
      </div>
    );
  }

  if (!hasWriteAccess) {
    return <ForbiddenState />;
  }

  function set<K extends keyof FormData>(field: K, value: FormData[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setIsDirty(true);
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  // בדיקת כפילות ת"ז מול השרת (DuplicateCheck). בעריכה התלמיד עצמו לא נחשב כפילות.
  async function isDuplicateNationalId(nationalId: string): Promise<boolean> {
    try {
      const result = await checkDuplicate(nationalId).unwrap();
      return result.duplicate && result.studentId !== editId;
    } catch {
      // כשל בבדיקה לא חוסם: השרת יחזיר 409 בשמירה אם יש כפילות
      return false;
    }
  }

  async function validateId() {
    const id = form.nationalId.trim();
    if (!id) return;
    if (!isValidIsraeliId(id)) {
      setErrors((prev) => ({ ...prev, nationalId: 'תעודת זהות אינה תקינה' }));
      return;
    }
    const duplicate = await isDuplicateNationalId(id);
    if (duplicate && latestForm.current.nationalId.trim() === id) {
      setErrors((prev) => ({ ...prev, nationalId: DUPLICATE_ID_MESSAGE }));
    }
  }

  function validateEmail() {
    const email = form.parentEmail.trim();
    if (email && !EMAIL_REGEX.test(email)) {
      setErrors((prev) => ({ ...prev, parentEmail: 'כתובת אימייל אינה תקינה' }));
    }
  }

  // ולידציה מקומית (פורמט ושדות חובה). בדיקת הכפילות נעשית מול השרת ב-handleSave
  function validate(): boolean {
    const e: FormErrors = {};

    if (!form.firstName.trim()) e.firstName = 'שדה חובה';
    if (!form.lastName.trim()) e.lastName = 'שדה חובה';

    if (!form.nationalId.trim()) {
      e.nationalId = 'שדה חובה';
    } else if (!isValidIsraeliId(form.nationalId)) {
      e.nationalId = 'תעודת זהות אינה תקינה';
    }

    if (!form.birthDate) {
      e.birthDate = 'שדה חובה';
    } else if (form.birthDate.getTime() > Date.now()) {
      e.birthDate = 'תאריך לידה לא יכול להיות בעתיד';
    }

    if (!form.classId) e.classId = 'שדה חובה';

    if (!form.parentName.trim()) e.parentName = 'שדה חובה';

    if (!form.phone.trim()) {
      e.phone = 'שדה חובה';
    } else if (!isValidPhone(form.phone)) {
      e.phone = 'מספר טלפון אינו תקין';
    }

    if (form.phoneExtra.trim() && !isValidPhone(form.phoneExtra)) {
      e.phoneExtra = 'מספר טלפון אינו תקין';
    }

    if (form.parentEmail.trim() && !EMAIL_REGEX.test(form.parentEmail.trim())) {
      e.parentEmail = 'כתובת אימייל אינה תקינה';
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSave() {
    if (isSubmitting || isCheckingDuplicates || !validate()) return;

    const payload = toStudentInput(form, student);

    try {
      setIsCheckingDuplicates(true);
      if (await isDuplicateNationalId(payload.nationalId)) {
        setErrors((prev) => ({ ...prev, nationalId: DUPLICATE_ID_MESSAGE }));
        return;
      }
    } finally {
      setIsCheckingDuplicates(false);
    }

    try {
      if (isEdit && editId) {
        await updateStudent({ id: editId, body: payload }).unwrap();
      } else {
        await createStudent(payload).unwrap();
      }
      setIsDirty(false);
      toast({ message: 'נשמר בהצלחה!' });
      navigate(listPath);
    } catch (err: unknown) {
      toast({ message: getErrorMessage(err, 'אירעה שגיאה בשמירה') });
    }
  }

  function handleCancel() {
    if (isDirty) {
      setIsLeaveModalOpen(true);
      return;
    }
    navigate(listPath);
  }

  function confirmLeave() {
    setIsLeaveModalOpen(false);
    setIsDirty(false);
    navigate(listPath);
  }

  function toggleTag(tag: string) {
    set('tags', form.tags.includes(tag) ? form.tags.filter((t) => t !== tag) : [...form.tags, tag]);
  }

  if (loadError) {
    return (
      <div className="flex flex-col gap-6 p-6 max-w-3xl mx-auto">
        {header}
        <ErrorState message={loadError} onRetry={refetchStudent} />
      </div>
    );
  }

  if (isEdit && hydratedId !== editId) {
    return (
      <div className="flex flex-col gap-6 p-6 max-w-3xl mx-auto">
        {header}
        <LoadingSkeleton />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-6 max-w-3xl mx-auto">
      {header}

      {/* פרטים אישיים */}
      <section className="rounded-xl border border-line bg-surface p-6 flex flex-col gap-4">
        <h2 className="text-body-strong text-fg">פרטים אישיים</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextField
            label="שם פרטי"
            required
            value={form.firstName}
            onChange={(e) => set('firstName', e.target.value)}
            error={errors.firstName}
          />
          <TextField
            label="שם משפחה"
            required
            value={form.lastName}
            onChange={(e) => set('lastName', e.target.value)}
            error={errors.lastName}
          />
          <TextField
            label="תעודת זהות"
            required
            value={form.nationalId}
            onChange={(e) => set('nationalId', e.target.value)}
            onBlur={validateId}
            error={errors.nationalId}
            inputMode="numeric"
            maxLength={9}
          />
          <DatePicker
            label="תאריך לידה"
            required
            value={form.birthDate}
            onChange={(d) => set('birthDate', d)}
            error={errors.birthDate}
          />
          <Select
            label="כיתה"
            required
            options={classOptions}
            value={form.classId}
            onValueChange={(v) => set('classId', v)}
            error={errors.classId}
          />
        </div>
      </section>

      {/* קשר */}
      <section className="rounded-xl border border-line bg-surface p-6 flex flex-col gap-4">
        <h2 className="text-body-strong text-fg">קשר</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextField
            label="שם הורה"
            required
            value={form.parentName}
            onChange={(e) => set('parentName', e.target.value)}
            error={errors.parentName}
          />
          <TextField
            label="טלפון ראשי"
            required
            value={form.phone}
            onChange={(e) => set('phone', e.target.value)}
            error={errors.phone}
            inputMode="tel"
          />
          <TextField
            label="טלפון נוסף"
            value={form.phoneExtra}
            onChange={(e) => set('phoneExtra', e.target.value)}
            error={errors.phoneExtra}
            inputMode="tel"
          />
          <TextField
            label="אימייל הורה"
            value={form.parentEmail}
            onChange={(e) => set('parentEmail', e.target.value)}
            onBlur={validateEmail}
            error={errors.parentEmail}
            inputMode="email"
          />
          <TextField
            label="כתובת"
            value={form.address}
            onChange={(e) => set('address', e.target.value)}
          />
        </div>
      </section>

      {/* נוסף */}
      <section className="rounded-xl border border-line bg-surface p-6 flex flex-col gap-4">
        <h2 className="text-body-strong text-fg">נוסף</h2>
        <div className="flex flex-col gap-2">
          <span className="text-label text-fg">תגיות</span>
          <div className="flex flex-wrap gap-2">
            {STUDENT_TAGS.map((tag) => {
              const isSelected = form.tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => toggleTag(tag)}
                  className="focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 rounded-full"
                >
                  <Tag
                    label={tag}
                    className={isSelected ? 'bg-primary-100 text-primary-700' : ''}
                  />
                </button>
              );
            })}
          </div>
        </div>
        <TextArea
          label="הערות כלליות"
          rows={3}
          value={form.notes}
          onChange={(e) => set('notes', e.target.value)}
        />
      </section>

      {/* פעולות */}
      <div className="flex gap-3 justify-start">
        <Button
          variant="primary"
          onClick={handleSave}
          disabled={isSubmitting || isCheckingDuplicates}
        >
          שמור
        </Button>
        <Button
          variant="secondary"
          onClick={handleCancel}
          disabled={isSubmitting || isCheckingDuplicates}
        >
          בטל
        </Button>
      </div>

      <Modal
        open={isLeaveModalOpen}
        onOpenChange={setIsLeaveModalOpen}
        title="יציאה ללא שמירה"
        description="יש שינויים שלא נשמרו. האם לצאת?"
        footer="double"
        confirmLabel="צא"
        cancelLabel="הישאר בעמוד"
        onConfirm={confirmLeave}
      />
    </div>
  );
}
