import type { Metadata, Viewport } from "next";
import "./globals.css";

import AuthProvider from "@/provider/AuthProvider";
import { QueryProvider } from "@/provider/QueryProvider";

import ClientLayout from "./client-layout";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

export const metadata: Metadata = {
  title: "Infarma",
  description: "Portal interno Infarma",
};

// viewportFit cover: deja usar env(safe-area-inset-*) en móviles con notch
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout(
  {
  children,
}: Readonly<{
  children: React.ReactNode;
}>
) {

  const session = await getServerSession(authOptions);

  return (
    <AuthProvider session={session}>
      <QueryProvider>
        <ClientLayout>{children}</ClientLayout>
      </QueryProvider>
    </AuthProvider>
  );
}
