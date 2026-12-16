import * as React from "react"

// Coincide con `md` de Tailwind y con el breakpoint del sidebar.
const MOBILE_BREAKPOINT = 768

/**
 * Detecta si el viewport es menor a `md`.
 *
 * Devuelve `undefined` mientras no hay `window` (SSR / primer render) para que
 * quien lo use pueda evitar un parpadeo. El LAYOUT se decide con clases de
 * Tailwind (`md:hidden`, `hidden md:flex`), no con este hook: solo se usa para
 * elegir entre componentes que no pueden coexistir (Drawer vs Dialog).
 */
export function useIsMobileRaw(): boolean | undefined {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined)

  React.useEffect(() => {
    if (typeof window === "undefined") return
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const onChange = () => setIsMobile(mql.matches)
    mql.addEventListener("change", onChange)
    setIsMobile(mql.matches)
    return () => mql.removeEventListener("change", onChange)
  }, [])

  return isMobile
}

/** Igual que `useIsMobileRaw` pero trata `undefined` como `false` (render de escritorio por defecto). */
export function useIsMobile(): boolean {
  return useIsMobileRaw() === true
}
