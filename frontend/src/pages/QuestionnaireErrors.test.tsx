import { File } from 'node:buffer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import api, { questionnairesApi } from '@/lib/api';
import QuestionAnswer from '@/components/QuestionAnswer';
import QuestionnaireDetail from './QuestionnaireDetail';
import Questionnaires from './Questionnaires';

function renderPage(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/questionnaires" element={<Questionnaires />} />
          <Route path="/questionnaires/:id" element={<QuestionnaireDetail />} />
          <Route path="/answer" element={<QuestionAnswer id="synthetic" />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

it('shows list load failures instead of treating them as an empty queue', async () => {
  vi.spyOn(questionnairesApi, 'list').mockRejectedValue(new Error('Unavailable'));
  renderPage('/questionnaires');
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load questionnaires');
  expect(screen.queryByText('No questionnaires')).not.toBeInTheDocument();
});

it('retains form input and parsed questions when creating a request fails', async () => {
  const create = vi.spyOn(questionnairesApi, 'create').mockRejectedValue(new Error('Unavailable'));
  renderPage('/questionnaires/new');
  fireEvent.change(screen.getByLabelText('Requester Name'), { target: { value: 'Sample' } });
  fireEvent.change(screen.getByLabelText('Requester Email'), {
    target: { value: 'sample@example.invalid' },
  });
  fireEvent.change(screen.getByLabelText('Title'), {
    target: { value: 'Synthetic questionnaire' },
  });
  fireEvent.change(screen.getByLabelText(/Click to upload questionnaire/), {
    target: { files: [new File(['Example?'], 'sample.txt')] },
  });
  await screen.findByText('Example?');
  fireEvent.click(screen.getByRole('button', { name: 'Create Questionnaire' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Failed to create questionnaire');
  expect(create).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText('Title')).toHaveValue('Synthetic questionnaire');
  expect(screen.getByText('Example?')).toBeInTheDocument();
});

it('retains the latest draft and offers retry when answer persistence fails', async () => {
  const patch = vi.spyOn(api, 'patch').mockRejectedValue(new Error('Unavailable'));
  renderPage('/answer');
  const answer = screen.getByLabelText('Answer');
  fireEvent.change(answer, { target: { value: 'Partial' } });
  fireEvent.change(answer, { target: { value: 'Final reply' } });
  fireEvent.blur(answer);
  await screen.findByRole('button', { name: 'Retry' });
  expect(patch).toHaveBeenCalledTimes(1);
  expect(patch).toHaveBeenCalledWith('/api/questionnaires/questions/synthetic', {
    answerText: 'Final reply',
    status: 'completed',
  });
  expect(answer).toHaveValue('Final reply');
});
