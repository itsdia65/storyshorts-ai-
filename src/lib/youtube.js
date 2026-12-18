export function resolveVideoFilePath(videoPath, jobId) {
  if (videoPath && fs.existsSync(videoPath)) return videoPath;

  if (videoPath) {
    const cleanRel = videoPath.replace(/^\/+/, "");
    const inPublic = path.join(process.cwd(), "public", cleanRel);
    if (fs.existsSync(inPublic)) return inPublic;

    const inRoot = path.join(process.cwd(), cleanRel);
    if (fs.existsSync(inRoot)) return inRoot;
  }

  if (jobId) {
    const inOutput = path.join(process.cwd(), "output", jobId, "final.mp4");
    if (fs.existsSync(inOutput)) return inOutput;
  }

  throw new Error(`Video file not found on disk for job ${jobId}`);
}
