import { NextResponse } from "next/server";
import { suggestIdea } from "@/lib/gemini";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    const { mode, language } = await req.json();
    const idea = await suggestIdea({ mode, language });
    return NextResponse.json({ idea });
  } catch (e) {
    return NextResponse.json({ error: e.message || "Failed to suggest idea" }, { status: 500 });
  }
}