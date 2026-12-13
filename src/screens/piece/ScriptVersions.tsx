import { fmtDay } from '../../domain/dates';
import type { ID, Script } from '../../domain/types';
import { Select } from '../../ui';

/** The versions menu: the current one, then each kept version to compare (and restore). */
export function ScriptVersions({ script, comparing, onCompare, pendingVersion }: { pieceId: ID; script: Script; comparing?: number; onCompare: (v: number | undefined) => void; pendingVersion?: number }) {
  const versions = [...(script.versions ?? [])].reverse();
  const extra = pendingVersion !== undefined && !versions.some((v) => v.version === pendingVersion);
  if (!versions.length && !extra) return null;
  return (
    <div className="w-52">
      <Select aria-label="Versions" value={comparing ?? ''} onChange={(e) => onCompare(e.target.value ? Number(e.target.value) : undefined)}>
        <option value="">v{script.version}, current</option>
        {extra && <option value={pendingVersion}>Compare with v{pendingVersion}, before the agent's changes</option>}
        {versions.map((v) => <option key={v.version} value={v.version}>Compare with v{v.version} · {fmtDay(v.at.slice(0, 10))}</option>)}
      </Select>
    </div>
  );
}
