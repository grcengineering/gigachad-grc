import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { saveError } from './FormFields';

const resources = {
  vendors: { path: '/vendors', label: 'Vendor' },
  contracts: { path: '/contracts', label: 'Contract' },
  'vendor-assessments': { path: '/assessments', label: 'Assessment' },
};

export function useTprmRecord<T extends { id: string }>(resource: keyof typeof resources) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { path, label } = resources[resource];
  const [editingId, setEditingId] = useState<string>();
  const creating = id === 'new';
  const endpoint = `/api/${resource}`;
  const key = [resource, id];
  const record = useQuery({
    queryKey: key,
    enabled: !!id && !creating,
    queryFn: async () => (await api.get<T>(`${endpoint}/${id}`)).data,
    staleTime: 0,
  });
  const save = useMutation({
    mutationFn: async (payload: object) => {
      const response = creating
        ? await api.post<T>(endpoint, payload)
        : await api.patch<T>(`${endpoint}/${id}`, payload);
      if (!response.data?.id) throw new Error('Missing saved record');
      return response.data;
    },
    onSuccess: (data) => {
      // PATCH returns the saved columns, not necessarily the detail's related rows.
      client.setQueryData<T>([resource, data.id], (previous) => ({ ...previous, ...data }));
      client.invalidateQueries({ queryKey: [resource], exact: true });
      setEditingId(undefined);
      if (creating) navigate(`${path}/${data.id}`, { replace: true });
      toast.success(`${label} saved`);
    },
    onError: (error) =>
      toast.error(saveError(error, `Could not save ${label.toLowerCase()}. Try again.`)),
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`${endpoint}/${id}`),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: [resource], exact: true });
      client.removeQueries({ queryKey: key, exact: true });
      navigate(path, { replace: true });
    },
    onError: () => toast.error(`Could not delete ${label.toLowerCase()}. Try again.`),
  });
  return {
    id,
    record,
    editing: creating || (!!id && editingId === id),
    edit: () => setEditingId(id),
    cancel: () => (creating ? navigate(path) : setEditingId(undefined)),
    busy: save.isPending || remove.isPending,
    save: save.mutate,
    remove: () => {
      if (confirm(`Are you sure you want to delete this ${label.toLowerCase()}?`)) remove.mutate();
    },
  };
}
