import { handleRmdir } from '@/lib/server/handlers';
import { pathQuerySchema } from '@/lib/server/validation';
import { validationResponse } from '@/lib/server/validation-response';

export function DELETE(request: Request) {
  const path = new URL(request.url).searchParams.get('path') ?? undefined;
  const parsed = pathQuerySchema.safeParse({ path });
  if (!parsed.success) return validationResponse(parsed.error);
  return handleRmdir(parsed.data.path);
}
