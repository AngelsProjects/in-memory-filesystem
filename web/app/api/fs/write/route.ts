import { handleWrite } from '../../../../lib/server/handlers.js';
import { writeSchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export async function POST(request: Request) {
  const parsed = writeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationResponse(parsed.error);
  return handleWrite(parsed.data.path, parsed.data.content);
}
