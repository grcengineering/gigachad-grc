import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button, Dialog } from '@/components/ui';
import api from '@/lib/api';
import { refreshBCDR } from './bcdr';

interface Props {
  kind: 'processes' | 'plans' | 'tests' | 'runbooks' | 'exercise-templates';
  id: string;
  name: string;
}

export default function BCDRDeleteButton({ kind, id, name }: Props) {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const navigate = useNavigate();
  const remove = useMutation({
    mutationFn: () => api.delete(`/api/bcdr/${kind}/${encodeURIComponent(id)}`),
    onSuccess: async () => {
      const onList = kind === 'exercise-templates';
      await refreshBCDR(client, onList);
      setOpen(false);
      if (!onList) navigate(`/bcdr/${kind}`, { replace: true });
      toast.success('Record deleted');
    },
    onError: () => toast.error('Unable to delete this record. Please try again.'),
  });
  const close = () => {
    if (!remove.isPending) setOpen(false);
  };
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={`Delete ${name}`}
      >
        Delete
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="Delete record?"
        footer={
          <>
            <Button variant="ghost" onClick={close} disabled={remove.isPending}>
              Cancel
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
              Delete
            </Button>
          </>
        }
      >
        Delete “{name}” from the register? This cannot be undone here.
      </Dialog>
    </>
  );
}
