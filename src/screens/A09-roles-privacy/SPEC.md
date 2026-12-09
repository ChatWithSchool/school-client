# A09 · תפקידים מותאמים ופרטיות

**מפתחת:** B-02 (שני המסכים שלה: A09 ו-A04) · **מורכבות:** בינוני · **מודול:** הגדרות
**צוות:** B · הגדרות ומערכת שעות (Jira 2)

## מטרה

הגדרת תפקידים מותאמים למוסד, וברירות מחדל לנראות מידע להורים ולתלמידים.

**מי משתמש:** מנהל
**איך מגיעים:** תפריט: הגדרות > תפקידים ופרטיות.

## מה נבנה בגרסה 1 (v1-lite)

**נכלל:** תצוגת התפקידים המובנים וברירות מחדל לנראות מידע.
**נדחה:** יצירת תפקידים מותאמים.

כשיש סתירה בין המפרט המלא להיקף v1-lite, v1-lite קובע.

## לשוניות

לכל לשונית יש פריים משלה ב-Figma. בקליינט מנהלים את הלשונית הפעילה ב-`?tab=` ב-URL: נראות מידע (ולשונית ראשונה).

## אזורי המסך

- **לשוניות** (tabs): תפקידים · נראות מידע
- **רשימת תפקידים** (table): שם · סוג (מובנה / מותאם) · מספר משתמשים · פעולות
- **עריכת תפקיד** (form): שם התפקיד * · מטריצת הרשאות לפי מודול · שכפול מתפקיד קיים
- **נראות מידע** (table): סוג מידע · הורה · תלמיד · מורה

<!-- shared-components:start -->

## רכיבים משותפים

בונים את המסך רק מהרכיבים שב-`src/components/ui`: `import { Button } from '../../components/ui'`.
◇ = מחובר בפריים ב-Figma: לוחצות עליו ורואות בחלונית הימנית את שורת הקוד. בלי ◇ = רואים ב-Storybook (`npm run storybook`). הקישורים פותחים את ה-story כש-Storybook רץ.

- [PageHeader](http://localhost:6006/?path=/story/components-pageheader--playground) ◇
- [Tabs](http://localhost:6006/?path=/story/components-tabs--playground) ◇
- [Table](http://localhost:6006/?path=/story/components-table--variants-and-states)
- [TextField](http://localhost:6006/?path=/story/components-textfield--playground) ◇
- [Badge](http://localhost:6006/?path=/story/components-badge--playground) ◇
- [DropdownMenu](http://localhost:6006/?path=/story/components-dropdownmenu--closed)
- [IconButton](http://localhost:6006/?path=/story/components-iconbutton--playground) ◇
- [Button](http://localhost:6006/?path=/story/components-button--playground) ◇

> המסגרת (סרגל עליון, תפריט צד ולשוניות המודול) מגיעה מ-AppShell. לא בונים אותה במסך.
>
> מצבי טעינה, ריק ושגיאה: `Table` (טעינה וריק מובנים), `EmptyState`, ו-`LoadingSkeleton` / `ErrorState` מ-`components/StateViews`.

props ודוגמאות לכל רכיב: מדריך הרכיבים המשותפים (בריפו docs: `school-docs/design-kit/components.html`). מה שלא ברשימה: שואלות את ראשת הצוות לפני שבונות.
<!-- shared-components:end -->

## פעולות ותגובות

- שכפול תפקיד מאפשר התחלה מתפקיד קיים.
- שינוי הרשאות תפקיד נכנס לתוקף בכניסה הבאה של המשתמשים.

## כללים ותנאים

- תפקידים מובנים (מנהל, מורה, הורה, תלמיד) לא נמחקים.
- תפקיד המשויך למשתמשים לא נמחק עד שמועברים.
- כל שינוי נרשם ביומן.
- רכז/ת מוגדר כתפקיד מותאם (תוספת הרשאות על תפקיד בסיס). תצוגת תלמידים כבויה כברירת מחדל ומופעלת בהגדרות הנראות.

## מצבי המסך

טעינה, ריק, שגיאה ואין הרשאה לפי מסך המצבים המשותף (X02).

## API

- `GET /roles`
- `POST /roles` (נדחה מגרסה 1)
- `PUT /roles/{id}/permissions` (נדחה מגרסה 1)
- `GET /settings/visibility`
  החוזה המלא ב-`openapi/openapi.yaml`.

## אוספים (Mongoose)

**בבעלות המסך:** visibility_settings
**נקראים:** roles, role_permissions

## קריטריוני קבלה

- [ ] תפקיד מותאם מופיע בבורר התפקידים ב-A04 וב-A07.
- [ ] נראות המידע מתקיימת גם במסכי ההורה.

## שלבי העבודה

| ספרינט | שלב                              |
| ------ | -------------------------------- |
| 1      | קליינט                           |
| 2      | סכמות ו-seed                     |
| 2      | סרבר א': חוזה ו-GET              |
| 3      | סרבר ב': אין ב-v1 (הכתיבה נדחתה) |
| 4      | חיבור מקצה לקצה                  |
| 5      | בדיקות אוטומטיות                 |

פריימי Figma של המסך מפורטים בתת-המשימה בג׳ירה.
