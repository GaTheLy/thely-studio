import { useState } from 'react';
import {
  Checkbox, DateField, EditableText, Field, TagInput, Input, Radio, Section, Select, Table, Td, Textarea, Th, TimeField, Toggle, Tr,
} from '../../ui';
import { Demo } from './Demo';

interface Row { id: string; time: string; pinned: boolean; audio: string; visual: string }

const ROWS: Row[] = [
  { id: 'r1', time: '00:00', pinned: true, audio: 'I tried every backprop explanation on the internet.', visual: 'Close-up, a page full of symbols' },
  { id: 'r2', time: '00:06', pinned: false, audio: 'This is the one that stuck, and why.', visual: '' },
  { id: 'r3', time: '00:11', pinned: false, audio: '', visual: '' },
];

export function KitForms() {
  const [rows, setRows] = useState(ROWS);
  const [para, setPara] = useState('Edit me. Enter commits, Escape reverts.\nShift+Enter adds a line.');
  const [day, setDay] = useState('2026-12-18');
  const [tags, setTags] = useState(['This week']);
  const [check, setCheck] = useState(true);
  const [radio, setRadio] = useState('weekly');
  const [toggle, setToggle] = useState(false);
  const update = (id: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  return (
    <>
      <Section title="Fields">
        <div className="grid max-w-ideas grid-cols-2 gap-4">
          <Field label="Studio name"><Input placeholder="Abelito's studio" /></Field>
          <Field label="Weekly hours" hint="Starting guess, adjusts after your first 3 pieces"><Input defaultValue="17" inputMode="numeric" /></Field>
          <Field label="Footage folder"><Input disabled value="~/Movies/TheLy" readOnly /></Field>
          <Field label="Format">
            <Select defaultValue="short">
              <option value="long-video">Long video</option>
              <option value="short">Short</option>
              <option value="article">Article</option>
            </Select>
          </Field>
          <Field label="Note"><Textarea placeholder="What should the agent know?" /></Field>
          <Field label="Disabled select"><Select disabled><option>Doc</option></Select></Field>
        </div>
        <Demo label="Checkbox">
          <Checkbox label="Shot list" checked={check} onChange={(e) => setCheck(e.target.checked)} />
          <Checkbox label="Unchecked" defaultChecked={false} />
          <Checkbox label="Disabled" disabled />
        </Demo>
        <Demo label="Radio">
          {['daily', 'weekly'].map((v) => (
            <Radio key={v} name="kit-often" label={v === 'daily' ? 'Every morning' : 'Once a week'} checked={radio === v} onChange={() => setRadio(v)} />
          ))}
          <Radio name="kit-often-off" label="Disabled" disabled />
        </Demo>
        <Demo label="Toggle">
          <Toggle label="Show terminal" checked={toggle} onChange={(e) => setToggle(e.target.checked)} />
          <Toggle label="Always on" defaultChecked />
          <Toggle label="Disabled" disabled />
        </Demo>
      </Section>

      <Section title="EditableText and TimeField">
        <Demo label="multiline">
          <div className="max-w-doc flex-1"><EditableText label="Paragraph" value={para} onCommit={setPara} size="reading-lg" multiline /></div>
        </Demo>
        <Demo label="empty with placeholder">
          <div className="w-100"><EditableText label="Title" value="" onCommit={() => undefined} placeholder="Untitled piece" size="card" /></div>
        </Demo>
        <Demo label="TimeField">
          <TimeField label="Start" value="00:06" pinned={false} onCommit={() => undefined} />
          <TimeField label="Start" value="00:28" pinned onCommit={() => undefined} />
        </Demo>
        <Demo label="TagInput (type to filter; Enter picks or creates)">
          <div className="w-100">
            <TagInput
              label="Lists"
              placeholder="Add to a list…"
              values={tags.map((id) => ({ id, label: id }))}
              options={['This week', 'Maybe in January', 'Collabs'].map((id) => ({ id, label: id }))}
              onAdd={(id) => setTags([...tags, id])}
              onRemove={(id) => setTags(tags.filter((t) => t !== id))}
              onCreate={(name) => setTags([...tags, name])}
            />
          </div>
        </Demo>
        <Demo label="DateField (saves on leave or Enter)">
          <div className="w-40"><DateField label="Publish date" value={day} min="2026-12-13" onCommit={setDay} /></div>
        </Demo>
      </Section>

      <Section title="Table">
        <Table label="Timed script" head={<><Th>Time</Th><Th>Audio</Th><Th>Visual</Th></>}>
          {rows.map((r, i) => (
            <Tr key={r.id}>
              <Td><TimeField label={`Row ${i + 1} time`} value={r.time} pinned={r.pinned} onCommit={(time) => update(r.id, { time, pinned: true })} /></Td>
              <Td><EditableText label={`Row ${i + 1} audio`} value={r.audio} placeholder="What you say" size="reading" onCommit={(audio) => update(r.id, { audio })} /></Td>
              <Td><EditableText label={`Row ${i + 1} visual`} value={r.visual} placeholder="What we see" size="reading" onCommit={(visual) => update(r.id, { visual })} /></Td>
            </Tr>
          ))}
        </Table>
      </Section>
    </>
  );
}
