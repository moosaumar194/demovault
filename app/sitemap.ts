import type { MetadataRoute } from "next";

/**
 * Only the marketing page. Demo links are private and the dashboard is behind
 * auth, so there is deliberately nothing else to list.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://demovault-cyan.vercel.app",
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 1,
    },
  ];
}
