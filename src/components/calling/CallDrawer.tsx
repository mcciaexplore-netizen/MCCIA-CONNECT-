import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useData, usePageData } from '../../context/DataContext';
import { errorMessage, formatDate, formatDateTime } from '../../lib/utils';
import { phonesOf, type CallContact, type CallLog } from '../../types';
import Drawer from '../ui/Drawer';
import ApplicationName from './ApplicationName';
import CallActions from './CallActions';
import CallBadge from './CallBadge';
import CallLogForm from './CallLogForm';

/** One person to call: their details, the buttons, the comment form, and every call so far (newest first). */
export default function CallDrawer({ contact: c, mayCall, onEdit, onClose }: { contact: CallContact; mayCall: boolean; onEdit: () => void; onClose: () => void }) {
  const { base, get, seesAll, getCoordinator, tickets } = useData();
  usePageData('tickets'); // a session booked with a colleague is the colleague's ticket: a coordinator gets no link to it
  const [logs, setLogs] = useState<CallLog[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    get<CallLog[]>(`/api/calls?history=${c.id}`).then(setLogs, (e) => setError(errorMessage(e)));
  }, [get, c.id]);
  useEffect(() => load(), [load]);

  return (
    <Drawer title={c.personName || 'Contact'} onClose={onClose}>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3"><p className="text-xl font-semibold tracking-wide">{phonesOf(c.phone).map((p) => <a key={p} className="block hover:text-primary" href={mayCall ? `tel:${p.replace(/[^\d+]/g, '')}` : undefined}>{p}</a>)}{!c.phone && 'No number'}</p><CallBadge status={c.status} /></div>
        <p className="text-ink-2">{[c.jobTitle, c.companyName].filter(Boolean).join(', ')}</p>
        {c.email && <a className="block break-all text-primary hover:underline" href={`mailto:${c.email}`}>{c.email}</a>}
        {c.applicationName && <p>Interested in: <ApplicationName contact={c} /></p>}
        {c.purpose && <p>Purpose: {c.purpose}</p>}
        {seesAll && <p className="text-ink-2">Coordinator: {getCoordinator(c.coordinatorId)?.name ?? 'Unassigned'}</p>}
        {c.followUpOn && <p className="text-ink-2">Follow up on {formatDate(`${c.followUpOn}T12:00:00Z`)}</p>}
        {c.notes && <p className="whitespace-pre-wrap rounded-md bg-page p-3">{c.notes}</p>}
        {c.ticketId && tickets.some((t) => t.id === c.ticketId) && <Link className="text-primary hover:underline" to={`${base}/tickets/${c.ticketId}`}>Open the booked ticket</Link>}
      </div>
      {mayCall && <div className="flex flex-wrap gap-2"><CallActions contact={c} /><button type="button" className="btn" onClick={onEdit}>Edit details</button></div>}
      {mayCall && <CallLogForm contact={c} onSaved={load} />}
      <section>
        <h3 className="mb-2 font-semibold">Call history</h3>
        {error ? (
          <p className="text-danger">{error} <button type="button" className="underline" onClick={load}>Retry</button></p>
        ) : !logs ? (
          <p className="text-ink-2">Loading…</p>
        ) : !logs.length ? (
          <p className="text-ink-2">No calls yet.</p>
        ) : (
          <ul className="space-y-3">
            {logs.map((log) => (
              <li key={log.id} className="border-l-2 border-line-strong pl-3">
                <div className="flex flex-wrap items-center gap-2"><CallBadge status={log.outcome} /><span className="text-xs text-ink-3">{formatDateTime(log.createdAt)} · {log.calledBy}</span></div>
                {log.comment && <p className="mt-1 whitespace-pre-wrap break-words">{log.comment}</p>}
                {log.followUpOn && <p className="mt-1 text-xs text-ink-2">Follow up on {formatDate(`${log.followUpOn}T12:00:00Z`)}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </Drawer>
  );
}
