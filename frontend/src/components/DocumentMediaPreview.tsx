import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { authenticatedFetch } from '@/lib/api';
import { Button, Skeleton } from '@/components/ui';

interface DocumentMediaPreviewProps {
  url: string;
  version?: string;
  kind: 'image' | 'pdf';
  title: string;
  className: string;
  onClick?: () => void;
}

// An iframe cannot send the app's authorization headers. Fetch through the
// protected stream, then give the viewer a URL scoped to this mounted preview.
export function DocumentMediaPreview({
  url,
  version,
  kind,
  title,
  className,
  onClick,
}: DocumentMediaPreviewProps) {
  const { data, isError, refetch } = useQuery({
    queryKey: ['document-media-preview', url, version, kind],
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const response = await authenticatedFetch(url, { signal });
      const mime = response.headers.get('content-type')?.split(';')[0];
      if (
        !response.ok ||
        (kind === 'pdf' ? mime !== 'application/pdf' : !mime?.startsWith('image/'))
      ) {
        throw new Error('Unexpected preview response');
      }
      return response.blob();
    },
  });
  const [src, setSrc] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!data) return;
    const objectUrl = URL.createObjectURL(data);
    setSrc(objectUrl);
    setFailed(false);
    return () => URL.revokeObjectURL(objectUrl);
  }, [data]);

  if (isError || failed) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 p-4">
        Failed to load preview
        <Button size="sm" variant="outline" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!data || !src) return <Skeleton className="h-40" />;
  return kind === 'pdf' ? (
    <iframe src={src} title={title} className={className} onError={() => setFailed(true)} />
  ) : (
    <img
      src={src}
      alt={title}
      className={className}
      onClick={onClick}
      onError={() => setFailed(true)}
    />
  );
}
