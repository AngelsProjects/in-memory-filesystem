import { handleTouch } from '@/lib/server/handlers';
import { touchSchema } from '@/lib/server/validation';
import { validationResponse } from '@/lib/server/validation-response';

export async function POST(request: Request) {
  const parsed = touchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationResponse(parsed.error);
  return handleTouch(parsed.data.path);
}
