"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export type StructuredBlock = {
  heading?: string | null;
  paragraphs: string[];
  bullets?: string[];
};

function tiptapDocument(blocks: readonly StructuredBlock[]) {
  const content: Record<string, unknown>[] = [];
  for (const block of blocks) {
    if (block.heading)
      content.push({
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: block.heading }],
      });
    for (const paragraph of block.paragraphs)
      content.push({
        type: "paragraph",
        content: [{ type: "text", text: paragraph }],
      });
    if (block.bullets?.length)
      content.push({
        type: "bulletList",
        content: block.bullets.map((bullet) => ({
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: bullet }],
            },
          ],
        })),
      });
  }
  return { type: "doc", content };
}

function textOf(node: {
  text?: string;
  content?: readonly {
    text?: string;
    content?: readonly { text?: string }[];
  }[];
}): string {
  return (
    node.text ??
    node.content
      ?.map((child) => child.text ?? child.content?.map(textOf).join("") ?? "")
      .join("") ??
    ""
  ).trim();
}

function structuredContent(json: {
  content?: readonly {
    type?: string;
    content?: readonly {
      type?: string;
      text?: string;
      content?: readonly { type?: string; text?: string }[];
    }[];
  }[];
}): StructuredBlock[] {
  const blocks: StructuredBlock[] = [];
  let block: StructuredBlock = { paragraphs: [] };
  const commit = () => {
    if (block.heading || block.paragraphs.length || block.bullets?.length) {
      if (!block.paragraphs.length) block.paragraphs.push(block.heading ?? " ");
      blocks.push(block);
    }
    block = { paragraphs: [] };
  };
  for (const node of json.content ?? []) {
    if (node.type === "heading") {
      commit();
      block.heading = textOf(node);
    } else if (node.type === "paragraph") {
      const value = textOf(node);
      if (value) block.paragraphs.push(value);
    } else if (node.type === "bulletList" || node.type === "orderedList") {
      block.bullets = [
        ...(block.bullets ?? []),
        ...(node.content ?? []).map(textOf).filter(Boolean),
      ];
    }
  }
  commit();
  return blocks.length
    ? blocks
    : [{ paragraphs: ["Replace this paragraph with verified content."] }];
}

export function StructuredContentEditor({
  name,
  initialValue = [
    { paragraphs: ["Replace this paragraph with verified content."] },
  ],
}: {
  name: string;
  initialValue?: readonly StructuredBlock[];
}) {
  const [value, setValue] = useState(JSON.stringify(initialValue));
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit],
    content: tiptapDocument(initialValue),
    onUpdate: ({ editor: current }) => {
      setValue(JSON.stringify(structuredContent(current.getJSON())));
    },
  });

  return (
    <div className="md:col-span-2">
      <Label>Content</Label>
      <div className="border-input bg-background mt-2 rounded-md border">
        <div className="flex flex-wrap gap-1 border-b p-2">
          <Button
            onClick={() =>
              editor?.chain().focus().toggleHeading({ level: 2 }).run()
            }
            size="sm"
            type="button"
            variant={
              editor?.isActive("heading", { level: 2 }) ? "default" : "ghost"
            }
          >
            Heading
          </Button>
          <Button
            onClick={() => editor?.chain().focus().toggleBold().run()}
            size="sm"
            type="button"
            variant={editor?.isActive("bold") ? "default" : "ghost"}
          >
            Bold
          </Button>
          <Button
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            size="sm"
            type="button"
            variant={editor?.isActive("bulletList") ? "default" : "ghost"}
          >
            Bullets
          </Button>
          <Button
            onClick={() => editor?.chain().focus().undo().run()}
            size="sm"
            type="button"
            variant="ghost"
          >
            Undo
          </Button>
          <Button
            onClick={() => editor?.chain().focus().redo().run()}
            size="sm"
            type="button"
            variant="ghost"
          >
            Redo
          </Button>
        </div>
        <EditorContent
          className="prose prose-invert min-h-44 max-w-none px-4 py-3 focus-within:outline-none [&_.ProseMirror]:min-h-36 [&_.ProseMirror]:outline-none"
          editor={editor}
        />
      </div>
      <input name={name} type="hidden" value={value} />
      <p className="text-muted-foreground mt-2 text-xs">
        Headings, paragraphs and lists are stored as sanitized structured
        content. Scripts and raw HTML are never accepted.
      </p>
    </div>
  );
}
