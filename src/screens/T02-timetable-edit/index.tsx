import { useState } from 'react';
import { useGetMeQuery } from '../../api/authApi';
import { errorMessage } from '../../api/errors';
import {
  useCreateLessonMutation,
  useDeleteLessonMutation,
  useListLessonRoomsQuery,
  useListLessonTeachersQuery,
  useListLessonsQuery,
  useUpdateLessonMutation,
  useValidateLessonMutation,
  type LessonConflict,
  type LessonConflictType,
  type LessonInput,
} from '../../api/lessonsApi';
import { useListClassesQuery, useListSubjectsQuery } from '../../api/subjectsAssignmentsApi';
import type { Lesson } from '../../api/types';
import { useAppSelector } from '../../app/hooks';
import { ErrorState, ForbiddenState, LoadingSkeleton } from '../../components/StateViews';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  LessonBlock,
  Modal,
  PageHeader,
  Select,
  useToast,
  type LessonTone,
} from '../../components/ui';
import { canWrite, usePermission } from '../../features/auth/usePermission';

/** dayOfWeek in the contract: 0 = Sunday ... 5 = Friday */
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי'];
/** period in the contract: 1 to 10 */
const PERIODS = Array.from({ length: 10 }, (_, i) => i + 1);

const DAY_OPTIONS = DAYS.map((d, i) => ({ value: String(i), label: `יום ${d}` }));
const PERIOD_OPTIONS = PERIODS.map((p) => ({ value: String(p), label: `שיעור ${p}` }));

/** The room is optional; Select has no empty choice, so "no room" is a value of its own. */
const NO_ROOM = 'none';

const TONES: LessonTone[] = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];

const CONFLICT_TITLES: Record<LessonConflictType, string> = {
  teacher: 'התנגשות מורה',
  class: 'התנגשות כיתה',
  room: 'התנגשות חדר',
  room_inactive: 'חדר מושבת',
};

const BREADCRUMBS = [{ label: 'מערכת שעות' }, { label: 'עריכת מערכת שעות' }];

type Field = 'classId' | 'subjectId' | 'teacherId' | 'day' | 'period';

type Form = {
  classId: string;
  subjectId: string;
  teacherId: string;
  roomId: string;
  day: string;
  period: string;
};

const EMPTY_FORM: Form = {
  classId: '',
  subjectId: '',
  teacherId: '',
  roomId: '',
  day: '',
  period: '',
};

