import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/auth/RegisterPage.jsx"));
export const Route = createFileRoute("/register")({ head: () => ({ meta: [{ title: "Đăng ký — Container Monitor" }, { name: "description", content: "Đăng ký tài khoản tài xế bằng mã OTP." }, { property: "og:title", content: "Đăng ký — Container Monitor" }, { property: "og:description", content: "Đăng ký tài khoản tài xế bằng mã OTP." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: Page });
