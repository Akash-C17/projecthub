import { NextResponse } from "next/server";
import { getProjectsCatalog } from "@/lib/projects";

export async function GET() {
  const catalog = await getProjectsCatalog();
  return NextResponse.json(catalog);
}
