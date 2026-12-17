import { useNavigate } from 'react-router';
import { useData } from '../../context/DataContext';
import { phonesOf, type CallContact } from '../../types';
import Icon from '../ui/Icon';

/** Call (the phone's or computer's dialler, the first number when there are several), write down how it went, book a session of any service. `onComment` is left out where the comment form is already on screen. */
export default function CallActions({ contact, onComment }: { contact: CallContact; onComment?: () => void }) {
  const { base } = useData();
  const navigate = useNavigate();
  const [phone] = phonesOf(contact.phone);
  return (
    <div className="flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
      {phone && <a className="btn btn-primary" href={`tel:${phone.replace(/[^\d+]/g, '')}`} onClick={onComment}><Icon name="phone" className="h-4 w-4" />Call</a>}
      {onComment && <button type="button" className="btn" onClick={onComment}>Comment</button>}
      <button type="button" className="btn" onClick={() => navigate(`${base}/create-booking`, { state: { contact } })}>Book</button>
    </div>
  );
}
