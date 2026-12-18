import { NextResponse } from "next/server";
import { getJob, updateJob } from "@/lib/db";
import { uploadShortToYouTube } from "@/lib/youtube";

export async function POST(request) {
  try {
    const { jobId, title, description, privacyStatus, publishAt } = await request.json();

    const job = getJob(jobId);
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }
    if (!job.video_path) {
      return NextResponse.json({ error: "Video is not rendered yet" }, { status: 400 });
    }

    // Pull default title/description from storyboard_json if not provided by UI
    let storyboard = {};
    try {
      storyboard = JSON.parse(job.storyboard_json || "{}");
    } catch {}

    const finalTitle = title || storyboard.title || job.topic || "AI Story Short";
    const finalDescription =
      description || storyboard.caption || storyboard.hook || job.topic || "";

    const uploaded = await uploadShortToYouTube({
      videoPath: job.video_path,
      title: finalTitle,
      description: finalDescription,
      privacyStatus: privacyStatus || "private",
      publishAt: publishAt || null,
    });

    updateJob(jobId, {
      youtube_video_id: uploaded.id,
      youtube_status: publishAt ? "scheduled" : privacyStatus || "private",
      publish_at: publishAt || null,
    });

    return NextResponse.json({
      success: true,
      videoId: uploaded.id,
      url: `https://youtube.com{uploaded.id}`,
    });
  } catch (err) {
    console.error("YouTube Upload Error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to upload to YouTube" },
      { status: 500 }
    );
  }
}
