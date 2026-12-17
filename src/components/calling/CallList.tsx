import { useState } from 'react';
import { Link } from 'react-router';
import { useData } from '../../context/DataContext';
import ApplicationName from './ApplicationName';
import BulkAssign from './BulkAssign';
import CallActions from './CallActions';
import CallBadge from './CallBadge';
import CallBulkBar from './CallBulkBar';
import CallCards from './CallCards';
import CallDrawer from './CallDrawer';
import ContactForm from './ContactForm';
import ImportContacts from './ImportContacts';
import DataTable, { type Column } from '../ui/DataTable';
import EmptyState from '../ui/EmptyState';
import Pager, { pageOf } from '../ui/Pager';
import StatCard from '../ui/StatCard';
import { useBulk } from '../../lib/useBulk';
import { cn, formatDate, studioDay } from '../../lib/utils';
import { CALL_LABELS, CALL_OUTCOMES, type CallContact, type CallStatus } from '../../types';

const STATUSES: CallStatus[] = ['new', ...CALL_OUTCOMES];
/** Who to call next, below the follow-ups that are due: not called yet, then those to try again, then the rest. */
const ORDER: Record<CallStatus, number> = { new: 1, call_back: 2, no_answer: 2, not_connected: 2, picked: 3, interested: 3, booked: 4, not_interested: 5, wrong_number: 5 };
const dash = <span className="text-ink-3">—</span>;

