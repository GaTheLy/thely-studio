import { fmtDay, timePart } from '../../domain/dates';
import type { Settings } from '../../domain/types';
import { FolderOpen } from 'lucide-react';
import { useChooseFolder, useUpdateSettings } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { Button, ListGroup, Section, Text } from '../../ui';

/** The paired phone: reminders with captions to copy, the share sheet, and shoot lists with takes. */
export function PhoneSection({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const { phone } = settings;
  return (
      <Section title="Phone">
        <Text variant="small" tone="muted">Post reminders with the caption ready to copy, links saved from the share sheet, and shoot lists with takes.</Text>
        <ListGroup>
          {phone.paired ? (
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-0.5">
                <Text variant="small">{phone.name ?? 'Your phone'}</Text>
                <Text variant="caption" tone="muted" mono>{phone.lastSync ? `Synced ${fmtDay(phone.lastSync.slice(0, 10))}, ${timePart(phone.lastSync)}` : 'Not synced yet'}</Text>
              </div>
              <Button size="sm" onClick={() => update.mutate({ phone: { ...phone, paired: false } })}>Unpair</Button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4">
              <Text variant="small" tone="secondary">No phone paired. Reminders, the share sheet and shoot lists need the phone app.</Text>
              {/* In the demo, pairing just comes back; the real app pairs with a code. */}
              <Button size="sm" onClick={() => update.mutate({ phone: { ...phone, paired: true } })}>Pair again</Button>
            </div>
          )}
        </ListGroup>
      </Section>
  );
}

/** Where new pieces look for their footage first. Files are linked, never copied. */
export function FootageSection({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const choose = useChooseFolder();
  const toast = useToast();
  return (
      <Section title="Footage">
        <ListGroup>
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <Text variant="small">{settings.footageFolder.split('/').filter(Boolean).pop() ?? settings.footageFolder}</Text>
              <Text variant="caption" tone="muted">Where new pieces look for their footage first. CDE links to files and never copies them.</Text>
            </div>
            <Button size="sm" icon={FolderOpen} disabled={choose.isPending} onClick={() => choose.mutate('video', { onSuccess: (f) => f && update.mutate({ footageFolder: f.name }), onError: (e) => toast({ text: e.message }) })}>Change folder…</Button>
          </div>
        </ListGroup>
      </Section>
  );
}
