import { forwardToFastAPI } from "@/lib/fastapi-proxy";

export function POST(request: Request) {
  return forwardToFastAPI(request, "/assistant/tool-events", true);
}
