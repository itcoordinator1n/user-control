"use client"

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Calendar, User, Send, Clock } from "lucide-react"
import { useSession } from "next-auth/react"
import { useEffect, useState } from "react"
import SignaturePad, { useSignaturePad } from "@/components/signature-pad"
import { WaitModal } from "./wait-modal"
import { useHolidays } from "../_hooks/use-holidays"
import { contarDiasHabiles, contarDiasTotales, feriadosEnRango, formatoDiaMes } from "../_lib/dias-habiles"

interface VacationPreviewProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: {
    startDate?: Date | null
    endDate?: Date | null
    comments: string
    halfDay?: boolean
  }
  onSubmitSuccess?: () => void
}
interface UserProfile {
    id: number;
    name: string;
    position: string;
    creationDate: string;
    area: string;
    country: string;
    supervisorName: string;
    supervisorArea:string;
    supervisorPosition:string;
  }

export function VacationPreview({ open, onOpenChange, data, onSubmitSuccess }: VacationPreviewProps) {
    const { signatureData, hasSignature, handleSignatureChange } = useSignaturePad()
      const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalStatus, setModalStatus] = useState<"loading" | "success" | "error">("success")
  const [errorMessage, setErrorMessage] = useState("")

  const handleSubm = () => {
    if (hasSignature && signatureData) {
      console.log("Firma capturada en base64:", signatureData)
      // Aquí puedes enviar la firma a tu backend o guardarla en la BD
    } else {
      alert("Debe firmar antes de enviar.")
    }
  }
  const supervisor = {
    name: "María González Rodríguez",
    position: "Gerente de Recursos Humanos",
    department: "Administración",
  }
  const [profile, setProfile] = useState<UserProfile | null>(null);
    const [error, setError] = useState<string | null>(null);
  const { data: session, status } = useSession()
    useEffect(() => {
      // Asegúrate de que el token esté disponible
      if (session && session.user && session.user.accessToken) {
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/profile/profile_info`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${session.user.accessToken}`,
          },
        })
          .then((res) => {
            if (!res.ok) {
              throw new Error("Error al obtener el perfil");
            }
            return res.json();
          })
          .then((data: UserProfile) => {
            console.log("Informacion del perfil", data)
            setProfile(data);
          })
          .catch((err: Error) => setError(err.message));
      }
    }, [session]);
  
  // Feriados generales: el backend los descuenta del saldo, así que la vista previa
  // debe mostrar el mismo número que luego se restará.
  const { feriados, nombres, cargadosAVacaciones, trabajaSabado } = useHolidays()

  const calculateDays = () => {
    if (!data.startDate || !data.endDate) {
      return { total: 0, workdays: 0, feriadosRango: [] as string[], cargadosRango: [] as string[] }
    }

    const isSingleDay = data.startDate.getTime() === data.endDate.getTime()
    const halfDayMultiplier = data.halfDay && isSingleDay ? 0.5 : 1

    const totalDays = contarDiasTotales(data.startDate, data.endDate) * halfDayMultiplier
    const workdays = contarDiasHabiles(data.startDate, data.endDate, feriados, trabajaSabado) * halfDayMultiplier
    const feriadosRango = feriadosEnRango(data.startDate, data.endDate, feriados, trabajaSabado)
    // Feriados que la empresa carga a vacaciones: sí se descuentan, se avisa al empleado.
    const cargadosRango = feriadosEnRango(
      data.startDate, data.endDate, new Set(cargadosAVacaciones.keys()), trabajaSabado,
    )

    return { total: totalDays, workdays, feriadosRango, cargadosRango }
  }

  const { total, workdays, feriadosRango, cargadosRango } = calculateDays()

