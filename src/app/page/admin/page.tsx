import { redirect } from "next/navigation";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { seccionesPermitidas } from "./_lib/secciones";

// /page/admin → primera sección permitida (por defecto Usuarios; el layout
// muestra el estado vacío si el rol no tiene ninguna).
export default async function AdminPage() {
  const session = await getServerSession(authOptions);
  const [primera] = seccionesPermitidas(session?.user);
  redirect(primera?.href ?? "/page/admin/usuarios");
}
