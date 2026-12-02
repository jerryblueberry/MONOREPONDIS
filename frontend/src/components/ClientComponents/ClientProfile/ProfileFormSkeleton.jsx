import { Skeleton } from '../../ui/skeleton';
import { cn } from '../../../lib/cn';

const FieldSkeleton = ({ className }) => (
  <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
    <Skeleton className="h-4 w-24" />
    <Skeleton className="h-12 w-full rounded-sm" />
  </div>
);

const ChipRowSkeleton = ({ count = 3 }) => (
  <div className="flex flex-wrap gap-2">
    {Array.from({ length: count }).map((_, index) => (
      <Skeleton key={index} className="h-8 w-20 rounded-sm" />
    ))}
  </div>
);

const TagBlockSkeleton = () => (
  <div className="flex flex-col gap-3 py-4">
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
        <Skeleton className="mb-1.5 h-4 w-24" />
        <Skeleton className="h-12 w-full rounded-sm" />
      </div>
      <Skeleton className="h-12 w-20 shrink-0 rounded-sm" />
    </div>
    <ChipRowSkeleton />
  </div>
);

const CardShell = ({ children, footer = false, className }) => (
  <section
    className={cn('rounded-md border border-border-default bg-bg-primary', className)}
    aria-hidden="true"
  >
    <div className="border-b border-border-default px-4 py-4 sm:px-5">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="mt-2 h-4 w-72 max-w-full" />
    </div>
    <div className="flex flex-col divide-y divide-border-default px-4 sm:px-5">{children}</div>
    {footer ? (
      <div className="flex justify-end gap-2 border-t border-border-default px-4 py-4 sm:px-5">
        <Skeleton className="h-10 w-20 rounded-sm" />
        <Skeleton className="h-10 w-24 rounded-sm" />
      </div>
    ) : null}
  </section>
);

const BasicSkeleton = () => (
  <div className="flex flex-col gap-5">
    <CardShell>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <FieldSkeleton />
        <FieldSkeleton />
      </div>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <FieldSkeleton />
        <FieldSkeleton />
      </div>
    </CardShell>
    <CardShell>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <FieldSkeleton className="sm:col-span-2" />
        <FieldSkeleton />
        <FieldSkeleton />
        <FieldSkeleton />
        <FieldSkeleton />
      </div>
    </CardShell>
    <CardShell footer>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <FieldSkeleton />
        <FieldSkeleton />
        <FieldSkeleton className="sm:col-span-2" />
      </div>
    </CardShell>
  </div>
);

const PreferencesSkeleton = () => (
  <div className="flex flex-col gap-5">
    <CardShell>
      <div className="grid gap-2 py-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex items-center gap-2">
            <Skeleton className="h-5 w-5 rounded-sm" />
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
    </CardShell>
    <CardShell>
      <div className="flex flex-col gap-3 py-4">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-12 w-full max-w-md rounded-sm" />
        <ChipRowSkeleton count={4} />
      </div>
    </CardShell>
    <CardShell>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <FieldSkeleton />
        <FieldSkeleton />
      </div>
      <div className="py-4">
        <Skeleton className="mb-1.5 h-4 w-28" />
        <Skeleton className="h-24 w-full rounded-sm" />
      </div>
    </CardShell>
    <CardShell>
      <TagBlockSkeleton />
      <TagBlockSkeleton />
    </CardShell>
    <CardShell>
      <TagBlockSkeleton />
      <div className="flex items-center justify-between gap-4 py-4">
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-4 w-56 max-w-full" />
        </div>
        <Skeleton className="h-7 w-12 shrink-0 rounded-full" />
      </div>
    </CardShell>
    <CardShell footer>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <FieldSkeleton />
        <FieldSkeleton />
      </div>
      <div className="flex gap-6 py-4">
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-5 rounded-sm" />
          <Skeleton className="h-4 w-20" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-5 rounded-sm" />
          <Skeleton className="h-4 w-16" />
        </div>
      </div>
      <div className="py-4">
        <Skeleton className="mb-1.5 h-4 w-36" />
        <Skeleton className="h-24 w-full rounded-sm" />
      </div>
    </CardShell>
  </div>
);

const CommunicationSkeleton = () => (
  <div className="flex flex-col gap-5">
    <CardShell>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <FieldSkeleton />
        <FieldSkeleton />
      </div>
    </CardShell>
    <CardShell footer>
      <TagBlockSkeleton />
      <div className="py-4">
        <Skeleton className="mb-1.5 h-4 w-28" />
        <Skeleton className="h-24 w-full rounded-sm" />
      </div>
    </CardShell>
  </div>
);

const CarePlanSkeleton = () => (
  <div className="grid gap-4 lg:grid-cols-2">
    <CardShell>
      <div className="divide-y divide-border-default py-1">
        <div className="flex justify-between gap-4 py-3">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-5 w-28" />
        </div>
        <div className="flex justify-between gap-4 py-3">
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-5 w-28" />
        </div>
      </div>
    </CardShell>
    <CardShell>
      <div className="divide-y divide-border-default py-1">
        <div className="flex justify-between gap-4 py-3">
          <Skeleton className="h-4 w-14" />
          <Skeleton className="h-5 w-24" />
        </div>
        <div className="flex justify-between gap-4 py-3">
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-5 w-24" />
        </div>
        <div className="flex justify-between gap-4 py-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-5 w-24" />
        </div>
      </div>
    </CardShell>
    <CardShell>
      <div className="py-4">
        <ChipRowSkeleton count={4} />
      </div>
    </CardShell>
    <CardShell>
      <div className="py-4">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="mt-2 h-4 w-full max-w-md" />
        <Skeleton className="mt-2 h-4 w-full max-w-sm" />
      </div>
    </CardShell>
  </div>
);

/**
 * Layout-matched loading placeholders for client profile tabs.
 * Use only while TanStack `isLoading` (no cached data yet).
 */
export const ProfileFormSkeleton = ({ variant = 'basic' }) => {
  const body =
    variant === 'preferences' ? (
      <PreferencesSkeleton />
    ) : variant === 'communication' ? (
      <CommunicationSkeleton />
    ) : variant === 'carePlan' ? (
      <CarePlanSkeleton />
    ) : (
      <BasicSkeleton />
    );

  return (
    <div role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading profile section</span>
      {body}
    </div>
  );
};

export default ProfileFormSkeleton;
