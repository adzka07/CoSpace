import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';

Deno.serve((req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'GET') {
    return errorResponse('Metode tidak diizinkan.', 'METHOD_NOT_ALLOWED', 405);
  }

  return jsonResponse(
    {
      min_supported_version: '1.0.0',
      latest_version: '1.0.0',
      force_update: false,
    },
    200,
  );
});
