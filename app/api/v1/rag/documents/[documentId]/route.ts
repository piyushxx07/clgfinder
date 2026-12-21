import { forwardToFastAPI } from "@/lib/fastapi-proxy";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await params;
  return forwardToFastAPI(
    request,
    `/rag/documents/${encodeURIComponent(documentId)}`,
    true,
  );
}
