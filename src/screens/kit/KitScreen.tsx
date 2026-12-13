import { PageHeader } from '../../ui';
import { KitAgent } from './KitAgent';
import { KitProposals } from './KitProposals';
import { KitBasics } from './KitBasics';
import { KitForms } from './KitForms';
import { KitSchedule } from './KitSchedule';
import { KitScript } from './KitScript';

/** Living style guide: every src/ui component in every state. */
export function KitScreen() {
  return (
    <div className="flex flex-col gap-12 pb-12">
      <PageHeader title="UI kit" subtitle="Every component in src/ui, in every state. Screens are built only from these." />
      <KitBasics />
      <KitForms />
      <KitAgent />
      <KitProposals />
      <KitSchedule />
      <KitScript />
    </div>
  );
}
