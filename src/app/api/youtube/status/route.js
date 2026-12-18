import { NextResponse } from "next/server";
import { getYouTubeTokens, clearYouTubeTokens } from "@/lib/db";

export async function GET() {
  const tokens = getYouTubeTokens();
  return NextResponse.json({
    connected: Boolean(tokens?.refresh_token),
    channelTitle: tokens?.channel_title || null,
  });
}

export async function DELETE() {
  clearYouTubeTokens();
  return NextResponse.json({ connected: false });
}
