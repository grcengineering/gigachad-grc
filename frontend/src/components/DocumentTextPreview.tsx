import { useQuery } from '@tanstack/react-query';
import { authenticatedFetch } from '@/lib/api';
import { Button, Skeleton } from '@/components/ui';

interface DocumentTextPreviewProps {
  url: string;
  version?: string;
  compact?: boolean;
}

export function DocumentTextPreview({ url, version, compact }: DocumentTextPreviewProps) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['document-text-preview', url, version],
    queryFn: async ({ signal }) => {
      const response = await authenticatedFetch(url, { signal });
      if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
        throw new Error('Failed to load preview');
      }
      return response.text();
    },
  });

  if (isLoading) return <Skeleton className="h-40" />;
  if (isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 p-4">
        Failed to load preview
        <Button size="sm" variant="outline" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!data) return <p className="p-4 text-sm text-surface-600">This file is empty.</p>;

  return (
    <pre
      className={`overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] font-mono text-surface-800 ${compact ? 'max-h-80 p-3 text-xs' : 'max-h-[500px] p-4 text-sm'}`}
    >
      {compact && data.length > 8000
        ? `${data.slice(0, 8000)}\n\n…truncated. Open full page to see all.`
        : data}
    </pre>
  );
}
