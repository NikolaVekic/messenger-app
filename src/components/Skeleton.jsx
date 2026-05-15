export default function Skeleton({ className = "" }) {
  return (
    <div
      className={`relative overflow-hidden bg-surface-muted ${className}`}
      aria-hidden="true"
    >
      <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/40 to-transparent dark:via-white/10 [animation:skeleton-shimmer_1.4s_infinite]" />
      <style>{`@keyframes skeleton-shimmer { 100% { transform: translateX(100%); } }`}</style>
    </div>
  );
}
