// ─── Entidades de seguridad social en Colombia ────────────────────────
// Las listas que se muestran en los desplegables de afiliaciones. Los nombres
// son los de las entidades registradas (EPS en Supersalud, ARL en el
// Ministerio del Trabajo, fondos de pensiones en la Superintendencia
// Financiera y cajas de compensación en la Superintendencia del Subsidio
// Familiar). Se escriben en mayúscula, como se guardan.
//
// No se modifica un valor ya guardado: si el trabajador tiene una entidad que
// no está en la lista, esa se sigue mostrando para que no se pierda.
// ──────────────────────────────────────────────────────────────────────

export const EPS_COLOMBIA = [
  'NUEVA EPS', 'SANITAS', 'SURA', 'SALUD TOTAL', 'COOSALUD', 'FAMISANAR', 'COMPENSAR',
  'SAVIA SALUD', 'ASMET SALUD', 'EMSSANAR', 'CAPITAL SALUD', 'MUTUAL SER', 'CAPRESOCA',
  'CAJACOPI ATLÁNTICO', 'COMFAORIENTE', 'COMFACHOCÓ', 'ALIANSALUD', 'DUSAKAWI', 'ANAS WAYUU', 'SOS',
  'FUERZAS MILITARES', 'POLICÍA NACIONAL', 'MAGISTERIO', 'ECOPETROL',
]

export const ARL_COLOMBIA = [
  'SURA', 'POSITIVA', 'COLMENA', 'BOLÍVAR', 'AXA COLPATRIA', 'EQUIDAD',
]

export const FONDOS_PENSION_COLOMBIA = [
  'COLPENSIONES', 'PORVENIR', 'PROTECCIÓN', 'COLFONDOS', 'SKANDIA',
]

export const CAJAS_COMPENSACION_COLOMBIA = [
  'COMFABOY', 'COMPENSAR', 'CAFAM', 'COLSUBSIDIO', 'COMFAMA', 'COMFANDI',
  'COMFENALCO SANTANDER', 'COMFENALCO TOLIMA', 'COMFENALCO QUINDÍO',
  'COMFACESAR', 'COMFAGUAJIRA', 'COMFAMILIAR ATLÁNTICO', 'COMFAMILIAR RISARALDA',
  'COMFAMILIAR HUILA', 'COMFATOLIMA', 'COMFAORIENTE', 'COMFACHOCÓ', 'COMFASUCRE',
  'COMFACOR', 'CAJACOPI ATLÁNTICO',
]

/** La lista, más el valor guardado si no estaba en ella. */
export function opcionesConActual(lista: string[], actual?: string | null): string[] {
  const v = (actual ?? '').trim()
  if (!v || lista.includes(v)) return lista
  return [...lista, v]
}
