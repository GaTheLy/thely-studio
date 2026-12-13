import { Link2, X } from 'lucide-react';
import { useState } from 'react';
import type { FootageFile, Shot } from '../../domain/types';
import { useKeepTake, useLinkClip, useUnlinkTake } from '../../hooks/useDb';
import { Button, Popover, Radio, Text } from '../../ui';

/**
 * A shot's clips (or a frame's photos): the kept one and "take 3 of 4", and a popover to
 * keep another, unlink one, or link a file from the folder.
 */
export function ClipCell({ shot, n, unlinked, photo = false }: { shot: Shot; n: string; unlinked: FootageFile[]; photo?: boolean }) {
  const keep = useKeepTake();
  const link = useLinkClip();
  const unlink = useUnlinkTake();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const kept = shot.takes.findIndex((t) => t.kept);
  const files = unlinked.filter((f) => (photo ? f.kind === 'photo' : f.kind === 'video'));
  const word = photo ? 'photo' : 'clip';

  return (
    <>
      {shot.takes.length === 0 ? (
        <Button size="sm" variant="ghost" icon={Link2} onClick={(e) => setAnchor(e.currentTarget)}>{photo ? 'Pick a photo' : 'Link a clip'}</Button>
      ) : (
        <Button size="sm" variant="ghost" onClick={(e) => setAnchor(e.currentTarget)}>
          <span className="flex flex-col items-start">
            <span>{kept >= 0 ? `${photo ? 'Photo' : 'Take'} ${kept + 1} of ${shot.takes.length}` : `${shot.takes.length} ${photo ? 'photos' : 'takes'}`}</span>
            <Text as="span" variant="micro" tone="muted" mono>{shot.takes[kept]?.clip ?? 'None kept'}</Text>
          </span>
        </Button>
      )}
      {anchor && (
        <Popover anchor={anchor} title={`${photo ? 'Photos' : 'Takes'} for ${n}`} onClose={() => setAnchor(null)}>
          {shot.takes.map((t, i) => (
            <div key={t.id} className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <Radio name={`takes-${shot.id}`} checked={t.kept} onChange={() => keep.mutate({ shotId: shot.id, takeId: t.id })} label={<Text as="span" variant="small">{photo ? 'Photo' : 'Take'} {i + 1} · <Text as="span" variant="caption" tone="muted" mono>{t.clip}{photo ? '' : ` · ${t.durationSec} s`}</Text></Text>} />
              </div>
              <Button size="sm" variant="ghost" icon={X} aria-label={`Unlink ${t.clip}. The file stays in the folder.`} onClick={() => unlink.mutate({ shotId: shot.id, takeId: t.id })} />
            </div>
          ))}
          <Text variant="caption" tone="muted">{files.length ? `Link a ${word} from the folder:` : `No unlinked ${word}s in the folder.`}</Text>
          {files.map((f) => (
            <Button key={f.name} size="sm" variant="ghost" icon={Link2} onClick={() => link.mutate({ shotId: shot.id, fileName: f.name })}>
              <Text as="span" variant="caption" mono>{f.name}{f.durationSec ? ` · ${f.durationSec} s` : ''}</Text>
            </Button>
          ))}
        </Popover>
      )}
    </>
  );
}
