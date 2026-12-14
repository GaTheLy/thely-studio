import { useEffect, useRef, useState } from 'react';
import type { Voice } from '../ui';

// What the simulated voice note "hears", in turn. The real app transcribes on the phone.
const IDEAS = [
  "A desk lamp that doesn't glare on camera",
  'What I stopped buying for my desk this year',
  'Three things I do before every shoot',
];
// In a chat it hears things you'd say to the agent, not idea titles.
const CHAT = [
  'Is this better as a short or a long video?',
  'Suggest three titles for this',
  'What should I read before I make it?',
];

/** Talking instead of typing, simulated: it counts the seconds while listening, and stopping gives back the words heard. */
export function useSimulatedVoice(kind: 'idea' | 'chat' = 'idea'): Voice {
  const HEARD = kind === 'chat' ? CHAT : IDEAS;
  const [listening, setListening] = useState<number | null>(null);
  const heard = useRef(0);

  // While "listening", count the seconds, like a recording would.
  useEffect(() => {
    if (listening === null) return;
    const t = setInterval(() => setListening((s) => (s === null ? s : s + 1)), 1000);
    return () => clearInterval(t);
  }, [listening]);

  return {
    listening,
    start: () => setListening((s) => s ?? 0),
    stop: () => {
      if (listening === null) return undefined;
      setListening(null);
      return HEARD[heard.current++ % HEARD.length];
    },
  };
}
