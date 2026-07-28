import type { Metadata } from "next";
import DemoViewer from "./DemoViewer";

// Demo links are private by design — keep them out of search results.
export const metadata: Metadata = {
  title: "Protected Demo — DemoVault",
  robots: { index: false, follow: false },
};

export default function ViewDemoPage({
  params,
}: {
  params: { slug: string };
}) {
  // The demo itself is fetched client-side by DemoViewer. Rendering it on the
  // server would put the markup straight into "view source" of this page.
  return <DemoViewer slug={params.slug} />;
}
