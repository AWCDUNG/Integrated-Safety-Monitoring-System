import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/")({
  beforeLoad: () => { throw redirect({ to: "/dashboard" }); },
  head: () => ({ meta: [{ title: "Container Monitor — Trung tâm vận hành" }, { name: "description", content: "Hệ thống giám sát container, cảm biến và vị trí đội xe." }, { property: "og:title", content: "Container Monitor — Trung tâm vận hành" }, { property: "og:description", content: "Hệ thống giám sát container, cảm biến và vị trí đội xe." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
});
