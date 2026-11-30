import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import { createNamedWorkspace, projectsIndexPath } from "@/lib/paths";
import type { ChatMessage, Project } from "@/lib/types";

type Store = { projects: Project[] };

async function readStore(): Promise<Store> {
  const file = projectsIndexPath();
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed = JSON.parse(raw) as Store;
    if (!parsed.projects || !Array.isArray(parsed.projects)) {
      return { projects: [] };
    }
    return parsed;
  } catch {
    return { projects: [] };
  }
}

async function writeStore(store: Store) {
  const file = projectsIndexPath();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(tmp, file);
}

export async function listProjects(): Promise<Project[]> {
  const store = await readStore();
  return store.projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function listProjectsForOrg(orgId: string): Promise<Project[]> {
  const store = await readStore();
  return store.projects
    .filter((p) => p.orgId === orgId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function countProjectsForOrg(orgId: string): Promise<number> {
  const store = await readStore();
  return store.projects.filter((p) => p.orgId === orgId).length;
}

export async function getProject(id: string): Promise<Project | null> {
  const store = await readStore();
  return store.projects.find((p) => p.id === id) ?? null;
}

export async function createProject(input: {
  name: string;
  description?: string;
  orgId?: string;
  createdByUserId?: string;
}): Promise<Project> {
  const id = nanoid(12);
  const now = new Date().toISOString();
  const name = input.name.trim();
  // Human-readable folder on Desktop: ~/Desktop/Forge/<Project Name>
  const workspacePath = createNamedWorkspace(name);

  const readme = `# ${name}

Built with Forge. This folder lives on your Desktop under **Forge**.

Chat with your project agent to create and edit files here.
`;
  await fs.writeFile(path.join(workspacePath, "README.md"), readme, "utf8");

  const project: Project = {
    id,
    name,
    description: (input.description ?? "").trim(),
    agentId: null,
    workspacePath,
    createdAt: now,
    updatedAt: now,
    orgId: input.orgId,
    createdByUserId: input.createdByUserId,
    messages: [
      {
        id: nanoid(10),
        role: "system",
        content: `Project ready at ${workspacePath}. Describe what you want to build — your dedicated agent will create files in this Desktop folder.`,
        createdAt: now,
      },
    ],
  };

  const store = await readStore();
  store.projects.push(project);
  await writeStore(store);
  return project;
}

export async function updateProject(
  id: string,
  patch: Partial<Pick<Project, "name" | "description" | "agentId" | "messages">>,
): Promise<Project> {
  const store = await readStore();
  const index = store.projects.findIndex((p) => p.id === id);
  if (index < 0) throw new Error("Project not found");

  const next: Project = {
    ...store.projects[index],
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  store.projects[index] = next;
  await writeStore(store);
  return next;
}

export async function appendMessages(
  id: string,
  messages: ChatMessage[],
): Promise<Project> {
  const project = await getProject(id);
  if (!project) throw new Error("Project not found");
  return updateProject(id, {
    messages: [...project.messages, ...messages],
  });
}

export async function deleteProject(id: string): Promise<boolean> {
  const store = await readStore();
  const before = store.projects.length;
  store.projects = store.projects.filter((p) => p.id !== id);
  if (store.projects.length === before) return false;
  await writeStore(store);
  return true;
}
