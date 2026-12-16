"use client"

import { useEffect, useRef, useState } from "react"

import { AppSidebar } from "@/components/app-sidebar"
import { Navbar } from "@/components/navbar2"
import { ThemeProvider } from "@/components/theme-provider"

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { signOut, useSession } from "next-auth/react"
import PasswordChangeModal from "@/components/password-change-modal";
import { Toaster } from "@/components/ui/toaster";
import { fetchConSesion } from "@/lib/api";
export default function ClientLayout(
  {
    children,
  }: Readonly<{
    children: React.ReactNode;
  }>

) {
  const [open, setOpen] = useState(false)
  const { data: session, status } = useSession()
  // Derivado directamente del estado de sesión: evita el parpadeo
  // "Iniciar sesión" → sidebar que producía el useState + useEffect
  const isLoggedIn = status === "authenticated"

  // Si el callback `jwt` no pudo renovar el token (401 del backend, usuario
  // desactivado, roles cambiados...), se cierra la sesión una sola vez.
  const cerrandoSesion = useRef(false)
  useEffect(() => {
    if (session?.error !== "RefreshFailed" || cerrandoSesion.current) return
    cerrandoSesion.current = true
    void signOut({ callbackUrl: "/page/login" })
  }, [session?.error])

  useEffect(() => {
    const getFlag = async ()=>{
      try {
        if (!session || !session.user || !session.user.accessToken) return;
        if (session.error === "RefreshFailed") return;

        // `fetchConSesion` añade el Bearer y cierra sesión si el token fue revocado
        const res = await fetchConSesion("/api/auth/get-password-flag", { method: "GET" }, session.user.accessToken)

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          console.warn("Error al enviar solicitud:", err)
          return
        }
        const result = await res.json();
        setOpen(result.changePassword)
      } catch (error) {
        console.warn("No se pudo obtener el flag de contraseña, API no disponible:", error);
      }
    }

    getFlag()
  },[status]);

  return (
    <html lang="es" translate="no" suppressHydrationWarning>
      <head>
        <meta name="google" content="notranslate" />
      </head>
      <body suppressHydrationWarning>

        <PasswordChangeModal isOpen={open} setOpen={setOpen}/>
        <Toaster />
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
          {status === "loading" ? (
            // Mientras se resuelve la sesión no se pinta ningún navbar
            <div className="min-h-screen bg-white dark:bg-background" />
          ) : !isLoggedIn ? (
            <div className="min-h-screen bg-white dark:bg-background transition-colors duration-300">
              <Navbar isLoggedIn={isLoggedIn} />
              <main className="w-full">
                {children}
              </main>
            </div>
          ) : (
            <SidebarProvider>
              <div className="flex min-h-screen w-full">
                <AppSidebar />
                <SidebarInset className="flex flex-1 flex-col bg-white dark:bg-background transition-colors duration-300">
                  <Navbar isLoggedIn={isLoggedIn} />
                  <main className="flex-1">
                    <div className="mx-auto w-full">
                      {children}
                    </div>
                  </main>
                </SidebarInset>
              </div>
            </SidebarProvider>
          )}
        </ThemeProvider>
      </body>
    </html>
  )
}
