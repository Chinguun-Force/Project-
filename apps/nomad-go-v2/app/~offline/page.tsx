import type { Metadata } from "next";
import Link from "next/link";
import { RetryButton } from "./RetryButton";

export const metadata: Metadata = {
  title: "Сүлжээгүй байна — Nomad Go",
};

/**
 * Shown by the service worker when a page that was never opened online is
 * requested with no signal. Points to the tabs that are already saved.
 */
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-nomad-bg px-6 text-center text-[#EAF0FA]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/Shagai.png" alt="" width={72} height={72} className="mb-6 opacity-90" />
      <h1 className="text-2xl font-bold">Сүлжээ алга байна</h1>
      <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#8C9AB3]">
        Энэ хуудсыг өмнө нь онлайн үед нээгээгүй тул утсанд хадгалагдаагүй байна. Хадгалсан
        хэсгүүд сүлжээгүй ч ажиллана.
      </p>
      <nav className="mt-8 flex w-full max-w-xs flex-col gap-3">
        <Link
          href="/missions"
          className="rounded-xl bg-nomad-lime px-4 py-3 text-sm font-semibold text-nomad-bg"
        >
          Үзвэрүүд рүү очих
        </Link>
        <Link
          href="/"
          className="rounded-xl border border-nomad-line px-4 py-3 text-sm font-semibold"
        >
          Нүүр хуудас
        </Link>
        <RetryButton />
      </nav>
    </main>
  );
}
