import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router';
import PublicShell from '../../components/layout/PublicShell';
import EmptyState from '../../components/ui/EmptyState';
import QuestionFields from '../../components/ui/QuestionFields';
import { api, ApiError, errorMessage } from '../../lib/utils';
import { answerErrors, type PublicForm } from '../../types';

/** /form/:slug (public, no login): a custom form from the Form builder. Only its own questions are asked. */
export default function FormPage() {
  const { slug } = useParams();
  const [form, setForm] = useState<PublicForm | null>(null);
  const [problem, setProblem] = useState<ApiError | Error | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setProblem(null);
    api<PublicForm>(`/api/forms?slug=${encodeURIComponent(slug ?? '')}`, { anonymous: true }).then(setForm, setProblem);
  }, [slug]);
  useEffect(load, [load]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = answerErrors(form?.questions ?? [], answers);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSending(true);
    setError('');
    try {
      await api(`/api/forms?submit=1`, { method: 'POST', anonymous: true, body: { slug, answers } });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    }
    setSending(false);
  };

  // A missing or closed form says so; anything else can be retried.
  const gone = problem instanceof ApiError && [404, 410].includes(problem.status);

  return (
    <PublicShell>
      {problem ? (
        <div className="card">
          <EmptyState icon="alert" message={gone ? errorMessage(problem) : 'Could not load the form'} hint={gone ? undefined : errorMessage(problem)} action={gone ? undefined : { label: 'Retry', onClick: load }} />
        </div>
      ) : !form ? (
        <p role="status" className="animate-pulse text-center text-ink-2">Loading…</p>
      ) : done ? (
        <div className="card space-y-2 p-8 text-center">
          <h1 className="text-2xl font-semibold">Thank you!</h1>
          <p className="text-ink-2">Your answers have been received.</p>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="card space-y-6 p-6">
          <div>
            <h1 className="text-2xl font-semibold">{form.name}</h1>
            {form.description && <p className="mt-1 whitespace-pre-line text-ink-2">{form.description}</p>}
          </div>
          {form.questions.length ? <QuestionFields questions={form.questions} values={answers} onChange={setAnswers} errors={errors} /> : <p className="text-ink-3">This form has no questions yet.</p>}
          {Object.keys(errors).length > 0 && <p className="text-sm font-medium text-danger">{Object.values(errors)[0]}</p>}
          {error && <p role="alert" className="rounded-md bg-danger-light px-3 py-2 text-sm text-danger-dark">{error}</p>}
          <button className="btn btn-primary h-11 w-full" disabled={sending || !form.questions.length}>{sending ? 'Sending…' : 'Submit'}</button>
        </form>
      )}
    </PublicShell>
  );
}
