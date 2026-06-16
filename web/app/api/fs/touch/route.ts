import { handleTouch } from '../../../../lib/server/handlers.js';
import { touchSchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export async function POST(request: Request) {
  const parsed = touchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationResponse(parsed.error);
  return handleTouch(parsed.data.path);
}
