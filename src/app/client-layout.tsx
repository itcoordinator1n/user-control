"use client"

import { useEffect, useState } from "react"

import { AppSidebar } from "@/components/app-sidebar"
import { Navbar } from "@/components/navbar2"
import { ThemeProvider } from "@/components/theme-provider"

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { useSession } from "next-auth/react"
import PasswordChangeModal from "@/components/password-change-modal";
import { Toaster } from "@/components/ui/toaster";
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

  useEffect(() => {
    const getFlag = async ()=>{
      try {
        if (!session || !session.user || !session.user.accessToken) return;

        const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
        const res = await fetch(`${apiUrl}/api/auth/get-password-flag`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.user.accessToken}`,
          }
        })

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
