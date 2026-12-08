import { useState } from 'react';
import TabBar from '../ui/TabBar';
import CustomFormEditor from './CustomFormEditor';
import FormResponses from './FormResponses';
import type { CustomForm } from '../../types';

const FORM_TABS = [
  { key: 'questions', label: 'Questions' },
  { key: 'responses', label: 'Responses' },
] as const;

/** A custom form: its questions, and the answers it has had. */
export default function CustomFormView({ form }: { form: CustomForm }) {
  const [tab, setTab] = useState<'questions' | 'responses'>('questions');
  return (
    <div className="card space-y-4">
      <TabBar tabs={FORM_TABS.map((t) => (t.key === 'responses' ? { ...t, label: `Responses (${form.responseCount})` } : t))} value={tab} onChange={setTab} />
      {tab === 'questions' ? <CustomFormEditor key={`${form.id}-${form.updatedAt}`} form={form} /> : <FormResponses form={form} />}
    </div>
  );
}
