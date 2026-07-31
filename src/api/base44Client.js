import { createClient } from '@base44/sdk';
import { appParams } from '@/lib/app-params';

const { appId, token, functionsVersion, appBaseUrl } = appParams;

//Create a client with authentication required
export const base44 = createClient({
  appId,
  token,
  functionsVersion,
  serverUrl: '',
  requiresAuth: false,
  appBaseUrl
});

// O SDK pode expor o convite nativo em users ou auth conforme a versão.
export async function sendBase44Invite(email, role = 'user') {
  const usersInvite = base44.users?.inviteUser;
  if (typeof usersInvite === 'function') return usersInvite.call(base44.users, email, role);
  const authInvite = base44.auth?.inviteUser;
  if (typeof authInvite === 'function') return authInvite.call(base44.auth, email, role);
  throw new Error('O módulo nativo de convites do Base44 não está disponível neste ambiente');
}
