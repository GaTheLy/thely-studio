import { fmtDay, timePart } from '../../domain/dates';
import type { Settings } from '../../domain/types';
import { FolderOpen } from 'lucide-react';
import { useChooseFolder, useUpdateSettings } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { Button, ListGroup, Section, Text, Toggle } from '../../ui';

/** The paired phone, what it can do, and where footage lives. */
export function PhoneTab({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const choose = useChooseFolder();
  const toast = useToast();
  const { phone } = settings;
  const feature = (k: keyof Settings['phone']['features']) => update.mutate({ phone: { ...phone, features: { ...phone.features, [k]: !phone.features[k] } } });
  return (
    <div className="flex max-w-ideas flex-col gap-10">
      <Section title="Phone">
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
              <Text variant="small" tone="secondary">No phone paired. Reminders, the share sheet and shoot lists need the phone app, which comes after this demo.</Text>
            </div>
          )}
        </ListGroup>
        <div className="flex flex-col gap-3">
          <Toggle label="Save links from the share sheet" checked={phone.features.share} onChange={() => feature('share')} />
          <Toggle label="Voice notes become ideas" checked={phone.features.voiceNotes} onChange={() => feature('voiceNotes')} />
          <Toggle label="Shoot lists on the phone, with takes" checked={phone.features.shootLists} onChange={() => feature('shootLists')} />
        </div>
      </Section>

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
    </div>
  );
}
