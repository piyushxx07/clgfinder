import { forwardToFastAPI } from "@/lib/fastapi-proxy";

export function GET(request: Request) {
  return forwardToFastAPI(request, "/assistant/my-interest-requests", true);
}
