export default async function() {
  return Response.json({
    success: false,
    code: 'DIAGNOSTIC_ENDPOINT_REMOVED',
  }, { status: 410 });
}
