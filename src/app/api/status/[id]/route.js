import { NextResponse } from "next/server";
import { getJob } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req, { params }) {
  const { id } = await params;
  const job = getJob(id);
  if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 });
  const { status, progress, message, error } = job;
  return NextResponse.json({ id, status, progress, message, error });
}