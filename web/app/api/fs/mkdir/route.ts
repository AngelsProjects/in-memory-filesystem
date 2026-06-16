import { handleMkdir } from '@/lib/server/handlers';
import { mkdirSchema } from '@/lib/server/validation';
import { validationResponse } from '@/lib/server/validation-response';

export async function POST(request: Request) {
  const parsed = mkdirSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationResponse(parsed.error);
  return handleMkdir(parsed.data.path);
}
