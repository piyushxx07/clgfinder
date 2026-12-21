import { forwardToFastAPI } from "@/lib/fastapi-proxy";

export function DELETE(request: Request) {
  return forwardToFastAPI(request, "/rag/account", true);
}
