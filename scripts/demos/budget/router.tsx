// The demo's stand-in for the app's router: the same four exports, with the address kept after a #,
// so a reload or a shared link works from a folder of static files.
import { useSyncExternalStore, type ComponentProps } from "react";

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
window.addEventListener("popstate", notify);
window.addEventListener("hashchange", notify);

export const address = () => window.location.hash.slice(1) || "/budget";

export function navigate(to: string, { replace = false } = {}) {
  if (to === address()) return;
  window.history[replace ? "replaceState" : "pushState"](null, "", `#${to}`);
  if (!replace) window.scrollTo(0, 0);
  notify();
}

export function useLocation(): { path: string; query: URLSearchParams } {
  const href = useSyncExternalStore((listener) => (listeners.add(listener), () => void listeners.delete(listener)), address);
  const [path, query] = href.split("?");
  return { path: path!, query: new URLSearchParams(query) };
}

export function Link({ href, onClick, ...props }: ComponentProps<"a"> & { href: string }) {
  return (
    <a
      {...props}
      href={`#${href}`}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        navigate(href);
      }}
    />
  );
}
