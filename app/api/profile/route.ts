import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId } from '@/lib/get-company'
import { tienePermiso } from '@/lib/permisos'
import { calcPct } from '@/lib/perfil-completitud'
import { estaturaEnCm } from '@/lib/antropometria'
import { normalizarPerfil } from '@/lib/mayusculas'
import { partirNombre } from '@/lib/correccion-nombres'
import { idDeArea, nombreDeArea } from '@/lib/areas'
import { vincularCargoUsuario } from '@/lib/salud-cargos'

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const { data, error } = await supabase
    .from('worker_profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // La firma no se guarda en la ficha: vive en su propia tabla, la que llena
  // la pantalla «Mi Firma». Se trae al servirla para que la hoja de vida la
  // muestre y para que cuente en lo que falta por completar.
  const { data: firma } = await supabase
    .from('signatures').select('signature_data').eq('user_id', user.id).maybeSingle()

  // Lo que la empresa ya tiene registrado llega diligenciado.
  //
  // Antes la encuesta arrancaba del todo en blanco: la pantalla saludaba al
  // trabajador por su nombre y acto seguido le pedía que escribiera ese mismo
  // nombre, además del cargo, el área y la sede que ya figuran en su registro.
  // Se le pedía confirmar lo que la empresa sabe, no aportar lo que no sabe.
  //
  // Nada queda guardado por mostrarlo: son valores propuestos. Si algo está
  // mal, el trabajador lo corrige y al guardar manda lo corregido.
  const ficha: Record<string, any> = { ...(data ?? {}), firma_electronica: firma?.signature_data ?? null }
  const llenar = (campo: string, valor: unknown) => {
    const actual = ficha[campo]
    const vacio = actual === null || actual === undefined || String(actual).trim() === ''
    if (vacio && valor != null && String(valor).trim() !== '') ficha[campo] = valor
  }

  // El nombre completo se parte en apellidos y nombres con la convención de la
  // casa. Si la ficha ya los tiene, manda la ficha.
  if (!ficha.nombres || !ficha.apellidos) {
    const partes = partirNombre({
      name: (user as any).name ?? '',
      nombres: ficha.nombres, apellidos: ficha.apellidos,
    })
    llenar('apellidos', partes.apellidos)
    llenar('nombres', partes.nombres)
  }

  // El cargo y el área son los de la cuenta: es lo que usan Personas, los
  // filtros y los reportes. La ficha muestra esos, no una copia suya.
  ficha.cargo_confirmado = (user as any).cargo ?? ''
  ficha.area_confirmada = (user as any).area ?? ''
  llenar('email_personal', (user as any).correo)

  return NextResponse.json(ficha)
}

// Exact columns that exist in the worker_profiles table
const ALLOWED_COLS = new Set([
  'photo_url','doc_type','nombres','apellidos','fecha_nacimiento','sexo','estado_civil',
  'nacionalidad','ciudad_nacimiento','depto_nacimiento','ciudad_residencia','depto_residencia',
  'direccion','barrio','telefono','email_personal',
  'con_quien_vive','num_personas_hogar','num_hijos','dependientes_economicos','cabeza_hogar',
  'contacto_emergencia','parentesco_contacto','tel_contacto',
  'tipo_vivienda','tenencia_vivienda','estrato','servicios_publicos','acceso_internet',
  'nivel_educativo','profesion','estudios_tecnicos','estudios_tecnologicos',
  'estudios_universitarios','especializacion','otros_estudios','cursos_certificados','actualmente_estudia',
  'cargo_confirmado','area_confirmada','centro_trabajo','jefe_inmediato','fecha_ingreso',
  'tipo_contrato',
  'estatura_cm','peso_kg','talla_camisa','talla_pantalon','talla_overol',
  'talla_chaqueta','talla_impermeable','talla_zapato','talla_botas','talla_guantes','obs_tallas',
  'municipio_vivienda','medio_transporte','tiempo_desplazamiento','distancia_aprox',
  'conduce_vehiculo','tipo_vehiculo',
  'realiza_actividad_fisica','dias_actividad_fisica','tipo_actividad_fisica','horas_sueno',
  'descanso_adecuado','desayuna_diariamente','comidas_al_dia','consume_frutas','consume_verduras',
  'fuma','cigarrillos_dia','consumo_alcohol','consume_energizantes','consume_psicoactivos',
  'enfermedades_diagnosticadas','hospitalizado','cirugias','cirugias_detalle',
  'alergias','alergias_detalle','medicamentos_permanentes','medicamentos_detalle',
  'limitacion_fisica','limitacion_detalle','antecedentes_familiares',
  'accidentes_trabajo','enfermedades_laborales','restricciones_medicas','restricciones_detalle',
  'usa_gafas','usa_audifonos',
  'trabajo_genera_estres','apoyo_familiar','otro_empleo','es_cuidador',
  'dificultades_economicas','equilibrio_trabajo_vida',
  'licencia_conduccion','categoria_licencia','certificaciones','otras_certificaciones',
  'autoriza_datos','declara_veracidad','fecha_consentimiento',
  // Seguridad social, condición de discapacidad y contactos adicionales
  'grupo_sanguineo','eps','arl','fondo_pension','caja_compensacion',
  'tiene_discapacidad','discapacidad_detalle','poblacion_vulnerable',
  'telefono_alterno','contacto_emergencia2','parentesco_contacto2','tel_contacto2',
  // Picaduras de abejas y avispas: riesgo prioritario de la operación.
  'picadura_abeja','sintomas_picadura','alergia_picadura_dx','urgencia_picadura',
  'recomendacion_picadura','recomendacion_picadura_detalle',
])

