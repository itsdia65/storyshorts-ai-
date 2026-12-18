import { NextResponse } from "next/server";
import { createOAuthClient } from "@/lib/youtube";

export async function GET() {
  const oauth2Client = createOAuthClient();
  const url = oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent", // Ensures Google always returns a refresh_token
    scope: [
      "https://googleapis.com",
      "https://googleapis.com",
    ],
  });

  return NextResponse.redirect(url);
}
