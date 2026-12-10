import { type NextRequest } from "next/server";
import { updateSession } from "@/utils/supabase/middleware";

// Next.js 16: proxy (formerly middleware) runs on Node.js in the functions' region.
export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    // Skip static assets and PWA files so they load without a session
    // (service workers, manifest and icons must work when logged out).
    "/((?!_next/static|_next/image|favicon.ico|sw.js|push-sw.js|workbox-.*\\.js|swe-worker-.*\\.js|manifest.webmanifest|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
