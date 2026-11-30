export type ChatRole = "user" | "assistant" | "system";

export type ChatImage = {
  id: string;
  name: string;
  mimeType: string;
  /** Workspace-relative path when persisted */
  path?: string;
  /** data URL for immediate UI preview */
  previewUrl?: string;
  width?: number;
  height?: number;
};

/** Non-image chat uploads (sheets, PDFs, zip, etc.) saved into the workspace. */
export type ChatFile = {
  id: string;
  name: string;
  mimeType: string;
  /** Workspace-relative path when persisted */
  path?: string;
  size?: number;
};

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
  images?: ChatImage[];
  files?: ChatFile[];
};

export type IncomingImage = {
  name: string;
  mimeType: string;
  /** raw base64 without data: prefix */
  data: string;
  width?: number;
  height?: number;
};

export type IncomingFile = {
  name: string;
  mimeType: string;
  /** raw base64 without data: prefix */
  data: string;
};

export type Project = {
  id: string;
  name: string;
  description: string;
  agentId: string | null;
  workspacePath: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  /** Owning customer workspace (SaaS). Missing on legacy projects. */
  orgId?: string;
  createdByUserId?: string;
};

export type FileNode = {
  name: string;
  path: string;
  type: "file" | "dir";
  children?: FileNode[];
};

export type StreamEvent =
  | { type: "status"; status: string }
  | { type: "assistant"; text: string }
  | { type: "thinking"; text: string }
  | { type: "tool"; name: string; detail?: string; status?: string }
  | { type: "terminal"; line: string }
  | {
      type: "image";
      path: string;
      /** Studio URL to preview the generated asset */
      url: string;
      prompt?: string;
      imageCredits?: number;
    }
  | { type: "heartbeat"; t: number }
  | { type: "done"; projectId: string }
  | { type: "error"; message: string; recoverable?: boolean };
