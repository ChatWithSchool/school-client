# I01 · אשף הקמת מוסד: מבנה בית הספר

**מפתחת:** B-04 (שני המסכים שלה: I01 ו-I07) · **מורכבות:** בינוני · **מודול:** הגדרות
**צוות:** B · הגדרות ומערכת שעות (Jira 2)

## מטרה

הצעד הראשון של מוסד חדש. במקום מסכים ריקים, המנהל עונה על כמה שאלות פשוטות והמערכת בונה לו שלד עובד.

**מי משתמש:** מנהל (מוסד חדש)
**איך מגיעים:** אחרי יצירת חשבון מנהל ראשון.

## מה נבנה בגרסה 1 (v1-lite)

**נכלל:** אשף בשני שלבים: מבנה בית הספר ואישור.
**נדחה:** שמירה והמשך מאוחר; שלבי צוות ותלמידים בתוך האשף.

כשיש סתירה בין המפרט המלא להיקף v1-lite, v1-lite קובע.

## אזורי המסך

- **שלבי האשף** (steps): מבנה · צוות · תלמידים · מקצועות · סיום
- **שלב 1: מבנה** (form): שם המוסד * · סוג מוסד * · שכבות לימוד (בחירה מרובה) * · מספר כיתות בכל שכבה · שנת לימודים נוכחית *
- **תצוגה מקדימה** (list): עץ השכבות והכיתות שייווצרו
- **פעולות** (actions): המשך · שמור וצא · חזרה

<!-- shared-components:start -->

## רכיבים משותפים

בונים את המסך רק מהרכיבים שב-`src/components/ui`: `import { Button } from '../../components/ui'`.
◇ = מחובר בפריים ב-Figma: לוחצות עליו ורואות בחלונית הימנית את שורת הקוד. בלי ◇ = רואים ב-Storybook (`npm run storybook`). הקישורים פותחים את ה-story כש-Storybook רץ.

- [PageHeader](http://localhost:6006/?path=/story/components-pageheader--playground) ◇
- [Select](http://localhost:6006/?path=/story/components-select--playground) ◇
- [TextField](http://localhost:6006/?path=/story/components-textfield--playground) ◇
- [Checkbox](http://localhost:6006/?path=/story/components-checkbox--playground) ◇
- [Stepper](http://localhost:6006/?path=/story/components-stepper--playground) ◇
- [Card](http://localhost:6006/?path=/story/components-card--variants-and-states)
- [Toast](http://localhost:6006/?path=/story/components-toast--playground)
- [Button](http://localhost:6006/?path=/story/components-button--playground) ◇

> המסגרת (סרגל עליון, תפריט צד ולשוניות המודול) מגיעה מ-AppShell. לא בונים אותה במסך.
>
> מצבי טעינה, ריק ושגיאה: `Table` (טעינה וריק מובנים), `EmptyState`, ו-`LoadingSkeleton` / `ErrorState` מ-`components/StateViews`.

props ודוגמאות לכל רכיב: מדריך הרכיבים המשותפים (בריפו docs: `school-docs/design-kit/components.html`). מה שלא ברשימה: שואלות את ראשת הצוות לפני שבונות.
<!-- shared-components:end -->

## פעולות ותגובות

- 'המשך' יוצר את מבנה השכבות והכיתות ועובר לשלב הצוות.
- 'שמור וצא' מאפשר להמשיך מאותה נקודה בכניסה הבאה.
- התצוגה המקדימה מתעדכנת בזמן אמת.

## כללים ותנאים

- כל המידע נשמר בהפרדה מלאה בין מוסדות (מזהה מוסד).
- אפשר לדלג על שלבים ולחזור אליהם דרך ההגדרות.
- שמות כיתות נוצרים אוטומטית וניתנים לעריכה.

## מצבי המסך

טעינה, ריק, שגיאה ואין הרשאה לפי מסך המצבים המשותף (X02).

## API

- `POST /institutions` (נדחה מגרסה 1)
- `POST /institutions/{id}/structure`
  החוזה המלא ב-`openapi/openapi.yaml`.

## אוספים (Mongoose)

**בבעלות המסך:** grade_levels
**נקראים:** institutions, classes

## קריטריוני קבלה

- [ ] אחרי השלב הראשון קיימות כיתות במערכת.
- [ ] יציאה באמצע והמשך שומרים את התקדמות האשף.
- [ ] ולידציה על שדות החובה.

## שלבי העבודה

| ספרינט | שלב                            |
| ------ | ------------------------------ |
| 1      | קליינט                         |
| 2      | סכמות ו-seed                   |
| 2      | סרבר א': חוזה ו-GET            |
| 3      | סרבר ב': כתיבה, הרשאות ושגיאות |
| 4      | חיבור מקצה לקצה                |
| 5      | בדיקות אוטומטיות               |

פריימי Figma של המסך מפורטים בתת-המשימה בג׳ירה.
