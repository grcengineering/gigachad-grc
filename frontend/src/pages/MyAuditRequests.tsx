import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, CardBody, EmptyState, PageHeader } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import api from '@/lib/api';
import { formatDateOnly } from '@/lib/date';

const route = '/my/audit-requests';
const endpoint = '/api/audit-requests/self';

interface Assignment {
  id: string;
  requestNumber: string;
  title: string;
  status: string;
  dueDate: string | null;
  description?: string;
  requirementRef?: string | null;
}

interface AssignmentPage {
  items: Assignment[];
  nextCursor: string | null;
}

function Status({ item }: { item: Assignment }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-small text-surface-600 dark:text-surface-200">
      <span>{item.requestNumber}</span>
      <Badge>{item.status.replace(/_/g, ' ')}</Badge>
      {item.dueDate ? (
        <time dateTime={item.dueDate}>Due {formatDateOnly(item.dueDate)}</time>
      ) : (
        'No due date'
      )}
    </div>
  );
}

export default function MyAuditRequests() {
  const { user } = useAuth();
  const { id } = useParams();
  const [params] = useSearchParams();
  const cursor = id ? null : params.get('cursor');
  const workspace = params.get('workspace');
  const search = workspace ? `?workspace=${encodeURIComponent(workspace)}` : '';
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['my-audit-requests', user?.organizationId, user?.id, workspace, id, cursor],
    enabled: !!user,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    queryFn: async ({ signal }): Promise<AssignmentPage> => {
      if (workspace !== null && !/^[A-Za-z0-9_-]{1,128}$/.test(workspace)) {
        throw new Error('Invalid workspace');
      }
      const headers = workspace ? { 'X-Workspace-Id': workspace } : {};
      if (id) {
        if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error('Invalid request');
        const result = await api.get<Assignment>(`${endpoint}/${id}`, { signal, headers });
        if (result.data?.id !== id) throw new Error('Unexpected request');
        return { items: [result.data], nextCursor: null };
      }
      const result = await api.get<AssignmentPage>(endpoint, {
        signal,
        headers,
        params: cursor ? { cursor } : {},
      });
      if (!Array.isArray(result.data?.items)) throw new Error('Unexpected response');
      return result.data;
    },
  });

  return (
    <section className="space-y-4">
      <PageHeader
        title={id ? 'Audit request' : 'My audit requests'}
        description="Read-only · Requests assigned to you"
        actions={
          <Link
            className="text-brand-600 hover:underline"
            to={id || cursor ? route + search : '/settings/workspaces'}
          >
            {id || cursor ? 'All my requests' : 'Choose workspace'}
          </Link>
        }
      />
      {isPending ? (
        <p role="status">Loading assigned requests…</p>
      ) : isError ? (
        <div role="alert">
          <EmptyState
            title="Unable to load assigned requests"
            description="The request may be unavailable or your access may have changed."
            action={<Button onClick={() => refetch()}>Try again</Button>}
          />
        </div>
      ) : !data.items.length ? (
        <EmptyState title="No audit requests assigned to you" />
      ) : (
        <Card>
          <ul className="divide-y divide-surface-200 dark:divide-surface-800">
            {data.items.map((item) => (
              <li key={item.id}>
                <CardBody className="space-y-2">
                  <Status item={item} />
                  {id ? (
                    <>
                      <h2 className="text-h2">{item.title}</h2>
                      {item.requirementRef && <p>Requirement: {item.requirementRef}</p>}
                      <p className="whitespace-pre-wrap break-words">{item.description}</p>
                    </>
                  ) : (
                    <Link
                      className="block font-medium text-brand-600 hover:underline"
                      to={`${route}/${encodeURIComponent(item.id)}${search}`}
                    >
                      {item.title}
                    </Link>
                  )}
                </CardBody>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {!isError && data?.nextCursor && (
        <Link
          className="text-brand-600 hover:underline"
          to={`${search ? search + '&' : '?'}cursor=${encodeURIComponent(data.nextCursor)}`}
        >
          Next requests
        </Link>
      )}
    </section>
  );
}
