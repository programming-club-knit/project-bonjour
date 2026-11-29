import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { connectDB } from "@/lib/db";
import { Resource } from "@/models/Resource";

async function ResourcesList() {
  await connection();
  await connectDB();

  const resources = await Resource.find({})
    .sort({ featured: -1, createdAt: -1 })
    .lean();

  if (resources.length === 0) {
    return (
      <div className="rounded-xl border border-white/10 bg-white/5 p-8 text-neutral-300">
        No resources published yet. Add some from your API or dashboard.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {resources.map((item) => (
        <article
          key={String(item._id)}
          className="rounded-xl border border-white/10 bg-white/5 p-6 flex flex-col justify-between gap-4 hover:border-white/25 transition-colors"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs text-neutral-400">
              <span className="uppercase tracking-wider">
                {item.category || "General"}
              </span>
              <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-neutral-300">
                {item.resourceType}
              </span>
            </div>

            {item.featured && (
              <span className="inline-block text-xs font-medium text-amber-300">
                Featured
              </span>
            )}

            <h2 className="text-xl font-semibold leading-snug">
              {item.title}
            </h2>

            <p className="text-sm text-neutral-300 line-clamp-3">
              {item.summary}
            </p>

            {Array.isArray(item.tags) && item.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {item.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-xs px-2 py-0.5 rounded bg-white/10 text-neutral-300"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2">
            <Link
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center text-sm font-medium text-white underline underline-offset-4 hover:text-neutral-200"
            >
              Open Resource →
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}

function ResourcesFallback() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {Array.from({ length: 3 }).map((_, i) => (
        <div
          key={i}
          className="h-48 rounded-xl border border-white/10 bg-white/5 animate-pulse p-6"
        />
      ))}
    </div>
  );
}

export default function ResourcesPage() {
  return (
    <main className="min-h-screen bg-neutral-950 text-white px-6 py-24">
      <div className="max-w-6xl mx-auto">
        <div className="mb-12">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">
            Library
          </p>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight">
            Resources
          </h1>
          <p className="mt-3 text-neutral-400 max-w-2xl">
            Guides, tools, articles, and reference links curated for the community.
          </p>
        </div>

        <Suspense fallback={<ResourcesFallback />}>
          <ResourcesList />
        </Suspense>
      </div>
    </main>
  );
}