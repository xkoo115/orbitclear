import { NextRequest, NextResponse } from "next/server";
import { access, open, seal } from "../../../lib/access";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const fail = () =>
  NextResponse.json({ error: "invalid" }, { status: 400, headers });
// A password-protected file contains a server-sealed credential. Neither wallet
// seeds nor the raw HttpOnly cookie ever enter the browser's JavaScript context.
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (
    !origin ||
    !URL.canParse(origin) ||
    !req.headers.get("content-type")?.startsWith("application/json") ||
    req.headers.get("x-orbit-recovery") !== "1" ||
    !["same-origin", null].includes(req.headers.get("sec-fetch-site")) ||
    Number(req.headers.get("content-length")) > 4096
  )
    return fail();
  try {
    if (
      new URL(origin).host !== req.headers.get("host") ||
      (process.env.VERCEL && new URL(origin).protocol !== "https:")
    )
      return fail();
    const body = await req.text();
    if (body.length > 4096) return fail();
    const b = JSON.parse(body);
    if (b.action === "backup") {
      const session = req.cookies.get("oc_session")?.value;
      if (!session || !/^[a-f0-9]{64}$/.test(session)) return fail();
      access(session, b.token);
      const capsule = seal(
        "recovery",
        "session:v1",
        JSON.stringify({ session, token: b.token || "" }),
      ).toString("base64url");
      return NextResponse.json({ capsule }, { headers });
    }
    if (
      b.action !== "restore" ||
      typeof b.capsule !== "string" ||
      !/^[A-Za-z0-9_-]{80,1800}$/.test(b.capsule)
    )
      return fail();
    const { session, token } = JSON.parse(
      open("recovery", "session:v1", Buffer.from(b.capsule, "base64url")),
    );
    if (!/^[a-f0-9]{64}$/.test(session)) return fail();
    let expired = false;
    try {
      access(session, token);
    } catch {
      expired = true;
    }
    const resp = NextResponse.json(
      { token: expired ? "" : token, expired },
      { headers },
    );
    resp.cookies.set("oc_session", session, {
      httpOnly: true,
      sameSite: "lax",
      secure: !!process.env.VERCEL,
      maxAge: 31536000,
      path: "/",
    });
    return resp;
  } catch {
    return fail();
  }
}
