import { useState, type FormEvent } from 'react';
import { useData } from '../../context/DataContext';
import { cn, studioDay } from '../../lib/utils';
import { CALL_COMMENT_OPTIONAL, CALL_LABELS, CALL_OUTCOMES, MAX_CALL_COMMENT, type CallContact, type CallOutcome } from '../../types';

/** After a call: how it ended, the conclusion in words, and when to call again. */
export default function CallLogForm({ contact, onSaved }: { contact: CallContact; onSaved: () => void }) {
  const { mutate } = useData();
  const [outcome, setOutcome] = useState<CallOutcome | ''>('');
  const [comment, setComment] = useState('');
  const [followUpOn, setFollowUpOn] = useState('');
  const [saving, setSaving] = useState(false);
  const needsComment = outcome !== '' && !CALL_COMMENT_OPTIONAL.includes(outcome);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const saved = await mutate('/api/calls', 'POST', { action: 'log', id: contact.id, outcome, comment, followUpOn }, 'Call saved');
    setSaving(false);
    if (!saved) return;
    setOutcome('');
    setComment('');
    setFollowUpOn('');
    onSaved();
  };

  return (
    <form onSubmit={save} className="space-y-3 rounded-md border border-line p-4">
      <h3 className="font-semibold">How did the call go?</h3>
      <div className="flex flex-wrap gap-2">
        {CALL_OUTCOMES.map((o) => (
          <button type="button" key={o} aria-pressed={outcome === o} className={cn('btn', outcome === o && 'btn-primary')} onClick={() => setOutcome(o)}>{CALL_LABELS[o]}</button>
        ))}
      </div>
      <div>
        <label className="label" htmlFor="call-comment">Comment{needsComment ? ' *' : ''}</label>
        <textarea id="call-comment" className="input min-h-20" required={needsComment} maxLength={MAX_CALL_COMMENT} placeholder="What was the conclusion of the call?" value={comment} onChange={(e) => setComment(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="call-follow-up">Follow up on (optional)</label>
        <input id="call-follow-up" type="date" className="input" min={studioDay(new Date().toISOString())} value={followUpOn} onChange={(e) => setFollowUpOn(e.target.value)} />
      </div>
      <button className="btn btn-primary w-full" disabled={!outcome || saving}>{saving ? 'Saving…' : 'Save call'}</button>
    </form>
  );
}
