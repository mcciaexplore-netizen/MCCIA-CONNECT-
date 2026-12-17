import toast from 'react-hot-toast';
import { useData } from '../../context/DataContext';
import type { useBulk } from '../../lib/useBulk';
import type { CallContact } from '../../types';
import SelectionBar from '../ui/SelectionBar';

/** For the ticked contacts (admins): give them to a coordinator, put them in a card, or delete them. */
export default function CallBulkBar({ bulk, total }: { bulk: ReturnType<typeof useBulk<CallContact>>; total: number }) {
  const { callCards, coordinators, mutate } = useData();

  const run = async (method: 'POST' | 'DELETE', body: Record<string, unknown>, done: string) => {
    const results = await bulk.eachChunk((ids) => mutate<{ count: number }>('/api/calls', method, { ...body, ids }));
    const count = results.reduce((n, r) => n + r.count, 0);
    if (count) toast.success(`${count} contact${count === 1 ? '' : 's'} ${done}`);
    bulk.clear();
  };
  const assign = (id: string) => run('POST', { action: 'assign', coordinatorId: id === 'none' ? '' : id }, id === 'none' ? 'unassigned' : `given to ${coordinators.find((c) => c.id === id)?.name}`);
  const move = (id: string) => run('POST', { action: 'move', cardId: id === 'none' ? '' : id }, id === 'none' ? 'taken out of their card' : `moved to ${callCards.find((c) => c.id === id)?.name}`);
  const remove = () => window.confirm(`Delete ${bulk.ids.length} contact${bulk.ids.length === 1 ? '' : 's'} and their call history for good? This cannot be undone.`) && run('DELETE', {}, 'deleted');

  return (
    <SelectionBar count={bulk.ids.length} noun="contacts" allMatching={bulk.allMatching} total={total} canSelectAll={bulk.canSelectAll} onSelectAll={bulk.selectAll}>
      <select className="input w-auto" aria-label="Assign to coordinator" value="" onChange={(e) => assign(e.target.value)}>
        <option value="" disabled>Assign to…</option>
        {coordinators.filter((c) => c.isActive).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        <option value="none">Nobody (unassign)</option>
      </select>
      <select className="input w-auto" aria-label="Move to card" value="" onChange={(e) => move(e.target.value)}>
        <option value="" disabled>Move to card…</option>
        {callCards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        <option value="none">No card</option>
      </select>
      <button className="btn btn-danger" onClick={remove}>Delete</button>
    </SelectionBar>
  );
}
