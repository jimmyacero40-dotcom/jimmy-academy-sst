import { NextRequest, NextResponse } from 'next/server'
import {
  medirEspacio, recogerBasura, enTamano, avisarSiSeLlena,
} from '@/lib/almacenamiento'

/**
 * Recoge cada noche los archivos que ya no usa nadie.
 *
 * Es el respaldo de lo que se borra a diario: cuando se elimina un registro
 * sus renglones se van con él, pero una imagen suelta en el almacenamiento no
 * la arrastra nadie. Esto la recoge sin que haya que acordarse.
 *
 * No toca nada que siga nombrado en alguna parte de la base, y se detiene
 * solo si de golpe «sobra» más de la mitad de una bodega, que sería señal de
 * que algo dejó de reconocer las direcciones y no de que haya tanta basura.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const antes = await medirEspacio()
  const recogida = await recogerBasura()
  const despues = await medirEspacio()
  // Y después de limpiar se mira cómo quedó: si cruzó un escalón —la mitad,
  // el setenta, el noventa— se avisa por correo, una sola vez por escalón.
  const aviso = await avisarSiSeLlena().catch(e => ({ avisado: false, motivo: String(e?.message ?? e) }))

  return NextResponse.json({
    aviso,
    borrados: recogida.borrados,
    liberado: enTamano(recogida.liberado),
    detenidas: recogida.detenidas,
    ocupado: Math.round(despues.parte * 100) + '%',
    antes: enTamano(antes.base.ocupa + antes.archivos.ocupa),
    ahora: enTamano(despues.base.ocupa + despues.archivos.ocupa),
  })
}
