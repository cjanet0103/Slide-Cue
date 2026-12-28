"use client";

import { useState } from "react";

/** Copies the app's address, to open it in Chrome (a web page can't start another browser itself). */
export function CopyAddressButton({ className }: { className?: string }) {
  const [label, setLabel] = useState("주소 복사");
  // The project id means nothing in another browser, so copy the app's address only.
  const copy = () =>
    navigator.clipboard.writeText(`${location.origin}/app`).then(
      () => setLabel("복사했어요"),
      () => setLabel("복사하지 못했어요"),
    );
  return (
    <button type="button" className={className} onClick={copy}>
      {label}
    </button>
  );
}
