import { handleMv } from '@/lib/server/handlers';
import { mvSchema } from '@/lib/server/validation';
import { validationResponse } from '@/lib/server/validation-response';

export async function POST(request: Request) {
  const parsed = mvSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationResponse(parsed.error);
  return handleMv(parsed.data.path, parsed.data.destination);
}
