import { forwardToFastAPI } from "@/lib/fastapi-proxy";

export function GET(request: Request) {
  return forwardToFastAPI(request, "/rag/documents", true);
}

export function POST(request: Request) {
  return forwardToFastAPI(request, "/rag/documents", true);
}
