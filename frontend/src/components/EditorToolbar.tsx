import { useEditorState, type Editor } from '@tiptap/react';
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Lock,
  Pilcrow,
  Quote,
  Redo2,
  Underline,
  Undo2,
} from 'lucide-react';

interface EditorToolbarProps {
  editor: Editor | null;
  readOnly: boolean;
}

interface ToolbarButtonProps {
  label: string;
  title?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarButton({
  label,
  title,
  active = false,
  disabled = false,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-label={label}
      aria-pressed={active}
      className={`inline-flex h-7.5 min-w-[30px] items-center justify-center rounded-md px-2 text-[13px] font-medium transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        active
          ? 'bg-[#EAE6DC] text-[#1A1918] font-semibold shadow-[inset_0_1px_1px_rgba(26,25,24,0.06)]'
          : 'text-[#57534E] hover:bg-[#EFECE4] hover:text-[#1A1918]'
      }`}
    >
      {children}
    </button>
  );
}

export function EditorToolbar({ editor, readOnly }: EditorToolbarProps) {
  const state = useEditorState({
    editor,
    selector: (ctx) => {
      const ed = ctx.editor;
      if (!ed) {
        return {
          isParagraph: false,
          isH1: false,
          isH2: false,
          isH3: false,
          isBold: false,
          isItalic: false,
          isUnderline: false,
          isCode: false,
          isBulletList: false,
          isOrderedList: false,
          isBlockquote: false,
          canUndo: false,
          canRedo: false,
        };
      }
      return {
        isParagraph:
          ed.isActive('paragraph') &&
          !ed.isActive('heading', { level: 1 }) &&
          !ed.isActive('heading', { level: 2 }) &&
          !ed.isActive('heading', { level: 3 }),
        isH1: ed.isActive('heading', { level: 1 }),
        isH2: ed.isActive('heading', { level: 2 }),
        isH3: ed.isActive('heading', { level: 3 }),
        isBold: ed.isActive('bold'),
        isItalic: ed.isActive('italic'),
        isUnderline: ed.isActive('underline'),
        isCode: ed.isActive('code'),
        isBulletList: ed.isActive('bulletList'),
        isOrderedList: ed.isActive('orderedList'),
        isBlockquote: ed.isActive('blockquote'),
        canUndo: ed.can().undo(),
        canRedo: ed.can().redo(),
      };
    },
  });

  if (readOnly) {
    return (
      <div
        role="status"
        className="no-print flex h-11 items-center gap-2 border-b border-[#E3DFD6] bg-[#F7F5F0] px-6 text-[12.5px] text-[#57534E]"
      >
        <Lock className="h-3.5 w-3.5 text-[#8A837A] shrink-0" />
        <span>View-only access — edits are disabled on this document.</span>
      </div>
    );
  }

  const disabled = !editor;

  return (
    <div
      role="toolbar"
      aria-label="Formatting options"
      className="no-print flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-b border-[#E3DFD6] bg-[#FAF8F4] px-6"
    >
      {/* History */}
      <div className="flex items-center gap-0.5">
        <ToolbarButton
          label="Undo"
          title="Undo (⌘Z)"
          disabled={disabled || !state?.canUndo}
          onClick={() => editor?.chain().focus().undo().run()}
        >
          <Undo2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Redo"
          title="Redo (⌘⇧Z)"
          disabled={disabled || !state?.canRedo}
          onClick={() => editor?.chain().focus().redo().run()}
        >
          <Redo2 className="h-4 w-4" />
        </ToolbarButton>
      </div>

      <span aria-hidden="true" className="h-4 w-px bg-[#E3DFD6] mx-1.5 shrink-0" />

      {/* Block Headings */}
      <div className="flex items-center gap-0.5">
        <ToolbarButton
          label="Normal text"
          title="Normal text (⌘⌥0)"
          active={state?.isParagraph}
          disabled={disabled}
          onClick={() => editor?.chain().focus().setParagraph().run()}
        >
          <Pilcrow className="h-3.5 w-3.5 mr-1" />
          <span className="hidden sm:inline">Normal</span>
        </ToolbarButton>
        <ToolbarButton
          label="Heading 1"
          title="Heading 1 (⌘⌥1)"
          active={state?.isH1}
          disabled={disabled}
          onClick={() =>
            editor?.chain().focus().toggleHeading({ level: 1 }).run()
          }
        >
          <Heading1 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Heading 2"
          title="Heading 2 (⌘⌥2)"
          active={state?.isH2}
          disabled={disabled}
          onClick={() =>
            editor?.chain().focus().toggleHeading({ level: 2 }).run()
          }
        >
          <Heading2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Heading 3"
          title="Heading 3 (⌘⌥3)"
          active={state?.isH3}
          disabled={disabled}
          onClick={() =>
            editor?.chain().focus().toggleHeading({ level: 3 }).run()
          }
        >
          <Heading3 className="h-4 w-4" />
        </ToolbarButton>
      </div>

      <span aria-hidden="true" className="h-4 w-px bg-[#E3DFD6] mx-1.5 shrink-0" />

      {/* Inline Marks */}
      <div className="flex items-center gap-0.5">
        <ToolbarButton
          label="Bold"
          title="Bold (⌘B)"
          active={state?.isBold}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          <Bold className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Italic"
          title="Italic (⌘I)"
          active={state?.isItalic}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Underline"
          title="Underline (⌘U)"
          active={state?.isUnderline}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
        >
          <Underline className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Inline code"
          title="Inline code (⌘E)"
          active={state?.isCode}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleCode().run()}
        >
          <Code className="h-4 w-4" />
        </ToolbarButton>
      </div>

      <span aria-hidden="true" className="h-4 w-px bg-[#E3DFD6] mx-1.5 shrink-0" />

      {/* Lists & Blockquote */}
      <div className="flex items-center gap-0.5">
        <ToolbarButton
          label="Bulleted list"
          title="Bulleted list (⌘⇧8)"
          active={state?.isBulletList}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
        >
          <List className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Numbered list"
          title="Numbered list (⌘⇧7)"
          active={state?.isOrderedList}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Blockquote"
          title="Blockquote (⌘⇧B)"
          active={state?.isBlockquote}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleBlockquote().run()}
        >
          <Quote className="h-4 w-4" />
        </ToolbarButton>
      </div>
    </div>
  );
}
