import { forwardToFastAPI } from "@/lib/fastapi-proxy";

export function GET(request: Request) {
  return forwardToFastAPI(request, "/rag/settings", false);
}

export function PUT(request: Request) {
  return forwardToFastAPI(request, "/rag/settings", true);
}
