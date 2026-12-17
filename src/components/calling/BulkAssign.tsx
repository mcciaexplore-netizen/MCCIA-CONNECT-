import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { useData } from '../../context/DataContext';
import type { CallContact } from '../../types';
import Modal from '../ui/Modal';

const CHUNK = 100; // the most contacts one request may carry

/** Gives many contacts to one coordinator, or shares them out equally between several (admins). `contacts` = the open card's, `shown` = what the page's filters show of them now. */
export default function BulkAssign({ contacts, shown, onClose }: { contacts: CallContact[]; shown: CallContact[]; onClose: () => void }) {
  const { calls, coordinators, mutate } = useData();
  const [from, setFrom] = useState(contacts.some((c) => !c.coordinatorId) ? 'none' : 'shown'); // 'none' = unassigned, 'shown' = the filters, else a coordinator
  const [onlyNew, setOnlyNew] = useState(false);
  const [limit, setLimit] = useState(''); // '' = all of them
  const [to, setTo] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const held = (id: string | null, of = contacts) => of.filter((c) => c.coordinatorId === id).length;
  const source = (from === 'shown' ? shown : contacts.filter((c) => (c.coordinatorId ?? 'none') === from)).filter((c) => !onlyNew || c.status === 'new');
  const chosen = source.slice(0, limit ? Number(limit) : undefined);
  const shares = to.map((id, i) => ({ id, name: coordinators.find((c) => c.id === id)?.name ?? '', ids: chosen.filter((_, n) => n % to.length === i).map((c) => c.id) })).filter((s) => s.ids.length);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    let moved = 0;
    for (const share of shares) {
      for (let i = 0; i < share.ids.length; i += CHUNK) {
        const done = await mutate<{ count: number }>('/api/calls', 'POST', { action: 'assign', ids: share.ids.slice(i, i + CHUNK), coordinatorId: share.id });
        if (!done) {
          if (moved) toast.error(`Stopped: ${moved} of ${chosen.length} contacts were assigned`);
          return setSaving(false);
        }
        moved += done.count;
      }
    }
    toast.success(`${moved} contact${moved === 1 ? '' : 's'} assigned`);
    onClose();
  };

  return (
    <Modal title="Bulk assign" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="assign-from">Which contacts</label>
            <select id="assign-from" className="input" value={from} onChange={(e) => { setFrom(e.target.value); setTo(to.filter((id) => id !== e.target.value)); setLimit(''); }}>
              <option value="none">Unassigned ({held(null)})</option>
              <option value="shown">Shown on the page now ({shown.length})</option>
              {coordinators.filter((c) => held(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}'s ({held(c.id)})</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="assign-limit">How many (empty = all {source.length})</label>
            <input id="assign-limit" className="input" type="number" min={1} max={source.length || 1} step={1} placeholder="All" value={limit} onChange={(e) => setLimit(e.target.value)} />
          </div>
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} />Only people not called yet</label>
        <fieldset>
          <legend className="label">Assign to (tick several to share them equally)</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {coordinators.filter((c) => c.isActive && c.id !== from).map((c) => (
              <label key={c.id} className="flex items-center gap-2 rounded-md border border-line px-3 py-2">
                <input type="checkbox" checked={to.includes(c.id)} onChange={() => setTo(to.includes(c.id) ? to.filter((id) => id !== c.id) : [...to, c.id])} />
                {c.name}<span className="ml-auto text-xs text-ink-3">has {held(c.id, calls)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {shares.length > 0 && <p className="rounded-md bg-page px-3 py-2">{shares.map((s) => `${s.name}: ${s.ids.length}`).join(' · ')}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!shares.length || saving}>{saving ? 'Assigning…' : `Assign ${shares.length ? chosen.length : ''}`}</button>
        </div>
      </form>
    </Modal>
  );
}
