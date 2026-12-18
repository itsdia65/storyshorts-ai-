import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { OUTPUT_DIR } from "@/lib/render";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req, { params }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response("Bad id", { status: 400 });

  const file = path.join(OUTPUT_DIR, id, "final.mp4");
  if (!fs.existsSync(file)) return new Response("Not found", { status: 404 });

  const { size } = fs.statSync(file);
  const download = new URL(req.url).searchParams.get("download") === "1";
  const headers = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
  };
  if (download) headers["Content-Disposition"] = `attachment; filename="StoryShort-${id.slice(0, 8)}.mp4"`;

  const range = req.headers.get("range");
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m && m[1] ? parseInt(m[1], 10) : 0;
    let end = m && m[2] ? parseInt(m[2], 10) : size - 1;
    if (start >= size || end >= size) end = size - 1;
    if (start > end) start = 0;
    const stream = fs.createReadStream(file, { start, end });
    return new Response(Readable.toWeb(stream), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }

  return new Response(Readable.toWeb(fs.createReadStream(file)), {
    status: 200,
    headers: { ...headers, "Content-Length": String(size) },
  });
}