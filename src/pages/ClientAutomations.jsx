import { useOutletContext } from 'react-router-dom';
import AutomationsTab from '@/components/client/AutomationsTab';
export default function ClientAutomations() {
  const { clientId, channels } = useOutletContext();
  return <AutomationsTab clientId={clientId} channels={channels} />;
}