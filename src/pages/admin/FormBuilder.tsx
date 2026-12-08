import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { usePageData, useData } from '../../context/DataContext';
import ClientFields from '../../components/ui/ClientFields';
import DataState from '../../components/ui/DataState';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import ModuleTabs from '../../components/ui/ModuleTabs';
import QuestionEditor from '../../components/ui/QuestionEditor';
import CustomFormEditor from '../../components/forms/CustomFormEditor';
import FormResponses from '../../components/forms/FormResponses';
import { cn } from '../../lib/utils';
import { BLANK_CLIENT, FEEDBACK_COMMENTS_HINT, FEEDBACK_COMMENTS_LABEL, FEEDBACK_FIELDS, type CustomForm, type Module } from '../../types';

const TABS = [
  { key: 'post', label: 'Post-Consultation' },
  { key: 'booking', label: 'Booking Form' },
  { key: 'feedback', label: 'Feedback Form' },
] as const;
type Tab = (typeof TABS)[number]['key'];

/** The underlined tabs inside the card. */
function TabBar<K extends string>({ tabs, value, onChange }: { tabs: readonly { key: K; label: string }[]; value: K; onChange: (key: K) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map(({ key, label }) => (
        <button type="button" key={key} onClick={() => onChange(key)} className={cn('-mb-px border-b-2 px-3 py-2 font-medium', value === key ? 'border-primary text-primary' : 'border-transparent text-ink-2 hover:text-ink')}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** One module's booking or post-consultation form. Saved with the module (PATCH /api/modules stores form_questions). */
function FormEditor({ module, form }: { module: Module; form: 'booking' | 'post' }) {
  const { mutate } = useData();
  const field = form === 'booking' ? 'questions' : 'postQuestions';
  const [questions, setQuestions] = useState(module[field]);

  const save = (e: FormEvent) => {
    e.preventDefault();
    mutate('/api/modules', 'PATCH', { id: module.id, [field]: questions }, 'Form saved');
  };

  return (
    <form onSubmit={save} className="space-y-4">
      {form === 'booking' ? (
        <>
          <details open className="rounded-md border border-line bg-white p-4">
            <summary className="cursor-pointer font-medium">Always asked (cannot be changed)</summary>
            <div className="mt-4">
              <ClientFields value={BLANK_CLIENT} onChange={() => {}} disabled />
            </div>
          </details>
          <p className="text-ink-2">The Membership ID is asked only of members. Questions you add here appear after those details on this module's booking page.</p>
        </>
      ) : (
        <p className="text-ink-2">Filled in by the coordinator during and after the session (the "Fill Form" button on a ticket), with one Save. Consultation Status and Payment Status are the ticket's own status and payment (payment is the admin's). Deleting a default question leaves its Excel column blank.</p>
      )}
      <QuestionEditor questions={questions} onChange={setQuestions} />
      <button className="btn btn-primary">Save form</button>
    </form>
  );
}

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

/** One module's three forms, and Delete module (only while nothing was booked on it; the server checks). */
function ModuleForms({ module }: { module: Module }) {
  const { mutate } = useData();
  const [tab, setTab] = useState<Tab>('post');
  const remove = () =>
    window.confirm(`Delete the module "${module.name}"? Its booking page, forms and slot settings are removed. A module that has bookings cannot be deleted (switch it off in Settings > Modules instead). This cannot be undone.`) &&
    mutate('/api/modules', 'DELETE', { id: module.id }, 'Module deleted');

  return (
    <div className="card space-y-4">
      <TabBar tabs={TABS} value={tab} onChange={setTab} />
      {tab === 'feedback' ? (
        <div className="space-y-3">
          <p className="text-ink-2">Emailed to the client after the session (page /feedback/…, no login). The ratings are 1 to 5 stars and required, then an optional text box. They are fixed because they fill fixed columns of the Excel file, so they cannot be edited.</p>
          <ul className="space-y-2">
            {FEEDBACK_FIELDS.map(({ key, label }) => (
              <li key={key} className="flex items-center justify-between rounded-md border border-line px-3 py-2">
                {label}
                <span className="text-gold">★★★★★</span>
              </li>
            ))}
            <li className="flex items-center justify-between gap-4 rounded-md border border-line px-3 py-2">
              {FEEDBACK_COMMENTS_LABEL}
              <span className="text-right text-ink-3">Text box, optional: “{FEEDBACK_COMMENTS_HINT}”</span>
            </li>
          </ul>
        </div>
      ) : (
        <FormEditor key={`${module.id}-${tab}`} module={module} form={tab} />
      )}
      <div className="flex justify-end border-t border-line pt-4">
        <button type="button" className="btn btn-danger" onClick={remove}>Delete module</button>
      </div>
    </div>
  );
}

const FORM_TABS = [
  { key: 'questions', label: 'Questions' },
  { key: 'responses', label: 'Responses' },
] as const;

/** A custom form: its questions, and the answers it has had. */
function CustomFormView({ form, onDeleted }: { form: CustomForm; onDeleted: () => void }) {
  const [tab, setTab] = useState<'questions' | 'responses'>('questions');
  return (
    <div className="card space-y-4">
      <TabBar tabs={FORM_TABS.map((t) => (t.key === 'responses' ? { ...t, label: `Responses (${form.responseCount})` } : t))} value={tab} onChange={setTab} />
      {tab === 'questions' ? <CustomFormEditor key={`${form.id}-${form.updatedAt}`} form={form} onDeleted={onDeleted} /> : <FormResponses form={form} />}
    </div>
  );
}

export default function FormBuilder() {
  const { modules, forms } = useData();
  const navigate = useNavigate();
  const page = usePageData('forms');
  const [selected, setSelected] = useState<{ kind: 'module' | 'form'; id: string }>({ kind: 'module', id: '' });
  const [creating, setCreating] = useState(false);
  const form = selected.kind === 'form' ? forms.find((f) => f.id === selected.id) : undefined;
  const module = form ? undefined : (modules.find((m) => m.id === selected.id) ?? modules[0]);

  if (page.loading || page.error) return <DataState {...page}>{null}</DataState>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Form builder</h1>
          <p className="page-sub">The questions each module asks, and blank forms of your own. New modules are added in Settings.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>+ New form</button>
      </div>

      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-3">Modules</p>
      <ModuleTabs modules={modules} selectedId={module?.id ?? ''} onSelect={(id) => setSelected({ kind: 'module', id })} />
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-3">Custom forms</p>
      <div className="mb-4 flex flex-wrap gap-2">
        {forms.map((f) => (
          <button key={f.id} onClick={() => setSelected({ kind: 'form', id: f.id })} className={cn('btn gap-2', f.id === form?.id && 'border-primary bg-primary-light text-primary-dark')}>
            <span className={cn('h-2 w-2 rounded-full', f.isActive ? 'bg-accent' : 'bg-ink-3')} />
            {f.name}
          </button>
        ))}
        <button className="btn border-dashed text-ink-2" onClick={() => setCreating(true)}>+ New form</button>
      </div>

      {form ? (
        <CustomFormView form={form} onDeleted={() => setSelected({ kind: 'module', id: '' })} />
      ) : module ? (
        <ModuleForms key={module.id} module={module} />
      ) : (
        <div className="card">
          <EmptyState icon="calendar" message="No modules yet" hint="Each module has its own booking page and questions. Or make a blank form with + New form." action={{ label: 'Add a module in Settings', onClick: () => navigate('/admin/settings') }} />
        </div>
      )}

      {creating && <NewFormModal onClose={() => setCreating(false)} onCreated={(f) => { setCreating(false); setSelected({ kind: 'form', id: f.id }); }} />}
    </div>
  );
}
