import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
} from "react";
import {
  ClearFormatting,
  Highlight,
  LinkPopover,
  Placeholder,
  StarterKit,
  Subscript,
  Superscript,
  TextAlign,
  TextColor,
  TextStyle,
  Typography,
  UniqueID,
} from "@domternal/core";
import {
  Domternal,
  DomternalBubbleMenu,
  DomternalEmojiPicker,
  DomternalToolbar,
  EditorProvider,
  useEditor,
} from "@domternal/react";
import {
  BlockContextMenu,
  BlockHandle,
  SlashCommand,
} from "@domternal/extension-block-controls";
import { CodeBlockLowlight } from "@domternal/extension-code-block-lowlight";
import { Details, DetailsContent, DetailsSummary } from "@domternal/extension-details";
import {
  Emoji,
  createEmojiSuggestionRenderer,
  emojis,
} from "@domternal/extension-emoji";
import { Image } from "@domternal/extension-image";
import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from "@domternal/extension-table";
import { TextSelection } from "@domternal/pm/state";
import { common, createLowlight } from "lowlight";
import {
  Ellipsis,
  Hash,
  Ruler,
} from "lucide-react";
import { useAppStore } from "@/stores/useAppStore";
import { useToast } from "@/stores/useToast";
import type { Block } from "@/types";
import type { EditorHost } from "@/lib/editor/host";
import { EMPTY_SNAPSHOT, type EditorSnapshot } from "@/lib/editor/snapshot";
import { DomternalHost, posToTextOffset, textOffsetToPos } from "@/lib/editor/domternal/adapter";
import { blocksToHtml } from "@/lib/editor/domternal/blocks";
import { registerActiveEditor } from "@/lib/editor/domternal/bridge";
import { EINNOTE_I18N } from "@/lib/editor/domternal/i18n";
import { Callout } from "@/lib/editor/domternal/extensions/Callout";
import { InlineIcon } from "@/lib/editor/domternal/extensions/InlineIcon";
import { EinnoteActions } from "@/lib/editor/domternal/extensions/EinnoteActions";
import { BlockIdentity } from "@/lib/editor/domternal/extensions/BlockIdentity";
import { EinnoteSyntax } from "@/lib/editor/domternal/extensions/EinnoteSyntax";
import { TaskItemBlockId } from "@/lib/editor/domternal/extensions/TaskItemBlockId";
import { TestMode, testModePluginKey, type TestModeStateRef } from "@/lib/editor/domternal/extensions/TestMode";
import { DOMTERNAL_ICONS } from "@/lib/editor/domternal/domternalIcons";
import {
  EINNOTE_COMPACT_TOOLBAR_ROWS,
  EINNOTE_TOOLBAR_ROWS,
  structureToolbar,
  toolbarLayoutOf,
} from "@/lib/editor/domternal/toolbarLayout";
import "@/lib/editor/domternal/domternal.css";
import { InsertPromptDialog, type InsertPromptKind } from "@/components/editor/InsertPromptDialog";
import { Palette } from "@/components/commands/Palette";
import { FindReplace } from "@/components/editor/FindReplace";
import { IconPickerModal } from "@/components/editor/IconPickerModal";
import { MoreToolsPopover } from "@/components/editor/MoreToolsPopover";
import { NotePicker } from "@/components/note/NotePicker";
import type { Command, CommandContext } from "@/lib/commands/registry";
import { normalizeTitle, resolveLink, type NoteRef } from "@/lib/links/notes";
import { useMediaQuery } from "@/lib/useMediaQuery";
import {
  activeTagQuery,
  rankTags,
  type TagCount,
} from "@/lib/editor/tags";

const NOTELINK_PATTERN = /\[\[([^[\]\n]{1,160})\]\]/g;
const lowlight = createLowlight(common);

const BUBBLE_CONTEXTS = {
  text: [
    "bold",
    "italic",
    "underline",
    "strike",
    "code",
    "highlight",
    "link",
  ],
  link: ["link"],
  image: ["imageAlignLeft", "imageAlignCenter", "imageAlignRight", "editImage", "deleteImage"],
  table: true as const,
};

/** Ce que la fiche peut demander à l’éditeur sans le connaître. */
export type NoteEditorHandle = {
  /** ouvre le sélecteur de note et écrit `[[Titre]]` au curseur */
  link: () => void;
  /** ouvre la barre chercher/remplacer dans la note */
  find: (mode?: "find"|"replace") => void;
};

