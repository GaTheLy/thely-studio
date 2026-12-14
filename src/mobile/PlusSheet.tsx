import { Lightbulb, Link2, MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { Button, Sheet } from '../ui';
import { CaptureForm } from './CaptureForm';
import { NewChatSheet } from './NewChatSheet';
import { ShareForm } from './ShareForm';

export type PlusChoice = 'idea' | 'link' | 'chat';
const CHOICES = [
  { value: 'idea', label: 'New idea', icon: Lightbulb },
  { value: 'link', label: 'Save a link', icon: Link2 },
  { value: 'chat', label: 'New chat', icon: MessageSquare },
] as const;

/** The phone's +: New idea, Save a link or New chat. `initial` opens it on one of them. */
export function PlusSheet({ open, initial, onClose }: { open: boolean; initial: PlusChoice | undefined; onClose: () => void }) {
  const [picked, setPicked] = useState<PlusChoice>();
  const choice = picked ?? initial;
  const close = () => { setPicked(undefined); onClose(); };

  return (
    <Sheet open={open} onClose={close} placement="bottom" title={CHOICES.find((c) => c.value === choice)?.label ?? 'Add'}>
      {/* Rendered only while open, so a closed sheet forgets what was typed. */}
      {open && (choice === 'idea' ? <CaptureForm /> : choice === 'link' ? <ShareForm /> : choice === 'chat' ? <NewChatSheet /> : (
        <div className="flex flex-col gap-2">
          {CHOICES.map((c) => <Button key={c.value} size="lg" icon={c.icon} onClick={() => setPicked(c.value)}>{c.label}</Button>)}
        </div>
      ))}
    </Sheet>
  );
}