const handleSubmit = async () => {
        const dataURL = signatureData; // "data:image/png;base64,...."
        if (!dataURL) return;
        setModalStatus("loading")
      setIsModalOpen(true)
      setErrorMessage("")

        // (opcional) seguir descargando localmente
        // const link = document.createElement("a");
        // link.download = `firma-${Date.now()}.png`;
        // link.href = dataURL;
        // link.click();

        try {
          const token = session && session.user ? session.user.accessToken : undefined;

          // const payload = {
          //   fechaInicio: data?.startDate?.toISOString().split("T")[0],
          //   fechaFin: data?.endDate?.toISOString().split("T")[0],
          //   comentario: data?.comments ?? "",
          // };
          const payload = {
            fechaInicio: data && data.startDate ? data.startDate.toISOString().split('T')[0] : undefined,
            fechaFin: data && data.endDate ? data.endDate.toISOString().split('T')[0] : undefined,
            comentario: data.comments,
            halfDay: data.halfDay 
          }
          // 1) convertir dataURL -> Blob (respeta el mime de la dataURL)
          const blob = await (await fetch(dataURL)).blob();

          // 2) armar FormData (NO pongas Content-Type manualmente)

          const form = new FormData();
          form.append("firma", blob, `firma-${Date.now()}.png`);
          // puedes enviar los campos sueltos...
          form.append("fechaInicio", payload.fechaInicio || "");
          form.append("fechaFin", payload.fechaFin || "");
          form.append("comentario", payload.comentario);
          form.append("halfDay", payload.halfDay ? "true" : "false");
          // ...o todo en un solo campo "payload":
          // form.append("payload", JSON.stringify(payload));

          const res = await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/api/permissions/request-vacations`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`, // NO Content-Type aquí
              },
              body: form,
              credentials: "include",
            }
          );

          const result = await res.json().catch(() => null);
          if (!res.ok) {
            // Se muestra el mensaje del backend tal cual (p. ej. el 409 por solape
            // de fechas con otra solicitud); si no viene, uno genérico.
            setErrorMessage(
              result && typeof result.error === "string"
                ? result.error
                : "No se pudo enviar la solicitud. Intenta de nuevo."
            )
            setModalStatus("error")
            console.error("Error al enviar la solicitud:", (result && result.error) ? result.error : result);
            return;
          }

          console.log("Solicitud enviada:", result);
          setModalStatus("success")
          onOpenChange(false);
          if (onSubmitSuccess) {
            onSubmitSuccess();
          }
        } catch (err) {
          // Sin esto el modal se quedaba en "cargando" sin botón de cierre.
          console.error("Error inesperado:", err);
          setErrorMessage("Error de conexión. Intenta de nuevo.")
          setModalStatus("error")
        }
      };

  // Función para limpiar y mostrar el contenido HTML
  const renderFormattedContent = (htmlContent: string) => {
    if (!htmlContent || htmlContent.trim() === "") return null

    return (
      <div
        className="formatted-content"
        dangerouslySetInnerHTML={{ __html: htmlContent }}
        style={{ direction: "ltr", textAlign: "left" }}
      />
    )
  }

  
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-blue-900">Vista Previa - Solicitud de Vacaciones</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Información de las Vacaciones */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center">
                <Calendar className="mr-2 h-5 w-5" />
                Período de Vacaciones
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-600">Fecha de Inicio</p>
                  <div className="flex items-center mt-1">
                    <Calendar className="mr-2 h-4 w-4 text-green-600" />
                    <span className="font-medium">
                      {data.startDate
                        ? `${data.startDate.getDate().toString().padStart(2, '0')}/${(data.startDate.getMonth() + 1).toString().padStart(2, '0')}/${data.startDate.getFullYear()}`
                        : "No seleccionada"}
                    </span>
                  </div>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-600">Fecha de Fin</p>
                  <div className="flex items-center mt-1">
                    <Calendar className="mr-2 h-4 w-4 text-red-600" />
                    <span className="font-medium">
                      {data.endDate
                        ? `${data.endDate.getDate().toString().padStart(2, '0')}/${(data.endDate.getMonth() + 1).toString().padStart(2, '0')}/${data.endDate.getFullYear()}`
                        : "No seleccionada"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Resumen de Días */}
              <div className="bg-blue-50 p-4 rounded-lg">
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-blue-900">{total}</div>
                    <div className="text-sm text-blue-700">Días Totales</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-blue-900">{workdays}</div>
                    <div className="text-sm text-blue-700">Días Laborables</div>
                  </div>
                </div>
                {feriadosRango.length > 0 && (
                  <p className="mt-3 text-xs text-blue-800 text-center">
                    Feriados no descontados:{" "}
                    {feriadosRango
                      .map((iso) => `${formatoDiaMes(iso)}${nombres.get(iso) ? ` (${nombres.get(iso)})` : ""}`)
                      .join(", ")}
                  </p>
                )}
                {cargadosRango.map((iso) => (
                  <p key={iso} className="mt-2 text-xs text-amber-800 text-center">
                    El {formatoDiaMes(iso)}
                    {cargadosAVacaciones.get(iso) ? ` (${cargadosAVacaciones.get(iso)})` : ""} se descuenta de tus
                    vacaciones por política de la empresa
                  </p>
                ))}
                {trabajaSabado && (
                  <p className="mt-2 text-xs text-blue-800 text-center">
                    Tu área trabaja sábado: los sábados cuentan como día de vacaciones
                  </p>
                )}
              </div>

              {data.comments && data.comments.trim() !== "" && (
                <div>
                  <p className="text-sm font-medium text-gray-600 mb-2">Comentarios Adicionales</p>
                  <div className="bg-gray-50 p-3 rounded border">{renderFormattedContent(data.comments)}</div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Información del Supervisor */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center">
                <Send className="mr-2 h-5 w-5" />
                Será Enviado a
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-start space-x-4">
                <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                  <User className="h-6 w-6 text-blue-600" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-gray-900">{profile ? profile.supervisorName : ""}</h3>
                  <p className="text-sm text-gray-600">{profile ? profile.supervisorPosition : ""}</p>
                  <Badge variant="secondary" className="mt-1">
                    {profile ? profile.supervisorArea : ""}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
          {/* Estado de la Solicitud */}
          <Card className="border-yellow-200 bg-yellow-50">
            <CardContent className="pt-6">
              <div className="flex items-center space-x-2">
                <div className="w-2 h-2 bg-yellow-500 rounded-full"></div>
                <span className="text-sm font-medium text-yellow-800">Esta solicitud será enviada para aprobación</span>
              </div>

              <p className="text-xs text-yellow-700 mt-1">
                Para completar el envio de tu solicitud, debes proporcionar tu firma.
              </p>
            </CardContent>
          </Card>

          <SignaturePad
        strokeWidth={3}
        strokeColor="#1e3a8a"
        backgroundColor="white"
        onSignatureChange={handleSignatureChange}
      />

      

          {/* Recordatorios Importantes */}
          {/*
            <Card className="border-amber-200 bg-amber-50">
            <CardContent className="pt-6">
              <div className="space-y-2">
                <div className="flex items-center space-x-2">
                  <Clock className="h-4 w-4 text-amber-600" />
                  <span className="text-sm font-medium text-amber-800">Recordatorios Importantes</span>
                </div>
                <ul className="text-xs text-amber-700 space-y-1 ml-6">
                  <li>• Las vacaciones deben solicitarse con 2 semanas de anticipación</li>
                  <li>• Período mínimo: 5 días consecutivos</li>
                  <li>• Período máximo: 15 días consecutivos</li>
                  <li>• Los días no utilizados no se acumulan para el siguiente año</li>
                </ul>
              </div>
            </CardContent>
          </Card>
          
          */}

          

          {/* Botones de Acción */}
          <div className="flex gap-3 pt-4">
            <Button variant="outline" onClick={() => onOpenChange(false)} className="flex-1">
              Editar Solicitud
            </Button>
            <Button disabled={!hasSignature || modalStatus === "loading"} onClick={handleSubmit} className="flex-1 bg-blue-600 hover:bg-blue-700">
              <Send className="mr-2 h-4 w-4" />
              Enviar Solicitud
            </Button>
          </div>


          
        </div>

        <style jsx>{`
          .formatted-content {
            direction: ltr !important;
            text-align: left !important;
            unicode-bidi: normal !important;
          }
          .formatted-content h2 {
            font-size: 1.25rem;
            font-weight: 600;
            margin: 0.5rem 0;
            line-height: 1.4;
            color: #1f2937;
          }
          .formatted-content h3 {
            font-size: 1.125rem;
            font-weight: 600;
            margin: 0.5rem 0;
            line-height: 1.4;
            color: #1f2937;
          }
          .formatted-content ul, .formatted-content ol {
            margin: 0.5rem 0;
            padding-left: 1.5rem;
          }
          .formatted-content li {
            margin: 0.25rem 0;
            color: #374151;
          }
          .formatted-content p {
            margin: 0.5rem 0;
            color: #374151;
            line-height: 1.5;
          }
          .formatted-content strong {
            font-weight: 600;
            color: #1f2937;
          }
          .formatted-content em {
            font-style: italic;
          }
          .formatted-content u {
            text-decoration: underline;
          }
          .formatted-content * {
            direction: ltr !important;
            unicode-bidi: normal !important;
          }
        `}</style>
      </DialogContent>
      <WaitModal
                  isOpen={isModalOpen}
                  status={modalStatus}
                  title={
                    modalStatus === "loading"
                      ? "Enviando solicitud"
                      : modalStatus === "success"
                        ? "¡Solicitud enviada!"
                        : "Error al enviar"
                  }
                  message={
                    modalStatus === "loading"
                      ? "Estamos procesando tu información..."
                      : modalStatus === "success"
                        ? "Tu solicitud ha sido enviada exitosamente"
                        : undefined
                  }
                  errorMessage={errorMessage}
                  onClose={() => setIsModalOpen(false)}
                  autoCloseMs={modalStatus === "success" ? 3000 : undefined}
                />
    </Dialog>
  )
}
