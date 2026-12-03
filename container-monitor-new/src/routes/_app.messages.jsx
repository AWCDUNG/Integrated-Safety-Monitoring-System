import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/chat/ChatPage.jsx"), ["Admin", "Manager", "Driver"]);
export const Route = createFileRoute("/_app/messages")({
  head: () => ({ meta: [{ title: "Tin nhắn — Container Monitor" }, { name: "description", content: "Nhắn tin và giao tiếp giữa các thành viên trong hệ thống." }, { property: "og:title", content: "Tin nhắn — Container Monitor" }] }),
  component: Page,
});
