import type { MetadataRoute } from "next";
import { publicPages, siteUrl } from "./lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return publicPages.map(path => ({ url: `${base}${path === "/" ? "" : path}` }));
}
