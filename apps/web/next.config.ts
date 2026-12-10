import { withWorkflow } from "workflow/next";
import type { NextConfig } from "next";
import path from "node:path";

export const nextConfig: NextConfig = {
  transpilePackages: ["@talkform/core", "@talkform/http", "@talkform/mcp", "@talkform/react"],
  outputFileTracingRoot: path.join(__dirname, "../.."),
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: "default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self' 'unsafe-inline' https://clerk.talkform.ai https://*.clerk.accounts.dev https://challenges.cloudflare.com https://*.protect.clerk.com https://js.stripe.com https://analytics.ahrefs.com https://us-assets.i.posthog.com https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' https://fonts.gstatic.com data:; connect-src 'self' https://clerk.talkform.ai https://*.clerk.accounts.dev https://clerk-telemetry.com https://challenges.cloudflare.com https://*.protect.clerk.com:* https://api.stripe.com https://api.openai.com https://analytics.ahrefs.com https://us.i.posthog.com https://us-assets.i.posthog.com https://www.google-analytics.com https://analytics.google.com; media-src 'self' blob:; child-src 'self' blob: https://clerk.talkform.ai https://*.clerk.accounts.dev https://challenges.cloudflare.com https://*.protect.clerk.com; frame-src 'self' https://clerk.talkform.ai https://*.clerk.accounts.dev https://challenges.cloudflare.com https://*.protect.clerk.com https://js.stripe.com https://hooks.stripe.com https://checkout.stripe.com https://share.synthesia.io https://*.synthesia.io https://*.heygen.com; frame-ancestors 'self' https:; form-action 'self' https://clerk.talkform.ai https://*.clerk.accounts.dev https://checkout.stripe.com; worker-src 'self' blob:; manifest-src 'self'",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
          {
            key: "X-DNS-Prefetch-Control",
            value: "off",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
        ],
      },
    ];
  },
};

export default withWorkflow(nextConfig);
