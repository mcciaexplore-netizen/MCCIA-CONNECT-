import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { useData } from '../../context/DataContext';
import Modal from '../ui/Modal';
import { moduleColor } from '../ui/ModuleBadge';
import type { CustomForm } from '../../types';

/** "+ New form": names a blank custom form, which then opens in the builder. */
function NewFormModal({ onClose, onCreated }: { onClose: () => void; onCreated: (form: CustomForm) => void }) {
  const { mutate } = useData();
  const [draft, setDraft] = useState({ name: '', description: '' });
  const create = async (e: FormEvent) => {
    e.preventDefault();
    const form = await mutate<CustomForm>('/api/forms', 'POST', draft, 'Form created');
    if (form) onCreated(form);
  };
  return (
    <Modal title="New form" onClose={onClose}>
      <form onSubmit={create} className="space-y-4">
        <p className="text-ink-2">A blank form with its own link. Nothing is pre-filled: you add every question yourself.</p>
        <div>
          <label className="label">Form name</label>
          <input className="input" autoFocus required placeholder="e.g. Applet Response Form" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </div>
        <div>
          <label className="label">Description (optional)</label>
          <textarea className="input" rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">Create form</button>
        </div>
      </form>
    </Modal>
  );
}
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** One card of the grid: a coloured dot, the name, what it is and its numbers. */
function FormCard({ to, color, name, kind, children }: { to: string; color: string; name: string; kind: string; children: ReactNode }) {
  return (
    <Link to={to} className="card flex min-h-32 flex-col gap-2 transition hover:border-primary hover:bg-[var(--row-hover)]" data-form-card={name}>
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
        <span className="text-xs font-medium uppercase tracking-wide text-ink-3">{kind}</span>
      </div>
      <h2 className="font-semibold text-ink">{name}</h2>
      <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-2">{children}</div>
    </Link>
  );
}

/** The Form builder's landing view: "+ New form", then a card per module and per custom form. A card opens its editor. */
export default function FormGrid() {
  const { modules, forms } = useData();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <button type="button" onClick={() => setCreating(true)} className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-[var(--radius)] border-2 border-dashed border-line-strong text-ink-2 transition hover:border-primary hover:bg-[var(--row-hover)] hover:text-primary">
        <span className="text-3xl leading-none">+</span>
        <span className="font-medium">New form</span>
      </button>
      {modules.map((m) => (
        <FormCard key={m.id} to={`/admin/form-builder/module/${m.id}`} color={moduleColor(m)} name={m.name} kind="Module">
          <span title={`${m.postQuestions.length} post-consultation, ${m.questions.length} booking`}>{plural(m.postQuestions.length + m.questions.length, 'question')}</span>
        </FormCard>
      ))}
      {forms.map((f) => (
        <FormCard key={f.id} to={`/admin/form-builder/form/${f.id}`} color={f.isActive ? 'var(--accent)' : 'var(--text-muted)'} name={f.name} kind="Custom form">
          <span>{plural(f.questions.length, 'question')}</span>
          <span>{plural(f.responseCount, 'response')}</span>
          <span className={f.isActive ? 'font-medium text-accent' : 'text-ink-3'}>{f.isActive ? 'Live' : 'Off'}</span>
        </FormCard>
      ))}
      {creating && <NewFormModal onClose={() => setCreating(false)} onCreated={(f) => navigate(`/admin/form-builder/form/${f.id}`)} />}
    </div>
  );
}
