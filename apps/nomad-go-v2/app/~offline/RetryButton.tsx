"use client";

export function RetryButton() {
  return (
    <button
      type="button"
      // The fallback is served at the URL the user asked for, so reload retries it.
      onClick={() => window.location.reload()}
      className="px-4 py-2 text-sm text-[#8C9AB3] underline-offset-4 hover:underline"
    >
      Дахин оролдох
    </button>
  );
}
