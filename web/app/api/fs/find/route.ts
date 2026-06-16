import { handleFind } from '@/lib/server/handlers';
import { findQuerySchema } from '@/lib/server/validation';
import { validationResponse } from '@/lib/server/validation-response';

export function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const parsed = findQuerySchema.safeParse({
    path: sp.get('path') ?? undefined,
    name: sp.get('name') ?? undefined,
  });
  if (!parsed.success) return validationResponse(parsed.error);
  return handleFind(parsed.data.path, parsed.data.name);
}
