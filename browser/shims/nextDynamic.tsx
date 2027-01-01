import { lazy, Suspense, type ComponentType, type ReactNode } from "react";

/** Browser edition stand-in for next/dynamic: React.lazy with the same loading fallback. */
export default function dynamic<P extends object>(
  loader: () => Promise<{ default: ComponentType<P> }>,
  options: { loading?: () => ReactNode; ssr?: boolean } = {},
) {
  const Lazy = lazy(loader);
  return function Dynamic(props: P) {
    return (
      <Suspense fallback={options.loading?.() ?? null}>
        <Lazy {...props} />
      </Suspense>
    );
  };
}
