import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import toast from 'react-hot-toast';
import { usePageData, useData } from '../../context/DataContext';
import EditClient from '../../components/client/EditClient';
import DataState from '../../components/ui/DataState';
import Avatar from '../../components/ui/Avatar';
import ClientFields from '../../components/ui/ClientFields';
import DataTable, { type Column } from '../../components/ui/DataTable';
import Pager, { pageOf } from '../../components/ui/Pager';
import SelectionBar from '../../components/ui/SelectionBar';
import { useBulk } from '../../lib/useBulk';
import { confirmDeleteClient, confirmDeleteClients, formatDate } from '../../lib/utils';
import { BLANK_CLIENT, type Client } from '../../types';

export default function Clients() {
  const { clients, tickets, getCoordinator, callingOnly, mutate } = useData();
  const page = usePageData('clients', 'tickets');
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [pageNo, setPageNo] = useState(1);
  const ticketCounts = useMemo(() => {
    const counts = new Map<string, number>(); // counted once for everyone, not once per row
    for (const t of tickets) counts.set(t.clientId, (counts.get(t.clientId) ?? 0) + 1);
    return counts;
  }, [tickets]);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(BLANK_CLIENT);
  const [editing, setEditing] = useState<Client>();

  const query = search.trim().toLowerCase();
  const rows = clients.filter((c) => !query || `${c.companyName} ${c.personName} ${c.email} ${c.phone}`.toLowerCase().includes(query));

  const { rows: shown } = pageOf(rows, pageNo);
  const bulk = useBulk(rows, shown, 50);

  const columns: Column<Client>[] = [
    {
      header: 'Contact',
      cell: (c) => (
        <div className="flex items-center gap-2">
          <Avatar name={c.personName} size="sm" />
          <div>
            <p className="font-medium">{c.personName}</p>
            <p className="text-xs text-ink-2">{c.jobTitle}</p>
          </div>
        </div>
      ),
    },
    {
      header: 'Company',
      cell: (c) =>
        c.companyId ? (
          <Link to={`/admin/companies/${c.companyId}`} className="text-primary hover:underline" onClick={(e) => e.stopPropagation()}>{c.companyName}</Link>
        ) : (
          c.companyName
        ),
    },
    { header: 'Email', cell: (c) => c.email },
    { header: 'Phone', cell: (c) => c.phone },
    { header: 'Coordinator', cell: (c) => getCoordinator(c.assignedCoordinatorId)?.name ?? <span className="text-ink-3">Unassigned</span> },
    { header: 'Tickets', cell: (c) => ticketCounts.get(c.id) ?? 0 },
    { header: 'Added', cell: (c) => formatDate(c.createdAt) },
  ];

  const removeSelected = async () => {
    if (!confirmDeleteClients(bulk.ids.length, bulk.ids.reduce((n, id) => n + (ticketCounts.get(id) ?? 0), 0))) return;
    const results = await bulk.eachChunk((chunk) => mutate<{ deleted: number }>('/api/clients', 'DELETE', { clientIds: chunk }));
    const deleted = results.reduce((n, r) => n + r.deleted, 0);
    if (deleted) toast.success(`${deleted} client${deleted === 1 ? '' : 's'} deleted`);
    bulk.clear();
  };
  const remove = (c: Client) => confirmDeleteClient(c.personName, c.companyName, ticketCounts.get(c.id) ?? 0) && mutate(`/api/clients?id=${c.id}`, 'DELETE', undefined, 'Client deleted');

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await mutate('/api/clients', 'POST', { client: form }, 'Client added')) {
      setForm(BLANK_CLIENT);
      setAdding(false);
    }
  };

  if (page.loading || page.error) return <DataState {...page}>{null}</DataState>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Clients</h1>
          <p className="page-sub">{clients.length} clients</p>
        </div>
        {!callingOnly && <button className="btn btn-primary" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : 'Add client'}</button>}
      </div>

      {adding && (
        <form onSubmit={add} className="card mb-6 space-y-4">
          <ClientFields value={form} onChange={setForm} />
          <button className="btn btn-primary">Save client</button>
        </form>
      )}

      <input className="input mb-4 max-w-xs" placeholder="Search company, contact, email…" value={search} onChange={(e) => { setSearch(e.target.value); setPageNo(1); bulk.clear(); }} />

      {bulk.ids.length > 0 && (
        <SelectionBar count={bulk.ids.length} noun="clients" allMatching={bulk.allMatching} total={rows.length} canSelectAll={bulk.canSelectAll} onSelectAll={bulk.selectAll}>
          <button className="btn btn-danger" onClick={removeSelected}>Delete</button>
        </SelectionBar>
      )}

      <DataTable key={bulk.tableKey} selectable={!callingOnly} onSelectionChange={bulk.onSelectionChange} columns={columns} data={shown} rowKey={(c) => c.id} onRowClick={(c) => navigate(`/admin/clients/${c.id}`)} onEdit={callingOnly ? undefined : setEditing} onDelete={callingOnly ? undefined : remove} empty="No clients found." emptyIcon="users" emptyAction={clients.length === 0 && !callingOnly ? { label: 'Add client', onClick: () => setAdding(true) } : query ? { label: 'Clear search', onClick: () => setSearch('') } : undefined} />
      <Pager total={rows.length} page={pageNo} onPage={(next) => { setPageNo(next); bulk.clear(); }} />
      {editing && <EditClient key={editing.id} client={clients.find((c) => c.id === editing.id) ?? editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}
