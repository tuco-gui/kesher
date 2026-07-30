import { useOutletContext } from 'react-router-dom';
import IntegrationsTab from '@/components/client/IntegrationsTab';
export default function ClientIntegrations() {
  const { clientId } = useOutletContext();
  return <IntegrationsTab clientId={clientId} />;
}