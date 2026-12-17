import { CALL_LABELS, type CallStatus } from '../../types';

// The ticket badges' colour pairs (index.css), by what they mean here.
const TONE: Record<CallStatus, string> = { new: 'new', picked: 'in_progress', not_connected: 'no_show', interested: 'follow_up', not_interested: 'cancelled', call_back: 'pending', no_answer: 'no_show', wrong_number: 'cancelled', booked: 'completed' };

export default function CallBadge({ status }: { status: CallStatus }) {
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ background: `var(--status-${TONE[status]}-bg)`, color: `var(--status-${TONE[status]}-text)` }}>
      {CALL_LABELS[status]}
    </span>
  );
}