export function NoteEditor({
  blocks,
  onChange,
  markers,
  onBadgeClick,
  onAsk,
  onFiche,
  onToggleReading,
  reading = false,
  testMode = false,
  testRevealed = false,
  onTestMaskCountChange,
  activeBlockId,
  onBlockFocus,
  notes = [],
  noteId,
  tags = [],
  onOpenNote,
  onCreateNote,
  ref,
}: {
  blocks: Block[];
  onChange: (blocks: Block[]) => void;
  markers: Map<string, number[]>;
  onBadgeClick: (blockId: string) => void;
  onAsk: (payload: { blockId: string; text: string }) => void;
  onFiche?: () => void;
  onToggleReading?: () => void;
  reading?: boolean;
  testMode?: boolean;
  testRevealed?: boolean;
  onTestMaskCountChange?: (count: number) => void;
  activeBlockId?: string | null;
  onBlockFocus?: (blockId: string) => void;
  notes?: NoteRef[];
  noteId?: string;
  tags?: TagCount[];
  onOpenNote?: (note: NoteRef) => void;
  onCreateNote?: (title: string) => NoteRef | undefined;
  ref?: Ref<NoteEditorHandle>;
}) {
  const toast = useToast((s) => s.show);
  const notePaper = useAppStore((s) => s.settings.notePaper);
  const setNotePaper = useAppStore((s) => s.setNotePaper);
  const compactToolbar = useMediaQuery("(max-width: 767px)");
  const toolbarRows = compactToolbar ? EINNOTE_COMPACT_TOOLBAR_ROWS : EINNOTE_TOOLBAR_ROWS;
  const toolbarLayout = useMemo(() => toolbarLayoutOf(toolbarRows), [toolbarRows]);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [insertPrompt, setInsertPrompt] = useState<InsertPromptKind | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [findMode, setFindMode] = useState<"find"|"replace">("find");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteMode, setPaletteMode] = useState<"run"|"add"|"insert">("run");
  const [linkOpen, setLinkOpen] = useState(false);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [tick, setTick] = useState(0);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const [maskedOverlays, setMaskedOverlays] = useState<
    { key: string; top: number; left: number; height: number }[]
  >([]);
  const testModeRef = useRef<TestModeStateRef>({
    testMode,
    testRevealed,
    revealedIds,
  });
  testModeRef.current = { testMode, testRevealed, revealedIds };
  const [tagMenu, setTagMenu] = useState<{ start: number; query: string } | null>(null);
  const [tagCursor, setTagCursor] = useState(0);

  const sheetRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const moreToolsTriggerRef = useRef<HTMLButtonElement>(null);
  const hostRef = useRef<DomternalHost | null>(null);
  const [host, setHost] = useState<EditorHost | null>(null);

  const saveTimer = useRef<number | null>(null);
  const pendingBlocks = useRef<Block[] | null>(null);
  const tagMenuRef = useRef<{ start: number; query: string } | null>(null);
  const paletteCaretRef = useRef<number | null>(null);
  const paletteLinkRef = useRef<HTMLElement | null>(null);
  const linkInsertAtRef = useRef<number | null>(null);
  /* D’où vient le sélecteur d’icône : du catalogue (il rend alors le focus
     à son déclencheur) ou de la barre et du menu « / » de l’éditeur (à la
     note). */
  const iconPickerFromCatalogueRef = useRef(false);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const markersRef = useRef(markers);
  markersRef.current = markers;
  const onBadgeClickRef = useRef(onBadgeClick);
  onBadgeClickRef.current = onBadgeClick;
  const onAskRef = useRef(onAsk);
  onAskRef.current = onAsk;
  const onBlockFocusRef = useRef(onBlockFocus);
  onBlockFocusRef.current = onBlockFocus;
  const onOpenNoteRef = useRef(onOpenNote);
  onOpenNoteRef.current = onOpenNote;
  const notesRef = useRef(notes);
  notesRef.current = notes;

  const titleIndex = useMemo(
    () => new Set(notes.map((note) => normalizeTitle(note.title))),
    [notes],
  );
  const titleIndexRef = useRef(titleIndex);
  titleIndexRef.current = titleIndex;
  const noteExistsRef = useRef((title: string) =>
    titleIndexRef.current.has(normalizeTitle(title)),
  );
  const onOpenNoteTitleRef = useRef((title: string) => {
    const found = resolveLink(title, notesRef.current);
    if (found) onOpenNoteRef.current?.(found);
    else toast(`Aucune note ne porte « ${title} »`);
  });

  /* Contenu initial converti une seule fois pour cette instance (Editor.tsx
     change la prop `key` via `editorEpoch` lors d’un rechargement explicite). */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initialHtml = useMemo(() => blocksToHtml(blocks), []);

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        codeBlock: false,
        heading: { levels: [1, 2, 3, 4] },
        /* La ligne de tâche vient juste après, avec son identifiant dans le
           DOM (`TaskItemBlockId`). Elle doit suivre le kit immédiatement. */
        taskItem: false,
        trailingNode: {
          notAfter: [
            "paragraph",
            "heading",
            "bulletList",
            "orderedList",
            "taskList",
            "blockquote",
          ],
        },
      }),
      TaskItemBlockId,
      TextStyle,
      TextColor,
      Highlight,
      Subscript,
      Superscript,
      TextAlign.configure({ types: ["heading", "paragraph", "blockquote"] }),
      ClearFormatting,
      Typography,
      Placeholder.configure({
        placeholder: "Entrez un / pour insérer un bloc ou commencez à taper",
      }),
      UniqueID.configure({
        attributeName: "data-block-id",
        types: [
          "paragraph",
          "heading",
          "blockquote",
          "codeBlock",
          "listItem",
          "taskItem",
          "image",
          "horizontalRule",
          "table",
          "callout",
          "details",
        ],
        generateID: () => crypto.randomUUID().slice(0, 8),
      }),
      /* Juste après UniqueID : un bloc garde son identifiant quand on le
         transforme (paragraphe → puce, case à cocher, citation, et retour). */
      BlockIdentity.configure({ attributeName: "data-block-id" }),
      CodeBlockLowlight.configure({ lowlight }),
      Table,
      TableRow,
      TableCell,
      TableHeader,
      Details,
      DetailsSummary,
      DetailsContent,
      Image.configure({ allowBase64: true }),
      Emoji.configure({
        emojis,
        enableEmoticons: true,
        suggestion: {
          render: createEmojiSuggestionRenderer(),
        },
      }),
      LinkPopover,
      /* Chaque item de liste possède son propre contrôle, aligné dans la
         gouttière et non sur son marqueur. Le clavier offre la même action
         sans exiger de glisser-déposer au doigt ou à la souris. */
      BlockHandle.configure({ nested: true }),
      BlockContextMenu,
      SlashCommand.configure({ icons: DOMTERNAL_ICONS }),
      Callout,
      InlineIcon,
      EinnoteActions,
      EinnoteSyntax.configure({
        noteExistsRef,
        onOpenNoteTitleRef,
      }),
      TestMode.configure({
        stateRef: testModeRef,
      }),
    ],
    [],
  );

  const syncTagMenu = useCallback(
    (next: { start: number; query: string } | null) => {
      const current = tagMenuRef.current;
      if (!next) {
        if (!current) return;
        tagMenuRef.current = null;
        setTagMenu(null);
        return;
      }
      if (current && current.start === next.start && current.query === next.query) {
        return;
      }
      if (!current || current.query !== next.query) setTagCursor(0);
      tagMenuRef.current = next;
      setTagMenu(next);
    },
    [],
  );

  const computeTagMenuFromEditor = useCallback(
    (ed: NonNullable<typeof editor>) => {
      const { doc, selection } = ed.state;
      const { $from } = selection;
      const blockStart = $from.start($from.depth);
      const beforeText = doc.textBetween(blockStart, $from.pos, "\n");
      const typed = activeTagQuery(beforeText);
      if (!typed) {
        syncTagMenu(null);
        return;
      }
      const absStart = posToTextOffset(doc, blockStart + typed.start);
      syncTagMenu({ start: absStart, query: typed.query });
    },
    [syncTagMenu],
  );

  const { editor } = useEditor({
    extensions,
    content: initialHtml,
    editable: !reading,
    i18n: EINNOTE_I18N,
    immediatelyRender: true,
    onCreate: (created) => {
      created.view.dom.setAttribute("spellcheck", "true");
      created.view.dom.setAttribute("aria-label", "Contenu de la note");
      const nextHost = new DomternalHost(created, () => {
        setTick((v) => v + 1);
      });
      hostRef.current = nextHost;
      setHost(nextHost);
      registerActiveEditor(created, nextHost);
    },
    onUpdate: ({ editor: updated }) => {
      const currentHost = hostRef.current;
      if (currentHost) {
        pendingBlocks.current = currentHost.blocks();
        if (saveTimer.current) window.clearTimeout(saveTimer.current);
        saveTimer.current = window.setTimeout(() => {
          const snapshotBlocks = currentHost.blocks();
          pendingBlocks.current = null;
          onChangeRef.current(snapshotBlocks);
        }, 350);
      }
      computeTagMenuFromEditor(updated);
      setTick((value) => value + 1);
    },
    onSelectionChange: ({ editor: updated }) => {
      computeTagMenuFromEditor(updated);
      const id = hostRef.current?.attrs().id;
      if (id) onBlockFocusRef.current?.(id);
      setTick((value) => value + 1);
    },
    onDestroy: () => {
      if (hostRef.current && !editor?.isDestroyed) {
        pendingBlocks.current = hostRef.current.blocks();
      }
      hostRef.current = null;
      registerActiveEditor(null, null);
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.setEditable(!reading);
  }, [editor, reading]);

  /* Nomme les groupes de la barre et marque la rupture entre deux rangées
     (voir `toolbarLayout.ts`). Domternal dessine ses groupes une fois
     l’éditeur prêt et les redessine quand la disposition change : on repasse
     après chaque changement, avant l’affichage. */
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!editor || reading || !bar) return;
    structureToolbar(bar, toolbarRows);
    const observer = new MutationObserver(() => structureToolbar(bar, toolbarRows));
    observer.observe(bar, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [editor, reading, toolbarRows]);

  /* Masque le menu contextuel de bloc fermé de l’arbre d’accessibilité */
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const dmEditor = editor.view.dom.closest(".dm-editor");
    if (!dmEditor) return;
    const sync = () => {
      dmEditor.querySelectorAll<HTMLElement>(".dm-block-context-menu").forEach((menu) => {
        const isOpen = menu.hasAttribute("data-show");
        menu.hidden = !isOpen;
        if (isOpen) menu.removeAttribute("aria-hidden");
        else menu.setAttribute("aria-hidden", "true");
      });
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(dmEditor, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-show"],
    });
    return () => observer.disconnect();
  }, [editor]);

  /* Enregistrement de sécurité au démontage */
  useEffect(() => {
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      const pending = pendingBlocks.current;
      pendingBlocks.current = null;
      if (pending) onChangeRef.current(pending);
      registerActiveEditor(null, null);
    };
  }, []);

  const askFromSelection = useCallback(() => {
    const currentHost = hostRef.current;
    if (!currentHost) return;
    const text = currentHost.selectedText();
    const blockId = currentHost.attrs().id;
    if (!text || !blockId) {
      toast("Sélectionnez d’abord un passage");
      return;
    }
    onAskRef.current({ blockId, text });
  }, [toast]);

  /* Écouteurs des événements émis par les barres Domternal & extensions */
  useEffect(() => {
    if (!editor) return;

    const onOpenNoteLink = () => {
      linkInsertAtRef.current = hostRef.current?.selectionOffsets().from ?? null;
      setLinkOpen(true);
    };
    const onAskQuestion = () => askFromSelection();
    const onOpenFind = () => {
      setFindMode("find");
      setFindOpen(true);
    };
    const onOpenIconPicker = () => {
      iconPickerFromCatalogueRef.current = false;
      setIconPickerOpen(true);
    };

    editor.on("openNoteLink", onOpenNoteLink);
    editor.on("askQuestion", onAskQuestion);
    editor.on("openFind", onOpenFind);
    editor.on("openIconPicker", onOpenIconPicker);

    return () => {
      editor.off("openNoteLink", onOpenNoteLink);
      editor.off("askQuestion", onAskQuestion);
      editor.off("openFind", onOpenFind);
      editor.off("openIconPicker", onOpenIconPicker);
    };
  }, [editor, askFromSelection]);

  /* Réinitialise les révélations individuelles quand on quitte le mode test */
  useEffect(() => {
    if (!testMode || testRevealed) {
      setRevealedIds(new Set());
    }
  }, [testMode, testRevealed]);

  /* Les popovers de lien et d’image de Domternal s’ancrent sur la sélection :
     hors de l’écran (note défilée), ils resteraient invisibles. On ramène donc
     le curseur à l’écran d’abord — sans toucher au focus, que le popover prend
     lui-même à son ouverture. */
  const revealSelection = useCallback(() => {
    if (!editor || editor.isDestroyed) return;
    const dom = editor.view.domAtPos(editor.state.selection.from);
    const element: HTMLElement | null =
      dom.node.nodeType === Node.TEXT_NODE
        ? dom.node.parentElement
        : (dom.node as HTMLElement);
    if (element && typeof element.scrollIntoView === "function") {
      element.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    }
  }, [editor]);

  const exportSelection = useCallback(() => {
    const currentHost = hostRef.current;
    if (!currentHost) return;
    const selected = currentHost.selectedText().trim();
    const content = selected || currentHost.text().trim();
    if (!content) {
      toast("Aucun texte à exporter");
      return;
    }
    const blob = new Blob([content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = selected ? "selection.md" : "extrait-note.md";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast(selected ? "Sélection exportée" : "Extrait exporté", "accent");
  }, [toast]);

  /* Mode test accessible : synchronise les décorations ProseMirror et mesure les repères « Réponse masquée ». */
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    testModeRef.current = { testMode, testRevealed, revealedIds };
    editor.view.dispatch(editor.state.tr.setMeta(testModePluginKey, { refresh: true }));

    const dom = editor.view.dom;
    const allInertCandidates = Array.from(
      dom.querySelectorAll<HTMLElement>("[data-test-masked], [inert]"),
    );
    allInertCandidates.forEach((node) => {
      const shouldBeInert =
        testMode &&
        node.getAttribute("data-test-masked") === "true" &&
        node.getAttribute("data-test-revealed") !== "true";
      node.inert = shouldBeInert;
    });
    const maskedNodes = Array.from(
      dom.querySelectorAll<HTMLElement>('[data-test-masked="true"]:not([data-test-revealed="true"])'),
    );
    const sheetRect = sheetRef.current?.getBoundingClientRect();
    const overlays: { key: string; top: number; left: number; height: number }[] = [];

    maskedNodes.forEach((node, index) => {
      const key =
        node.getAttribute("data-test-key") ||
        node.getAttribute("data-block-id") ||
        `detail-${index}`;
      if (sheetRect) {
        const rect = node.getBoundingClientRect();
        overlays.push({
          key,
          top: Math.max(0, rect.top - sheetRect.top),
          left: Math.max(0, rect.left - sheetRect.left),
          height: rect.height,
        });
      }
    });

    setMaskedOverlays(testMode ? overlays : []);
    onTestMaskCountChange?.(testMode ? maskedNodes.length : 0);
  }, [editor, testMode, testRevealed, revealedIds, tick, onTestMaskCountChange]);

  /* Raccourcis clavier globaux dans la note (Ctrl+F, Ctrl+K, Shift+Ctrl+V, Alt+Q, Ctrl+Shift+H, Ctrl+Shift+E) */
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea")) return;
      if (event.key === "Tab" && !editor.isEditable) return;
      if (event.key === "Tab" && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if (tagMenuRef.current || hostRef.current?.inTable()) return;
        const attrs = hostRef.current?.attrs();
        if (!attrs || !(attrs.bullet || attrs.ordered || attrs.task)) return;
        const delta = event.shiftKey ? -1 : 1;
        if ((delta > 0 && attrs.indent >= 3) || (delta < 0 && attrs.indent <= 0)) return;
        if (hostRef.current?.changeIndent(delta)) event.preventDefault();
        return;
      }
      if (
        (event.metaKey || event.ctrlKey) &&
        event.shiftKey &&
        (event.key === "ArrowUp" || event.key === "ArrowDown")
      ) {
        event.preventDefault();
        hostRef.current?.moveBlock(event.key === "ArrowUp" ? -1 : 1);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        setFindMode("find");
        setFindOpen(true);
        return;
      }
      if ((event.altKey || (event.shiftKey && (event.metaKey || event.ctrlKey))) && event.key.toLowerCase() === "q") {
        event.preventDefault();
        askFromSelection();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "h") {
        event.preventDefault();
        hostRef.current?.highlight("#f6e3a1");
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "e") {
        event.preventDefault();
        exportSelection();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "v") {
        event.preventDefault();
        void navigator.clipboard
          ?.readText()
          .then((text) => {
            if (!text) return;
            const { from, to } = editor.state.selection;
            editor.view.dispatch(
              editor.state.tr.insertText(text.replace(/\r/g, ""), from, to),
            );
          })
          .catch(() => toast("Collage sans format impossible sur ce navigateur"));
      }
    };

    dom.addEventListener("keydown", onKeyDown);
    return () => dom.removeEventListener("keydown", onKeyDown);
  }, [editor, toast, askFromSelection, exportSelection]);

  const openPalette = useCallback(
    (mode: "run"|"add"|"insert" = "run") => {
      paletteCaretRef.current = host?.selectionOffsets().from ?? null;
      const selection = window.getSelection();
      const dom = editor?.view.dom;
      paletteLinkRef.current =
        selection?.anchorNode && dom?.contains(selection.anchorNode)
          ? (selection.anchorNode.nodeType === Node.ELEMENT_NODE
              ? (selection.anchorNode as HTMLElement)
              : selection.anchorNode.parentElement
            )?.closest("[data-note-link], .note-link, .note-link--broken") ?? null
          : null;
      setPaletteMode(mode);
      setPaletteOpen(true);
    },
    [editor, host],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      if (reading) return;
      event.preventDefault();
      openPalette("run");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [reading, openPalette]);

  /* Snapshot d’état exposé à la Palette et à FindReplace */
  const snapshot: EditorSnapshot = (() => {
    if (!host) return EMPTY_SNAPSHOT;
    const attrs = host.attrs();
    return {
      kind: attrs.kind,
      marks: {
        bold: host.isMarkActive("bold"),
        italic: host.isMarkActive("italic"),
        underline: host.isMarkActive("underline"),
        strike: host.isMarkActive("strike"),
        code: host.isMarkActive("code"),
        highlight: host.isMarkActive("highlight"),
        link: host.isMarkActive("link"),
        superscript: host.isMarkActive("superscript"),
        subscript: host.isMarkActive("subscript"),
      },
      bullet: attrs.bullet,
      ordered: attrs.ordered,
      task: attrs.task,
      checked: attrs.checked,
      marked: attrs.marked,
      indent: attrs.indent,
      align: attrs.align,
      words: host.words(),
      color: host.currentColor(),
      inTable: host.inTable(),
    };
  })();

  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  /* Liens de note */
  const insertLink = useCallback(
    (note: NoteRef) => {
      if (!host) return;
      const at = linkInsertAtRef.current;
      if (at !== null) host.insertText(at, `[[${note.title}]] `);
      else host.insertText(`[[${note.title}]] `);
      linkInsertAtRef.current = null;
      setLinkOpen(false);
    },
    [host],
  );

  useImperativeHandle(
    ref,
    () => ({
      link: () => setLinkOpen(true),
      find: (mode = "find") => {
        setFindMode(mode === "replace" ? "replace" : "find");
        setFindOpen(true);
      },
    }),
    [],
  );

  /* Autocomplétion des #étiquettes */
  const tagSuggestions = useMemo(
    () => (tagMenu ? rankTags(tags, tagMenu.query) : []),
    [tagMenu, tags],
  );

  const closeTagMenu = useCallback(() => {
    tagMenuRef.current = null;
    setTagMenu(null);
    setTagCursor(0);
  }, []);

  const chooseTag = useCallback(
    (tag: TagCount) => {
      const menu = tagMenuRef.current;
      if (!editor || !menu) return;
      const { doc } = editor.state;
      const pmStart = textOffsetToPos(doc, menu.start);
      const tailText = doc.textBetween(
        pmStart,
        Math.min(doc.content.size, pmStart + 64),
        "\n",
      );
      const tail = /^#[\p{L}\p{N}_/-]*/u.exec(tailText);
      const pmEnd = pmStart + (tail ? tail[0].length : 1);
      const tr = editor.state.tr.insertText(`#${tag.name} `, pmStart, pmEnd);
      editor.view.dispatch(tr);
      editor.commands.focus();
      closeTagMenu();
    },
    [editor, closeTagMenu],
  );

  useEffect(() => {
    if (!editor || !tagMenu || tagSuggestions.length === 0) return;
    const dom = editor.view.dom;
    const last = tagSuggestions.length - 1;

    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        const down = event.key === "ArrowDown";
        setTagCursor((index) =>
          down ? (index >= last ? 0 : index + 1) : index <= 0 ? last : index - 1,
        );
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        chooseTag(tagSuggestions[Math.min(tagCursor, last)]);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeTagMenu();
      }
    };

    dom.addEventListener("keydown", onKey, true);
    return () => dom.removeEventListener("keydown", onKey, true);
  }, [editor, tagMenu, tagSuggestions, tagCursor, chooseTag, closeTagMenu]);

  const runCommand = useCallback(
    (command: Command) => {
      if (!host) return;
      const context: CommandContext = {
        editor: host,
        snapshot: snapshotRef.current,
        toast,
        find: (mode = "find") => {
          setFindMode(mode);
          setFindOpen(true);
        },
        fiche: () => onFiche?.(),
        reading: () => onToggleReading?.(),
        link: () => {
          linkInsertAtRef.current = host.selectionOffsets().from;
          setLinkOpen(true);
        },
        openLinkAtCursor: () => {
          const cursor = paletteCaretRef.current;
          const offsets =
            cursor === null ? host.selectionOffsets() : { from: cursor, to: cursor };
          const selectedLink = paletteLinkRef.current;
          paletteLinkRef.current = null;
          const selectedTitle = selectedLink?.isConnected
            ? selectedLink.textContent?.match(/\[\[([^\]]+)\]\]/)?.[1]?.trim()
            : undefined;
          if (selectedTitle) {
            const found = resolveLink(selectedTitle, notesRef.current);
            if (found) onOpenNoteRef.current?.(found);
            else toast(`Aucune note ne porte « ${selectedTitle} »`);
            return;
          }
          const fullText = host.text();
          NOTELINK_PATTERN.lastIndex = 0;
          let match: RegExpExecArray | null;
          while ((match = NOTELINK_PATTERN.exec(fullText)) !== null) {
            if (
              offsets.from < match.index ||
              offsets.from > match.index + match[0].length
            ) {
              continue;
            }
            const title = match[1].trim();
            const found = resolveLink(title, notesRef.current);
            if (found) onOpenNoteRef.current?.(found);
            else toast(`Aucune note ne porte « ${title} »`);
            return;
          }
          toast("Aucun renvoi sous le curseur");
        },
      };
      command.run(context);
      onChangeRef.current(host.blocks());
    },
    [host, onFiche, onToggleReading, toast],
  );

  /* Renvois morts annoncés aux lecteurs d’écran */
  const deadLinks = useMemo(() => {
    if (!host) return [] as string[];
    const titles = new Set<string>();
    const fullText = host.text();
    NOTELINK_PATTERN.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = NOTELINK_PATTERN.exec(fullText)) !== null) {
      const title = match[1].trim();
      if (title && !titleIndexRef.current.has(normalizeTitle(title))) {
        titles.add(title);
      }
    }
    return [...titles];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host, tick, titleIndex]);

  /* Position du menu d’étiquettes sous le curseur */
  const tagMenuBox = useMemo(() => {
    if (!tagMenu || !editor || !sheetRef.current) return null;
    try {
      const pos = textOffsetToPos(editor.state.doc, tagMenu.start);
      const coords = editor.view.coordsAtPos(pos);
      const sheetRect = sheetRef.current.getBoundingClientRect();
      return {
        top: Math.max(8, coords.bottom - sheetRect.top + 6),
        left: Math.max(12, coords.left - sheetRect.left),
      };
    } catch {
      return { top: 28, left: 24 };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tagMenu, editor, tick]);

  /* Pastilles Cornell dans la gouttière gauche des blocs */
  const badges = useMemo(() => {
    if (!editor || !sheetRef.current || markersRef.current.size === 0) {
      return [] as { blockId: string; numbers: number[]; count: number; top: number }[];
    }
    const sheetRect = sheetRef.current.getBoundingClientRect();
    const out: { blockId: string; numbers: number[]; count: number; top: number }[] = [];
    const seen = new Set<string>();
    const elements = editor.view.dom.querySelectorAll<HTMLElement>("[data-block-id]");
    elements.forEach((el) => {
      const blockId = el.getAttribute("data-block-id");
      if (!blockId || seen.has(blockId)) return;
      const numbers = markersRef.current.get(blockId);
      if (!numbers || numbers.length === 0) return;
      seen.add(blockId);
      const rect = el.getBoundingClientRect();
      out.push({
        blockId,
        numbers,
        count: numbers.length,
        top: Math.max(0, rect.top - sheetRect.top),
      });
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, tick, markers]);

  return (
    <EditorProvider editor={editor}>
      <div className="note-editor einnote-editor-shell">
        {!reading && (
          <div className="editor-bar einnote-toolbar-sticky" ref={barRef}>
            <DomternalToolbar icons={DOMTERNAL_ICONS} layout={toolbarLayout} />
            <MoreToolsPopover
              host={host}
              triggerRef={moreToolsTriggerRef}
              onAskQuestion={askFromSelection}
              onOpenFind={() => {
                setFindMode("find");
                setFindOpen(true);
              }}
              onOpenNoteLink={() => {
                linkInsertAtRef.current = hostRef.current?.selectionOffsets().from ?? null;
                setLinkOpen(true);
              }}
              onOpenIconPicker={() => {
                iconPickerFromCatalogueRef.current = true;
                setIconPickerOpen(true);
              }}
              onInsertTable={() =>
                editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
              }
              onInsertImage={() => {
                revealSelection();
                editor?.emit("insertImage", {});
              }}
              onInsertLink={() => {
                revealSelection();
                editor?.emit("linkEdit", {});
              }}
              onToggleCallout={() => editor?.chain().focus().toggleCallout().run()}
              onToggleAccordion={() => {
                if (!editor) return;
                if (editor.isActive("details")) editor.chain().focus().unsetDetails().run();
                else editor.chain().focus().setDetails().run();
              }}
              onToggleCodeBlock={() => {
                if (!editor) return;
                editor.chain().focus().toggleCodeBlock().run();
              }}
              onInsertFormula={() => setInsertPrompt("formula")}
              onInsertFootnote={() => setInsertPrompt("footnote")}
              onExportSelection={exportSelection}
            />
          </div>
        )}

        {/* Formule et note de bas de page : un vrai dialogue, fermé après
            l’insertion — le focus reste alors dans la note. */}
        {!reading && insertPrompt && (
          <InsertPromptDialog
            key={insertPrompt}
            kind={insertPrompt}
            returnFocusTo={moreToolsTriggerRef}
            onClose={() => setInsertPrompt(null)}
            onSubmit={(value) => {
              if (!editor) return;
              const content =
                insertPrompt === "formula" ? `$$${value}$$` : ` [^${value}]`;
              /* Après la sélection (ou au curseur) : le passage choisi reste en
                 place et le curseur se retrouve après l’insertion. Du texte
                 brut, par une transaction ProseMirror directe — la chaîne de
                 Domterminal promet `setSelection` dans ses types sans le
                 fournir à l’exécution, et une commande absente y annule tout,
                 sans bruit. */
              const tr = editor.state.tr;
              tr.setSelection(
                TextSelection.near(tr.doc.resolve(editor.state.selection.to)),
              );
              tr.insertText(content);
              editor.view.dispatch(tr);
              hostRef.current?.focus();
              setInsertPrompt(null);
            }}
          />
        )}

        <NotePicker
          open={linkOpen}
          onClose={() => setLinkOpen(false)}
          notes={notes}
          currentId={noteId}
          onPick={insertLink}
          onCreate={
            onCreateNote
              ? (title) => {
                  const created = onCreateNote(title);
                  if (created) insertLink(created);
                  else setLinkOpen(false);
                }
              : undefined
          }
        />

        <IconPickerModal
          editor={editor}
          open={iconPickerOpen}
          onClose={() => setIconPickerOpen(false)}
          /* En annulant, le focus revient à ce qui a ouvert le sélecteur. Le
             déclencheur manque en mode lecture (la barre n’y est plus) : la
             note le reçoit alors. */
          returnFocusTo={() => {
            const trigger = moreToolsTriggerRef.current;
            if (iconPickerFromCatalogueRef.current && trigger) trigger.focus();
            else hostRef.current?.focus();
          }}
        />

        <FindReplace
          host={host}
          version={tick}
          open={findOpen}
          onClose={() => setFindOpen(false)}
          onDone={() => host && onChangeRef.current(host.blocks())}
          focusField={findMode === "replace" ? "replacement" : "query"}
        />

        <Palette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          snapshot={snapshot}
          mode={paletteMode}
          title={
            paletteMode === "add"
              ? "Ajouter un geste au pupitre"
              : paletteMode === "insert"
                ? "Insérer"
                : undefined
          }
          onRun={runCommand}
          returnFocusTo={() => hostRef.current?.focus()}
        />

        <p className="sr-only" role="status" aria-live="polite">
          {deadLinks.length === 0
            ? ""
            : deadLinks.length === 1
              ? `Un renvoi mort : « ${deadLinks[0]} » ne correspond à aucune note.`
              : `${deadLinks.length} renvois morts, dont « ${deadLinks[0]} ».`}
        </p>

        {/* Ces composants sont adoptés par Domternal et déplacés dans
            `.dm-editor`. Ils doivent rester montés en mode lecture : React ne
            peut pas démonter un nœud que Domternal a sorti de son parent React.
            Hors de la feuille, leurs repositionnements n’invalident pas non
            plus les insertions React des masques ou des pastilles. */}
        <DomternalBubbleMenu contexts={BUBBLE_CONTEXTS} icons={DOMTERNAL_ICONS} />
        <DomternalEmojiPicker emojis={emojis} />

        <div className="note-sheet einnote-editor-surface" ref={sheetRef}>
          <div
            className="note-prose"
            data-test-mode={testMode ? "true" : undefined}
            data-active-block={activeBlockId ?? undefined}
          >
            <Domternal.Content />
          </div>

          {testMode && maskedOverlays.length > 0 && (
            <div className="einnote-test-masks" aria-label="Réponses masquées">
              {maskedOverlays.map((item) => (
                <div
                  key={item.key}
                  className="einnote-test-mask"
                  style={{
                    top: item.top,
                    left: item.left,
                    minHeight: Math.max(32, item.height),
                  }}
                >
                  <span className="text-[12.5px] font-medium text-muted">
                    Réponse masquée
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedIds((prev) => {
                        const next = new Set(prev);
                        next.add(item.key);
                        return next;
                      })
                    }
                    className="rounded-rect border border-line bg-surface px-2.5 py-1 text-[12px] font-semibold text-accent-ink hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    Afficher la réponse
                  </button>
                </div>
              ))}
            </div>
          )}

          {badges.map((badge) => (
            <button
              key={badge.blockId}
              type="button"
              onClick={() => onBadgeClickRef.current(badge.blockId)}
              style={{ top: badge.top }}
              className="gutter-badge"
              aria-label={
                badge.count === 1
                  ? `Question ${badge.numbers[0]} sur ce bloc`
                  : `Questions ${badge.numbers.join(", ")} sur ce bloc`
              }
            >
              Q{badge.numbers[0]}
              {badge.count > 1 && (
                <span className="ml-0.5 text-[10px] opacity-80">+{badge.count - 1}</span>
              )}
            </button>
          ))}

          {tagMenu && (
            <div
              className="tag-menu"
              role="listbox"
              aria-label="Étiquettes disponibles"
              style={tagMenuBox ? { top: tagMenuBox.top, left: tagMenuBox.left } : undefined}
            >
              {tagSuggestions.length === 0 ? (
                <p className="tag-menu-empty">
                  Aucune étiquette pour l’instant. Écrivez <b>#idée</b> puis une espace :
                  elle entrera dans la base et sera proposée les fois suivantes.
                </p>
              ) : (
                tagSuggestions.map((tag, index) => (
                  <button
                    key={tag.key}
                    type="button"
                    role="option"
                    aria-selected={index === tagCursor}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => chooseTag(tag)}
                    className={`tag-menu-item${index === tagCursor ? " is-active" : ""}`}
                  >
                    <Hash size={14} aria-hidden="true" />
                    <span className="truncate">{tag.name}</span>
                    <span className="tag-menu-count">
                      {tag.count === 0 ? "—" : tag.count}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {!reading && (
          <button
            type="button"
            onClick={() => editor?.commands.focus("end")}
            className="mt-1 block w-full py-1.5 text-left font-note text-[14.5px] text-muted/75 transition-colors hover:text-ink"
          >
            Entrez un <code className="rounded bg-surface-2 px-1 py-0.5 font-sans text-[12px]">/</code> pour insérer un bloc, ou cliquez pour écrire
          </button>
        )}

        {!reading && (
          <div className="einnote-editor-status">
            <span>
              {snapshot.words} {snapshot.words > 1 ? "mots" : "mot"}
            </span>
            <div className="relative flex items-center gap-3">
              <button
                type="button"
                aria-label="Toutes les commandes"
                onClick={() => openPalette("run")}
                className="transition-colors hover:text-ink"
              >
                Palette <kbd className="rounded border border-line px-1 py-0.5 text-[10px]">⌘K</kbd>
              </button>
              <button
                type="button"
                aria-label="Plus d’options de mise en forme"
                aria-expanded={moreMenuOpen}
                aria-haspopup="menu"
                onClick={() => setMoreMenuOpen((open) => !open)}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-transparent text-muted transition-colors hover:border-line hover:bg-surface-2 hover:text-ink"
              >
                <Ellipsis size={18} />
              </button>
              {moreMenuOpen && (
                <div
                  role="menu"
                  aria-label="Plus d’options de mise en forme"
                  className="absolute bottom-full right-0 z-40 mb-1.5 min-w-[220px] rounded-xl border border-line bg-surface p-1 shadow-xl"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setNotePaper(notePaper === "ruled" ? "plain" : "ruled");
                      setMoreMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-ink transition-colors hover:bg-surface-2"
                  >
                    <span className="flex items-center gap-2">
                      <Ruler size={15} />
                      Papier de la note
                    </span>
                    <span className="text-[11.5px] text-muted">
                      {notePaper === "ruled" ? "Ligné" : "Uni"}
                    </span>
                  </button>
                </div>
              )}
              <span className="hidden sm:inline">Tab / Maj+Tab : niveau · / : insérer</span>
            </div>
          </div>
        )}
      </div>
    </EditorProvider>
  );
}
