import { CHOICE_TYPES, FIELD_TYPES, type FieldType, type FormField } from '../../types';

/** Add, edit, remove and reorder the questions of one form (a module's forms and custom forms in the Form builder). */
export default function QuestionEditor({ questions, onChange }: { questions: FormField[]; onChange: (next: FormField[]) => void }) {
  const set = (id: string, patch: Partial<FormField>) => onChange(questions.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  const add = () => onChange([...questions, { id: crypto.randomUUID().slice(0, 8), label: '', type: 'text', required: false, options: [] }]);
  const move = (index: number, by: -1 | 1) => {
    const next = [...questions];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };

  return (
    <div>
      <div className="space-y-3">
        {questions.map((question, index) => (
          <div key={question.id} className="grid items-start gap-2 rounded-md border border-line p-3 sm:grid-cols-[1fr_9rem_auto_auto_auto]" data-question>
            <input className="input" placeholder="Question" required value={question.label} onChange={(e) => set(question.id, { label: e.target.value })} />
            <select className="input" value={question.type} onChange={(e) => set(question.id, { type: e.target.value as FieldType })}>
              {FIELD_TYPES.map((type) => (
                <option key={type}>{type}</option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 py-2">
              <input type="checkbox" checked={question.required} onChange={(e) => set(question.id, { required: e.target.checked })} />
              Required
            </label>
            <div className="flex gap-1">
              <button type="button" aria-label="Move up" title="Move up" className="btn px-2" disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
              <button type="button" aria-label="Move down" title="Move down" className="btn px-2" disabled={index === questions.length - 1} onClick={() => move(index, 1)}>↓</button>
            </div>
            <button type="button" className="btn btn-danger" onClick={() => onChange(questions.filter((q) => q.id !== question.id))}>Delete</button>
            {CHOICE_TYPES.includes(question.type) && (
              <textarea
                className="input sm:col-span-5"
                rows={Math.min(8, Math.max(2, question.options.length + 1))}
                placeholder="One option per line"
                value={question.options.join('\n')}
                onChange={(e) => set(question.id, { options: e.target.value.split('\n') })}
              />
            )}
          </div>
        ))}
        {questions.length === 0 && <p className="text-ink-3">No questions yet.</p>}
      </div>
      <button type="button" className="btn mt-3" onClick={add}>+ Add question</button>
    </div>
  );
}
