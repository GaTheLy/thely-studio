import Placeholder from '@tiptap/extension-placeholder';
import StarterKit from '@tiptap/starter-kit';
import { EditorContent, useEditor } from '@tiptap/react';
import { Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ID } from '../../domain/types';
import { useSendMessage } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';

const REFINE_ACTIONS = [
  { id: 'tighten', label: 'Tighten', verb: 'Tighten' },
  { id: 'voice', label: 'In my voice', verb: 'Rewrite in my brand voice' },
  { id: 'punchier', label: 'Make punchier', verb: 'Make punchier and more engaging' },
] as const;

/**
 * Inline Tiptap editor for a single script line. Supports clean reading typography,
 * Enter-at-end to add a new line, Backspace-on-empty to delete, and a floating
 * selection-to-refine bar when the creator highlights text.
 */
export function ScriptLineEditor({
  id,
  pieceId,
  lineNumber,
  label,
  value,
  size = 'reading',
  change,
  placeholder = 'Write, or press Enter for a new line',
  onCommit,
  onEnterAtEnd,
  onBackspaceEmpty,
}: {
  id?: string;
  pieceId: ID;
  lineNumber: number;
  label: string;
  value: string;
  size?: 'reading' | 'reading-lg';
  change?: 'insert';
  placeholder?: string;
  onCommit: (next: string) => void;
  onEnterAtEnd?: () => void;
  onBackspaceEmpty?: () => void;
}) {
  const send = useSendMessage();
  const toast = useToast();
  const [selectionText, setSelectionText] = useState('');

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        bulletList: false,
        orderedList: false,
        codeBlock: false,
        horizontalRule: false,
      }),
      Placeholder.configure({ placeholder }),
    ],
    content: value ? `<p>${escapeHtml(value)}</p>` : '',
    editorProps: {
      attributes: {
        ...(id ? { id } : {}),
        'aria-label': label,
        class: `outline-none ${size === 'reading-lg' ? 'text-reading-lg' : 'text-reading'} leading-relaxed text-ink ${
          change === 'insert' ? 'underline decoration-accent underline-offset-4' : ''
        }`,
      },
      handleKeyDown: (_view, event) => {
        if (event.key === 'Enter' && !event.shiftKey && onEnterAtEnd) {
          event.preventDefault();
          const current = editor?.getText().trimEnd() ?? value;
          if (current !== value) onCommit(current);
          onEnterAtEnd();
          return true;
        }
        if (event.key === 'Backspace' && onBackspaceEmpty) {
          const current = editor?.getText() ?? '';
          if (current === '') {
            event.preventDefault();
            onBackspaceEmpty();
            return true;
          }
        }
        return false;
      },
    },
    onSelectionUpdate: ({ editor: ed }) => {
      const { from, to } = ed.state.selection;
      if (to > from) {
        setSelectionText(ed.state.doc.textBetween(from, to, ' ').trim());
      } else {
        setSelectionText('');
      }
    },
    onBlur: ({ editor: ed }) => {
      const next = ed.getText().trimEnd();
      if (next !== value) onCommit(next);
      // Delay clearing selection so clicking a refine chip still fires.
      window.setTimeout(() => setSelectionText(''), 180);
    },
  });

  // Sync external updates (e.g. agent rewrite or Undo) when editor isn't focused.
  useEffect(() => {
    if (!editor || editor.isFocused) return;
    const current = editor.getText().trimEnd();
    if (current !== value) {
      editor.commands.setContent(value ? `<p>${escapeHtml(value)}</p>` : '', { emitUpdate: false });
    }
  }, [editor, value]);

  const refine = (verb: string) => {
    const snippet = selectionText.trim();
    if (!snippet) return;
    send.mutate({
      thread: `piece:${pieceId}`,
      text: `${verb} this phrase on line ${lineNumber}: "${snippet}". Keep surrounding lines intact.`,
    });
    toast({ text: `Sent line ${lineNumber} to agent.` });
    setSelectionText('');
  };

  return (
    <div className="relative">
      <EditorContent editor={editor} />
      {selectionText.length > 2 && (
        <div
          role="toolbar"
          aria-label="Refine selected text"
          className="mt-1.5 inline-flex flex-wrap items-center gap-1 rounded-control bg-surface p-1 shadow-elevated"
        >
          <span className="flex items-center gap-1 px-1.5 text-micro font-medium text-ink-3">
            <Sparkles size={11} className="text-cta" aria-hidden />
            Refine
          </span>
          {REFINE_ACTIONS.map((action) => (
            <button
              key={action.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                refine(action.verb);
              }}
              className="pressable cursor-pointer rounded-chip bg-raised px-2 py-0.5 text-caption font-medium text-ink hover:bg-hover"
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