/** The people to phone in one card (`cardId`; 'all' = everyone, 'none' = those in no card), as a list or as a grid. Admins keep the list and see everyone's; a coordinator sees, adds and calls their own. */
export default function CallList({ cardId }: { cardId: string }) {
  const { base, callCards, calls: everyone, exportExcel, coordinators, user, getCoordinator, role, callingOnly, seesAll } = useData();
  const isAdmin = role === 'super_admin';
  const card = callCards.find((c) => c.id === cardId);
  const calls = cardId === 'all' ? everyone : everyone.filter((c) => (c.cardId ?? 'none') === cardId);
  const [view, setView] = useState<'list' | 'grid'>('list');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<CallStatus | 'due' | ''>('');
  const [caller, setCaller] = useState(callingOnly ? (user?.coordinatorId ?? '') : ''); // '' = everyone, 'none' = unassigned; somebody who only calls starts with their own
  const [purpose, setPurpose] = useState('');
  const [application, setApplication] = useState(''); // '' = all, 'none' = not noted yet
  const [pageNo, setPageNo] = useState(1);
  const [openId, setOpenId] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<CallContact | 'new' | null>(null);

  const today = studioDay(new Date().toISOString());
  const isDue = (c: CallContact) => c.followUpOn !== null && c.followUpOn <= today;
  const rank = (c: CallContact) => (isDue(c) ? 0 : ORDER[c.status]);
  const query = search.trim().toLowerCase();
  const rows = calls
    .filter((c) => (!status || (status === 'due' ? isDue(c) : c.status === status)) && (!caller || (c.coordinatorId ?? 'none') === caller) && (!purpose || c.purpose === purpose) && (!application || (c.applicationName ?? 'none') === application))
    .filter((c) => !query || `${c.personName} ${c.companyName ?? ''} ${c.phone} ${c.email ?? ''} ${c.purpose ?? ''} ${c.applicationName ?? ''} ${c.notes ?? ''} ${c.lastComment ?? ''}`.toLowerCase().includes(query))
    .sort((a, b) => rank(a) - rank(b));
  const { rows: shown } = pageOf(rows, pageNo);
  const bulk = useBulk(rows, shown);
  const purposes = [...new Set(calls.flatMap((c) => c.purpose ?? []))].sort();
  const applicationNames = [...new Set(calls.flatMap((c) => c.applicationName ?? []))].sort();
  const opened = calls.find((c) => c.id === openId);
  const mayCall = (c: CallContact) => !callingOnly || c.coordinatorId === user?.coordinatorId; // they see everyone's numbers, and call their own
  const counted = callingOnly && caller ? calls.filter((c) => (c.coordinatorId ?? 'none') === caller) : calls;
  const count = (s: CallStatus) => counted.filter((c) => c.status === s).length;
  /** Any change of what is shown starts at page 1 with nothing ticked. */
  const show = (change: () => void) => {
    change();
    setPageNo(1);
    bulk.clear();
  };

  const columns: Column<CallContact>[] = [
    { header: 'Name', cell: (c) => (<span className="font-medium">{c.personName}</span>) },
    { header: 'Company', cell: (c) => c.companyName || dash },
    { header: 'Phone', cell: (c) => (c.phone ? <span className="font-medium">{c.phone}</span> : <span className="text-ink-3">No number</span>) },
    { header: 'Interested in', cell: (c) => (c.applicationName ? <ApplicationName contact={c} /> : mayCall(c) ? <button type="button" className="whitespace-nowrap text-primary hover:underline" onClick={(e) => { e.stopPropagation(); setEditing(c); }}>+ Application</button> : dash) },
    { header: 'Purpose', cell: (c) => c.purpose || dash },
    ...(cardId === 'all' ? [{ header: 'Card', cell: (c: CallContact) => callCards.find((k) => k.id === c.cardId)?.name ?? dash }] : []),
    { header: 'Status', cell: (c) => <CallBadge status={c.status} /> },
    { header: 'Last comment', cell: (c) => c.lastComment || dash },
    { header: 'Calls', cell: (c) => c.callCount },
    { header: 'Follow up', cell: (c) => (c.followUpOn ? <span className={cn(isDue(c) && 'font-medium text-danger')}>{formatDate(`${c.followUpOn}T12:00:00Z`)}</span> : dash) },
    ...(seesAll ? [{ header: 'Coordinator', cell: (c: CallContact) => getCoordinator(c.coordinatorId)?.name ?? <span className="text-ink-3">Unassigned</span> }] : []),
    { header: 'Actions', cell: (c) => (mayCall(c) ? <CallActions contact={c} onComment={() => setOpenId(c.id)} /> : dash) },
  ];
  const empty = calls.length ? 'No contacts match these filters.' : isAdmin ? 'Nobody to call here yet. Add contacts, or import an Excel file into a card.' : 'Nobody to call yet. Add a contact, or wait for an admin to give you some.';

  return (
    <div>
      <Link to={`${base}/calling`} className="mb-3 inline-block text-sm font-medium text-primary hover:underline">← All cards</Link>
      <div className="page-header">
        <div>
          <h1 className="page-title">{card?.name ?? (cardId === 'none' ? 'Not in a card' : 'All contacts')}</h1>
          <p className="page-sub">{isAdmin ? 'Everyone to be called, and who calls them.' : callingOnly ? 'Everyone to be called. You can call and edit your own numbers; the rest are view only.' : 'The people for you to call.'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && card && <button className="btn" onClick={() => setImporting(true)}>Import Excel</button>}
          {isAdmin && cardId === 'all' && <button className="btn" onClick={() => exportExcel({ section: 'calls' })}>Export Excel</button>}
          {isAdmin && calls.length > 0 && <button className="btn" onClick={() => setAssigning(true)}>Bulk assign</button>}
          {!callingOnly && <button className="btn btn-primary" onClick={() => setEditing('new')}>+ Add contact</button>}
        </div>
      </div>

      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon="phone" label="Not called yet" value={count('new')} />
        <StatCard icon="clock" label="Follow-ups due" value={counted.filter(isDue).length} />
        <StatCard icon="star" label="Interested" value={count('interested')} />
        <StatCard icon="check" label="Booked" value={count('booked')} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input max-w-xs" placeholder="Search name, company, phone…" value={search} onChange={(e) => show(() => setSearch(e.target.value))} />
        <select className="input w-auto" aria-label="Status" value={status} onChange={(e) => show(() => setStatus(e.target.value as typeof status))}>
          <option value="">All statuses</option>
          <option value="due">Follow-up due</option>
          {STATUSES.map((s) => <option key={s} value={s}>{CALL_LABELS[s]}</option>)}
        </select>
        <select className="input w-auto max-w-56" aria-label="Purpose" value={purpose} onChange={(e) => show(() => setPurpose(e.target.value))}>
          <option value="">All purposes</option>
          {purposes.map((p) => <option key={p}>{p}</option>)}
        </select>
        <select className="input w-auto max-w-56" aria-label="Application" value={application} onChange={(e) => show(() => setApplication(e.target.value))}>
          <option value="">All applications</option>
          <option value="none">No application yet</option>
          {applicationNames.map((a) => <option key={a}>{a}</option>)}
        </select>
        {seesAll && (
          <select className="input w-auto" aria-label="Coordinator" value={caller} onChange={(e) => show(() => setCaller(e.target.value))}>
            <option value="">All coordinators</option>
            <option value="none">Unassigned</option>
            {coordinators.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        <div className="ml-auto flex gap-1">
          {(['list', 'grid'] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} className={cn('btn', view === v && 'btn-primary')} onClick={() => show(() => setView(v))}>{v === 'list' ? 'List' : 'Grid'}</button>)}
        </div>
      </div>

      {isAdmin && bulk.ids.length > 0 && <CallBulkBar bulk={bulk} total={rows.length} />}

      {view === 'list' ? (
        <DataTable key={bulk.tableKey} selectable={isAdmin} onSelectionChange={bulk.onSelectionChange} columns={columns} data={shown} rowKey={(c) => c.id} onRowClick={(c) => setOpenId(c.id)} onEdit={callingOnly ? undefined : setEditing} empty={empty} emptyIcon="phone" />
      ) : shown.length ? (
        <CallCards contacts={shown} isDue={isDue} mayCall={mayCall} onOpen={(c) => setOpenId(c.id)} />
      ) : (
        <div className="card"><EmptyState icon="phone" message={empty} /></div>
      )}
      <Pager total={rows.length} page={pageNo} onPage={(next) => { setPageNo(next); bulk.clear(); }} />
      {opened && <CallDrawer key={opened.id} contact={opened} mayCall={mayCall(opened)} onEdit={() => { setEditing(opened); setOpenId(''); }} onClose={() => setOpenId('')} />}
      {assigning && <BulkAssign contacts={calls} shown={rows} onClose={() => { setAssigning(false); bulk.clear(); }} />}
      {importing && card && <ImportContacts card={card} onClose={() => setImporting(false)} />}
      {editing && <ContactForm cardId={card?.id} contact={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
