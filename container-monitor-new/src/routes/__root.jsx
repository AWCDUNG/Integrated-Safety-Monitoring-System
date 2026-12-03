import { createRootRoute } from "@tanstack/react-router";
import { RootComponent, NotFoundComponent, ErrorComponent } from "../components/RouteFallbacks";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Container Monitor" },
      { name: "description", content: "Hệ thống giám sát container và đội xe." },
      { name: "author", content: "Container Monitor" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});
