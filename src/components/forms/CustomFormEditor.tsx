import { useState, type FormEvent } from 'react';
import { useData } from '../../context/DataContext';
import BookingLink from '../ui/BookingLink';
import QuestionEditor from '../ui/QuestionEditor';
import type { CustomForm } from '../../types';

/** A custom form's name, description, live switch and questions, with Save. Nothing is asked but these questions. */
export default function CustomFormEditor({ form }: { form: CustomForm }) {
  const { mutate } = useData();
  const [draft, setDraft] = useState({ name: form.name, description: form.description ?? '', isActive: form.isActive, questions: form.questions });

  const save = (e: FormEvent) => {
    e.preventDefault();
    mutate('/api/forms', 'PATCH', { id: form.id, ...draft }, 'Form saved');
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Form name</label>
          <input className="input" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </div>
        <label className="flex items-center gap-2 self-end py-2">
          <input type="checkbox" checked={draft.isActive} onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })} />
          Form is live (takes answers)
        </label>
        <div className="sm:col-span-2">
          <label className="label">Description (shown above the questions)</label>
          <textarea className="input" rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <BookingLink module={{ slug: form.slug, isActive: draft.isActive }} path="form" />
        </div>
      </div>
      <p className="text-ink-2">A blank form: only the questions below are asked, no client details or ratings. Answers appear under Responses.</p>
      <QuestionEditor questions={draft.questions} onChange={(questions) => setDraft({ ...draft, questions })} />
      <button className="btn btn-primary">Save form</button>
    </form>
  );
}
