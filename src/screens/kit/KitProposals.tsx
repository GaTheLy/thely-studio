import { useState } from 'react';
import type { ChatChoice, ProposalRow, WeekLoad } from '../../domain/types';
import { OverloadChoice } from '../../shell/agent/OverloadChoice';
import { ProposalCardView } from '../../shell/agent/ProposalCard';
import { Button, Section } from '../../ui';
import { Demo } from './Demo';

const row = (r: Pick<ProposalRow, 'id' | 'title' | 'format' | 'platforms' | 'publishDate' | 'hoursThisWeek'> & Partial<ProposalRow>): ProposalRow =>
  ({ ideaId: 'idea', ticked: true, madeBefore: 0, dayOff: false, work: [], findIds: [], ...r });

const PROPOSAL: Extract<ChatChoice, { kind: 'proposal' }> = {
  kind: 'proposal',
  weekStart: '2026-12-21',
  notes: ["Fri 25 kept free, it's a day off."],
  rows: [
    row({ id: 'a', title: 'What AI engineers actually spend their week on', format: 'short', platforms: ['tiktok', 'reels', 'shorts'], publishDate: '2026-12-26', hoursThisWeek: 3 }),
    row({ id: 'b', title: 'Small models now run on your laptop', format: 'article', platforms: ['linkedin'], publishDate: '2026-12-23', hoursThisWeek: 2 }),
    row({ id: 'c', title: "Eigenvectors, explained in six drawings", format: 'carousel', platforms: ['instagram', 'linkedin'], publishDate: '2026-12-25', hoursThisWeek: 2, dayOff: true }),
  ],
};

const OVERLOAD: Extract<ChatChoice, { kind: 'overload' }> = {
  kind: 'overload', ideaId: 'idea', madeBefore: 0, weeks: [{ weekStart: '2026-12-14', load: 26.5, weekly: 17 }],
  request: { title: 'Desk tour', format: 'long-video', platforms: ['youtube'], findIds: [] },
  options: [
    { id: 'date', title: 'Use Tue 29', consequence: '17 h of your 17 h that week.', placement: { title: 'Desk tour', format: 'long-video', platforms: ['youtube'], publishDate: '2026-12-29', hoursThisWeek: 12, work: [], findIds: [], weekStart: '2026-12-28', dayOff: false } },
    { id: 'anyway', title: 'Make it anyway', consequence: '26.5 h of your 17 h that week.', placement: { title: 'Desk tour', format: 'long-video', platforms: ['youtube'], publishDate: '2026-12-16', hoursThisWeek: 2.5, work: [], findIds: [], weekStart: '2026-12-14', dayOff: false } },
  ],
};

/** The sample week already holds 5 h; the ticked rows add theirs. */
const sampleWeeks = (rows: ProposalRow[]): WeekLoad[] => [{ weekStart: '2026-12-21', load: 5 + rows.filter((r) => r.ticked).reduce((s, r) => s + r.hoursThisWeek, 0), weekly: 17 }];

/** The agent's proposal and overload cards, with sample data. Nothing here reaches the db. */
export function KitProposals() {
  const [proposal, setProposal] = useState(PROPOSAL);
  return (
    <Section title="Agent proposals">
      <Demo label="Proposal card (tick, change a format or date, then Make)">
        <div className="flex w-agent flex-col gap-2">
          <ProposalCardView
            choice={proposal}
            weeks={sampleWeeks(proposal.rows)}
            hours={Object.fromEntries(proposal.rows.map((r) => [r.id, r.hoursThisWeek]))}
            today="2026-12-12"
            busy={false}
            saving={false}
            onRowChange={(id, patch) => setProposal((p) => ({ ...p, rows: p.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) }))}
            onChoose={(o) => setProposal((p) => ({ ...p, resolved: o === 'make' ? 'made' : 'dismissed', made: o === 'make' ? p.rows.filter((r) => r.ticked).length : undefined }))}
          />
          {proposal.resolved && <div><Button size="sm" variant="ghost" onClick={() => setProposal(PROPOSAL)}>Reset demo</Button></div>}
        </div>
      </Demo>
      <Demo label="Overload card (the week is full)">
        <div className="flex w-agent flex-col"><OverloadChoice choice={OVERLOAD} busy={false} onChoose={() => undefined} /></div>
      </Demo>
    </Section>
  );
}
