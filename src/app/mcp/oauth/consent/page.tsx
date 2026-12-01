import { redirect } from "next/navigation";
import { getOrgById } from "@/lib/accounts";
import { McpOAuthConsent } from "@/components/mcp/McpOAuthConsent";
import { requireMcpSessionUser } from "@/lib/mcp/session";

export const dynamic = "force-dynamic";

type ConsentPageProps = {
  searchParams: Promise<{
    client_id?: string;
    client_name?: string;
    redirect_uri?: string;
    code_challenge?: string;
    code_challenge_method?: string;
    state?: string;
    scope?: string;
    resource?: string;
    logo_uri?: string;
  }>;
};

export default async function McpOAuthConsentPage({
  searchParams,
}: ConsentPageProps) {
  const params = await searchParams;
  const user = await requireMcpSessionUser();

  if (!user) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v) q.set(k, v);
    }
    const authorizePath = `/oauth/authorize?${q.toString()}`;
    redirect(`/login?next=${encodeURIComponent(authorizePath)}`);
  }

  if (!params.client_id || !params.redirect_uri || !params.code_challenge) {
    redirect("/settings/mcp");
  }

  const org = await getOrgById(user.orgId);

  return (
    <McpOAuthConsent
      clientId={params.client_id}
      clientName={params.client_name ?? "An AI app"}
      redirectUri={params.redirect_uri}
      codeChallenge={params.code_challenge}
      codeChallengeMethod={params.code_challenge_method ?? "S256"}
      state={params.state ?? ""}
      scope={params.scope ?? "mcp"}
      resource={params.resource ?? ""}
      userEmail={user.email}
      orgId={user.orgId}
      orgName={org?.name || "Workspace"}
      logoUri={params.logo_uri ?? null}
    />
  );
}
