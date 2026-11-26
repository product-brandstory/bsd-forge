import { Suspense } from "react";

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <Suspense fallback={<div className="studio-shell min-h-dvh" />}>{children}</Suspense>;
}
