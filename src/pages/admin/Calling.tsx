import { Link, useParams } from 'react-router';
import { usePageData, useData } from '../../context/DataContext';
import CallList from '../../components/calling/CallList';
import CardGrid from '../../components/calling/CardGrid';
import DataState from '../../components/ui/DataState';
import EmptyState from '../../components/ui/EmptyState';

/** /calling: a card per list of people to phone. /calling/:cardId: the people in that card ("all" = everyone, "none" = those in no card). */
export default function Calling() {
  const { base, callCards } = useData();
  const { cardId } = useParams();
  const page = usePageData('calls', 'callCards');

  if (page.loading || page.error) return <DataState {...page}>{null}</DataState>;
  if (!cardId) return <CardGrid />;
  if (cardId !== 'all' && cardId !== 'none' && !callCards.some((c) => c.id === cardId))
    return (
      <div className="card">
        <EmptyState icon="alert" message="This card does not exist" hint="It may have been deleted." />
        <p className="text-center"><Link className="text-primary hover:underline" to={`${base}/calling`}>Back to all cards</Link></p>
      </div>
    );
  return <CallList key={cardId} cardId={cardId} />;
}
