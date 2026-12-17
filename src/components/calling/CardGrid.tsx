import { useState } from 'react';
import { Link } from 'react-router';
import { useData } from '../../context/DataContext';
import { studioDay } from '../../lib/utils';
import type { CallCard, CallContact } from '../../types';
import CardForm from './CardForm';
import ImportContacts from './ImportContacts';

/** The Calling page's landing view: a card per list of people to phone, each with its own Excel import, and "+ New card" (admins). A card opens its list. */
export default function CardGrid() {
  const { base, callCards, calls, role } = useData();
  const isAdmin = role === 'super_admin';
  const [naming, setNaming] = useState<CallCard | 'new' | null>(null);
  const [importing, setImporting] = useState<CallCard | null>(null);
  const today = studioDay(new Date().toISOString());
  const loose = calls.filter((c) => !c.cardId);

  const tile = (id: string, name: string, contacts: CallContact[], card?: CallCard) => {
    const due = contacts.filter((c) => c.followUpOn !== null && c.followUpOn <= today).length;
    return (
      <div key={id} className="card flex min-h-36 flex-col gap-3 transition hover:border-primary">
        <Link to={`${base}/calling/${id}`} className="flex flex-1 flex-col gap-1">
          <h2 className="break-words text-[15px] font-semibold text-ink">{name}</h2>
          <p className="text-3xl font-semibold">{contacts.length}</p>
          <p className="text-sm text-ink-2">
            {contacts.filter((c) => c.status === 'new').length} not called yet
            {due > 0 && <span className="font-medium text-danger"> · {due} follow-up{due === 1 ? '' : 's'} due</span>}
          </p>
        </Link>
        {isAdmin && card && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => setImporting(card)}>Import Excel</button>
            <button type="button" className="btn" onClick={() => setNaming(card)}>Edit</button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Calling</h1>
          <p className="page-sub">Open a card to see who to call.{isAdmin && ' Import an Excel file straight into a card, in any layout.'}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {callCards.map((card) => tile(card.id, card.name, calls.filter((c) => c.cardId === card.id), card))}
        {loose.length > 0 && tile('none', 'Not in a card', loose)}
        {tile('all', 'All contacts', calls)}
        {isAdmin && (
          <button type="button" onClick={() => setNaming('new')} className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-[var(--radius)] border-2 border-dashed border-line-strong text-ink-2 transition hover:border-primary hover:bg-[var(--row-hover)] hover:text-primary">
            <span className="text-3xl leading-none">+</span>
            <span className="font-medium">New card</span>
          </button>
        )}
      </div>
      {naming && <CardForm card={naming === 'new' ? undefined : naming} onClose={() => setNaming(null)} />}
      {importing && <ImportContacts card={importing} onClose={() => setImporting(null)} />}
    </div>
  );
}
