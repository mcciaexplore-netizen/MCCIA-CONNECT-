import { useState, type FormEvent } from 'react';
import { useData } from '../../context/DataContext';
import ClientFields from '../ui/ClientFields';
import QuestionEditor from '../ui/QuestionEditor';
import TabBar from '../ui/TabBar';
import { BLANK_CLIENT, FEEDBACK_COMMENTS_HINT, FEEDBACK_COMMENTS_LABEL, FEEDBACK_FIELDS, type Module } from '../../types';

const TABS = [
  { key: 'post', label: 'Post-Consultation' },
  { key: 'booking', label: 'Booking Form' },
  { key: 'feedback', label: 'Feedback Form' },
] as const;
type Tab = (typeof TABS)[number]['key'];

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

/** One module's three forms: Post-Consultation, Booking Form (editable) and Feedback Form (fixed). */
export default function ModuleForms({ module }: { module: Module }) {
  const [tab, setTab] = useState<Tab>('post');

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
    </div>
  );
}
