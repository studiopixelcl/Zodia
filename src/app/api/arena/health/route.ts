import { NextResponse } from "next/server";

export const runtime = "edge";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "zodia-arena",
    runtime: "cloudflare-pages-edge",
    liveMode: process.env.NEXT_PUBLIC_LIVE_MODE === "ws" ? "ws" : "mock",
    timestamp: new Date().toISOString(),
  });
}
