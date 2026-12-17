import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useData, usePageData } from '../../context/DataContext';
import { CALL_PURPOSES, contactTitle, normalizePhone, phonesOf, type CallContact } from '../../types';
import Modal from '../ui/Modal';

const FIELDS = ['personName', 'companyName', 'phone', 'email', 'jobTitle', 'purpose', 'applicationName', 'applicationLink', 'notes'] as const;
const numbers = (phone: string) => phonesOf(phone).map((p) => normalizePhone(p) ?? p);
const same = (a: string, b: string) => numbers(a).some((p) => numbers(b).includes(p));

/** Adds a person to call (a coordinator's own additions are theirs to call), or edits one (a name learned on the call, a corrected number). A number that is already on the list is pointed out, not refused: colleagues can share one. */
export default function ContactForm({ contact, cardId: opened, onClose }: { contact?: CallContact; cardId?: string; onClose: () => void }) {
  usePageData('applications');
  const { applications, callCards, calls, coordinators, getCoordinator, mutate, role } = useData();
  const active = coordinators.filter((c) => c.isActive);
  const [value, setValue] = useState(() => Object.fromEntries(FIELDS.map((key) => [key, contact?.[key] ?? ''])) as Record<(typeof FIELDS)[number], string>);
  const [coordinatorId, setCoordinatorId] = useState(active.find((c) => c.id === contact?.coordinatorId)?.id ?? '');
  const [cardId, setCardId] = useState(contact?.cardId ?? opened ?? '');
  const [saving, setSaving] = useState(false);
  const twin = value.phone.trim() ? calls.find((c) => c.id !== contact?.id && same(c.phone, value.phone)) : undefined;
  const field = (key: (typeof FIELDS)[number], label: string, props: Record<string, unknown> = {}) => (
    <div>
      <label className="label" htmlFor={`contact-${key}`}>{label}</label>
      <input id={`contact-${key}`} className="input" value={value[key]} onChange={(e) => setValue({ ...value, [key]: e.target.value })} {...props} />
    </div>
  );

  /** Choosing one of the Applications page's fills in its link; another name leaves the link as typed, unless it was filled in from the list. */
  const linkOf = (name: string) => applications.find((a) => a.name.trim().toLowerCase() === name.trim().toLowerCase())?.url;
  const nameApplication = (name: string) => setValue({ ...value, applicationName: name, applicationLink: linkOf(name) ?? (value.applicationLink === linkOf(value.applicationName) ? '' : value.applicationLink) });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const saved = await mutate('/api/calls', contact ? 'PATCH' : 'POST', { ...value, cardId, coordinatorId, id: contact?.id }, contact ? 'Contact saved' : 'Contact added');
    setSaving(false);
    if (saved) onClose();
  };

  return (
    <Modal title={contact ? 'Edit contact' : 'Add contact'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {field('personName', 'Name')}
          {field('companyName', 'Company')}
          {field('phone', 'Phone', { type: 'tel', required: !value.personName.trim() && !value.companyName.trim(), placeholder: 'Two numbers: separate with /' })}
          {field('email', 'Email', { type: 'email' })}
          {field('jobTitle', 'Designation')}
          {field('purpose', 'Purpose', { list: 'contact-purposes', placeholder: 'What are they interested in?' })}
          <datalist id="contact-purposes">{CALL_PURPOSES.map((p) => <option key={p} value={p} />)}</datalist>
          {field('applicationName', 'Application they are interested in', { list: 'contact-applications', placeholder: 'Choose one or type a name', required: Boolean(value.applicationLink.trim()), onChange: (e: ChangeEvent<HTMLInputElement>) => nameApplication(e.target.value) })}
          <datalist id="contact-applications">{applications.map((a) => <option key={a.id} value={a.name} />)}</datalist>
          {field('applicationLink', 'Application link', { placeholder: 'https://…' })}
          <div>
            <label className="label" htmlFor="contact-card">Card</label>
            <select id="contact-card" className="input" value={cardId} onChange={(e) => setCardId(e.target.value)}>
              <option value="">No card</option>
              {callCards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          {role === 'super_admin' && <div>
            <label className="label" htmlFor="contact-coordinator">Coordinator who calls</label>
            <select id="contact-coordinator" className="input" value={coordinatorId} onChange={(e) => setCoordinatorId(e.target.value)}>
              <option value="">{!contact && active.some((c) => c.callingOnly) ? `Automatic (${active.filter((c) => c.callingOnly).map((c) => c.name).join(' / ')})` : 'Unassigned (only admins see it)'}</option>
              {active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>}
        </div>
        {twin && <p className="rounded-md border border-gold bg-gold-light px-3 py-2">This number is already on the list: {contactTitle(twin)}{twin.personName && twin.companyName && ` (${twin.companyName})`}, {getCoordinator(twin.coordinatorId)?.name ?? 'unassigned'}.</p>}
        <div>
          <label className="label" htmlFor="contact-notes">Notes for the caller</label>
          <textarea id="contact-notes" className="input min-h-20" value={value.notes} onChange={(e) => setValue({ ...value, notes: e.target.value })} />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={saving}>{contact ? 'Save' : 'Add contact'}</button>
        </div>
      </form>
    </Modal>
  );
}
