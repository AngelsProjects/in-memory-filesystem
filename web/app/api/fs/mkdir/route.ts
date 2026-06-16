import { handleMkdir } from '../../../../lib/server/handlers.js';
import { mkdirSchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export async function POST(request: Request) {
  const parsed = mkdirSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationResponse(parsed.error);
  return handleMkdir(parsed.data.path);
}
