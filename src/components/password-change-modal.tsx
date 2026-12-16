"use client"

import type React from "react"

import { useState } from "react"
import { signIn, useSession } from "next-auth/react"
import { Eye, EyeOff, Lock } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { fetchConSesion, leerError } from "@/lib/api"

interface PasswordChangeModalProps {
  isOpen: boolean,
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export default function PasswordChangeModal({ isOpen, setOpen }: PasswordChangeModalProps) {
  const { data: session, update } = useSession()
  const [formData, setFormData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  })
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const [validationErrors, setValidationErrors] = useState<string[]>([])
  // Errores inline por campo (actual vacía, confirmación distinta)
  const [currentError, setCurrentError] = useState("")
  const [confirmError, setConfirmError] = useState("")

  // Los espacios del inicio se descartan mientras se escribe: nunca son intencionales y
  // asi el campo no puede empezar con uno. Los del final NO se recortan en cada tecla,
  // porque eso impediria escribir un espacio interno ("abc " volveria a "abc" y la
  // siguiente letra quedaria pegada); se recortan al salir del campo y al enviar.
  const sinEspaciosIniciales = (v: string) => v.replace(/^\s+/, "")

  const validatePassword = (password: string): string[] => {
    const errors: string[] = []

    if (password !== password.trim()) {
      errors.push("No puede empezar ni terminar con espacios")
    }
    if (password.trim().length < 8) {
      errors.push("La contraseña debe tener al menos 8 caracteres")
    }
    if (!/(?=.*[a-z])/.test(password)) {
      errors.push("Debe contener al menos una letra minúscula")
    }
    if (!/(?=.*[A-Z])/.test(password)) {
      errors.push("Debe contener al menos una letra mayúscula")
    }
    if (!/(?=.*\d)/.test(password)) {
      errors.push("Debe contener al menos un número")
    }
    if (!/(?=.*[@$!%*?&_.])/.test(password)) {
      errors.push("Debe contener al menos un carácter especial (@$!%*?&_.)")
    }

    return errors
  }

