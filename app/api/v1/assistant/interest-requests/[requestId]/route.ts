import { forwardToFastAPI } from "@/lib/fastapi-proxy";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ requestId: string }> },
) {
  const { requestId } = await params;
  return forwardToFastAPI(
    request,
    `/assistant/interest-requests/${encodeURIComponent(requestId)}`,
    true,
  );
}
