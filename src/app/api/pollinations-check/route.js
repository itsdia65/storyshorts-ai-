import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    const { key } = await req.json();
    const apiKey = String(key || process.env.POLLINATIONS_API_KEY || "").trim();

    if (!apiKey) {
      return NextResponse.json(
        { ok: false, message: "Please enter a Pollinations API key first." },
        { status: 400 }
      );
    }

    const testUrl = `https://pollinations.ai`;

    const res = await fetch(testUrl, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return NextResponse.json({
        ok: false,
        message: `Pollinations rejected the key (HTTP ${res.status}): ${errText.slice(0, 120) || res.statusText}`,
      });
    }

    return NextResponse.json({
      ok: true,
      message: "Key is valid and connected to Pollinations!",
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, message: e.message || "Failed to connect to Pollinations." },
      { status: 500 }
    );
  }
}
