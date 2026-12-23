import { useNavigate, useSearchParams } from 'react-router-dom';
import { useGetMeQuery } from '../../api/authApi';
import { useSearchQuery, type SearchResultType } from '../../api/searchApi';
import { useAppSelector } from '../../app/hooks';
import { ErrorState, ForbiddenState, LoadingSkeleton } from '../../components/StateViews';
import {
  PageHeader,
  SearchField,
  Tabs,
  Badge,
  Avatar,
  Card,
  Button,
  EmptyState,
} from '../../components/ui';
import { usePermission } from '../../features/auth/usePermission';
import { pathFor } from '../../routes/screens';

type TabKey = 'all' | SearchResultType;

const CATEGORIES: SearchResultType[] = ['student', 'staff', 'class'];

const CATEGORY_LABEL: Record<SearchResultType, string> = {
  student: 'תלמידים',
  staff: 'צוות',
  class: 'כיתות',
};

const CATEGORY_BADGE_TONE: Record<SearchResultType, 'info' | 'neutral' | 'success'> = {
  student: 'info',
  staff: 'neutral',
  class: 'success',
};

export default function GlobalSearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const level = usePermission('S09');
  const classCardLevel = usePermission('S08');
  const token = useAppSelector((s) => s.auth.token);
  // level is undefined both while loading and without permission
  const { isLoading: loadingPermissions } = useGetMeQuery(undefined, { skip: !token });

  // the URL is the only source of the search term and the active tab
  const queryInput = searchParams.get('q') ?? '';
  const tabParam = searchParams.get('tab') as SearchResultType;
  const activeTab: TabKey = CATEGORIES.includes(tabParam) ? tabParam : 'all';
  const displayTerm = queryInput.trim();
  const hasEnoughChars = displayTerm.length >= 2;

  const { data, isFetching, error, refetch } = useSearchQuery(displayTerm, {
    skip: !level || !hasEnoughChars,
  });
  const results = data?.items ?? [];

  if (loadingPermissions) return <LoadingSkeleton rows={4} />;
  if (!level) return <ForbiddenState />;

  const updateUrlParams = (nextQ: string, nextTab: string) => {
    const next = new URLSearchParams();
    if (nextQ) next.set('q', nextQ);
    if (nextTab !== 'all') next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  };

  const pathOf = (type: SearchResultType, id: string) => {
    const screenId = type === 'student' ? 'S03' : type === 'staff' ? 'I05' : 'S08';
    if (screenId === 'S08' && !classCardLevel) return pathFor('S04');
    return pathFor(screenId).replace(':id', id);
  };

  const groupedResults = (activeTab === 'all' ? CATEGORIES : [activeTab])
    .map((category) => ({
      category,
      label: CATEGORY_LABEL[category],
      items: results.filter((item) => item.type === category),
    }))
    .filter((group) => group.items.length > 0);

  const tabItems = [
    { value: 'all', label: `הכול (${results.length})` },
    {
      value: 'student',
      label: `תלמידים (${results.filter((r) => r.type === 'student').length})`,
    },
    { value: 'staff', label: `צוות (${results.filter((r) => r.type === 'staff').length})` },
    {
      value: 'class',
      label: `כיתות (${results.filter((r) => r.type === 'class').length})`,
    },
  ];

  return (
    <div className="flex flex-col gap-6 p-6">
      <PageHeader
        title={displayTerm ? `תוצאות עבור: ${displayTerm}` : 'חיפוש גלובלי'}
        subtitle="חיפוש על פני תלמידים, צוות וכיתות"
      />

      <div className="max-w-xl" role="search">
        <SearchField
          label="חיפוש"
          placeholder="הקלידי לפחות 2 אותיות לחיפוש..."
          value={queryInput}
          onChange={(e) => updateUrlParams(e.target.value, activeTab)}
        />
      </div>

      {!hasEnoughChars ? (
        <EmptyState variant="first-use" title="הקלידי לפחות שתי אותיות כדי לחפש" />
      ) : isFetching ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState message="אירעה שגיאה בעת ביצוע החיפוש" onRetry={() => void refetch()} />
      ) : (
        <>
          <Tabs
            label="קבוצות חיפוש"
            value={activeTab}
            onValueChange={(tab) => updateUrlParams(queryInput, tab)}
            items={tabItems}
          />

          {groupedResults.length === 0 ? (
            <EmptyState
              variant="no-results"
              title={`לא מצאנו כלום עבור ${displayTerm}`}
              action={
                <Button variant="ghost" onClick={() => updateUrlParams('', 'all')}>
                  ניקוי חיפוש
                </Button>
              }
            />
          ) : (
            <div className="flex flex-col gap-6">
              {groupedResults.map((group) => (
                <section key={group.category} className="flex flex-col gap-3">
                  <h2 className="text-h2 font-semibold text-fg">{group.label}</h2>
                  <div className="flex flex-col gap-2">
                    {group.items.map((item) => (
                      <Card
                        key={`${item.type}-${item.id}`}
                        interactive
                        className="flex items-center justify-between gap-4 p-4"
                        onClick={() => navigate(pathOf(item.type, item.id))}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar name={item.name} size="M" />
                          <div className="flex flex-col min-w-0">
                            <span className="font-medium text-fg truncate">{item.name}</span>
                            <span className="text-sm text-fg-secondary truncate">
                              {item.detail}
                            </span>
                          </div>
                        </div>
                        <Badge tone={CATEGORY_BADGE_TONE[item.type]}>
                          {CATEGORY_LABEL[item.type]}
                        </Badge>
                      </Card>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
