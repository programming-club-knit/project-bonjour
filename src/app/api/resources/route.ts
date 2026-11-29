import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Resource, RESOURCE_TYPES } from "@/models/Resource";

function isValidUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  try {
    await connectDB();

    const { searchParams } = new URL(req.url);
    const category = (searchParams.get("category") ?? "").trim();
    const q = (searchParams.get("q") ?? "").trim();

    const filter: Record<string, unknown> = {};

    if (category && category.toLowerCase() !== "all") {
      filter.category = category;
    }

    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      filter.$or = [
        { title: regex },
        { summary: regex },
        { category: regex },
        { tags: regex },
      ];
    }

    const resources = await Resource.find(filter)
      .sort({ featured: -1, createdAt: -1 })
      .lean();

    return NextResponse.json({ resources }, { status: 200 });
  } catch (err) {
    console.error("GET /api/resources error:", err);
    return NextResponse.json(
      { error: "Failed to fetch resources" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await connectDB();

    const body = await req.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const summary = typeof body.summary === "string" ? body.summary.trim() : "";
    const url = typeof body.url === "string" ? body.url.trim() : "";
    const category =
      typeof body.category === "string" && body.category.trim()
        ? body.category.trim()
        : "General";
    const resourceType =
      typeof body.resourceType === "string" &&
      (RESOURCE_TYPES as readonly string[]).includes(body.resourceType)
        ? body.resourceType
        : "guide";
    const imageUrl =
      typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
    const featured = Boolean(body.featured);

    const tags = Array.isArray(body.tags)
      ? body.tags
          .filter((t: unknown): t is string => typeof t === "string")
          .map((t: string) => t.trim())
          .filter(Boolean)
      : typeof body.tags === "string"
        ? body.tags
            .split(",")
            .map((t: string) => t.trim())
            .filter(Boolean)
        : [];

    if (!title || !summary || !url) {
      return NextResponse.json(
        { error: "Title, summary, and url are required" },
        { status: 400 }
      );
    }

    if (!isValidUrl(url)) {
      return NextResponse.json(
        { error: "Please provide a valid http/https URL" },
        { status: 400 }
      );
    }

    const created = await Resource.create({
      title,
      summary,
      url,
      category,
      resourceType,
      tags,
      imageUrl,
      featured,
    });

    return NextResponse.json({ resource: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/resources error:", err);
    return NextResponse.json(
      { error: "Failed to create resource" },
      { status: 500 }
    );
  }
}