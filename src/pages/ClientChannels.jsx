import { useOutletContext } from 'react-router-dom';
import ChannelsTab from '@/components/client/ChannelsTab';
export default function ClientChannels() {
  const { clientId } = useOutletContext();
  return <ChannelsTab clientId={clientId} />;
}