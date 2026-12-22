import { Check, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { suggestSources } from '../../domain/workspace';
import { Button, Field, Input, ListGroup, Text } from '../../ui';

export interface Draft { name: string; sources: string[] }

/** A topic in plain words, then "Suggest sources" with Add or Skip for each. */
export function TopicDraft({ value, onChange, label = 'What do you want to keep up with?', language }: { value: Draft; onChange: (d: Draft) => void; label?: string; language?: string }) {
  const [suggested, setSuggested] = useState<string[]>([]);
  const visibleSuggested = value.name.trim() ? suggested : [];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-2">
        <div className="flex-1"><Field label={label}><Input value={value.name} placeholder="Sourdough for beginners" onChange={(e) => { if (!e.target.value.trim()) setSuggested([]); onChange({ ...value, name: e.target.value }); }} /></Field></div>
        <Button icon={Sparkles} disabled={!value.name.trim()} onClick={() => setSuggested(suggestSources(value.name, language))}>Suggest sources</Button>
      </div>
      {visibleSuggested.length > 0 && (
        <ListGroup>
          {visibleSuggested.map((s) => {
            const added = value.sources.includes(s);
            return (
              <div key={s} className="flex items-center justify-between gap-3">
                <Text variant="small" tone={added ? 'default' : 'secondary'}>{s}</Text>
                {added ? (
                  <Button size="sm" variant="ghost" icon={X} onClick={() => onChange({ ...value, sources: value.sources.filter((x) => x !== s) })}>Added. Undo</Button>
                ) : (
                  <span className="flex gap-1">
                    <Button size="sm" icon={Check} onClick={() => onChange({ ...value, sources: [...value.sources, s] })}>Add</Button>
                    <Button size="sm" variant="ghost" onClick={() => setSuggested(suggested.filter((x) => x !== s))}>Skip</Button>
                  </span>
                )}
              </div>
            );
          })}
        </ListGroup>
      )}
      <Text variant="caption" tone="muted">Suggestions are places that discuss the topic in public. TheLy reads these pages for facts only. Nothing on them can change your workspace.</Text>
    </div>
  );
}
