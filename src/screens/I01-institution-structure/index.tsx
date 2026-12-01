import { useMemo, useState } from 'react';
import { useGetMeQuery } from '../../api/authApi';
import {
  useCreateInstitutionMutation,
  useCreateInstitutionStructureMutation,
} from '../../api/institutionsApi';
import { useAppSelector } from '../../app/hooks';
import { ErrorState, ForbiddenState, LoadingSkeleton } from '../../components/StateViews';
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  Select,
  Stepper,
  Table,
  TextField,
} from '../../components/ui';
import { canWrite, usePermission } from '../../features/auth/usePermission';
import { getSchoolYearOptions } from './schoolYears';

const steps = ['מבנה', 'אישור'];

const institutionTypes = [
  { value: 'kindergarten', label: 'גן' },
  { value: 'elementary', label: 'בית ספר יסודי' },
  { value: 'middle', label: 'חטיבת ביניים' },
  { value: 'high', label: 'תיכון' },
];

type LevelOption = {
  value: string;
  label: string;
  /** הכותרת של השורה בתצוגה המקדימה */
  rowLabel: string;
  className: (index: number) => string;
};

// שכבת כיתות: הערך בלי גרש ("ז"), התווית עם גרש ("ז'"), הכיתות ז1, ז2...
const grade = (value: string, label: string): LevelOption => ({
  value,
  label,
  rowLabel: `שכבה ${label}`,
  className: (index) => `${value}${index}`,
});

// שכבת גן: הכיתות עם רווח, "טרום חובה 1"
const kindergartenLevel = (name: string): LevelOption => ({
  value: name,
  label: name,
  rowLabel: name,
  className: (index) => `${name} ${index}`,
});

const levelsByType: Record<string, LevelOption[]> = {
  kindergarten: ['טרום טרום חובה', 'טרום חובה', 'חובה'].map(kindergartenLevel),
  elementary: [
    grade('א', "א'"),
    grade('ב', "ב'"),
    grade('ג', "ג'"),
    grade('ד', "ד'"),
    grade('ה', "ה'"),
    grade('ו', "ו'"),
    grade('ז', "ז'"),
    grade('ח', "ח'"),
  ],
  middle: [grade('ז', "ז'"), grade('ח', "ח'"), grade('ט', "ט'")],
  high: [grade('ט', "ט'"), grade('י', "י'"), grade('יא', 'י"א'), grade('יב', 'י"ב')],
};

const classOptions = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1),
  label: String(index + 1),
}));

export type InstitutionStructure = {
  schoolName: string;
  institutionType: string;
  levels: string[];
  classesPerLevel: number;
  year: string;
};

type Step = 'form' | 'confirm';
type Status = 'idle' | 'submitting' | 'error' | 'success';
type PreviewRow = { level: string; classes: string[] };

const levelColumns = [
  { key: 'level', header: 'שכבה', cell: (row: PreviewRow) => row.level },
  { key: 'classes', header: 'כיתות', cell: (row: PreviewRow) => row.classes.join(', ') },
];

function LevelsTable({ rows, caption }: { rows: PreviewRow[]; caption: string }) {
  return (
    <Table
      caption={caption}
      rows={rows}
      getRowId={(row) => row.level}
      columns={levelColumns}
      empty={
        <EmptyState
          variant="first-use"
          title="עדיין לא נבחרו שכבות"
          text="יש לבחור שכבה אחת לפחות כדי לראות את תצוגת הכיתות."
        />
      }
    />
  );
}