export async function PUT(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const companyId = await getActiveCompanyId()
  const body = await req.json()

  // El superadmin puede editar el perfil de cualquier trabajador de su empresa;
  // cualquier otro rol solo puede escribir sobre el suyo.
  let targetUserId = user.id
  if (body.user_id && body.user_id !== user.id) {
    if (!tienePermiso(user.role, user.permissions, 'personal.editar')) {
      return NextResponse.json({ error: 'No tiene permiso para editar el perfil de otro trabajador' }, { status: 403 })
    }
    const { data: target } = await supabase
      .from('users').select('id, company_id').eq('id', body.user_id).maybeSingle()
    if (!target || (companyId && target.company_id !== companyId)) {
      return NextResponse.json({ error: 'Trabajador no encontrado' }, { status: 404 })
    }
    targetUserId = target.id
  }

  // La empresa de la cuenta que se edita (la del trabajador, no la del que edita).
  const { data: cuenta } = await supabase
    .from('users').select('company_id, area').eq('id', targetUserId).maybeSingle()
  const empresaCuenta = cuenta?.company_id ?? companyId

  // Strip any client-side-only fields that don't exist as DB columns
  const sanitized: Record<string, any> = {}
  for (const [k, v] of Object.entries(body)) {
    if (ALLOWED_COLS.has(k)) sanitized[k] = v
  }

  // El área se escoge del catálogo y queda igual en la ficha y en la cuenta.
  // Antes la ficha guardaba el texto escrito a mano y la cuenta se quedaba con
  // la anterior: Personas y los filtros mostraban una cosa y la ficha otra.
  // Si el área ya era la de la cuenta, no se vuelve a validar.
  let areaCuenta: { area: string; area_id: string | null } | null = null
  if (sanitized.area_confirmada !== undefined) {
    const texto = String(sanitized.area_confirmada ?? '').trim()
    if (texto === (cuenta?.area ?? '').trim()) {
      sanitized.area_confirmada = texto
    } else if (!texto) {
      sanitized.area_confirmada = ''
      areaCuenta = { area: '', area_id: null }
    } else {
      const id = await idDeArea(texto, empresaCuenta)
      if (!id) {
        return NextResponse.json({
          error: `El área «${texto}» no existe. Escógela de la lista o pide que se cree en Áreas.`,
        }, { status: 400 })
      }
      const nombre = await nombreDeArea(id)
      sanitized.area_confirmada = nombre
      areaCuenta = { area: nombre, area_id: id }
    }
  }
  const cargoCuenta = sanitized.cargo_confirmado !== undefined
    ? (String(sanitized.cargo_confirmado ?? '').trim() || null)
    : undefined

  // Una edición parcial (por ejemplo solo la sede desde administración) no puede
  // recalcular el avance sobre lo recibido: hay que medirlo sobre el perfil completo.
  const { data: actual } = await supabase
    .from('worker_profiles').select('*').eq('user_id', targetUserId).maybeSingle()

  // Lo que escribe el trabajador también se normaliza en el servidor: la
  // pantalla ya lo muestra en mayúscula, pero el dato guardado es el que vale.
  // La estatura entra en centímetros venga como venga. «1,70» guardado tal
  // cual daba un índice de masa corporal de 200.000 y arruinaba el promedio
  // de toda la empresa. Se arregla aquí y no solo en la pantalla, porque el
  // dato guardado es el que después se promedia.
  if (sanitized.estatura_cm !== undefined) {
    const cm = estaturaEnCm(sanitized.estatura_cm)
    if (cm !== null) sanitized.estatura_cm = cm
  }

  const payload = {
    ...normalizarPerfil(sanitized),
    user_id: targetUserId,
    company_id: companyId,
    completion_pct: calcPct({ ...(actual ?? {}), ...sanitized }),
    updated_at: new Date().toISOString(),
  }

  const { data, error } = await supabase
    .from('worker_profiles')
    .upsert(payload, { onConflict: 'user_id' })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // El área y el cargo se copian a la cuenta, que es lo que leen Personas, los
  // filtros, las listas de asistencia y los reportes. Así la ficha y la cuenta
  // no pueden quedar con valores distintos.
  if (areaCuenta) {
    await supabase.from('users').update(areaCuenta).eq('id', targetUserId)
  }
  if (cargoCuenta !== undefined) {
    await supabase.from('users').update({ cargo: cargoCuenta }).eq('id', targetUserId)
    await vincularCargoUsuario(targetUserId, cargoCuenta)
  }

  return NextResponse.json(data)
}
