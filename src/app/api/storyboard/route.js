import { NextResponse } from "next/server";
import { generateStoryboard } from "@/lib/gemini";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req) {
  try {
    const { mode, language, topic } = await req.json();
    const storyboard = await generateStoryboard({ mode, language, topic });
    return NextResponse.json({ storyboard });
  } catch (e) {
    return NextResponse.json({ error: e.message || "Failed to generate storyboard" }, { status: 500 });
  }
}