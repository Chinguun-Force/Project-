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
    "/((?!_next/static|_next/image|favicon.ico|push-sw.js|serwist/|~offline|manifest.webmanifest|icons/|map-assets/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
