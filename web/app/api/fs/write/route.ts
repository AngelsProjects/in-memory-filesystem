import { handleWrite } from '@/lib/server/handlers';
import { writeSchema } from '@/lib/server/validation';
import { validationResponse } from '@/lib/server/validation-response';

export async function POST(request: Request) {
  const parsed = writeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationResponse(parsed.error);
  return handleWrite(parsed.data.path, parsed.data.content);
}
