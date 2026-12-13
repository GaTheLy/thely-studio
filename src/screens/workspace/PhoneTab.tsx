import { fmtDay, timePart } from '../../domain/dates';
import type { Settings } from '../../domain/types';
import { useUpdateSettings } from '../../hooks/useDb';
import { Button, EditableText, ListGroup, Section, Text, Toggle } from '../../ui';

/** The paired phone, what it can do, and where footage lives. */
export function PhoneTab({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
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
        <div className="flex flex-col gap-1">
          <Text variant="caption" tone="muted">Footage folder. Each piece gets its own folder inside it.</Text>
          <EditableText label="Footage folder" value={settings.footageFolder} onCommit={(footageFolder) => footageFolder.trim() && update.mutate({ footageFolder: footageFolder.trim() })} />
        </div>
      </Section>
    </div>
  );
}
