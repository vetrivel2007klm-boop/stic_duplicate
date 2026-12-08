"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import { useEffect } from "react";

const toolbarButtonStyle = (active: boolean): React.CSSProperties => ({
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  width: "28px",
  height: "28px",
  border: "none",
  borderRadius: "6px",
  background: active ? "#e7e5e4" : "transparent",
  color: "#1c1917",
  cursor: "pointer",
  fontSize: "13px",
  fontWeight: 600,
});

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
}

export default function RichTextEditor({ value, onChange }: RichTextEditorProps) {
  const editor = useEditor({
    extensions: [StarterKit, Underline, Link.configure({ openOnClick: false })],
    content: value,
    immediatelyRender: false,
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  });

  useEffect(() => {
    if (editor && value !== editor.getHTML()) {
      editor.commands.setContent(value, { emitUpdate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  if (!editor) return null;

  return (
    <div style={{ border: "1px solid #e7e5e4", borderRadius: "8px", background: "#fafaf9", overflow: "hidden" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "2px",
          padding: "6px 8px",
          borderBottom: "1px solid #e7e5e4",
          background: "#fff",
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBold().run()}
          style={{ ...toolbarButtonStyle(editor.isActive("bold")), fontWeight: 700 }}
          title="Bold"
        >
          B
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          style={{ ...toolbarButtonStyle(editor.isActive("italic")), fontStyle: "italic" }}
          title="Italic"
        >
          I
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          style={{ ...toolbarButtonStyle(editor.isActive("underline")), textDecoration: "underline" }}
          title="Underline"
        >
          U
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleStrike().run()}
          style={{ ...toolbarButtonStyle(editor.isActive("strike")), textDecoration: "line-through" }}
          title="Strikethrough"
        >
          S
        </button>
        <div style={{ width: "1px", height: "18px", background: "#e7e5e4", margin: "0 4px" }} />
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          style={toolbarButtonStyle(editor.isActive("heading", { level: 3 }))}
          title="Heading"
        >
          H
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          style={toolbarButtonStyle(editor.isActive("bulletList"))}
          title="Bullet List"
        >
          •≡
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          style={toolbarButtonStyle(editor.isActive("orderedList"))}
          title="Numbered List"
        >
          1.
        </button>
        <div style={{ width: "1px", height: "18px", background: "#e7e5e4", margin: "0 4px" }} />
        <button
          type="button"
          onClick={() => {
            const url = window.prompt("Enter URL");
            if (url) editor.chain().focus().setLink({ href: url }).run();
            else editor.chain().focus().unsetLink().run();
          }}
          style={toolbarButtonStyle(editor.isActive("link"))}
          title="Link"
        >
          🔗
        </button>
      </div>
      <EditorContent
        editor={editor}
        style={{ padding: "10px 12px", fontSize: "13px", color: "#1c1917", lineHeight: 1.6, minHeight: "200px" }}
        className="rich-text-editor-content"
      />
      <style jsx global>{`
        .rich-text-editor-content .ProseMirror {
          min-height: 200px;
          outline: none;
        }
        .rich-text-editor-content .ProseMirror p {
          margin: 0 0 10px;
        }
      `}</style>
    </div>
  );
}
