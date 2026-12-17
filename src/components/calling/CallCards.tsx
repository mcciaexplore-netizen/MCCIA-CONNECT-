import { useData } from '../../context/DataContext';
import { cn, formatDate } from '../../lib/utils';
import type { CallContact } from '../../types';
import ApplicationName from './ApplicationName';
import CallActions from './CallActions';
import CallBadge from './CallBadge';

interface Props {
  contacts: CallContact[];
  isDue: (contact: CallContact) => boolean;
  mayCall: (contact: CallContact) => boolean;
  onOpen: (contact: CallContact) => void;
}

/** The calling list as cards: the number large, how it stands, the last comment, and the buttons. */
export default function CallCards({ contacts, isDue, mayCall, onOpen }: Props) {
  const { seesAll, getCoordinator } = useData();
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {contacts.map((c) => (
        <li key={c.id} className={cn('card flex min-w-0 cursor-pointer flex-col gap-3 hover:border-primary', isDue(c) && 'border-gold')} onClick={() => onOpen(c)}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <button type="button" className="block max-w-full truncate text-left text-[15px] font-semibold hover:text-primary">{c.personName}</button>
              <p className="truncate text-ink-2">{[c.jobTitle, c.companyName].filter(Boolean).join(', ') || '—'}</p>
            </div>
            <CallBadge status={c.status} />
          </div>
          <div>
            <p className="text-lg font-semibold tracking-wide">{c.phone || 'No number'}</p>
            {c.applicationName && <p className="truncate">Interested in: <ApplicationName contact={c} /></p>}
            {c.purpose && <p className="truncate">{c.purpose}</p>}
            {c.email && <p className="truncate text-ink-2">{c.email}</p>}
          </div>
          <p className="line-clamp-2 min-h-10 text-ink-2">{c.lastComment || c.notes || 'No comments yet.'}</p>
          <p className="text-xs text-ink-3">
            {c.callCount} call{c.callCount === 1 ? '' : 's'}
            {c.followUpOn && <span className={cn(isDue(c) && 'font-medium text-danger')}> · Follow up {formatDate(`${c.followUpOn}T12:00:00Z`)}</span>}
            {seesAll && ` · ${getCoordinator(c.coordinatorId)?.name ?? 'Unassigned'}`}
          </p>
          {mayCall(c) && <div className="mt-auto"><CallActions contact={c} onComment={() => onOpen(c)} /></div>}
        </li>
      ))}
    </ul>
  );
}
