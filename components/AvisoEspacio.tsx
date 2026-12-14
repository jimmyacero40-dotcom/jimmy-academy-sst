'use client'

/**
 * La franja que avisa cuando el almacenamiento se va llenando.
 *
 * Aparece a partir de la mitad y se pone más seria al setenta y al noventa.
 * Solo la ve quien responde por la cuenta: es quien puede ampliar el plan o
 * dar de baja lo que ya está descargado.
 */

import { useState, useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { motion } from 'framer-motion'
import Link from 'next/link'
import { AlertTriangle, HardDrive } from 'lucide-react'
import { enTamano, type Medida } from '@/lib/espacio'

export default function AvisoEspacio() {
  const { data: session } = useSession()
  const esSuper = (session?.user as any)?.role === 'superadmin'
  const [medida, setMedida] = useState<Medida | null>(null)

  useEffect(() => {
    if (!esSuper) return
    fetch('/api/almacenamiento')
      .then(r => r.ok ? r.json() : null)
      .then(d => d?.medida && setMedida(d.medida))
      .catch(() => { /* si no se pudo medir, no se avisa nada */ })
  }, [esSuper])

  if (!medida?.aviso) return null
  const { nivel, titulo, que } = medida.aviso
  const color = nivel === 'grave' ? '#F87171' : nivel === 'alto' ? '#FBBF24' : '#60A5FA'
  const fondo = nivel === 'grave' ? 'rgba(239,68,68,0.1)'
    : nivel === 'alto' ? 'rgba(245,158,11,0.1)' : 'rgba(59,130,246,0.1)'
  const borde = nivel === 'grave' ? 'rgba(239,68,68,0.3)'
    : nivel === 'alto' ? 'rgba(245,158,11,0.3)' : 'rgba(59,130,246,0.3)'
  const lleno = Math.round(medida.parte * 100)
  const manda = medida.base.parte >= medida.archivos.parte ? medida.base : medida.archivos

  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
      <Link href="/dashboard/almacenamiento"
        className="rounded-xl px-4 py-3 flex items-start gap-3 hover:opacity-90 transition-opacity"
        style={{ background: fondo, border: '1px solid ' + borde, display: 'flex' }}>
        {nivel === 'medio'
          ? <HardDrive size={17} className="shrink-0 mt-0.5" style={{ color }} />
          : <AlertTriangle size={17} className="shrink-0 mt-0.5" style={{ color }} />}
        <div className="min-w-0">
          <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>
            {titulo} · {lleno}%
          </p>
          <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-dim)' }}>
            {enTamano(manda.ocupa)} de {enTamano(manda.tope)}. {que}
          </p>
        </div>
      </Link>
    </motion.div>
  )
}
