import { useCallback, useEffect, useState } from 'react';
import { useData } from '../../context/DataContext';
import EmptyState from '../ui/EmptyState';
import { errorMessage, formatDateTime } from '../../lib/utils';
import type { CustomForm, FormResponse } from '../../types';

/** A custom form's answers, newest first: one row per response, one column per question (as the form has them now). */
export default function FormResponses({ form }: { form: CustomForm }) {
  const { get, mutate, exportExcel } = useData();
  const [rows, setRows] = useState<FormResponse[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    get<FormResponse[]>(`/api/forms?responses=${form.id}`).then(setRows, (e) => setError(errorMessage(e)));
  }, [get, form.id]);
  useEffect(load, [load, form.responseCount]);

  const remove = async (row: FormResponse) => {
    if (window.confirm('Delete this response? This cannot be undone.') && (await mutate('/api/forms', 'DELETE', { responseId: row.id }, 'Response deleted'))) setRows((now) => now?.filter((r) => r.id !== row.id) ?? null);
  };

  if (error) return <EmptyState icon="alert" message="Could not load the responses" hint={error} action={{ label: 'Retry', onClick: load }} />;
  if (!rows) return <p role="status" className="animate-pulse text-ink-2">Loading…</p>;
  if (!rows.length) return <EmptyState icon="check" message="No responses yet" hint="Share the form's link; answers show up here." />;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-ink-2">{rows.length} response{rows.length === 1 ? '' : 's'}</p>
        <button type="button" className="btn" onClick={() => exportExcel({ form: form.id })}>Download Excel</button>
      </div>
      <div className="overflow-x-auto rounded-md border border-line">
        <table className="w-full text-left">
          <thead className="bg-page">
            <tr>
              <th className="whitespace-nowrap px-3 py-2 font-medium">Submitted</th>
              {form.questions.map((q) => <th key={q.id} className="px-3 py-2 font-medium">{q.label}</th>)}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-line align-top">
                <td className="whitespace-nowrap px-3 py-2 text-ink-2">{formatDateTime(row.createdAt)}</td>
                {form.questions.map((q) => <td key={q.id} className="whitespace-pre-wrap px-3 py-2">{row.answers[q.id] ?? '—'}</td>)}
                <td className="px-3 py-2 text-right">
                  <button type="button" className="btn btn-danger px-2 py-1 text-xs" onClick={() => remove(row)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
