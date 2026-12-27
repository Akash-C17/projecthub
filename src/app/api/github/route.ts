import { NextRequest, NextResponse } from "next/server";
import { getGitHubHubData } from "@/lib/github";

export async function GET(req: NextRequest) {
  const repoParam = req.nextUrl.searchParams.get("repo") ?? undefined;
  const data = await getGitHubHubData(repoParam);
  return NextResponse.json(data);
}
