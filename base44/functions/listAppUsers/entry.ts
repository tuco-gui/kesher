import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const currentUser = await base44.auth.me();
    if (!currentUser || currentUser.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [users, clients] = await Promise.all([
      base44.asServiceRole.entities.User.list('-created_date', 500),
      base44.asServiceRole.entities.Client.list('-created_date', 500),
    ]);
    const clientRows = Array.isArray(clients) ? clients : [];
    const enrichedUsers = (Array.isArray(users) ? users : []).map((user: any) => ({
      ...user,
      assigned_clients: clientRows.filter((client: any) => client.assigned_user_id === user.id).map((client: any) => ({ id: client.id, name: client.name })),
    }));
    return Response.json({ success: true, users: enrichedUsers });
  } catch (error) {
    return Response.json({
      success: false,
      error: error instanceof Error ? error.message : String(error || 'Erro desconhecido'),
    }, { status: 500 });
  }
}