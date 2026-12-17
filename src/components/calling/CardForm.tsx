import { useState, type FormEvent } from 'react';
import { useData } from '../../context/DataContext';
import type { CallCard } from '../../types';
import Modal from '../ui/Modal';

/** Names a new card of the Calling page, or renames or deletes one (admins). */
export default function CardForm({ card, onClose }: { card?: CallCard; onClose: () => void }) {
  const { mutate } = useData();
  const [name, setName] = useState(card?.name ?? '');
  const [saving, setSaving] = useState(false);

  const send = async (body: Record<string, unknown>, done: string) => {
    setSaving(true);
    const saved = await mutate('/api/calls', 'POST', { ...body, id: card?.id }, done);
    setSaving(false);
    if (saved) onClose();
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    send({ action: 'card', name }, card ? 'Card renamed' : 'Card created');
  };
  const remove = () => window.confirm(`Delete the card "${card?.name}"? Its contacts and their call history are kept, under "Not in a card".`) && send({ action: 'deleteCard' }, 'Card deleted');

  return (
    <Modal title={card ? 'Edit card' : 'New card'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label className="label" htmlFor="card-name">Card name</label>
          <input id="card-name" className="input" autoFocus required maxLength={80} placeholder="e.g. Workshop calls" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2">
          {card && <button type="button" className="btn btn-danger mr-auto" disabled={saving} onClick={remove}>Delete card</button>}
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={saving}>{card ? 'Save' : 'Create card'}</button>
        </div>
      </form>
    </Modal>
  );
}
