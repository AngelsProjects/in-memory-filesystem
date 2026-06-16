import { handleRead } from '../../../../lib/server/handlers.js';
import { pathQuerySchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export function GET(request: Request) {
  const path = new URL(request.url).searchParams.get('path') ?? undefined;
  const parsed = pathQuerySchema.safeParse({ path });
  if (!parsed.success) return validationResponse(parsed.error);
  return handleRead(parsed.data.path);
}
