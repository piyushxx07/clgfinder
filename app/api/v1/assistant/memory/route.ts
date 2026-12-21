import { forwardToFastAPI } from "@/lib/fastapi-proxy";

export function GET(request: Request) {
  return forwardToFastAPI(request, "/assistant/memory", true);
}

export function PUT(request: Request) {
  return forwardToFastAPI(request, "/assistant/memory", true);
}

export function DELETE(request: Request) {
  return forwardToFastAPI(request, "/assistant/memory", true);
}
