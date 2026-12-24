import { api } from "@/lib/api/client";
import { protectAction } from "@/lib/auth";

/** The invoices still being read, by id: what a page showing them asks before rendering itself again. */
export async function GET() {
  await protectAction();
  const { data } = await api.GET("/api/v1/invoices", { params: { query: {} } });
  if (!data) return new Response(null, { status: 502 });
  return Response.json(data.filter((i) => i.status === "UPLOADED" || i.status === "EXTRACTING").map((i) => i.id), { headers: { "Cache-Control": "private, no-store" } });
}
