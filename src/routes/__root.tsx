import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import appCss from "../styles.css?url";

const APP_NAME = "Gas Station Gains";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      {
        name: "description",
        content: "What to grab at a gas station or drive-through when you want protein, not a food diary.",
      },
      { name: "theme-color", content: "#f4f7fb" },
      { name: "apple-mobile-web-app-title", content: "GSG" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { property: "og:title", content: APP_NAME },
      { property: "og:description", content: "What to grab at a gas station or drive-through when you want protein, not a food diary." },
      { property: "og:image", content: "/og.jpg" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "icon", type: "image/png", href: "/brand/icon-180.png" },
      { rel: "apple-touch-icon", href: "/brand/icon-180.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,700;1,700&family=Inter:wght@400;500;600;700&display=swap",
      },
      { rel: "stylesheet", href: appCss },
      // The beta sits behind Vercel Authentication: browsers fetch manifests without cookies unless asked.
      { rel: "manifest", href: "/manifest.webmanifest", crossOrigin: "use-credentials" },
    ],
  }),
  component: () => (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  ),
});
