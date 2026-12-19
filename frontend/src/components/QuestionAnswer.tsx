import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Textarea } from '@/components/ui';
import api from '@/lib/api';
import { trustError } from '@/lib/trust';
import toast from 'react-hot-toast';

export default function QuestionAnswer({ id, answer }: { id: string; answer?: string | null }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const queued = useRef<string>();
  const { mutate, isPending, isError, isSuccess } = useMutation({
    // Serialize writes within a question, including when a second edit arrives
    // while an earlier request is still in flight.
    scope: { id: `question-answer-${id}` },
    mutationFn: async (value: string) => {
      const { data } = await api.patch(`/api/questionnaires/questions/${id}`, {
        answerText: value,
        status: value.trim() ? 'completed' : 'pending',
      });
      if (data?.id !== id || data.answerText !== value) throw new Error('Answer not saved');
    },
    onSuccess: async (_, value) => {
      await client.invalidateQueries({ queryKey: ['questionnaires'] });
      setDraft((current) => (current === value ? undefined : current));
    },
    onError: (error) => toast.error(trustError(error, 'Answer not saved. Please retry.')),
  });

  function flush() {
    clearTimeout(timer.current);
    if (queued.current !== undefined) {
      mutate(queued.current);
      queued.current = undefined;
    }
  }

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (queued.current !== undefined) mutate(queued.current);
    },
    [mutate]
  );

  return (
    <div>
      <label htmlFor={`answer-${id}`} className="block text-sm font-medium text-surface-600 mb-2">
        Answer
      </label>
      <Textarea
        id={`answer-${id}`}
        value={draft ?? answer ?? ''}
        onChange={(event) => {
          const value = event.target.value;
          setDraft(value);
          queued.current = value;
          clearTimeout(timer.current);
          timer.current = setTimeout(flush, 450);
        }}
        onBlur={flush}
        rows={4}
        placeholder="Enter your answer here..."
      />
      <div role="status" className="text-sm text-surface-600">
        {isError && draft !== undefined ? (
          <>
            Answer not saved.{' '}
            <Button size="sm" onClick={() => mutate(draft)}>
              Retry
            </Button>
          </>
        ) : isPending || draft !== undefined ? (
          'Saving…'
        ) : isSuccess ? (
          'Saved'
        ) : null}
      </div>
    </div>
  );
}
