import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Badge, Button, Card, CardBody, Dialog, EmptyState } from '@/components/ui';
import api from '@/lib/api';
import { refreshBCDR } from './bcdr';

export interface ProcessDependency {
  id: string;
  dependent_process_id: string;
  dependency_process_id: string;
  name: string;
  dependency_type: string;
}

interface ProcessOption {
  id: string;
  processId: string;
  label: string;
}

interface Props {
  processId: string;
  dependencies: ProcessDependency[];
  dependents: ProcessDependency[];
}

export function ProcessDependencies({ processId, dependencies, dependents }: Props) {
  const client = useQueryClient();
  const [selected, setSelected] = useState('');
  const [removing, setRemoving] = useState<ProcessDependency>();
  const graph = useQuery<{ nodes: ProcessOption[] }>({
    queryKey: ['bcdr', 'dependency-graph'],
    queryFn: async () => (await api.get('/api/bcdr/processes/dependency-graph')).data,
  });
  const targets = (graph.data?.nodes ?? []).filter(
    (node) =>
      node.id !== processId && !dependencies.some((d) => d.dependency_process_id === node.id)
  );
  const save = useMutation({
    mutationFn: ({ action, target }: { action: 'add' | 'remove'; target: string }) => {
      const path = `/api/bcdr/processes/${processId}/dependencies`;
      return action === 'remove'
        ? api.delete(`${path}/${target}`)
        : api.post(path, { dependencyProcessId: target, dependencyType: 'required' });
    },
    onSuccess: async () => {
      setSelected('');
      setRemoving(undefined);
      await refreshBCDR(client);
      toast.success('Dependencies updated');
    },
    onError: () => toast.error('Unable to update this dependency. Please try again.'),
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardBody>
          <h3 className="text-h3 mb-3">Required upstream process</h3>
          {graph.isError ? (
            <p role="alert">Unable to load available processes.</p>
          ) : (
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (selected) save.mutate({ action: 'add', target: selected });
              }}
            >
              <select
                className="min-w-0 max-w-full rounded-md border border-surface-300 bg-white p-2 dark:bg-surface-900"
                value={selected}
                aria-label="Upstream process"
                onChange={(event) => setSelected(event.target.value)}
                disabled={!targets.length || save.isPending}
                required
              >
                <option value="">
                  {graph.isLoading
                    ? 'Loading…'
                    : targets.length
                      ? 'Choose a process'
                      : 'No other active processes'}
                </option>
                {targets.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.processId} — {node.label}
                  </option>
                ))}
              </select>
              <Button type="submit" disabled={!selected || save.isPending}>
                Add dependency
              </Button>
            </form>
          )}
        </CardBody>
      </Card>
      {!dependencies.length && (
        <EmptyState
          title="No dependencies"
          description="No upstream processes are linked."
          size="sm"
        />
      )}
      {dependencies.map((dependency) => (
        <div key={dependency.id} className="flex flex-wrap items-center gap-3">
          <Link
            className="text-brand-700 hover:underline"
            to={`/bcdr/processes/${dependency.dependency_process_id}`}
          >
            {dependency.name}
          </Link>
          <Badge variant="neutral">{dependency.dependency_type}</Badge>
          <Button variant="outline" size="sm" onClick={() => setRemoving(dependency)}>
            Remove
          </Button>
        </div>
      ))}
      {dependents.length > 0 && (
        <div>
          <h3 className="text-h3 mb-2">Processes that depend on this one</h3>
          {dependents.map((dependent) => (
            <Link
              key={dependent.id}
              className="block text-brand-700 hover:underline"
              to={`/bcdr/processes/${dependent.dependent_process_id}`}
            >
              {dependent.name}
            </Link>
          ))}
        </div>
      )}
      <Dialog
        open={!!removing}
        title="Remove dependency?"
        onClose={() => setRemoving(undefined)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoving(undefined)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={save.isPending}
              onClick={() =>
                removing &&
                save.mutate({ action: 'remove', target: removing.dependency_process_id })
              }
            >
              Remove link
            </Button>
          </>
        }
      >
        Remove the link to “{removing?.name}”? Neither process will be deleted.
      </Dialog>
    </div>
  );
}

interface VendorDependency {
  id: string;
  vendor_name: string;
  dependency_type: string;
  vendor_rto_hours: number | null;
  vendor_rpo_hours: number | null;
  has_rto_gap: boolean;
  has_rpo_gap: boolean;
}

export function VendorDependencies({ processId }: { processId: string }) {
  const query = useQuery<VendorDependency[]>({
    queryKey: ['bcdr', 'vendor-dependencies', processId],
    queryFn: async () =>
      (await api.get(`/api/bcdr/processes/${processId}/vendor-dependencies`)).data,
  });
  if (query.isLoading) return <p>Loading vendor dependencies…</p>;
  if (query.isError) return <p role="alert">Unable to load vendor dependencies.</p>;
  if (!query.data?.length)
    return (
      <EmptyState
        title="No vendor dependencies"
        description="No vendors are linked to this process."
      />
    );
  return (
    <div className="space-y-3">
      {query.data.map((vendor) => (
        <Card key={vendor.id}>
          <CardBody>
            <h3 className="text-h3">
              {vendor.vendor_name} · {vendor.dependency_type}
            </h3>
            <p>
              Vendor RTO:{' '}
              {vendor.vendor_rto_hours == null ? 'Unknown' : `${vendor.vendor_rto_hours}h`}{' '}
              {vendor.has_rto_gap && <Badge variant="danger">RTO gap</Badge>}
            </p>
            <p>
              Vendor RPO:{' '}
              {vendor.vendor_rpo_hours == null ? 'Unknown' : `${vendor.vendor_rpo_hours}h`}{' '}
              {vendor.has_rpo_gap && <Badge variant="danger">RPO gap</Badge>}
            </p>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
