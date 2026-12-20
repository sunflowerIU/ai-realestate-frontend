import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  accessCookie,
  backendAuthUrl,
  clearSession,
  currentUser,
  validRequestOrigin,
} from "@/lib/auth/server";

const bodySchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
}).strict();

export async function POST(request: Request) {
  if (!validRequestOrigin(request))
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  if (!request.headers.get("content-type")?.includes("application/json"))
    return NextResponse.json({ error: "Invalid request." }, { status: 415 });

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(input);
  if (!parsed.success)
    return NextResponse.json({ error: "Check both password fields and try again." }, { status: 400 });

  const token = (await cookies()).get(accessCookie)?.value;
  if (!token)
    return NextResponse.json({ error: "Session expired. Please sign in again." }, { status: 401 });
  const user = await currentUser(token);
  if (!user || user.status !== "ACTIVE")
    return NextResponse.json({ error: "Session expired. Please sign in again." }, { status: 401 });
  if (user.role !== "AGENT")
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  try {
    const backend = await fetch(`${backendAuthUrl}/change-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (backend.status === 204) {
      await clearSession();
      return new Response(null, { status: 204 });
    }
    if (backend.status === 401)
      return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
    if (backend.status === 409)
      return NextResponse.json({ error: "Password changed elsewhere. Please sign in again." }, { status: 409 });
    return NextResponse.json({ error: "Could not change your password. Please try again." }, { status: 502 });
  } catch {
    return NextResponse.json({ error: "Could not reach the service. Please try again." }, { status: 502 });
  }
}
