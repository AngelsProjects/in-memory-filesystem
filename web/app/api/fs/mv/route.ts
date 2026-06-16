import { handleMv } from '../../../../lib/server/handlers.js';
import { mvSchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export async function POST(request: Request) {
  const parsed = mvSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationResponse(parsed.error);
  return handleMv(parsed.data.path, parsed.data.destination);
}
