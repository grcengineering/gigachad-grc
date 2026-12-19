import { useEffect, useState } from 'react';
import { useNavigationType, useSearchParams } from 'react-router-dom';

/** Keep typing synchronous while the router transitions to the new query string. */
export function usePageSearch() {
  const [params, setParams] = useSearchParams();
  const navigation = useNavigationType();
  const search = params.get('search') ?? '';
  const [input, setInput] = useState(search);

  useEffect(() => {
    // Our own replacements may lag behind the latest keystroke. Filter changes
    // (push) and history traversal (pop) should instead restore the URL value.
    if (navigation !== 'REPLACE') setInput(search);
  }, [navigation, search]);

  const update = (value: string) => {
    setInput(value);
    const next = new URLSearchParams(params);
    if (value) next.set('search', value);
    else next.delete('search');
    setParams(next, { replace: true });
  };
  return [input, update] as const;
}
