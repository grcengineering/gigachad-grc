import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeftIcon, DocumentArrowUpIcon } from '@heroicons/react/24/outline';
import { Badge, Button, Dialog, Input, Select, Textarea } from '@/components/ui';
import api, { questionnairesApi } from '@/lib/api';
import { formatDateOnly, dateInputValue } from '@/lib/date';
import { priorities, priorityLabel, questionnaireStatus, trustError } from '@/lib/trust';
import { readQuestions } from '@/lib/trustImport';
import QuestionAnswer from '@/components/QuestionAnswer';
import toast from 'react-hot-toast';

interface Questionnaire {
  id: string;
  title: string;
  requesterName: string;
  requesterEmail: string;
  company?: string;
  status: string;
  priority: string;
  dueDate?: string;
  description?: string;
  questions: Question[];
}

interface Question {
  id: string;
  questionNumber?: string;
  questionText: string;
  answerText?: string;
  status: string;
  category?: string;
}

export default function QuestionnaireDetail() {
  const { id } = useParams<{ id: string }>();
  return <QuestionnairePage key={id} id={id!} />;
}

function QuestionnairePage({ id }: { id: string }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const {
    data: questionnaire,
    isLoading: loading,
    isError,
    refetch,
  } = useQuery<Questionnaire>({
    queryKey: ['questionnaires', 'detail', id],
    enabled: id !== 'new',
    queryFn: async () => {
      const { data } = await questionnairesApi.get(id);
      if (data?.id !== id || !Array.isArray(data.questions)) throw new Error('Invalid response');
      return data;
    },
  });
  const [submitting, setSubmitting] = useState(false);

  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editForm, setEditForm] = useState({
    title: '',
    requesterName: '',
    requesterEmail: '',
    company: '',
    priority: 'medium',
    dueDate: '',
    description: '',
  });

  // Form state for new questionnaire
  const [formData, setFormData] = useState({
    title: '',
    requesterName: '',
    requesterEmail: '',
    company: '',
    description: '',
    priority: 'medium',
    dueDate: '',
  });
  const [questions, setQuestions] = useState<string[]>([]);
  const [filename, setFilename] = useState('');
  const [parsing, setParsing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleFileUpload = async (file: File) => {
    setParsing(true);
    setErrorMessage('');
    try {
      const parsed = await readQuestions(file);
      setQuestions(parsed);
      setFilename(file.name);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not read this file.');
    } finally {
      setParsing(false);
    }
  };

  const validate = (form: typeof formData) => {
    if (!form.title.trim() || !form.requesterName.trim())
      return 'Title and requester name are required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.requesterEmail.trim()))
      return 'Enter a valid requester email address.';
    return '';
  };

  const handleSubmitNewQuestionnaire = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || parsing) return;
    const error =
      validate(formData) ||
      (!questions.length && 'Upload a file containing at least one question.');
    if (error) {
      setErrorMessage(error);
      return;
    }
    setSubmitting(true);
    setErrorMessage('');
    try {
      const { data } = await questionnairesApi.create({
        ...formData,
        title: formData.title.trim(),
        requesterName: formData.requesterName.trim(),
        requesterEmail: formData.requesterEmail.trim(),
        dueDate: formData.dueDate || undefined,
        status: 'pending',
        questions,
      });
      await client.invalidateQueries({ queryKey: ['questionnaires'] });
      if (
        !data?.id ||
        !Array.isArray(data.questions) ||
        data.questions.length !== questions.length
      ) {
        setErrorMessage(
          'Creation could not be confirmed. Check the questionnaire list before retrying.'
        );
        return;
      }
      toast.success(`Created questionnaire with ${questions.length} questions`);
      navigate(`/questionnaires/${data.id}`, { replace: true });
    } catch (error) {
      setErrorMessage(trustError(error, 'Failed to create questionnaire.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-surface-600">Loading questionnaire...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <button
          aria-label="Back to questionnaires"
          onClick={() => navigate('/questionnaires')}
          className="p-2 text-surface-600 hover:text-surface-900 hover:bg-surface-100 rounded-lg transition-colors"
        >
          <ArrowLeftIcon className="w-5 h-5" />
        </button>
        <div className="min-w-0 flex-1 break-words">
          <h1 className="text-3xl font-bold text-surface-900">
            {id === 'new'
              ? 'Log Incoming Questionnaire'
              : questionnaire?.title || 'Customer Questionnaire'}
          </h1>
          {questionnaire && (
            <p className="mt-1 text-surface-600">
              Received from {questionnaire.requesterName}{' '}
              {questionnaire.company && `at ${questionnaire.company}`}
            </p>
          )}
        </div>
        {questionnaire && (
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setEditForm({
                  title: questionnaire.title,
                  requesterName: questionnaire.requesterName,
                  requesterEmail: questionnaire.requesterEmail,
                  company: questionnaire.company ?? '',
                  description: questionnaire.description ?? '',
                  priority:
                    questionnaire.priority === 'urgent' ? 'critical' : questionnaire.priority,
                  dueDate: dateInputValue(questionnaire.dueDate),
                });
                setShowEditModal(true);
              }}
            >
              Edit
            </Button>
            <Button variant="danger" onClick={() => setShowDeleteConfirm(true)}>
              Delete
            </Button>
          </div>
        )}
      </div>

      {isError && (
        <div role="alert">
          Could not load questionnaire. <Button onClick={() => refetch()}>Try again</Button>
        </div>
      )}
      {id === 'new' ? (
        <form onSubmit={handleSubmitNewQuestionnaire} className="space-y-6">
          <div className="bg-white border border-surface-200 rounded-lg p-6 space-y-4">
            <h2 className="text-xl font-semibold text-surface-900">Customer Information</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-surface-600 mb-1">
                  Requester Name <span className="text-red-600">*</span>
                </label>
                <Input
                  aria-label="Requester Name"
                  type="text"
                  required
                  value={formData.requesterName}
                  onChange={(e) => setFormData({ ...formData, requesterName: e.target.value })}
                  placeholder="John Doe"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-surface-600 mb-1">
                  Requester Email <span className="text-red-600">*</span>
                </label>
                <Input
                  aria-label="Requester Email"
                  type="email"
                  required
                  value={formData.requesterEmail}
                  onChange={(e) => setFormData({ ...formData, requesterEmail: e.target.value })}
                  placeholder="john@company.com"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-surface-600 mb-1">Company</label>
                <Input
                  aria-label="Company"
                  type="text"
                  value={formData.company}
                  onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                  placeholder="Acme Corp"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-surface-600 mb-1">
                  Title <span className="text-red-600">*</span>
                </label>
                <Input
                  aria-label="Title"
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Security Assessment 2025"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-surface-600 mb-1">Priority</label>
                <Select
                  value={formData.priority}
                  onChange={(v) => setFormData({ ...formData, priority: v })}
                  options={priorities}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-surface-600 mb-1">Due Date</label>
                <Input
                  aria-label="Due Date"
                  type="date"
                  value={formData.dueDate}
                  onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-surface-600 mb-1">Description</label>
              <Textarea
                aria-label="Description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                rows={2}
                placeholder="Additional context about this questionnaire..."
              />
            </div>
          </div>

          <div className="bg-white border border-surface-200 rounded-lg p-6 space-y-4">
            <h2 className="text-xl font-semibold text-surface-900">
              Upload Questionnaire <span className="text-red-600">*</span>
            </h2>
            <p className="text-sm text-surface-600">
              Use a Question column or the first column in CSV and XLSX files. For DOCX and TXT, put
              each question on its own line.
            </p>

            {!questions.length ? (
              <div
                className="border-2 border-dashed border-surface-300 rounded-lg p-6 sm:p-12"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files[0];
                  if (file && !parsing && !submitting) void handleFileUpload(file);
                }}
              >
                <input
                  type="file"
                  accept=".csv,.txt,.xlsx,.docx"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) handleFileUpload(file);
                  }}
                  className="peer sr-only"
                  id="questionnaire-file-upload"
                  disabled={parsing}
                />
                <label
                  htmlFor="questionnaire-file-upload"
                  className="cursor-pointer flex flex-col items-center peer-focus-visible:ring-2"
                >
                  <DocumentArrowUpIcon className="w-16 h-16 text-surface-500 mb-3" />
                  <span className="text-surface-900 text-lg mb-2">
                    {parsing ? 'Parsing file...' : 'Click to upload questionnaire'}
                  </span>
                  <span className="text-sm text-surface-600 mb-1">or drag and drop</span>
                  <span className="text-xs text-surface-500">CSV, XLSX, DOCX, or TXT</span>
                </label>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 p-4 bg-white rounded-lg border border-surface-200">
                  <div className="flex min-w-0 items-center gap-3">
                    <DocumentArrowUpIcon className="w-6 h-6 text-emerald-700" />
                    <div>
                      <p className="text-surface-900 font-medium break-all">{filename}</p>
                      <p className="text-sm text-surface-600">
                        {questions.length} questions parsed
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={submitting}
                    onClick={() => {
                      setQuestions([]);
                      setFilename('');
                      setErrorMessage('');
                    }}
                  >
                    Replace File
                  </Button>
                </div>

                {/* Preview of parsed questions */}
                <div className="border border-surface-300 rounded-lg p-4 max-h-60 overflow-y-auto">
                  <h4 className="text-sm font-medium text-surface-600 mb-2">
                    Parsed Questions Preview:
                  </h4>
                  <ol className="space-y-1 text-sm text-surface-700">
                    {questions.slice(0, 10).map((q, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="text-surface-500 min-w-[2rem]">{i + 1}.</span>
                        <span className="min-w-0 break-words whitespace-pre-wrap">{q}</span>
                      </li>
                    ))}
                    {questions.length > 10 && (
                      <li className="text-surface-500 italic">
                        ... and {questions.length - 10} more questions
                      </li>
                    )}
                  </ol>
                </div>
              </div>
            )}
          </div>

          {errorMessage && (
            <p role="alert" className="text-red-700">
              {errorMessage}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate('/questionnaires')}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting || parsing}>
              {submitting ? 'Creating...' : 'Create Questionnaire'}
            </Button>
          </div>
        </form>
      ) : questionnaire ? (
        <div className="space-y-6">
          {/* Header Info */}
          <div className="bg-white border border-surface-200 rounded-lg p-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <dt className="text-sm font-medium text-surface-600 mb-1">Status</dt>
                <dd>
                  <Badge
                    variant={
                      ['answered', 'approved'].includes(questionnaire.status)
                        ? 'success'
                        : questionnaire.status === 'in_progress'
                          ? 'info'
                          : 'warning'
                    }
                    size="sm"
                  >
                    {questionnaireStatus(questionnaire.status)}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-surface-600 mb-1">Priority</dt>
                <dd>
                  <Badge
                    variant={
                      ['critical', 'urgent'].includes(questionnaire.priority) ? 'danger' : 'warning'
                    }
                    size="sm"
                  >
                    {priorityLabel(questionnaire.priority)}
                  </Badge>
                </dd>
              </div>
              {questionnaire.dueDate && (
                <div>
                  <dt className="text-sm font-medium text-surface-600 mb-1">Due Date</dt>
                  <dd className="text-sm text-surface-900">
                    {formatDateOnly(questionnaire.dueDate)}
                  </dd>
                </div>
              )}
            </div>
          </div>

          {/* Questions */}
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-surface-900">Questions</h2>
            {!questionnaire.questions.length && <p>No questions have been added.</p>}
            {questionnaire.questions.map((question, index) => (
              <div key={question.id} className="bg-white border border-surface-200 rounded-lg p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <span className="text-sm font-medium text-surface-500">
                        {question.questionNumber || `Q${index + 1}`}
                      </span>
                      {question.category && (
                        <Badge variant="neutral" size="sm" capitalize={false}>
                          {question.category}
                        </Badge>
                      )}
                      <Badge
                        variant={
                          question.status === 'completed'
                            ? 'success'
                            : question.status === 'in_progress'
                              ? 'info'
                              : 'warning'
                        }
                        size="sm"
                      >
                        {question.status.replace('_', ' ')}
                      </Badge>
                    </div>
                    <p className="text-surface-900 font-medium mb-4 break-words whitespace-pre-wrap">
                      {question.questionText}
                    </p>
                  </div>
                </div>
                <QuestionAnswer id={question.id} answer={question.answerText} />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Edit Modal */}
      <Dialog
        open={showEditModal}
        onClose={() => setShowEditModal(false)}
        title="Edit Questionnaire Details"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowEditModal(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={submitting}
              onClick={async () => {
                const error = validate(editForm);
                if (error) return void toast.error(error);
                setSubmitting(true);
                try {
                  await api.patch(`/api/questionnaires/${id}`, {
                    ...editForm,
                    title: editForm.title.trim(),
                    requesterName: editForm.requesterName.trim(),
                    requesterEmail: editForm.requesterEmail.trim(),
                    dueDate: editForm.dueDate || null,
                  });
                  await client.invalidateQueries({ queryKey: ['questionnaires'] });
                  setShowEditModal(false);
                } catch (error) {
                  toast.error(trustError(error, 'Failed to update questionnaire.'));
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              Save Changes
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-surface-600 mb-1">Title</label>
            <Input
              aria-label="Title"
              type="text"
              value={editForm.title}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-surface-600 mb-1">
                Requester Name
              </label>
              <Input
                aria-label="Requester Name"
                type="text"
                value={editForm.requesterName}
                onChange={(e) => setEditForm({ ...editForm, requesterName: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-surface-600 mb-1">
                Requester Email
              </label>
              <Input
                aria-label="Requester Email"
                type="email"
                value={editForm.requesterEmail}
                onChange={(e) => setEditForm({ ...editForm, requesterEmail: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-surface-600 mb-1">Company</label>
              <Input
                aria-label="Company"
                type="text"
                value={editForm.company}
                onChange={(e) => setEditForm({ ...editForm, company: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-surface-600 mb-1">Priority</label>
              <Select
                value={editForm.priority}
                onChange={(v) => setEditForm({ ...editForm, priority: v })}
                options={priorities}
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-surface-600 mb-1">Due Date</label>
            <Input
              aria-label="Due Date"
              type="date"
              value={editForm.dueDate}
              onChange={(e) => setEditForm({ ...editForm, dueDate: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-surface-600 mb-1">Description</label>
            <Textarea
              aria-label="Description"
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
              rows={3}
            />
          </div>
        </div>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog
        open={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        title="Delete Questionnaire"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowDeleteConfirm(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={submitting}
              onClick={async () => {
                setSubmitting(true);
                try {
                  await questionnairesApi.delete(id);
                  await client.invalidateQueries({
                    queryKey: ['questionnaires'],
                    refetchType: 'none',
                  });
                  navigate('/questionnaires', { replace: true });
                } catch (error) {
                  toast.error(trustError(error, 'Failed to delete questionnaire.'));
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-surface-600">
          Are you sure you want to delete "{questionnaire?.title}"? This action cannot be undone.
        </p>
      </Dialog>
    </div>
  );
}
