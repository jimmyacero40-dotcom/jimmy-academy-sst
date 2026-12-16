'use client'

/**
 * Aviso para el trabajador que aprobó una evaluación y todavía no ha firmado
 * su certificado. Aparece al cambiar de pantalla, para que no se le quede
 * olvidado: aprobar ya cuenta como asistencia, pero el certificado solo existe
 * después de firmar.
 */

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { AlertTriangle, Award, X } from 'lucide-react'
import { useRol } from '@/lib/usar-rol'

interface Pendiente { id: number; title: string; score: number }

/** En estas pantallas no hace falta avisar: ahí se firma o ya se ve el plan. */
const SIN_AVISO = ['/dashboard/my-plan', '/dashboard/trainings/']

export default function AvisoFirmaPendiente() {
  const pathname = usePathname()
  const router = useRouter()
  const { esTrabajador, cargando } = useRol()
  const [pendientes, setPendientes] = useState<Pendiente[]>([])
  /** La pantalla donde el trabajador lo cerró. En la siguiente vuelve a salir. */
  const [cerradoEn, setCerradoEn] = useState<string | null>(null)

  useEffect(() => {
    if (cargando || !esTrabajador) return
    if (SIN_AVISO.some(r => pathname?.startsWith(r))) { setPendientes([]); return }
    fetch('/api/enrollments')
      .then(r => (r.ok ? r.json() : []))
      .then((enrs: any[]) => {
        const lista: Pendiente[] = enrs
          .filter(e => e.score !== null && e.score !== undefined && e.status !== 'completed' && e.trainings)
          .map(e => ({ id: e.trainings.id, title: e.trainings.title, score: e.score }))
        setPendientes(lista)
      })
      .catch(() => setPendientes([]))
  }, [pathname, cargando, esTrabajador])

  if (cargando || !esTrabajador || pendientes.length === 0 || cerradoEn === pathname) return null

  const primero = pendientes[0]
  const otros = pendientes.length - 1

  return (
    <div role="alert" className="fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:max-w-md z-40 rounded-xl p-4 shadow-lg"
      style={{ background: 'var(--bg-card)', border: '1px solid rgba(245,158,11,0.6)' }}>
      <div className="flex items-start gap-3">
        <AlertTriangle size={18} className="shrink-0 mt-0.5" style={{ color: '#F59E0B' }} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>Pilas: falta firmar tu certificado</p>
          <p className="text-xs mt-1" style={{ color: 'var(--text-dim)' }}>
            Aprobaste «{primero.title}» con {primero.score}%, pero todavía no has firmado ni generado el certificado.
            {otros > 0 ? ` Hay ${otros} más pendiente${otros > 1 ? 's' : ''}.` : ''}
          </p>
          <div className="flex gap-2 mt-3">
            <button onClick={() => router.push(`/dashboard/trainings/${primero.id}`)}
              className="terra-btn px-3 py-2 text-xs justify-center">
              <Award size={14} /> Firmar ahora
            </button>
            <button onClick={() => setCerradoEn(pathname)}
              className="px-3 py-2 text-xs rounded-lg font-semibold flex items-center gap-1"
              style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              <X size={12} /> Más tarde
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
