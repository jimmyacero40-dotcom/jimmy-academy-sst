'use client'

import { useState } from 'react'
import Link from 'next/link'
import { MoreHorizontal, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface EnlaceTrabajador {
  href: string
  icon: LucideIcon
  label: string
  /** Lo que tiene pendiente ahí. 0 = nada que avisar. */
  falta?: number
}

/**
 * Navegación del trabajador en el celular.
 *
 * En el celular el menú lateral vivía detrás del botón ☰: todo lo que la
 * persona usa estaba escondido tras un clic que muchos no daban. Aquí abajo,
 * al alcance del pulgar, están siempre visibles los primeros módulos y el
 * resto entra en «Más», que es también donde van a caer los módulos nuevos
 * sin tener que rediseñar la barra.
 *
 * En pantalla grande no se pinta: ahí manda el menú lateral de siempre.
 */
export function BarraInferior({ enlaces, rutaActual }: {
  enlaces: EnlaceTrabajador[]
  rutaActual: string
}) {
  const [masAbierto, setMasAbierto] = useState(false)

  // Con cinco o menos caben todos; con más, cuatro y «Más».
  const directos = enlaces.length <= 5 ? enlaces : enlaces.slice(0, 4)
  const enMas = enlaces.length <= 5 ? [] : enlaces.slice(4)

  const activo = (href: string) =>
    rutaActual === href || (href !== '/dashboard' && rutaActual.startsWith(href + '/'))
  const hayPendienteEnMas = enMas.some(e => (e.falta ?? 0) > 0)

  return (
    <>
      {/* Hoja de «Más» */}
      {masAbierto && (
        <div className="lg:hidden fixed inset-0 z-50 flex items-end"
          style={{ background: 'rgba(0,0,0,0.6)' }}
          onClick={() => setMasAbierto(false)}>
          <div onClick={e => e.stopPropagation()}
            className="w-full rounded-t-2xl p-4 pb-8"
            style={{ background: 'var(--bg-card)', borderTop: '1px solid var(--border)' }}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold" style={{ color: 'var(--text)' }}>Más opciones</span>
              <button onClick={() => setMasAbierto(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ background: 'var(--bg)', color: 'var(--text-dim)' }}>
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {enMas.map(({ href, icon: Icon, label, falta }) => (
                <Link key={href} href={href} onClick={() => setMasAbierto(false)}
                  className="relative flex flex-col items-center gap-1.5 py-3 px-1 rounded-xl"
                  style={{
                    background: activo(href) ? 'var(--primary-dim)' : 'var(--bg)',
                    border: `1px solid ${activo(href) ? 'var(--primary-border)' : 'var(--border)'}`,
                    color: activo(href) ? 'var(--primary)' : 'var(--text-dim)',
                  }}>
                  <Icon size={20} strokeWidth={2} />
                  <span className="text-[11px] font-semibold text-center leading-tight">{label}</span>
                  {(falta ?? 0) > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full
                      text-[10px] font-black flex items-center justify-center"
                      style={{ background: '#F59E0B', color: '#111827' }}>
                      {falta}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* La barra. `pb-safe` deja libre la franja del gesto de inicio del celular. */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 flex items-stretch"
        style={{
          background: 'var(--header-bg)',
          borderTop: '1px solid var(--border)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}>
        {directos.map(({ href, icon: Icon, label, falta }) => {
          const act = activo(href)
          return (
            <Link key={href} href={href}
              className="relative flex-1 flex flex-col items-center justify-center gap-1 py-2 min-w-0"
              style={{ color: act ? 'var(--primary)' : 'var(--text-faint)' }}>
              <Icon size={20} strokeWidth={act ? 2.5 : 2} />
              <span className={`text-[10px] truncate max-w-full px-0.5 ${act ? 'font-bold' : 'font-medium'}`}>
                {label}
              </span>
              {(falta ?? 0) > 0 && (
                <span className="absolute top-1 right-[22%] min-w-[16px] h-4 px-1 rounded-full
                  text-[10px] font-black flex items-center justify-center"
                  style={{ background: '#F59E0B', color: '#111827' }}>
                  {falta}
                </span>
              )}
            </Link>
          )
        })}

        {enMas.length > 0 && (
          <button onClick={() => setMasAbierto(true)}
            className="relative flex-1 flex flex-col items-center justify-center gap-1 py-2 min-w-0"
            style={{ color: enMas.some(e => activo(e.href)) ? 'var(--primary)' : 'var(--text-faint)' }}>
            <MoreHorizontal size={20} strokeWidth={2} />
            <span className="text-[10px] font-medium">Más</span>
            {hayPendienteEnMas && (
              <span className="absolute top-2 right-[26%] w-2 h-2 rounded-full"
                style={{ background: '#F59E0B' }} />
            )}
          </button>
        )}
      </nav>
    </>
  )
}
