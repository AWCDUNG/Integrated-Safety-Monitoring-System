import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/motion/MotionPage.jsx"), ["Admin", "Manager", "Driver"]);
export const Route = createFileRoute("/_app/motion")({
  head: () => ({ meta: [{ title: "Giám sát chuyển động — Container Monitor" }, { name: "description", content: "Theo dõi độ nghiêng, rung động và va chạm." }, { property: "og:title", content: "Giám sát chuyển động — Container Monitor" }, { property: "og:description", content: "Theo dõi độ nghiêng, rung động và va chạm." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