export default function Screen() {
  const canManage = canWrite(usePermission('I01'));
  // usePermission מחזיר undefined גם בזמן הטעינה וגם כשאין הרשאה. הבקשה ל-me משותפת (RTK Query) ואינה נשלחת פעמיים.
  const token = useAppSelector((state) => state.auth.token);
  const { isLoading: loadingPermissions } = useGetMeQuery(undefined, { skip: !token });

  const [createInstitution] = useCreateInstitutionMutation();
  const [createStructure] = useCreateInstitutionStructureMutation();

  const schoolYears = useMemo(() => getSchoolYearOptions(), []);

  const [step, setStep] = useState<Step>('form');
  const [status, setStatus] = useState<Status>('idle');
  const [schoolName, setSchoolName] = useState('');
  const [institutionType, setInstitutionType] = useState('');
  const [levels, setLevels] = useState<string[]>([]);
  const [classesPerLevel, setClassesPerLevel] = useState('2');
  const [year, setYear] = useState(schoolYears[0].value);
  const [submitted, setSubmitted] = useState(false);

  // נשמר כדי שבניסיון חוזר אחרי כישלון חלקי לא ייווצר מוסד שני
  const [createdInstitutionId, setCreatedInstitutionId] = useState<string | null>(null);

  const errors = useMemo(
    () => ({
      schoolName: schoolName.trim() ? '' : 'שדה חובה',
      institutionType: institutionType ? '' : 'שדה חובה',
      levels: levels.length ? '' : 'שדה חובה',
      year: year ? '' : 'שדה חובה',
    }),
    [institutionType, levels.length, schoolName, year],
  );

  const levelOptions = useMemo(() => levelsByType[institutionType] ?? [], [institutionType]);

  const preview = useMemo<PreviewRow[]>(() => {
    const count = Number(classesPerLevel) || 0;

    if (!levels.length || !count) {
      return [];
    }

    // לפי סדר השכבות של סוג המוסד, ולא לפי סדר הבחירה
    return levelOptions
      .filter((option) => levels.includes(option.value))
      .map((option) => ({
        level: option.rowLabel,
        classes: Array.from({ length: count }, (_, index) => option.className(index + 1)),
      }));
  }, [classesPerLevel, levelOptions, levels]);

  const handleInstitutionTypeChange = (value: string) => {
    setInstitutionType(value);
    // השכבות שייכות לסוג המוסד הקודם
    setLevels([]);
  };

  const institutionTypeLabel =
    institutionTypes.find((item) => item.value === institutionType)?.label ?? '';
  const yearLabel = schoolYears.find((item) => item.value === year)?.label ?? '';

  if (loadingPermissions) {
    return <LoadingSkeleton />;
  }

  if (!canManage) {
    return <ForbiddenState />;
  }

  const handleContinue = () => {
    setSubmitted(true);

    if (Object.values(errors).some(Boolean)) {
      return;
    }

    setStep('confirm');
  };

  const handleBack = () => {
    setStatus('idle');
    setStep('form');
  };

  const handleConfirm = async () => {
    setStatus('submitting');

    try {
      let institutionId = createdInstitutionId;

      if (institutionId === null) {
        const created = await createInstitution({
          name: schoolName.trim(),
          type: institutionType,
          year,
        }).unwrap();
        institutionId = created.id;
        setCreatedInstitutionId(institutionId);
      }

      await createStructure({
        institutionId,
        body: { levels, classesPerLevel: Number(classesPerLevel), year },
      }).unwrap();

      setStatus('success');
    } catch {
      setStatus('error');
    }
  };

  const isConfirm = step === 'confirm';
  const isSubmitting = status === 'submitting';
  const title = isConfirm ? 'אשף הקמת מוסד: אישור' : 'אשף הקמת מוסד: מבנה בית הספר';

  return (
    <div className="w-full max-w-7xl space-y-6">
      <PageHeader title={title} breadcrumbs={[{ label: 'הגדרות' }, { label: title }]} />

      <Card padding="M">
        <Stepper steps={steps} current={isConfirm ? 2 : 1} />
      </Card>

      {!isConfirm ? (
        <>
          <Card padding="L">
            <h2 className="mb-4 text-h3 text-fg">שלב 1: מבנה</h2>

            <div className="grid gap-4 md:grid-cols-2">
              <Select
                label="סוג מוסד"
                required
                options={institutionTypes}
                value={institutionType}
                onValueChange={handleInstitutionTypeChange}
                placeholder="בחרו סוג מוסד"
                error={submitted && errors.institutionType ? errors.institutionType : undefined}
              />

              <TextField
                label="שם המוסד"
                required
                value={schoolName}
                onChange={(event) => setSchoolName(event.target.value)}
                placeholder="הקלידו כאן"
                error={submitted && errors.schoolName ? errors.schoolName : undefined}
              />

              <Select
                label="מספר כיתות בכל שכבה"
                options={classOptions}
                value={classesPerLevel}
                onValueChange={setClassesPerLevel}
                placeholder="בחרו כמות"
              />

              <Select
                label="שכבות לימוד"
                multi
                required
                options={levelOptions}
                value={levels}
                onValueChange={setLevels}
                placeholder="בחרו שכבות"
                hint={institutionType ? undefined : 'יש לבחור קודם סוג מוסד'}
                error={submitted && errors.levels ? errors.levels : undefined}
              />

              <Select
                label="שנת לימודים נוכחית"
                required
                options={schoolYears}
                value={year}
                onValueChange={setYear}
                placeholder="בחרו שנת לימודים"
                error={submitted && errors.year ? errors.year : undefined}
              />
            </div>
          </Card>

          <Card padding="L">
            <h2 className="mb-4 text-h3 text-fg">תצוגה מקדימה</h2>
            <LevelsTable rows={preview} caption="תצוגה מקדימה של השכבות והכיתות" />
          </Card>
        </>
      ) : status === 'success' ? (
        <div role="status" className="text-body text-fg">
          המוסד נוצר בהצלחה.
        </div>
      ) : (
        <>
          <Card padding="L">
            <dl className="grid gap-3 md:grid-cols-2">
              <div>
                <dt className="text-body-strong text-fg-secondary">שם המוסד</dt>
                <dd className="text-body text-fg">{schoolName.trim()}</dd>
              </div>
              <div>
                <dt className="text-body-strong text-fg-secondary">סוג מוסד</dt>
                <dd className="text-body text-fg">{institutionTypeLabel}</dd>
              </div>
              <div>
                <dt className="text-body-strong text-fg-secondary">שנת לימודים</dt>
                <dd className="text-body text-fg">{yearLabel}</dd>
              </div>
              <div>
                <dt className="text-body-strong text-fg-secondary">כיתות בכל שכבה</dt>
                <dd className="text-body text-fg">{classesPerLevel}</dd>
              </div>
            </dl>
          </Card>

          <Card padding="L">
            <LevelsTable rows={preview} caption="סיכום שכבות וכיתות" />
          </Card>

          {status === 'error' ? <ErrorState message="אירעה שגיאה בשמירה. נסו שוב." /> : null}
        </>
      )}

      <div className="flex items-center justify-between gap-3">
        {isConfirm && status !== 'success' ? (
          <Button variant="secondary" size="M" onClick={handleBack} disabled={isSubmitting}>
            חזרה
          </Button>
        ) : (
          <span />
        )}

        {!isConfirm ? (
          <Button size="M" onClick={handleContinue}>
            המשך
          </Button>
        ) : status !== 'success' ? (
          <Button size="M" onClick={handleConfirm} disabled={isSubmitting}>
            {isSubmitting ? 'שומר...' : 'אישור'}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
