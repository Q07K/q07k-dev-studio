import { createLucideIcon } from "lucide-react";

export {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  BookOpen,
  BookOpenCheck,
  Bookmark,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  CircleUserRound,
  Clock3,
  CodeXml,
  Copy,
  CornerDownLeft,
  CornerDownRight,
  Ellipsis,
  FileClock,
  FileText,
  Files,
  FolderOpen,
  Gauge,
  GitBranch,
  GitCompare,
  Github,
  Globe,
  GripVertical,
  HardDrive,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  History,
  ImagePlus,
  Info,
  Keyboard,
  Lightbulb,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  LoaderCircle,
  LockKeyhole,
  MessageCircleQuestion,
  MessageSquareText,
  MessagesSquare,
  Scan,
  UsersRound,
  Minus,
  Moon,
  Network,
  OctagonX,
  PanelLeft,
  PanelRight,
  PenLine,
  Pencil,
  PencilLine,
  Plus,
  Quote,
  Redo2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Server,
  Settings,
  Sparkles,
  Square,
  SquarePen,
  SquareTerminal,
  Sun,
  Table2,
  Trash2,
  TrendingUp,
  TriangleAlert,
  Type,
  Undo2,
  Upload,
  X,
} from "lucide-react";

// Keep each Studio action independent of the glyph chosen for it.
export {
  BookOpenText as StudyHistoryIcon,
  StickyNote as PassageMemoIcon,
} from "lucide-react";

export const ReturnToAnswerIcon = createLucideIcon("ReturnToAnswer", [
  [
    "path",
    {
      d: "M4 3h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7l-4.2 3a.5.5 0 0 1-.8-.4V5a2 2 0 0 1 2-2ZM6 8h6",
      key: "answer",
    },
  ],
  ["path", { d: "M21 9v6a3 3 0 0 1-3 3H9m3-3-3 3 3 3", key: "return" }],
]);

export const LearningFlowIcon = createLucideIcon("LearningFlow", [
  ["circle", { cx: "5", cy: "5", r: "2.5", key: "start" }],
  ["circle", { cx: "19", cy: "19", r: "2.5", key: "end" }],
  [
    "path",
    { d: "M7.5 5h9a3.5 3.5 0 0 1 0 7h-9a3.5 3.5 0 0 0 0 7h9", key: "trail" },
  ],
]);

export const ExploreNoteIcon = createLucideIcon("ExploreNote", [
  [
    "path",
    {
      d: "M11 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5M2 7h4M2 12h4M2 17h4",
      key: "notebook",
    },
  ],
  ["path", { d: "M11 16V7m0 9c0-7 8-2 8-8.5", key: "branch" }],
  ["circle", { cx: "19", cy: "5", r: "2.5", key: "tip" }],
]);

export const DraftFeedbackIcon = createLucideIcon("DraftFeedback", [
  [
    "path",
    {
      d: "M7 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8l5 5M13 3v5h5M7 8h2",
      key: "draft",
    },
  ],
  [
    "path",
    {
      d: "M12 11.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-6l-4 3v-8.5a2 2 0 0 1 2-2Z",
      key: "comment",
    },
  ],
]);

export const StudyKeywordIcon = createLucideIcon("StudyKeyword", [
  [
    "path",
    {
      d: "M4 3h9l8 8a2 2 0 0 1 0 2.8L14 21a2 2 0 0 1-2.8 0L2 12V5a2 2 0 0 1 2-2Z",
      key: "tag",
    },
  ],
  ["circle", { cx: "7", cy: "8", r: "1.2", key: "hole" }],
  ["path", { d: "m13 9 3 3m-6 0 3 3", key: "text" }],
]);

export const SelfReviewIcon = createLucideIcon("SelfReview", [
  [
    "rect",
    { x: "2", y: "7", width: "17", height: "14", rx: "2.5", key: "card" },
  ],
  ["path", { d: "M6 3h13a3 3 0 0 1 3 3v10", key: "stack" }],
  [
    "path",
    {
      d: "M8.4 12a2.2 2.2 0 1 1 3.4 1.7c-.9.6-1.3.8-1.3 1.6M10.5 18h.01",
      key: "question",
    },
  ],
]);
