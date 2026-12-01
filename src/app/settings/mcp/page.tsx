import Link from "next/link";
import { McpSettings } from "@/components/mcp/McpSettings";
import { ForgeLogo } from "@/components/studio/ForgeLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";

function resolveMcpUrl() {
  const origin =
    process.env.MCP_PUBLIC_URL?.trim().replace(/\/$/, "") ||
    process.env.FORGE_PUBLIC_ORIGIN?.trim().replace(/\/$/, "") ||
    "http://127.0.0.1:3000";
  return `${origin}/api/mcp`;
}

export default function SettingsMcpPage() {
  return (
    <main className="studio-shell min-h-dvh px-6 py-8">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3">
        <ForgeLogo href="/studio" showStudio />
        <div className="flex items-center gap-3">
          <Link href="/studio" className="btn btn-ghost text-sm">
            Back to studio
          </Link>
          <ThemeToggle />
        </div>
      </div>
      <div className="mt-10">
        <McpSettings mcpUrl={resolveMcpUrl()} />
      </div>
    </main>
  );
}
