import { cn } from '../../lib/utils';

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      className={cn(
        'rounded-xl bg-[var(--hc-surface-2)]/70 animate-pulse',
        className,
      )}
    />
  );
}
