import { Check, Copy, FolderOpen, QrCode, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PhonePairingInfo } from '../../api/types';
import { fmtDay, timePart } from '../../domain/dates';
import type { Settings } from '../../domain/types';
import {
  useChooseFolder,
  usePhoneSyncStatus,
  useStartPhonePairing,
  useUnpairPhone,
  useUpdateSettings,
} from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { Button, ListGroup, Section, Text } from '../../ui';

/** The paired phone: QR-paired PWA companion over Wi-Fi / Tailscale with live sync to your Mac. */
export function PhoneSection({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const status = usePhoneSyncStatus();
  const startPairing = useStartPhonePairing();
  const unpair = useUnpairPhone();
  const toast = useToast();
  const [pairing, setPairing] = useState<{ info: PhonePairingInfo; syncAtStart?: string }>();
  const [copied, setCopied] = useState(false);
  const { phone } = settings;
  const inMacApp = typeof window !== 'undefined' && Boolean(window.cde);

  // Clear the consumed one-time QR code as soon as the phone finishes pairing.
  const pairingCompleted = Boolean(
    pairing && phone.paired && (phone.lastSync !== pairing.syncAtStart || !pairing.syncAtStart),
  );
  const visiblePairing = pairingCompleted ? undefined : pairing?.info;

  useEffect(() => {
    if (pairingCompleted) {
      void status.refetch();
    }
  }, [pairingCompleted, status]);

  const onPair = () => {
    if (!inMacApp) {
      update.mutate({ phone: { ...phone, paired: true } });
      return;
    }
    startPairing.mutate(undefined, {
      onSuccess: (info) => {
        setPairing({ info, syncAtStart: phone.lastSync });
        void status.refetch();
      },
      onError: (e) => toast({ text: e instanceof Error ? e.message : String(e) }),
    });
  };

  const onUnpair = () => {
    setPairing(undefined);
    unpair.mutate(undefined, {
      onSuccess: () => {
        void status.refetch();
        toast({ text: 'Phone unpaired and companion server stopped.' });
      },
    });
  };

  const copyUrl = (url: string) => {
    void navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <Section title="Phone">
      <Text variant="small" tone="muted">
        Open TheLy on your iPhone or Android over Wi-Fi (or Tailscale away from home) for quick idea capture, shot lists while filming, and copy-ready captions.
      </Text>
      <ListGroup>
        {phone.paired ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Smartphone className="size-4 text-ink-3" aria-hidden />
                <div className="flex flex-col gap-0.5">
                  <Text variant="small">{phone.name ?? 'Your phone'}</Text>
                  <Text variant="caption" tone="muted" mono>
                    {phone.lastSync ? `Synced ${fmtDay(phone.lastSync.slice(0, 10))}, ${timePart(phone.lastSync)}` : 'Waiting for first sync'}
                    {status.data?.url ? ` · ${status.data.url.replace(/^http:\/\//, '')}` : ''}
                  </Text>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {inMacApp && (
                  <Button size="sm" variant="ghost" icon={QrCode} disabled={startPairing.isPending} onClick={onPair}>
                    New QR
                  </Button>
                )}
                <Button size="sm" disabled={unpair.isPending} onClick={onUnpair}>
                  Unpair
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-4">
            <Text variant="small" tone="secondary">
              No phone paired yet. Companion sync stays off until you pair a device.
            </Text>
            <Button size="sm" icon={QrCode} loading={startPairing.isPending} disabled={startPairing.isPending} onClick={onPair}>
              {startPairing.isPending ? 'Starting…' : 'Pair phone'}
            </Button>
          </div>
        )}

        {visiblePairing && (
          <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
            <div className="w-fit shrink-0 overflow-hidden rounded-card border border-line bg-surface p-2">
              <img src={visiblePairing.qrDataUrl} alt="Phone pairing QR code" width={180} height={180} className="block" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Text variant="small">Scan with your phone camera</Text>
              <Text variant="caption" tone="muted">
                Make sure your phone is on the same Wi-Fi as this Mac. Tap Share › Add to Home Screen in Safari or Chrome to use it like an app. Code expires in 5 minutes.
              </Text>
              <div className="flex flex-wrap items-center gap-2">
                <Text as="span" variant="caption" tone="secondary" mono>
                  {visiblePairing.url.replace(/\?code=.+$/, '')}
                </Text>
                <Button size="sm" variant="ghost" icon={copied ? Check : Copy} onClick={() => copyUrl(visiblePairing.url)}>
                  {copied ? 'Copied' : 'Copy pairing link'}
                </Button>
              </div>
              {visiblePairing.tailscaleUrl && (
                <Text variant="caption" tone="muted">
                  Away from home? Tailscale is also available on this Mac.
                </Text>
              )}
            </div>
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
  return (
      <Section title="Footage">
        <ListGroup>
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <Text variant="small">{settings.footageFolder.split('/').filter(Boolean).pop() ?? settings.footageFolder}</Text>
              <Text variant="caption" tone="muted">Where new pieces look for their footage first. TheLy links to files and never copies them.</Text>
            </div>
            <Button size="sm" icon={FolderOpen} disabled={choose.isPending} onClick={() => choose.mutate('video', { onSuccess: (f) => f && update.mutate({ footageFolder: f.name }) })}>Change folder…</Button>
          </div>
        </ListGroup>
      </Section>
  );
}