export default function TimetableEditScreen() {
  const token = useAppSelector((s) => s.auth.token);
  const { isLoading: meLoading } = useGetMeQuery(undefined, { skip: !token });
  const level = usePermission('T02');
  const allowed = canWrite(level);
  const toast = useToast();

  const skip = { skip: !allowed };
  const lessonsQuery = useListLessonsQuery(undefined, skip);
  const classesQuery = useListClassesQuery(undefined, skip);
  const subjectsQuery = useListSubjectsQuery(undefined, skip);
  const teachersQuery = useListLessonTeachersQuery(undefined, skip);
  const roomsQuery = useListLessonRoomsQuery(undefined, skip);

  const [validateLesson, { isLoading: validating }] = useValidateLessonMutation();
  const [createLesson, { isLoading: creating }] = useCreateLessonMutation();
  const [updateLesson, { isLoading: updating }] = useUpdateLessonMutation();
  const [deleteLesson, { isLoading: deleting }] = useDeleteLessonMutation();

  /** the class whose week is shown in the grid ('' = the first class) */
  const [viewClassId, setViewClassId] = useState('');
  /** the lesson open in the form; null = a new lesson */
  const [editing, setEditing] = useState<Lesson | null>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [missing, setMissing] = useState<Field[]>([]);
  const [conflicts, setConflicts] = useState<LessonConflict[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // ===== מצבי מסך =====
  if (meLoading) return <LoadingSkeleton />;
  if (!allowed) return <ForbiddenState />;

  const queries = [lessonsQuery, classesQuery, subjectsQuery, teachersQuery, roomsQuery];
  // the rooms are optional (a lesson may have no room): without the list (GET /rooms of I08) the
  // screen still works, with a warning, and the lessons can be saved without a room
  const required = [lessonsQuery, classesQuery, subjectsQuery, teachersQuery];
  const header = (
    <PageHeader
      title="עריכת מערכת שעות"
      breadcrumbs={BREADCRUMBS}
      actions={
        // הפרסום נדחה בגרסה 1 (v1-lite), לכן הכפתור מושבת
        <Button type="button" variant="primary" disabled>
          פרסום
        </Button>
      }
    />
  );

  if (queries.some((q) => q.isLoading))
    return (
      <div className="space-y-6">
        {header}
        <LoadingSkeleton rows={6} />
      </div>
    );

  const failed = required.find((q) => q.isError);
  if (failed)
    return (
      <div className="space-y-6">
        {header}
        <ErrorState
          message={errorMessage(failed.error)}
          onRetry={() => queries.forEach((q) => q.isError && q.refetch())}
        />
      </div>
    );

  const lessons = lessonsQuery.data?.items ?? [];
  const classes = classesQuery.data?.items ?? [];
  const subjects = subjectsQuery.data?.items ?? [];
  const teachers = teachersQuery.data?.items ?? [];
  const rooms = roomsQuery.data?.items ?? [];

  const shownClassId = viewClassId || classes[0]?.id || '';
  const classLessons = lessons.filter((l) => l.classId === shownClassId);
  const lessonAt = (day: number, period: number) =>
    classLessons.find((l) => l.dayOfWeek === day && l.period === period);

  const nameOf = {
    class: (id: string) => classes.find((c) => c.id === id)?.name ?? '',
    subject: (id: string) => subjects.find((s) => s.id === id)?.name ?? '',
    teacher: (id: string) => {
      const t = teachers.find((x) => x.id === id);
      return t ? `${t.firstName} ${t.lastName}` : '';
    },
    room: (id: string | null) =>
      id ? (rooms.find((r) => r.id === id)?.name ?? (roomsQuery.isError ? 'חדר' : '')) : 'ללא חדר',
  };
  const toneOf = (subjectId: string) =>
    TONES[
      Math.max(
        0,
        subjects.findIndex((s) => s.id === subjectId),
      ) % TONES.length
    ];

  const classOptions = classes.map((c) => ({ value: c.id, label: `כיתה ${c.name}` }));
  const subjectOptions = subjects.map((s) => ({ value: s.id, label: s.name }));
  const teacherOptions = teachers.map((t) => ({
    value: t.id,
    label: `${t.firstName} ${t.lastName}`,
  }));
  const roomOptions = [
    { value: NO_ROOM, label: 'ללא חדר' },
    ...rooms.map((r) => ({
      value: r.id,
      label: r.active ? r.name : `${r.name} (מושבת)`,
      disabled: !r.active,
    })),
  ];

  const conflictIds = new Set(conflicts.map((c) => c.lessonId).filter(Boolean));
  const saving = validating || creating || updating;
  /** something was chosen in the form, so "ביטול" has something to clear */
  const hasValues = Object.values(form).some(Boolean);

  const clearMessages = () => {
    setMissing([]);
    setConflicts([]);
    setSaveError(null);
  };

  const setField = (field: keyof Form) => (value: string) => {
    setForm((f) => ({ ...f, [field]: value }));
    setMissing((m) => m.filter((x) => x !== field));
  };

  const startNew = (day: number, period: number) => {
    clearMessages();
    setEditing(null);
    setForm({ ...EMPTY_FORM, classId: shownClassId, day: String(day), period: String(period) });
  };

  const startEdit = (lesson: Lesson) => {
    clearMessages();
    setEditing(lesson);
    setForm({
      classId: lesson.classId,
      subjectId: lesson.subjectId,
      teacherId: lesson.teacherId,
      roomId: lesson.roomId ?? NO_ROOM,
      day: String(lesson.dayOfWeek),
      period: String(lesson.period),
    });
  };

  const resetForm = () => {
    clearMessages();
    setEditing(null);
    setForm(EMPTY_FORM);
  };

  const handleSave = async () => {
    clearMessages();
    const required: Field[] = ['classId', 'subjectId', 'teacherId', 'day', 'period'];
    const empty = required.filter((f) => !form[f]);
    if (empty.length) {
      setMissing(empty);
      return;
    }

    const input: LessonInput = {
      classId: form.classId,
      groupId: editing?.groupId ?? null,
      subjectId: form.subjectId,
      teacherId: form.teacherId,
      roomId: form.roomId && form.roomId !== NO_ROOM ? form.roomId : null,
      dayOfWeek: Number(form.day),
      period: Number(form.period),
    };

    try {
      // קודם בודקים התנגשויות, ורק אם אין שומרים
      const check = await validateLesson({ ...input, lessonId: editing?.id }).unwrap();
      if (!check.ok) {
        setConflicts(check.conflicts);
        return;
      }
      if (editing) {
        await updateLesson({ id: editing.id, ...input }).unwrap();
        toast({ tone: 'success', message: 'השיעור עודכן' });
      } else {
        await createLesson(input).unwrap();
        toast({ tone: 'success', message: 'השיעור נוסף למערכת' });
      }
      setViewClassId(input.classId);
      resetForm();
    } catch (e) {
      setSaveError(errorMessage(e));
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    try {
      await deleteLesson(editing.id).unwrap();
      toast({ tone: 'success', message: 'השיעור נמחק' });
      setConfirmDelete(false);
      resetForm();
    } catch (e) {
      setConfirmDelete(false);
      setSaveError(errorMessage(e));
    }
  };

  const fieldError = (field: Field) => (missing.includes(field) ? 'שדה חובה' : undefined);
  const selectedSlot =
    !editing && form.day && form.period && form.classId === shownClassId
      ? { day: Number(form.day), period: Number(form.period) }
      : null;

  return (
    <div className="space-y-6">
      {header}

      {roomsQuery.isError && (
        <Alert tone="warning">
          רשימת החדרים לא זמינה כרגע. אפשר לצפות במערכת ולשבץ שיעורים ללא חדר.
        </Alert>
      )}

      <div className="max-w-xs">
        <Select
          id="view-class"
          label="מערכת של"
          options={classOptions}
          value={shownClassId}
          onValueChange={setViewClassId}
        />
      </div>

      {/* מצב ריק (EmptyState): הרשת נשארת גלויה מתחת, כדי שאפשר יהיה ללחוץ על משבצת */}
      {classLessons.length === 0 && (
        <EmptyState
          variant="first-use"
          title={`עדיין אין שיעורים לכיתה ${nameOf.class(shownClassId)}`}
          text="אפשר ללחוץ על משבצת בטבלה, או להתחיל מהשיעור הראשון ביום ראשון."
          action={
            <Button type="button" variant="primary" onClick={() => startNew(0, 1)}>
              הוספת שיעור
            </Button>
          }
        />
      )}

      {/* רשת מערכת השעות */}
      <Card className="overflow-x-auto">
        <table className="border-separate border-spacing-2">
          <caption className="sr-only">
            מערכת השעות של כיתה {nameOf.class(shownClassId)}. לחיצה על שיעור פותחת אותו לעריכה,
            ולחיצה על משבצת פנויה פותחת שיעור חדש.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="text-start text-caption text-fg-secondary">
                שעה
              </th>
              {DAYS.map((d) => (
                <th key={d} scope="col" className="text-body-strong text-fg-secondary">
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERIODS.map((period) => (
              <tr key={period}>
                <th scope="row" className="text-start text-body-strong text-fg">
                  שיעור {period}
                </th>
                {DAYS.map((d, day) => {
                  const lesson = lessonAt(day, period);
                  if (lesson) {
                    const subject = nameOf.subject(lesson.subjectId);
                    const room = nameOf.room(lesson.roomId);
                    const teacher = nameOf.teacher(lesson.teacherId);
                    return (
                      <td key={d}>
                        <LessonBlock
                          subject={subject}
                          meta={`${teacher} · ${room}`}
                          tone={toneOf(lesson.subjectId)}
                          state={conflictIds.has(lesson.id) ? 'conflict' : 'normal'}
                          selected={editing?.id === lesson.id}
                          aria-label={`יום ${d}, שיעור ${period}: ${subject}, ${teacher}, ${room}`}
                          onClick={() => startEdit(lesson)}
                        />
                      </td>
                    );
                  }
                  const isSelected = selectedSlot?.day === day && selectedSlot.period === period;
                  return (
                    <td key={d}>
                      <button
                        type="button"
                        aria-label={`יום ${d}, שיעור ${period}: משבצת פנויה, הוספת שיעור`}
                        aria-pressed={isSelected}
                        onClick={() => startNew(day, period)}
                        className={`flex min-h-16 w-40 items-center justify-center rounded-md border border-dashed text-fg-muted hover:border-primary-500 hover:bg-subtle focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/35 ${
                          isSelected ? 'border-primary-500 bg-subtle' : 'border-line'
                        }`}
                      >
                        <span aria-hidden="true">+</span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* חלון שיעור */}
      <Card className="space-y-4">
        <h2 className="text-h3 text-fg">{editing ? 'עריכת שיעור' : 'שיעור חדש'}</h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Select
            id="lesson-class"
            label="כיתה / קבוצה"
            required
            placeholder="בחירה"
            options={classOptions}
            value={form.classId}
            onValueChange={setField('classId')}
            error={fieldError('classId')}
          />
          <Select
            id="lesson-subject"
            label="מקצוע"
            required
            placeholder="בחירה"
            options={subjectOptions}
            value={form.subjectId}
            onValueChange={setField('subjectId')}
            error={fieldError('subjectId')}
          />
          <Select
            id="lesson-teacher"
            label="מורה"
            required
            placeholder="בחירה"
            options={teacherOptions}
            value={form.teacherId}
            onValueChange={setField('teacherId')}
            error={fieldError('teacherId')}
          />
          <Select
            id="lesson-room"
            label="חדר"
            placeholder="בחירה"
            options={roomOptions}
            value={form.roomId}
            onValueChange={setField('roomId')}
          />
          <Select
            id="lesson-day"
            label="יום"
            required
            placeholder="בחירה"
            options={DAY_OPTIONS}
            value={form.day}
            onValueChange={setField('day')}
            error={fieldError('day')}
          />
          <Select
            id="lesson-period"
            label="שעה"
            required
            placeholder="בחירה"
            options={PERIOD_OPTIONS}
            value={form.period}
            onValueChange={setField('period')}
            error={fieldError('period')}
          />
        </div>

        {missing.length > 0 && <Alert tone="danger">נא למלא את כל שדות החובה (*).</Alert>}

        {conflicts.length > 0 && (
          <Alert tone="danger" title="השיעור לא נשמר בגלל התנגשות">
            <ul className="mt-1 space-y-1">
              {conflicts.map((c, i) => (
                <li key={`${c.type}-${c.lessonId ?? i}`}>
                  <span className="text-body-strong">{CONFLICT_TITLES[c.type]}:</span> {c.message}
                </li>
              ))}
            </ul>
          </Alert>
        )}

        {saveError && <Alert tone="danger">{saveError}</Alert>}

        <div className="flex flex-wrap justify-end gap-2">
          {editing && (
            <Button
              type="button"
              variant="danger"
              onClick={() => setConfirmDelete(true)}
              disabled={saving}
            >
              מחיקת שיעור
            </Button>
          )}
          {(editing || hasValues) && (
            <Button type="button" variant="secondary" onClick={resetForm} disabled={saving}>
              ביטול
            </Button>
          )}
          <Button type="button" variant="primary" onClick={handleSave} loading={saving}>
            {editing ? 'שמירת שינויים' : 'שמירת שיעור'}
          </Button>
        </div>
      </Card>

      <Modal
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="מחיקת שיעור"
        description={
          editing
            ? `למחוק את שיעור ${nameOf.subject(editing.subjectId)} של כיתה ${nameOf.class(editing.classId)} ביום ${DAYS[editing.dayOfWeek]}, שיעור ${editing.period}?`
            : undefined
        }
        footer="double"
        confirmLabel="מחיקה"
        cancelLabel="ביטול"
        confirmVariant="danger"
        confirmLoading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
