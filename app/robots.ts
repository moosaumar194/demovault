import type { MetadataRoute } from "next";

/**
 * `/view/*` already sets `robots: noindex, nofollow`, but that only takes
 * effect once a crawler has fetched the page — by which point a private demo
 * has already been read. Disallowing the path stops the fetch instead.
 *
 * The dashboard is listed for tidiness; it is behind auth and has nothing to
 * index anyway.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/view/", "/dashboard", "/api/"],
    },
    sitemap: "https://demovault-cyan.vercel.app/sitemap.xml",
  };
}
