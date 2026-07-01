import type { MetadataRoute } from "next";
import { listAllLeagues } from "@/lib/db/queries";

function baseUrl(): string {
  const fromEnv =
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined);
  return (fromEnv ?? "http://localhost:3000").replace(/\/$/, "");
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = baseUrl();
  const leagues = await listAllLeagues();

  return [
    {
      url: `${base}/`,
      lastModified: new Date(),
      changeFrequency: "hourly",
      priority: 1,
    },
    ...leagues.map((l) => ({
      url: `${base}/leagues/${l.id}`,
      lastModified: l.completedAt ?? l.abandonedAt ?? l.startedAt ?? l.createdAt,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
  ];
}
