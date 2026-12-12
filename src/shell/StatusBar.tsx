export function StatusBar() {
  return (
    <footer className="flex h-statusbar shrink-0 items-center gap-4 border-t border-line bg-raised px-3 font-mono text-caption text-ink-3">
      <span className="flex items-center gap-1.5">
        <span className="size-1.5 rounded-full bg-ok" aria-hidden />
        Claude Code · your plan
      </span>
      {/* Research time, agent change count and save state come from the mock db in M2. */}
    </footer>
  );
}
