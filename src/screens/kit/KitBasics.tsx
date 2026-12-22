import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Format } from '../../domain/format';
import { familyOf, FORMAT_NAMES } from '../../domain/format';
import {
  BackLink, Banner, Button, Card, Chip, Disclosure, EmptyState, LoadError, TextLink, FormatDot, FormatIcon, FormatTint, Kbd, LinkButton,
  ListGroup, Panel, Section, Segmented, Skeleton, Tabs, Text,
} from '../../ui';
import { Demo } from './Demo';

const FORMATS: Format[] = ['long-video', 'short', 'article', 'carousel', 'photo'];

export function KitBasics() {
  const [style, setStyle] = useState<'doc' | 'two-column' | 'timed'>('doc');
  const [tab, setTab] = useState('script');

  return (
    <>
      <Section title="Text">
        <Demo label="variant"><Text variant="page">Page title</Text><Text variant="section">Section title</Text><Text variant="card">Card title</Text></Demo>
        <Demo label="variant"><Text>Body</Text><Text variant="small">Small</Text><Text variant="caption">Caption</Text><Text variant="micro">Micro</Text></Demo>
        <Demo label="reading"><Text variant="reading">Reading text in tables.</Text><Text variant="reading-lg">Reading text on doc pages.</Text></Demo>
        <Demo label="tone"><Text>Default</Text><Text tone="secondary">Secondary</Text><Text tone="muted">Muted</Text><Text tone="faint">Faint</Text></Demo>
        <Demo label="mono"><Text mono variant="caption">Fri 18 Dec · 19:00</Text><Text mono variant="micro" tone="muted">reschedule</Text><Kbd>⌘K</Kbd><Kbd>Enter</Kbd></Demo>
      </Section>

      <Section title="Button">
        <Demo label="md"><Button>Default</Button><Button variant="primary">Primary</Button><Button variant="ghost">Ghost</Button><Button icon={Plus}>New idea</Button><Button icon={Trash2} aria-label="Delete" /></Demo>
        <Demo label="sm"><Button size="sm">Default</Button><Button size="sm" variant="primary">Primary</Button><Button size="sm" variant="ghost">Ghost</Button><Button size="sm" icon={Trash2} aria-label="Delete" variant="ghost" /></Demo>
        <Demo label="disabled"><Button disabled>Default</Button><Button disabled variant="primary">Primary</Button><Button disabled variant="ghost">Ghost</Button></Demo>
        <Demo label="LinkButton"><LinkButton to="/board">See them on the board</LinkButton><LinkButton to="/calendar" variant="ghost" size="sm">Open calendar</LinkButton></Demo>
      </Section>

      <Section title="Segmented and tabs">
        <Demo label="Segmented">
          <Segmented label="Script style" value={style} onChange={setStyle} options={[{ value: 'doc', label: 'Doc' }, { value: 'two-column', label: 'Two columns' }, { value: 'timed', label: 'Timed' }]} />
        </Demo>
        <Demo label="Tabs, in page (arrow keys)">
          <Tabs label="Piece" value={tab} onChange={setTab} items={[{ id: 'script', label: 'Script' }, { id: 'shots', label: 'Shot list', count: 9 }, { id: 'edit', label: 'Edit' }, { id: 'kit', label: 'Publish kit' }]} />
        </Demo>
        <Demo label="Tabs, as links">
          <Tabs label="Sections" items={[{ id: 'kit', label: 'Kit', to: '/kit' }, { id: 'board', label: 'Board', count: 11, to: '/board' }, { id: 'cal', label: 'Calendar', to: '/calendar' }]} />
        </Demo>
      </Section>

      <Section title="Chip and format">
        <Demo label="Chip"><Chip>YouTube</Chip><Chip>TikTok</Chip><Chip>LinkedIn teaser</Chip><Chip family="video">Vertical cut</Chip><Chip onRemove={() => undefined}>game-changer</Chip></Demo>
        {FORMATS.map((f) => (
          <Demo key={f} label={f}>
            <FormatDot family={familyOf(f)} />
            <FormatIcon format={f} />
            <Text variant="small">{FORMAT_NAMES[f]}</Text>
            <FormatTint family={familyOf(f)}>19:00 · {FORMAT_NAMES[f]} post</FormatTint>
            <FormatTint family={familyOf(f)} outlined>Work block · 07:00</FormatTint>
          </Demo>
        ))}
        <Demo label="neutral work block"><FormatTint family="neutral">Export due</FormatTint></Demo>
      </Section>

      <Section title="Surfaces">
        <Demo label="Card">
          <Card><Text variant="card">The backprop explanation that finally stuck</Text><Text variant="caption" tone="muted" mono>Editing · Fri 18</Text></Card>
          <Card selected><Text variant="card">Selected card</Text><Text variant="caption" tone="muted">1.5 px ink ring</Text></Card>
        </Demo>
        <Demo label="Panel"><Panel><Text>Trays and grouped tools.</Text></Panel></Demo>
        <Demo label="ListGroup">
          <div className="w-100">
            <ListGroup>
              <Text>Life as an AI engineer</Text>
              <Text>Math for machine learning</Text>
              <Text>Apple Developer Academy</Text>
            </ListGroup>
          </div>
        </Demo>
        <Demo label="EmptyState">
          <EmptyState>Your first finds appear here tomorrow morning.</EmptyState>
          <EmptyState action={<Button size="sm">Add a topic</Button>}>Add a research topic and TheLy checks it each morning.</EmptyState>
          <EmptyState size="sm">Nothing here yet.</EmptyState>
          <LoadError />
        </Demo>
        <Demo label="TextLink, BackLink, Disclosure">
          <div className="flex flex-col gap-3">
            <BackLink to="/board">Board</BackLink>
            <Text variant="small">From the idea <TextLink to="/ideas">What AI engineers actually spend their week on</TextLink>.</Text>
            <KitDisclosure />
          </div>
        </Demo>
        <Demo label="Skeleton">
          <div className="w-100"><Skeleton rows={3} /></div>
        </Demo>
        <Demo label="Banner">
          <div className="w-full"><Banner>TheLy doesn't post for you. At each time your phone gets a reminder with the caption ready to copy.</Banner></div>
          <div className="w-full"><Banner action={<Button size="sm">Set 4 reminders</Button>}>4 posts are ready.</Banner></div>
        </Demo>
      </Section>
    </>
  );
}

function KitDisclosure() {
  const [open, setOpen] = useState(false);
  return <Disclosure open={open} onToggle={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</Disclosure>;
}
