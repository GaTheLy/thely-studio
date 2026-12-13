import { RotateCcw, Undo2 } from 'lucide-react';
import { afterChanges, beforeChanges, isHeading, reviewSummary } from '../../domain/script';
import type { ID, Script, ScriptBlock } from '../../domain/types';
import { useInsertScriptBlock, useRestoreVersion, useReviewChanges } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { Button, Text, TrackedChange } from '../../ui';

/**
 * An earlier version beside the current one. Lines only in the older one are struck and can
 * be brought back one at a time; "Restore" brings the whole version back as a new version,
 * and the current one is kept, so nothing is lost.
 */
export function ScriptCompare({ pieceId, script, version, onClose }: { pieceId: ID; script: Script; version: number; onClose: () => void }) {
  const restore = useRestoreVersion();
  const reject = useReviewChanges();
  const insert = useInsertScriptBlock();
  const toast = useToast();
  const kept = script.versions?.find((v) => v.version === version)?.blocks;
  // "Before the agent's changes" when that version isn't kept separately.
  const older = kept ?? beforeChanges(script.blocks);
  const current = afterChanges(script.blocks);
  const has = (bs: ScriptBlock[]) => new Set(bs.filter((b) => !isHeading(b)).map((b) => b.audio.trim()));
  const inCurrent = has(current);
  const inOlder = has(older);
  const pending = reviewSummary(script.blocks).pending;

  const bringBack = (b: ScriptBlock) => {
    // It goes back after the nearest line above it that's still in the script.
    const i = older.indexOf(b);
    const after = older.slice(0, i).reverse().find((x) => script.blocks.some((y) => y.id === x.id && y.change?.kind !== 'delete'));
    insert.mutate({ pieceId, afterId: after?.id ?? null, block: { audio: b.audio, visual: b.visual, section: b.section } });
    toast({ text: 'Line brought back. It is yours now.' });
  };
  const restoreAll = () => {
    if (kept) {
      restore.mutate({ pieceId, version }, { onSuccess: onClose });
      toast({ text: `v${version} is back as v${script.version + 1}. v${script.version} is kept in Versions.` });
    } else {
      reject.mutate({ pieceId, accept: false }, { onSuccess: onClose });
      toast({ text: "The agent's changes are rejected, so the script is as it was." });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text variant="small" tone="muted">v{version} beside {pending ? `v${script.version} with the agent's changes` : `v${script.version}, current`}. Bring back single lines, or restore the whole version.</Text>
        <span className="flex gap-2">
          <Button size="sm" variant="primary" icon={RotateCcw} disabled={restore.isPending} onClick={restoreAll}>Restore v{version}</Button>
          <Button size="sm" onClick={onClose}>Close compare</Button>
        </span>
      </div>
      <div className="grid grid-cols-2 gap-8">
        <div className="flex min-w-0 flex-col gap-3">
          <Text variant="caption" tone="muted" mono>v{version}</Text>
          {older.map((b) =>
            isHeading(b) ? <Text key={b.id} variant="card">{b.section}</Text> : inCurrent.has(b.audio.trim()) ? (
              <Text key={b.id} variant="reading">{b.audio}</Text>
            ) : (
              <div key={b.id} className="flex items-start gap-2">
                <div className="min-w-0 flex-1"><Text variant="reading"><TrackedChange kind="delete">{b.audio}</TrackedChange></Text></div>
                <Button size="sm" variant="ghost" icon={Undo2} onClick={() => bringBack(b)}>Bring back</Button>
              </div>
            ),
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <Text variant="caption" tone="muted" mono>{pending ? `v${script.version} with the agent's changes` : `v${script.version}, current`}</Text>
          {current.map((b) =>
            isHeading(b) ? <Text key={b.id} variant="card">{b.section}</Text> : (
              <Text key={b.id} variant="reading">{inOlder.has(b.audio.trim()) ? b.audio : <TrackedChange kind="insert">{b.audio}</TrackedChange>}</Text>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
