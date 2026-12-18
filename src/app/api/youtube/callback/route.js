import { NextResponse } from "next/server";
import { google } from "googleapis";
import { createOAuthClient } from "@/lib/youtube";
import { saveYouTubeTokens } from "@/lib/db";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(new URL("/?yt_error=missing_code", request.url));
  }

  try {
    const oauth2Client = createOAuthClient();
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    const youtube = google.youtube({ version: "v3", auth: oauth2Client });
    const channelRes = await youtube.channels.list({
      part: ["snippet"],
      mine: true,
    });

    const channelTitle =
      channelRes.data.items?.[0]?.snippet?.title || "YouTube Channel";

    saveYouTubeTokens({
      channel_title: channelTitle,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expiry_date: tokens.expiry_date,
    });

    return NextResponse.redirect(new URL("/?yt_connected=1", request.url));
  } catch (err) {
    console.error("YouTube OAuth Error:", err);
    return NextResponse.redirect(new URL("/?yt_error=auth_failed", request.url));
  }
}