  const handleInputChange = (field: keyof typeof formData, value: string) => {
    const siguiente = { ...formData, [field]: value }
    setFormData(siguiente)
    setError("")

    if (field === "currentPassword") {
      setCurrentError(value ? "" : "Ingresa tu contraseña actual")
    }
    if (field === "newPassword") {
      setValidationErrors(validatePassword(value))
    }
    // La coincidencia se revalida al tocar cualquiera de las dos
    if (field === "newPassword" || field === "confirmPassword") {
      setConfirmError(
        siguiente.confirmPassword && siguiente.confirmPassword !== siguiente.newPassword
          ? "Las contraseñas no coinciden"
          : "",
      )
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError("")

    // Se recorta antes de validar y de enviar. El backend recorta tambien (auth.js), pero
    // hacerlo aqui evita que la comparacion con la confirmacion falle por un espacio que
    // no se ve en un campo de tipo password.
    const actual = formData.currentPassword.trim()
    const nueva = formData.newPassword.trim()
    const confirma = formData.confirmPassword.trim()
    setFormData({ currentPassword: actual, newPassword: nueva, confirmPassword: confirma })

    if (!actual) {
      setCurrentError("Ingresa tu contraseña actual")
      setIsLoading(false)
      return
    }

    const passwordErrors = validatePassword(nueva)
    if (passwordErrors.length > 0) {
      setValidationErrors(passwordErrors)
      setIsLoading(false)
      return
    }

    if (nueva !== confirma) {
      setConfirmError("Las contraseñas no coinciden")
      setIsLoading(false)
      return
    }

    if (nueva === actual) {
      setError("La nueva contraseña debe ser distinta de la actual")
      setIsLoading(false)
      return
    }

    try {
      const res = await fetchConSesion(
        "/api/auth/change-password",
        {
          method: "POST",
          body: JSON.stringify({ currentPassword: actual, newPassword: nueva }),
        },
        session?.user?.accessToken,
      )

      if (!res.ok) {
        // 400 con contraseña actual incorrecta → inline en ese campo; el resto, alerta general
        const mensaje = await leerError(res)
        if (res.status === 400 && /actual/i.test(mensaje)) setCurrentError(mensaje)
        else setError(mensaje)
        return
      }

      const data = await res.json().catch(() => ({}))

      // El backend sube la versión del token al cambiar la contraseña y devuelve uno nuevo.
      // next-auth v4 no permite inyectar ese token desde el cliente, así que se reabre la
      // sesión con la rama "login por token" de `authorize` (valida contra get-password-flag).
      if (typeof data?.token === "string" && data.token) {
        const r = await signIn("credentials", { redirect: false, token: data.token })
        if (r?.error) {
          setError("La contraseña se cambió, pero no se pudo renovar la sesión. Vuelve a iniciar sesión.")
          return
        }
        await update()
      }

      setFormData({ currentPassword: "", newPassword: "", confirmPassword: "" })
      setOpen(false)
    } catch (error) {
      console.error("Error al cambiar la contraseña:", error)
      setError("No se pudo cambiar la contraseña. Inténtalo de nuevo.")
    } finally {
      setIsLoading(false)
    }
  }

  const botonOjo = (visible: boolean, toggle: () => void) => (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="absolute right-2 top-1/2 h-8 w-8 -translate-y-1/2"
      onClick={toggle}
      disabled={isLoading}
    >
      {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </Button>
  )

  return (
    <Dialog open={isOpen} onOpenChange={() => { }}>
      <DialogContent
        className="sm:max-w-md"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-orange-100">
            <Lock className="h-6 w-6 text-orange-600" />
          </div>
          <DialogTitle className="text-xl font-semibold">Cambio de Contraseña Requerido</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Por seguridad, debes cambiar tu contraseña antes de continuar
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="currentPassword">Contraseña actual</Label>
            <div className="relative">
              <Input
                id="currentPassword"
                type={showCurrentPassword ? "text" : "password"}
                autoComplete="current-password"
                value={formData.currentPassword}
                onChange={(e) => handleInputChange("currentPassword", sinEspaciosIniciales(e.target.value))}
                onBlur={(e) => handleInputChange("currentPassword", e.target.value.trim())}
                placeholder="Ingresa tu contraseña actual"
                required
                disabled={isLoading}
                aria-invalid={!!currentError}
              />
              {botonOjo(showCurrentPassword, () => setShowCurrentPassword(!showCurrentPassword))}
            </div>
            {currentError && <p className="text-xs text-red-600">• {currentError}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="newPassword">Nueva Contraseña</Label>
            <div className="relative">
              <Input
                id="newPassword"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={formData.newPassword}
                onChange={(e) => handleInputChange("newPassword", sinEspaciosIniciales(e.target.value))}
                onBlur={(e) => handleInputChange("newPassword", e.target.value.trim())}
                placeholder="Ingresa tu nueva contraseña"
                required
                minLength={8}
                disabled={isLoading}
                aria-invalid={validationErrors.length > 0}
              />
              {botonOjo(showPassword, () => setShowPassword(!showPassword))}
            </div>
            {validationErrors.length > 0 && (
              <div className="space-y-1">
                {validationErrors.map((error, index) => (
                  <p key={index} className="text-xs text-red-600">
                    • {error}
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirmar Nueva Contraseña</Label>
            <div className="relative">
              <Input
                id="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                value={formData.confirmPassword}
                onChange={(e) => handleInputChange("confirmPassword", sinEspaciosIniciales(e.target.value))}
                onBlur={(e) => handleInputChange("confirmPassword", e.target.value.trim())}
                placeholder="Confirma tu nueva contraseña"
                required
                disabled={isLoading}
                aria-invalid={!!confirmError}
              />
              {botonOjo(showConfirmPassword, () => setShowConfirmPassword(!showConfirmPassword))}
            </div>
            {confirmError && <p className="text-xs text-red-600">• {confirmError}</p>}
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <Button
            type="submit"
            className="w-full"
            disabled={isLoading || validationErrors.length > 0 || !!confirmError || !formData.currentPassword}
          >
            {isLoading ? "Cambiando contraseña..." : "Cambiar Contraseña"}
          </Button>
        </form>

        <div className="mt-4 rounded-lg bg-blue-50 p-3">
          <p className="text-xs text-blue-800">
            <strong>Requisitos de la contraseña:</strong>
          </p>
          <ul className="mt-1 text-xs text-blue-700">
            <li>• Mínimo 8 caracteres</li>
            <li>• Al menos una letra mayúscula y minúscula</li>
            <li>• Al menos un número</li>
            <li>• Al menos un carácter especial (@$!%*?&)</li>
            <li>• Sin espacios al inicio ni al final</li>
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  )
}
