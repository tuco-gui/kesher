import { useOutletContext } from 'react-router-dom';
import OverviewTab from '@/components/client/OverviewTab';
export default function ClientOverview() {
  const { clientId } = useOutletContext();
  return <OverviewTab clientId={clientId} />;
}