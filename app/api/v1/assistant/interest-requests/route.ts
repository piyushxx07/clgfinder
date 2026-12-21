import { forwardToFastAPI } from "@/lib/fastapi-proxy";

export function GET(request: Request) {
  return forwardToFastAPI(request, "/assistant/interest-requests", true);
}

export function POST(request: Request) {
  return forwardToFastAPI(request, "/assistant/interest-requests", true);
}
