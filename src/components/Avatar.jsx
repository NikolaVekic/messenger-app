import { useState } from "react";
import { initials } from "../utils/format";

export default function Avatar({ src, name = "", size = 40, className = "" }) {
  const [failed, setFailed] = useState(false);
  const px = `${size}px`;
  const showImg = src && !failed;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-muted text-ink-muted ${className}`}
      style={{ width: px, height: px, fontSize: size * 0.4 }}
      aria-label={name}
    >
      {showImg ? (
        <img
          src={src}
          alt={name}
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="font-semibold">{initials(name) || "?"}</span>
      )}
    </div>
  );
}
