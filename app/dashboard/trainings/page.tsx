'use client'

import { useState, useRef, useEffect } from 'react'
import { motion } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { extractPPTXSlides, getCourseData, getCustomQuestions } from '@/lib/pptx-extractor'
import { subirDiapositivasEnLotes } from '@/lib/subir-diapositivas'
import { QuestionBuilder } from './QuestionBuilder'
import {
  BookOpen, Plus, Search, Clock, CheckCircle, AlertCircle,
  Users, Star, Play, Upload, ChevronRight, X, Award, Zap,
  FileText, Layers, Trash2, Loader2, Calendar, Save, Download,
  ImagePlus, Copy, Archive, ArchiveRestore, Tag, Filter, RotateCcw,
  Pencil, RefreshCw, FileUp, AlignLeft, HelpCircle, History, FileDown, ClipboardList, Check, Sparkles,
  LayoutGrid, List, AlertTriangle
} from 'lucide-react'
import { TEMAS, nombreTema, colorTema, sugerirTema, TEMA_POR_DEFECTO } from '@/lib/temas'
import { comprimirImagen, comprimirDiapositivas } from '@/lib/comprimir-imagen'
import { useRol } from '@/lib/usar-rol'
import OrganizarTemas from '@/components/trainings/OrganizarTemas'
import MenuCurso from '@/components/trainings/MenuCurso'
import ConfirmarAccion from '@/components/trainings/ConfirmarAccion'
import {
  getCourseReadiness, COLOR_PREPARACION, NOMBRE_PREPARACION, type EstadoPreparacion,
} from '@/lib/preparacion-curso'
import AttendanceWizard from '@/components/AttendanceWizard'

const CARD_ACCENT_COLORS = [
  '#06B6D4', '#0891B2', '#6BA644', '#10B981',
  '#F59E0B', '#8595AD', '#3B82F6', '#0B1736',
]

const CATEGORIES = ['Obligatorio', 'Especializado', 'Induccion', 'Reinduccion', 'Complementario']
const RISK_TYPES = ['Alto riesgo', 'Riesgo físico', 'Riesgo químico', 'Riesgo biomecánico', 'Riesgo psicosocial', 'General']

const statusStyles: Record<string, { label: string; color: string; bg: string; border: string }> = {
  activo:     { label: 'Vigente',     color: '#60A5FA', bg: 'rgba(96,165,250,0.1)',   border: 'rgba(96,165,250,0.25)' },
  completado: { label: 'Completado',  color: '#6EE7B7', bg: 'rgba(16,185,129,0.1)',  border: 'rgba(16,185,129,0.25)' },
  vencido:    { label: 'Vencido',     color: '#FCA5A5', bg: 'rgba(239,68,68,0.1)',   border: 'rgba(239,68,68,0.25)' },
  archivado:  { label: 'Archivado',   color: '#94A3B8', bg: 'rgba(148,163,184,0.1)', border: 'rgba(148,163,184,0.25)' },
}

// Pre-carga dimensiones de una imagen (data URL) para escalar correctamente
function getImgDims(src: string): Promise<{w: number; h: number}> {
  return new Promise(resolve => {
    const img = new window.Image()
    img.onload  = () => resolve({ w: img.naturalWidth,  h: img.naturalHeight })
    img.onerror = () => resolve({ w: 4, h: 1 })
    img.src = src
  })
}

// Calcula la intensidad a partir del horario ingresado ("8:00 AM - 12:00 PM", "01:00 pm a 02:00 pm")
function calcIntensidad(horario: string): string {
  if (!horario) return ''
  const norm = horario.replace(/\s+a\s+/i, ' - ')
  const parts = norm.split(/\s*[-–]\s*/)
  if (parts.length < 2) return ''
  const parseT = (t: string) => {
    const m = t.trim().match(/(\d+):(\d+)\s*(am|pm)?/i)
    if (!m) return null
    let h = parseInt(m[1]), min = parseInt(m[2])
    const mer = (m[3] || '').toLowerCase()
    if (mer === 'pm' && h !== 12) h += 12
    if (mer === 'am' && h === 12) h = 0
    return h * 60 + min
  }
  const t1 = parseT(parts[0]), t2 = parseT(parts[1])
  if (t1 === null || t2 === null || t2 <= t1) return ''
  const diff = t2 - t1
  if (diff < 60) return `${diff} min`
  const hrs = Math.floor(diff / 60), mins = diff % 60
  if (mins === 0) return `${hrs} hora${hrs !== 1 ? 's' : ''}`
  return `${hrs}h ${mins}min`
}

async function downloadAttendanceList(training: any) {
  let horario = ''
  let dirigidoA = 'TRABAJADORES'

  if (!training._skipPrompt) {
    const h = prompt('Ingrese el HORARIO (ej: 8:00 AM - 4:30 PM):')
    if (h === null) return
    horario = h
    dirigidoA = prompt('DIRIGIDO A (ej: TRABAJADORES, ÁREA OPERATIVA, COPASST):') ?? 'TRABAJADORES'
  }

  try {
    const dateParam = training._filterDate ? `?date=${encodeURIComponent(training._filterDate)}` : ''
    const res = await fetch(`/api/trainings/${training.id}/attendance${dateParam}`)
    if (!res.ok) { alert('Error API: ' + res.status); return }
    const data = await res.json()
    if (!data?.training) { alert('Sin datos'); return }

    const jsPDF = (await import('jspdf')).default
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' })
    const { training: tr, participants, companyName, companyLogo } = data

    // Intensidad calculada desde el horario ingresado
    const intensidad = calcIntensidad(horario || '')

    const W = 279.4, M = 8, usable = W - 2 * M
    const today = new Date().toLocaleDateString('es-CO')
    const CG: [number,number,number] = [56,118,29], CO: [number,number,number] = [230,145,56]
    const CLO: [number,number,number] = [248,216,176], CLG: [number,number,number] = [198,224,180]
    const CW: [number,number,number] = [255,255,255], CB: [number,number,number] = [0,0,0]
    const rawW = [16,18,18,20,20,20,20,30,30,30,41]
    const tot  = rawW.reduce((a,b)=>a+b,0)
    const cols = rawW.map(w=>(w/tot)*usable)
    const colX = cols.reduce((a: number[],w,i)=>{a.push(i===0?M:a[i-1]+cols[i-1]);return a},[] as number[])
    const cX = (c:number)=>colX[c]
    const cW = (f:number,t:number)=>{let w=0;for(let i=f;i<=t;i++)w+=cols[i];return w}
    const fl = (x:number,yy:number,w:number,h:number,c:[number,number,number])=>{doc.setFillColor(c[0],c[1],c[2]);doc.rect(x,yy,w,h,'F')}
    const bd = (x:number,yy:number,w:number,h:number)=>{doc.setDrawColor(80,80,80);doc.setLineWidth(0.25);doc.rect(x,yy,w,h,'S')}
    const cl = (x:number,yy:number,w:number,h:number,txt:string,o?:{bg?:[number,number,number],color?:[number,number,number],bold?:boolean,size?:number,align?:'left'|'center'})=>{
      if(o?.bg)fl(x,yy,w,h,o.bg);bd(x,yy,w,h);if(!txt)return
      const sz=o?.size||7,b=o?.bold||false,c=o?.color||CB,al=o?.align||'center'
      doc.setFontSize(sz);doc.setFont('helvetica',b?'bold':'normal');doc.setTextColor(c[0],c[1],c[2])
      const tx=al==='center'?x+w/2:x+2,ty=yy+h/2+sz*0.12
      let ft=txt;const mw=w-4;while(doc.getTextWidth(ft)>mw&&ft.length>1)ft=ft.slice(0,-1);if(ft!==txt&&ft.length>0)ft+='..'
      doc.text(ft,tx,ty,{align:al==='center'?'center':'left'})
    }

    // Pre-cargar dimensiones de firmas para escalar sin distorsión
    const sigDims: Record<number, {w: number; h: number}> = {}
    for (let r = 0; r < participants.length; r++) {
      if (participants[r]?.signature) {
        sigDims[r] = await getImgDims(participants[r].signature)
      }
    }

    let y = M
    const r0H=14, logoW=cW(0,1)
    // El logo va en una sola celda que cubre el título y las dos filas de
    // versión y código, centrado y sin deformarse.
    const bloqueLogoH = r0H + 6 + 6
    if(companyLogo){
      bd(cX(0),y,logoW,bloqueLogoH)
      try{
        const fmt = /^data:image\/jpe?g/i.test(companyLogo) ? 'JPEG' : 'PNG'
        const {w:iw,h:ih} = await getImgDims(companyLogo)
        const maxW = logoW-6, maxH = bloqueLogoH-6
        const ok = iw>0 && ih>0 && isFinite(iw) && isFinite(ih)
        const esc = ok ? Math.min(maxW/iw, maxH/ih) : 0
        const w = ok ? iw*esc : maxW, h = ok ? ih*esc : maxH
        doc.addImage(companyLogo,fmt,cX(0)+(logoW-w)/2,y+(bloqueLogoH-h)/2,w,h)
      }catch{}
    }
    else cl(cX(0),y,logoW,bloqueLogoH,companyName||'',{bold:true,size:8})
    cl(cX(2),y,cW(2,10),r0H,'REGISTRO DE ASISTENCIA A CAPACITACIÓN Y/O EVENTOS',{bold:true,size:12});y+=r0H
    cl(cX(2),y,cols[2],6,'Versión',{bold:true,size:6.5});cl(cX(3),y,cW(3,4),6,'Código',{bold:true,size:6.5})
    cl(cX(5),y,cols[5],6,'Área',{bold:true,size:6.5});cl(cX(6),y,cW(6,8),6,'Fecha de Elaboración',{bold:true,size:6.5})
    cl(cX(9),y,cW(9,10),6,'Fecha de Revisión',{bold:true,size:6.5});y+=6
    cl(cX(2),y,cols[2],6,'1',{size:7});cl(cX(3),y,cW(3,4),6,'AVC-FR05',{size:7})
    cl(cX(5),y,cols[5],6,'CEO',{size:7});cl(cX(6),y,cW(6,8),6,'14/10/2025',{size:7});cl(cX(9),y,cW(9,10),6,'22/01/2026',{size:7});y+=6
    cl(cX(0),y,cW(0,1),9,'FECHA',{bg:CG,color:CW,bold:true,size:8});cl(cX(2),y,cW(2,3),9,today,{size:8})
    cl(cX(4),y,cW(4,5),9,'HORARIO',{bg:CG,color:CW,bold:true,size:8});cl(cX(6),y,cW(6,7),9,horario||'',{size:7})
    cl(cX(8),y,cW(8,9),9,'INTENSIDAD',{bg:CG,color:CW,bold:true,size:8});cl(cX(10),y,cols[10],9,intensidad,{size:7});y+=9
    cl(cX(0),y,cW(0,1),9,'ORGANIZADO POR',{bg:CG,color:CW,bold:true,size:7});cl(cX(2),y,cW(2,3),9,'SST-AGROVENTURE CAPITAL',{size:6})
    cl(cX(4),y,cW(4,5),9,'REALIZADO POR',{bg:CG,color:CW,bold:true,size:7})
    const rpX=cX(6),rpW=cW(6,7);fl(rpX,y,rpW,9,CW);bd(rpX,y,rpW,9)
    doc.setFontSize(7);doc.setFont('helvetica','bold');doc.setTextColor(0,0,0)
    doc.text('Jimmy J. Acero. C.',rpX+rpW/2,y+3.5,{align:'center'})
    doc.setFontSize(5.5);doc.setFont('helvetica','normal')
    doc.text('Profesional SST',rpX+rpW/2,y+7,{align:'center'})
    cl(cX(8),y,cW(8,9),9,'DIRIGIDO A',{bg:CG,color:CW,bold:true,size:7})
    cl(cX(10),y,cols[10],9,dirigidoA.toUpperCase(),{size:7});y+=9
    cl(cX(0),y,usable,7,'TEMARIO DEL EVENTO',{bg:CO,color:CW,bold:true,size:9});y+=7
    cl(cX(0),y,usable,6,tr.title,{bold:true,size:8,align:'left'});y+=6
    const temarioContent = tr.temario || tr.description || ''
    const dl: string[] = temarioContent ? doc.splitTextToSize(temarioContent, usable-4) : []
    // Texto justificado: distribuye espacio entre palabras excepto en la última línea
    const justifyLine = (line: string, x: number, yy: number, maxW: number, isLast: boolean) => {
      const words = line.trim().split(' ')
      if (isLast || words.length <= 1) { doc.text(line, x+2, yy); return }
      const totalW = words.reduce((s,w)=>s+doc.getTextWidth(w),0)
      const gap = (maxW-4-totalW)/(words.length-1)
      let cx = x+2
      words.forEach(w=>{ doc.text(w,cx,yy); cx+=doc.getTextWidth(w)+gap })
    }
    for(let i=0;i<8;i++){
      if(!dl[i]&&i>0&&!dl[i-1])break
      fl(cX(0),y,usable,6,CW);bd(cX(0),y,usable,6)
      if(dl[i]){
        doc.setFontSize(7);doc.setFont('helvetica','normal');doc.setTextColor(0,0,0)
        justifyLine(dl[i],cX(0),y+4.5,usable,i===dl.length-1)
      }
      y+=6
    }
    cl(cX(0),y,usable,7,'REGISTRO DE PARTICIPANTES',{bg:CO,color:CW,bold:true,size:9});y+=7
    const thH=8
    const drawTH=()=>{
      cl(cX(0),y,cols[0],thH,'Nº',{bg:CLO,bold:true,size:8})
      cl(cX(1),y,cW(1,2),thH,'CÉDULA',{bg:CLO,bold:true,size:8})
      cl(cX(3),y,cW(3,6),thH,'NOMBRES Y APELLIDOS',{bg:CLO,bold:true,size:8})
      cl(cX(7),y,cW(7,9),thH,'CARGO',{bg:CLO,bold:true,size:8})
      cl(cX(10),y,cols[10],thH,'FIRMA',{bg:CLO,bold:true,size:8})
      y+=thH
    }
    drawTH()
    const rowH=10, totalR=Math.max(participants.length,20)
    for(let r=0;r<totalR;r++){
      if(y+rowH>215.9-M){doc.addPage();y=M;drawTH()}
      const p=participants[r]
      cl(cX(0),y,cols[0],rowH,String(r+1),{bg:CW,bold:true,size:8})
      cl(cX(1),y,cW(1,2),rowH,p?.cedula||'',{bg:CW,size:8})
      cl(cX(3),y,cW(3,6),rowH,p?.name||'',{bg:CW,size:8,align:'left'})
      cl(cX(7),y,cW(7,9),rowH,p?.cargo||'',{bg:CW,size:7,align:'left'})
      fl(cX(10),y,cols[10],rowH,CW); bd(cX(10),y,cols[10],rowH)
      if(p?.signature && sigDims[r]) {
        try {
          const { w: iw, h: ih } = sigDims[r]
          const aspect = iw / (ih || 1)
          const maxH   = rowH - 2
          const maxW   = cols[10] - 4
          const drawH  = Math.min(maxH, maxW / aspect)
          const drawW  = drawH * aspect
          const sx     = cX(10) + (cols[10] - drawW) / 2
          const sy     = y + (rowH - drawH) / 2
          doc.addImage(p.signature, 'PNG', sx, sy, drawW, drawH)
        } catch {}
      }
      y+=rowH
    }
    const fname = 'Asistencia_'+tr.title.replace(/[^a-zA-Z0-9]/g,'_').slice(0,30)+'.pdf'
    doc.save(fname)
  } catch (err: any) {
    console.error('Error PDF:', err)
    alert('Error: ' + (err?.message || err))
  }
}

export default function BibliotecaPage() {
  const router = useRouter()
  const { data: session } = useSession()
  // Nunca 'worker' por omisión: eso le quitaba los botones de administración
  // al administrador mientras la sesión se volvía a confirmar.
  const { rol: userRole, puede } = useRol()
  const isAdmin = puede('formacion.editar')
  const [trainings, setTrainings] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [highlightId, setHighlightId] = useState<number | null>(null)
  const [statusFilter, setStatusFilter] = useState('activos')
  const [categoryFilter, setCategoryFilter] = useState('todos')
  const [showModal, setShowModal] = useState(false)
  const [newCourse, setNewCourse] = useState({ name: '', duration: '', description: '', category: 'Obligatorio', risk_type: '', valid_from: '', valid_until: '' })
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [creating, setCreating] = useState(false)
  const [uploadProgress, setUploadProgress] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [migrating, setMigrating] = useState(false)
  const [duplicating, setDuplicating] = useState<number | null>(null)

  const [editingTraining, setEditingTraining] = useState<any>(null)
  const [editValidFrom, setEditValidFrom] = useState('')
  const [editValidUntil, setEditValidUntil] = useState('')
  const [savingValidity, setSavingValidity] = useState(false)

  // ── Edit training full modal ──────────────────────────────────────────────
  const [editCourse, setEditCourse] = useState<any>(null)
  const [editForm, setEditForm] = useState({
    title: '', category: 'Obligatorio', description: '', duration: '8h',
    status: 'activo', temario: '', valid_from: '', valid_until: '',
    tema: TEMA_POR_DEFECTO, obligatorio: false,
  })
  const [editFile, setEditFile] = useState<File | null>(null)
  const editFileRef = useRef<HTMLInputElement>(null)
  const [savingEdit, setSavingEdit] = useState(false)
  const [editProgress, setEditProgress] = useState('')
  const [showPPTXSection, setShowPPTXSection] = useState(false)

  const [editTab, setEditTab] = useState<'info' | 'questions'>('info')

  // ── Dirty-check state for each modal ─────────────────────────────────────
  const [isDirtyCreate, setIsDirtyCreate] = useState(false)
  const [confirmCreate, setConfirmCreate] = useState(false)
  const [isDirtyEdit, setIsDirtyEdit] = useState(false)
  const [confirmEdit, setConfirmEdit] = useState(false)
  const [isDirtyValidity, setIsDirtyValidity] = useState(false)
  const [confirmValidity, setConfirmValidity] = useState(false)

  // ── Attendance history modal (per-training) ───────────────────────────────
  const [historyTraining, setHistoryTraining] = useState<any>(null)
  const [historySessions, setHistorySessions] = useState<{ date: string; count: number }[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)

  // ── Attendance wizard ─────────────────────────────────────────────────────
  const [wizardTraining, setWizardTraining] = useState<any>(null)
  // Archivar y eliminar se confirman en un dialogo propio, no en el del
  // navegador: ahí no se alcanza a leer de qué curso se está hablando.
  const [porArchivar, setPorArchivar] = useState<any>(null)
  const [porEliminar, setPorEliminar] = useState<any>(null)
  const [borrando, setBorrando] = useState(false)
  const [prepFilter, setPrepFilter] = useState<'todos' | EstadoPreparacion>('todos')
  const [temaFilter, setTemaFilter] = useState('todos')
  const [organizando, setOrganizando] = useState(false)
  /**
   * Por filas de tema o en una sola parrilla.
   *
   * Con sesenta y seis cursos ordenados por fecha de creación no se encuentra
   * nada: entrar y ver "Emergencias", "Salud" o "Lo que falta preparar" dice
   * mucho más. La parrilla se queda para cuando se busca algo puntual, y se
   * recuerda la que usted dejó puesta.
   */
  const [vista, setVista] = useState<'temas' | 'lista'>('temas')
  useEffect(() => {
    try {
      const v = localStorage.getItem('biblioteca-vista')
      if (v === 'temas' || v === 'lista') setVista(v)
    } catch (_) {}
  }, [])
  const cambiarVista = (v: 'temas' | 'lista') => {
    setVista(v)
    try { localStorage.setItem('biblioteca-vista', v) } catch (_) {}
  }
  const [companyInfo, setCompanyInfo] = useState({ name: '', logo: '' })

  // ── Registro de Capacitaciones panel ─────────────────────────────────────
  const [showRegister, setShowRegister] = useState(false)
  const [registerSessions, setRegisterSessions] = useState<{ course: string; date: string; trainingId: number | null; count: number }[]>([])
  const [registerLoading, setRegisterLoading] = useState(false)
  const [registerSearch, setRegisterSearch] = useState('')

  const openEditCourse = (t: any) => {
    setEditCourse(t)
    setEditForm({
      title: t.title || '',
      category: t.category || 'Obligatorio',
      description: t.description || '',
      duration: t.duration || '8h',
      status: t.status || 'activo',
      temario: t.temario || '',
      valid_from: t.valid_from || '',
      valid_until: t.valid_until || '',
      tema: t.tema || sugerirTema(t.title || '', t.description),
      obligatorio: t.obligatorio ?? (t.category === 'Obligatorio'),
    })
    setEditFile(null)
    setShowPPTXSection(false)
    setEditProgress('')
    setEditTab('info')
    setIsDirtyEdit(false); setConfirmEdit(false)
  }

  const openRegister = async () => {
    setShowRegister(true)
    setRegisterSessions([])
    setRegisterLoading(true)
    try {
      const res = await fetch('/api/trainings/attendance-log')
      if (res.ok) {
        const data = await res.json()
        setRegisterSessions(data.sessions || [])
      }
    } catch {}
    setRegisterLoading(false)
  }

  const downloadSessionPDF = async (session: { course: string; date: string; trainingId: number | null; count: number }) => {
    if (!session.trainingId) { alert('No se encontró el ID de la capacitación'); return }
    const fakeTraining = { id: session.trainingId, _filterDate: session.date, _skipPrompt: true }
    await downloadAttendanceList(fakeTraining)
  }

  const openAttendanceHistory = async (e: React.MouseEvent, t: any) => {
    e.stopPropagation()
    setHistoryTraining(t)
    setHistorySessions([])
    setHistoryLoading(true)
    try {
      const res = await fetch(`/api/trainings/${t.id}/attendance?sessions=1`)
      if (res.ok) {
        const data = await res.json()
        setHistorySessions(data.sessions || [])
      }
    } catch {}
    setHistoryLoading(false)
  }

  const handleEditSave = async () => {
    if (!editCourse || !editForm.title.trim()) return
    setSavingEdit(true)
    setEditProgress('Guardando información...')

    try {
      // 1. Save general info
      const res = await fetch('/api/trainings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editCourse.id,
          title: editForm.title.trim(),
          category: editForm.category,
          description: editForm.description,
          duration: editForm.duration,
          status: editForm.status,
          temario: editForm.temario || null,
          valid_from: editForm.valid_from || null,
          valid_until: editForm.valid_until || null,
          tema: editForm.tema,
          obligatorio: !!editForm.obligatorio,
        }),
      })
      if (!res.ok) {
        const d = await res.json()
        alert('Error al guardar: ' + (d.error || 'desconocido'))
        setSavingEdit(false)
        setEditProgress('')
        return
      }

      // 2. Replace PPTX if a new file was selected
      if (editFile && /\.(pptx|pdf)$/i.test(editFile.name)) {
        let slides: string[] = []
        let texts: string[] = []
        let expectedCount = 0

        if (/\.pptx$/i.test(editFile.name)) {
          try {
            const result = await extractPPTXSlides(editFile, setEditProgress)
            slides = result.images
            texts = result.texts
            expectedCount = slides.length
          } catch (e) { console.error('PPTX extract error', e) }
        } else if (/\.pdf$/i.test(editFile.name)) {
          try {
            setEditProgress('Extrayendo páginas del PDF...')
            const { extractPDFImages } = await import('@/lib/pdf-extractor')
            slides = await extractPDFImages(editFile)
            expectedCount = slides.length
          } catch (e) { console.error('PDF extract error', e) }
        }

        if (slides.length > 0) {
          setEditProgress('Optimizando imágenes...')
          slides = await comprimirDiapositivas(slides)
          const slidesPayload = slides.map((img, i) => ({
            slide_index: i, image_data: img, slide_text: texts[i] || '',
          }))
          const r = await subirDiapositivasEnLotes(editCourse.id, slidesPayload, setEditProgress)
          if (!r.ok) {
            // Antes esto se tragaba el fallo: la persona esperaba un buen rato
            // y el material se quedaba como estaba, sin un solo aviso.
            setEditProgress('')
            alert(`No se pudo reemplazar el material: ${r.error}

Se alcanzaron a guardar ${r.guardadas} de ${slides.length} diapositivas.`)
            setSavingEdit(false)
            return
          }
          setEditProgress(`✓ ${r.guardadas} diapositivas actualizadas`)
          await new Promise(res => setTimeout(res, 1000))
        } else if (expectedCount === 0) {
          setEditProgress('')
          alert('No se pudo leer ninguna página de ese archivo. Revise que el PDF o el PPTX no esté dañado.')
          setSavingEdit(false)
          return
        }

        // Upload original PPTX to storage
        if (/\.pptx$/i.test(editFile.name)) {
          setEditProgress('Guardando archivo original...')
          const fd = new FormData()
          fd.append('file', editFile)
          await fetch(`/api/trainings/${editCourse.id}/upload-pptx`, { method: 'POST', body: fd })
        }

        const updatedCover = slides.find(s => s) || editCourse.cover_url
        setTrainings(prev => prev.map(t => t.id === editCourse.id
          ? { ...t, ...editForm, cover_url: updatedCover, slides_count: slides.length, file_name: editFile.name }
          : t
        ))
      } else {
        setTrainings(prev => prev.map(t => t.id === editCourse.id
          ? { ...t, ...editForm }
          : t
        ))
      }

      setIsDirtyEdit(false); setEditCourse(null)
    } catch (e: any) {
      alert('Error: ' + e.message)
    } finally {
      setSavingEdit(false)
      setEditProgress('')
    }
  }

  const downloadPPTX = async (e: React.MouseEvent, t: any) => {
    e.stopPropagation()
    if (!t.file_name) { alert('Esta capacitación no tiene un PowerPoint guardado.'); return }
    try {
      const res = await fetch(`/api/trainings/${t.id}/download`)
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        alert(err.error || 'No se encontró el archivo PowerPoint original. Sube o reemplaza la presentación para habilitarlo.')
        return
      }
      const { url } = await res.json()
      const a = document.createElement('a')
      a.href = url
      a.download = t.file_name
      a.click()
    } catch (e: any) {
      alert('Error al descargar: ' + e.message)
    }
  }

  useEffect(() => {
    fetch('/api/company-info').then(r => r.ok ? r.json() : {}).then((d: any) => {
      if (d?.name || d?.logo_url) setCompanyInfo({ name: d.name || '', logo: d.logo_url || '' })
    }).catch(() => {})
  }, [])

  useEffect(() => {
    async function loadAndMigrate() {
      let apiTrainings: any[] = []
      try {
        const res = await fetch('/api/trainings')
        const data = await res.json()
        if (Array.isArray(data)) apiTrainings = data
      } catch (_) {}

      try {
        const saved = localStorage.getItem('sst-trainings')
        if (saved) {
          const localTrainings = JSON.parse(saved)
          if (Array.isArray(localTrainings) && localTrainings.length > 0 && apiTrainings.length === 0) {
            setMigrating(true)
            for (const t of localTrainings) {
              let slides: string[] = []
              let texts: string[] = []
              try {
                const courseData = await getCourseData(t.id)
                slides = await comprimirDiapositivas(courseData.images || [])
                texts = courseData.texts || []
              } catch (_) {}
              let questions: any[] = []
              try {
                const customQ = await getCustomQuestions(t.id)
                if (customQ.length > 0) questions = customQ
              } catch (_) {}
              try {
                const res = await fetch('/api/trainings', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    title: t.title, category: t.category || 'Obligatorio',
                    duration: t.duration || '8h', description: t.description || '',
                    status: t.status || 'activo', slides_count: slides.length || t.slides || 0,
                    questions_count: t.questions || 5, cover_url: slides[0] || t.cover || null,
                    color: t.color || null, file_name: t.fileName || null, slides, texts, questions,
                  }),
                })
                const created = await res.json()
                if (res.ok) apiTrainings.push(created)
              } catch (_) {}
            }
            localStorage.removeItem('sst-trainings')
            setMigrating(false)
          }
        }
      } catch (_) {}

      setTrainings(apiTrainings)
      setLoading(false)

      const params = typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search) : null

      // Texto que viene del buscador global: queda puesto en el filtro de
      // esta pantalla, con el cursor listo para seguir afinándolo.
      const buscar = params?.get('buscar')
      if (buscar) {
        setSearch(buscar)
        setTimeout(() => {
          const caja = document.querySelector<HTMLInputElement>('[data-buscador-pagina]')
          caja?.focus()
        }, 300)
      }

      // Scroll to highlighted course from command palette
      const hid = params?.get('highlight') ?? null
      if (hid) {
        setHighlightId(parseInt(hid))
        setTimeout(() => {
          const el = document.getElementById(`course-${hid}`)
          el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          // Clear highlight after animation
          setTimeout(() => setHighlightId(null), 3000)
        }, 400)
      }
    }
    loadAndMigrate()
  }, [])

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) setUploadedFile(file)
    e.target.value = ''
  }

  const handleCreateCourse = async () => {
    if (!newCourse.name.trim()) return
    setCreating(true)

    let slides: string[] = []
    let texts: string[] = []
    let expectedCount = 0

    if (uploadedFile && /\.pptx$/i.test(uploadedFile.name)) {
      try {
        const result = await extractPPTXSlides(uploadedFile, setUploadProgress)
        slides = result.images
        texts = result.texts
        expectedCount = slides.length
      } catch (e) { console.error('Error extracting PPTX:', e) }
    } else if (uploadedFile && /\.pdf$/i.test(uploadedFile.name)) {
      try {
        setUploadProgress('Extrayendo páginas del PDF...')
        const { extractPDFImages } = await import('@/lib/pdf-extractor')
        slides = await extractPDFImages(uploadedFile)
        expectedCount = slides.length
      } catch (e) { console.error('Error extracting PDF:', e) }
    }

    try {
      // Create training with slides_count=0 — never shows as ready until slides are uploaded
      setUploadProgress('Creando curso...')
      const res = await fetch('/api/trainings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newCourse.name,
          category: newCourse.category,
          duration: newCourse.duration || '8h',
          description: newCourse.description,
          slides_count: 0,
          cover_url: null,
          color: CARD_ACCENT_COLORS[trainings.length % CARD_ACCENT_COLORS.length],
          file_name: uploadedFile?.name,
          valid_from: newCourse.valid_from || null,
          valid_until: newCourse.valid_until || null,
        }),
      })
      const training = await res.json()
      if (!res.ok) {
        alert(`Error al crear curso: ${training.error || 'Error desconocido'}`)
        setCreating(false); setUploadProgress(''); return
      }

      let finalCount = 0

      if (slides.length > 0) {
        setUploadProgress('Optimizando imágenes...')
        slides = await comprimirDiapositivas(slides)
        const slidesPayload = slides.map((img, i) => ({
          slide_index: i, image_data: img, slide_text: texts[i] || '',
        }))
        const r = await subirDiapositivasEnLotes(training.id, slidesPayload, setUploadProgress)
        if (!r.ok) {
          alert(`No se pudo subir el material: ${r.error}

Se alcanzaron a guardar ${r.guardadas} de ${slides.length} diapositivas.`)
          setCreating(false); setUploadProgress(''); return
        }
        finalCount = r.guardadas
      }

      // Upload the original PPTX for admin download
      if (uploadedFile && /\.pptx$/i.test(uploadedFile.name)) {
        setUploadProgress('Guardando archivo original...')
        const fd = new FormData()
        fd.append('file', uploadedFile)
        await fetch(`/api/trainings/${training.id}/upload-pptx`, { method: 'POST', body: fd })
      }

      // Verify stored count matches what we uploaded
      if (expectedCount > 0) {
        const verifyRes = await fetch(`/api/trainings/${training.id}`)
        const verifyData = await verifyRes.json()
        const storedCount = verifyData.slideCount || 0
        if (storedCount === expectedCount) {
          setUploadProgress(`✓ ${storedCount} diapositivas cargadas correctamente`)
        } else {
          setUploadProgress(`⚠ Se guardaron ${storedCount} de ${expectedCount} diapositivas`)
        }
        finalCount = storedCount
        await new Promise(r => setTimeout(r, 1800))
      }

      const finalTraining = {
        ...training,
        slides_count: finalCount,
        cover_url: slides.find(s => s) || null,
      }
      setTrainings(prev => [finalTraining, ...prev])
      setShowModal(false); setIsDirtyCreate(false)
      setNewCourse({ name: '', duration: '', description: '', category: 'Obligatorio', risk_type: '', valid_from: '', valid_until: '' })
      setUploadedFile(null)
    } catch (e) {
      console.error('Error creating course:', e)
      alert('Error de conexión al crear el curso')
    }

    setCreating(false)
    setUploadProgress('')
  }

  const handleDeleteCourse = async (id: number) => {
    setBorrando(true)
    try {
      await fetch(`/api/trainings?id=${id}`, { method: 'DELETE' })
      setTrainings(prev => prev.filter(t => t.id !== id))
    } catch (_) {}
    setBorrando(false)
    setPorEliminar(null)
  }

  /** Cambiar la portada, que antes vivía suelto dentro del JSX de la tarjeta. */
  const cambiarPortada = async (id: number, file: File) => {
    // Se aligera antes de subirla: ver más de 1600 px en una caja de 290 no
    // se puede, y el peso sí se siente al abrir la biblioteca.
    const liviana = await comprimirImagen(file)
    const fd = new FormData()
    fd.append('file', liviana)
    fd.append('training_id', String(id))
    const res = await fetch('/api/trainings/cover', { method: 'POST', body: fd })
    if (res.ok) {
      const d = await res.json()
      setTrainings(prev => prev.map(tr => tr.id === id ? { ...tr, cover_url: d.cover_url } : tr))
    } else {
      const d = await res.json().catch(() => ({}))
      alert('No se pudo subir la portada: ' + (d.error || res.status))
    }
  }

  const handleDuplicateCourse = async (e: React.MouseEvent, t: any) => {
    e.stopPropagation()
    setDuplicating(t.id)
    try {
      const res = await fetch('/api/trainings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `${t.title} (copia)`,
          category: t.category,
          duration: t.duration,
          description: t.description,
          slides_count: t.slides_count,
          questions_count: t.questions_count,
          cover_url: t.cover_url,
          color: t.color,
          file_name: t.file_name,
          valid_from: t.valid_from,
          valid_until: t.valid_until,
          status: 'activo',
        }),
      })
      if (res.ok) {
        const created = await res.json()
        setTrainings(prev => [created, ...prev])
      }
    } catch (_) {}
    setDuplicating(null)
  }

  const handleArchiveCourse = async (e: React.MouseEvent, t: any) => {
    e.stopPropagation()
    const newStatus = t.status === 'archivado' ? 'activo' : 'archivado'
    try {
      const res = await fetch('/api/trainings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: t.id, status: newStatus }),
      })
      if (res.ok) {
        setTrainings(prev => prev.map(tr => tr.id === t.id ? { ...tr, status: newStatus } : tr))
      }
    } catch (_) {}
  }

  const openEditValidity = (e: React.MouseEvent, t: any) => {
    e.stopPropagation()
    setEditingTraining(t)
    setEditValidFrom(t.valid_from || '')
    setEditValidUntil(t.valid_until || '')
    setIsDirtyValidity(false); setConfirmValidity(false)
  }

  const saveValidity = async () => {
    if (!editingTraining) return
    setSavingValidity(true)
    try {
      const res = await fetch('/api/trainings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingTraining.id,
          valid_from: editValidFrom || null,
          valid_until: editValidUntil || null,
        }),
      })
      if (res.ok) {
        setTrainings(prev => prev.map(t =>
          t.id === editingTraining.id ? { ...t, valid_from: editValidFrom || null, valid_until: editValidUntil || null } : t
        ))
        setIsDirtyValidity(false); setEditingTraining(null)
      }
    } catch (_) {}
    setSavingValidity(false)
  }

  const now = new Date().toISOString().split('T')[0]

  /**
   * El tema del curso, o el que se le propone mientras nadie lo haya fijado.
   *
   * Así la biblioteca queda agrupada desde el primer día sin tocar un solo
   * dato: lo que se propone se ve, y se vuelve definitivo cuando usted lo
   * confirma en "Organizar por temas".
   */
  const temaDe = (t: any) => t?.tema || sugerirTema(t?.title ?? '', t?.description)

  const filtered = trainings.filter(t => {
    if (!t || !t.title) return false
    const q = search.toLowerCase()
    const matchSearch = !q
      || (t.title || '').toLowerCase().includes(q)
      || (t.category || '').toLowerCase().includes(q)
      || (t.description || '').toLowerCase().includes(q)
      || (t.risk_type || '').toLowerCase().includes(q)

    const effectiveStatus = t.valid_until && t.valid_until < now ? 'vencido' : (t.status || 'activo')
    const matchStatus = statusFilter === 'archivados'
      ? t.status === 'archivado'
      : statusFilter === 'activos'
        ? t.status !== 'archivado'
        : effectiveStatus === statusFilter

    const matchCategory = temaFilter === 'todos' || temaDe(t) === temaFilter
    const matchPrep = prepFilter === 'todos' || getCourseReadiness(t as any).status === prepFilter
    return matchSearch && matchStatus && matchCategory && matchPrep
  })

  // Cuántos hay de cada preparación, contando sobre lo que el estado y la
  // categoría ya dejaron ver: el número del filtro tiene que cuadrar con lo
  // que va a salir al pulsarlo.
  const conteoPrep = trainings.reduce((acc, t) => {
    if (!t?.title) return acc
    const efectivo = t.valid_until && t.valid_until < now ? 'vencido' : (t.status || 'activo')
    const porEstado = statusFilter === 'archivados' ? t.status === 'archivado'
      : statusFilter === 'activos' ? t.status !== 'archivado'
      : efectivo === statusFilter
    if (!porEstado) return acc
    if (temaFilter !== 'todos' && temaDe(t) !== temaFilter) return acc
    const e = getCourseReadiness(t as any).status
    acc[e] = (acc[e] ?? 0) + 1
    acc.todos = (acc.todos ?? 0) + 1
    return acc
  }, {} as Record<string, number>)

  const activeTrainings = trainings.filter(t => t.status !== 'archivado')
  const archivedCount = trainings.filter(t => t.status === 'archivado').length
  const sinTema = trainings.filter(t => t?.title && !t.tema).length

  /**
   * Las filas de la pantalla, en el orden en que importan.
   *
   * Primero lo que la ley exige y lo que está a medio armar —que es lo que
   * uno viene a mirar— y después cada tema con lo suyo. Una fila vacía no se
   * dibuja: no hay por qué enseñar un hueco.
   */
  const filas: Array<{ id: string; nombre: string; color: string; pista?: string; tema?: string; cursos: any[] }> = []
  if (filtered.length) {
    const obligatorios = filtered.filter(t => t.obligatorio ?? (t.category === 'Obligatorio'))
    if (obligatorios.length) filas.push({
      id: 'obligatorios', nombre: 'Obligatorios', color: '#FCD34D',
      pista: 'los que la ley exige', cursos: obligatorios,
    })

    const porPreparar = filtered.filter(t => getCourseReadiness(t as any).status !== 'listo')
    if (porPreparar.length) filas.push({
      id: 'preparar', nombre: 'Por preparar', color: '#FCA5A5',
      pista: 'les falta material, evaluación o descripción', cursos: porPreparar,
    })

    for (const tema of TEMAS) {
      const suyos = filtered.filter(t => temaDe(t) === tema.id)
      if (suyos.length) filas.push({
        id: tema.id, nombre: tema.nombre, color: tema.color,
        pista: tema.pista, tema: tema.id, cursos: suyos,
      })
    }
  }

  /**
   * La tarjeta de un curso.
   *
   * Se dibuja igual en las dos vistas: en filas por tema y en la parrilla
   * de cuando se busca algo puntual.
   */
  const tarjeta = (t: any, i: number) => {
    const isExpired = t.valid_until && t.valid_until < now
    const notYetValid = t.valid_from && t.valid_from > now
    const effectiveStatus = isExpired ? 'vencido' : (t.status || 'activo')
    const st = statusStyles[effectiveStatus as keyof typeof statusStyles] || statusStyles.activo
    const progress = (t.enrolled || 0) > 0 ? Math.round(((t.completed || 0) / t.enrolled) * 100) : 0
    const cardAccent = t.color || CARD_ACCENT_COLORS[t.id % CARD_ACCENT_COLORS.length]
    const isArchived = t.status === 'archivado'
    const prep = getCourseReadiness(t as any)
    const colorPrep = COLOR_PREPARACION[prep.status]
    const tema = temaDe(t)
    const esObligatorio = t.obligatorio ?? (t.category === 'Obligatorio')
    return (
      <motion.div key={t.id} id={`course-${t.id}`} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
        className={`terra-card terra-card-lift overflow-hidden cursor-pointer group ${isArchived ? 'opacity-60' : ''}`}
        style={highlightId === t.id ? { outline: '2px solid rgba(245,158,11,0.8)', outlineOffset: 2 } : {}}
        onClick={() => !isArchived && router.push(`/dashboard/trainings/${t.id}`)}>

        <div className="relative h-44 overflow-hidden">
          {t.cover_url && t.cover_url.startsWith('http') ? (
            /* La portada se ve completa, no recortada.
             *
             * Las imágenes no vienen todas de la misma forma: las que se
             * suben a mano son más cuadradas que la caja, y al llenarla se
             * comían el título por los lados —"Prevención del Riesgo
             * Cardiovascula—". Ahora la imagen cabe entera y los lados que
             * sobran los llena ella misma, ampliada y desenfocada, que es
             * como lo resuelven las plataformas de video. No hay franjas
             * negras y no se pierde una letra. */
            <>
              <div className="absolute inset-0" aria-hidden
                style={{
                  backgroundImage: `url(${t.cover_url})`,
                  backgroundSize: 'cover', backgroundPosition: 'center',
                  filter: 'blur(18px) saturate(1.3)', transform: 'scale(1.2)',
                }} />
              <img src={t.cover_url} alt={t.title} loading="lazy"
                className="relative w-full h-full object-contain" />
            </>
          ) : (
            <div className="w-full h-full flex items-center justify-center"
              style={{ background: 'var(--bg-card-hover)' }}>
              <BookOpen size={40} style={{ color: cardAccent, opacity: 0.5 }} />
            </div>
          )}
          {!isArchived && (
            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              <div className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-sm border border-white/30 flex items-center justify-center">
                <Play size={22} className="text-white ml-1" fill="white" />
              </div>
            </div>
          )}

          {isArchived && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40">
              <Archive size={36} className="text-white/40" />
            </div>
          )}

        </div>

        <div className="p-4">
          {/* Las etiquetas van aquí abajo, no encima de la imagen: la portada
              es lo que distingue un curso de otro de un vistazo, y tapada con
              cuatro letreros no se ve. */}
          <div className="flex items-center gap-1.5 flex-wrap mb-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold"
              style={{ background: `${colorTema(tema)}1F`, border: `1px solid ${colorTema(tema)}45`, color: colorTema(tema) }}>
              {nombreTema(tema)}
            </span>
            {esObligatorio && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold"
                title="La ley lo exige: el plan anual avisa si no está programado"
                style={{ background: 'rgba(245,158,11,0.14)', border: '1px solid rgba(245,158,11,0.35)', color: '#FCD34D' }}>
                <AlertTriangle size={9} /> Obligatorio
              </span>
            )}
            {/* Dice la tarea concreta: con cincuenta cursos vacíos, un
                "Borrador" a secas no le dice a nadie qué hacer. */}
            <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold whitespace-nowrap"
              title={prep.pendientes ? prep.checks.filter((c: any) => !c.ok).map((c: any) => c.falta).join(' · ') : 'Este curso está listo para dictarse'}
              style={{ background: colorPrep.fondo, border: `1px solid ${colorPrep.borde}`, color: colorPrep.color }}>
              {prep.etiqueta}
            </span>
            {/* El estado normal no se dice: con sesenta y seis cursos vigentes,
                repetir "Vigente" en todos no informa y parte la fila. */}
            {effectiveStatus !== 'activo' && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-semibold"
                style={{ background: st.bg, border: `1px solid ${st.border}`, color: st.color }}>
                {st.label}
              </span>
            )}
          </div>

          <h3 className="font-bold text-[15px] mb-1.5 leading-snug" style={{ color: 'var(--text)' }}>{t.title}</h3>
          <p className="text-xs mb-3 line-clamp-2 leading-relaxed" style={{ color: 'var(--text-dim)' }}>{t.description}</p>

          {(t.valid_from || t.valid_until) && (
            <div className="text-[10px] mb-2 px-2 py-1 rounded-lg inline-block"
              style={{
                background: isExpired ? 'rgba(239,68,68,0.1)' : notYetValid ? 'rgba(245,158,11,0.1)' : 'rgba(16,185,129,0.1)',
                color: isExpired ? '#FCA5A5' : notYetValid ? '#FCD34D' : '#6EE7B7'
              }}>
              Vigencia: {t.valid_from || '...'} → {t.valid_until || '...'}
            </div>
          )}
          {/* La cuenta de diapositivas y preguntas bajó de la portada: dice lo
              mismo y aquí no tapa nada. */}
          <div className="flex items-center gap-3 text-xs mb-3 flex-wrap" style={{ color: 'var(--text-dim)' }}>
            <div className="flex items-center gap-1" title="Duración"><Clock size={11} /> {t.duration}</div>
            <div className="flex items-center gap-1" title="Diapositivas"><Layers size={11} /> {t.slides_count || 0}</div>
            <div className="flex items-center gap-1" title="Preguntas"><FileText size={11} /> {t.questions_count || 5}</div>
            <div className="flex items-center gap-1" title="Inscritos"><Users size={11} /> {t.enrolled || 0}</div>
          </div>

          {/* La barra solo tiene sentido si hay a quien medirle el avance. */}
          {(t.enrolled || 0) > 0 && (
            <div className="mb-3">
              <div className="flex justify-between mb-1">
                <span className="text-xs" style={{ color: 'var(--text-dim)' }}>Progreso</span>
                <span className="text-xs font-bold" style={{ color: 'var(--text)' }}>{progress}%</span>
              </div>
              <div className="terra-progress-track">
                <motion.div initial={{ width: 0 }} animate={{ width: `${progress}%` }} transition={{ duration: 1, delay: 0.5 }}
                  style={{ background: cardAccent }} />
              </div>
            </div>
          )}

          <div className="flex items-center gap-2.5 flex-wrap mb-3">
            {prep.checks.map(c => (
              <span key={c.id} className="inline-flex items-center gap-1 text-[11px]"
                title={c.ok ? `${c.nombre}: listo` : c.falta}
                style={{ color: c.ok ? 'var(--text-dim)' : '#FCA5A5', cursor: c.ok ? 'default' : 'help' }}>
                {c.ok ? <Check size={11} className="text-emerald-400" /> : <X size={11} />}
                {c.nombre}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {/* Chip de una línea: antes se partía en tres. */}
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold whitespace-nowrap"
              style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)', color: '#6EE7B7' }}>
              <CheckCircle size={10} /> Certificado
            </span>

            <div className="flex items-center gap-1 ml-auto">
              {isAdmin && (
                <MenuCurso etiqueta={`Acciones de ${t.title}`} grupos={[
                  { titulo: 'Contenido', acciones: [
                    { id: 'editar', texto: 'Editar capacitación', icono: <Pencil size={13} className="text-blue-400" />,
                      onClick: () => openEditCourse(t) },
                    { id: 'experiencia', texto: 'Diseñar experiencia', icono: <Sparkles size={13} className="text-violet-400" />,
                      onClick: () => router.push(`/dashboard/trainings/${t.id}/experience`) },
                    { id: 'portada', texto: 'Cambiar portada', icono: <ImagePlus size={13} className="text-blue-400" />,
                      onClick: () => {},
                      comoArchivo: { accept: 'image/*', onArchivo: (f: File) => cambiarPortada(t.id, f) } },
                    { id: 'pptx', texto: 'Descargar PowerPoint original', icono: <FileUp size={13} className="text-orange-400" style={{ transform: 'rotate(180deg)' }} />,
                      oculta: !t.file_name,
                      onClick: () => downloadPPTX({ stopPropagation: () => {} } as any, t) },
                  ] },
                  { titulo: 'Gestión', acciones: [
                    { id: 'vigencia', texto: 'Editar vigencia', icono: <Calendar size={13} className="text-amber-400" />,
                      onClick: () => openEditValidity({ stopPropagation: () => {} } as any, t) },
                    { id: 'lista', texto: 'Generar lista de asistencia', icono: <ClipboardList size={13} className="text-emerald-400" />,
                      onClick: () => setWizardTraining(t) },
                    { id: 'duplicar', texto: duplicating === t.id ? 'Duplicando…' : 'Duplicar curso',
                      icono: duplicating === t.id
                        ? <Loader2 size={13} className="animate-spin text-violet-400" />
                        : <Copy size={13} className="text-violet-400" />,
                      onClick: () => handleDuplicateCourse({ stopPropagation: () => {} } as any, t) },
                  ] },
                  { titulo: 'Zona de peligro', acciones: [
                    { id: 'archivar', texto: isArchived ? 'Restaurar curso' : 'Archivar curso',
                      icono: isArchived ? <ArchiveRestore size={13} /> : <Archive size={13} />,
                      peligro: true, onClick: () => setPorArchivar(t) },
                    { id: 'eliminar', texto: 'Eliminar curso', icono: <Trash2 size={13} />,
                      peligro: true, onClick: () => setPorEliminar(t) },
                  ] },
                ]} />
              )}
              {!isArchived && (
                <button onClick={e => { e.stopPropagation(); router.push(`/dashboard/trainings/${t.id}`) }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
                  style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.3)', color: '#FCD34D' }}>
                  Abrir <ChevronRight size={12} />
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    )
  }

  return (
    <div className="p-4 sm:p-6">

      {/* Header */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black mb-1" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
              Biblioteca de Cursos
            </h1>
            <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
              {activeTrainings.length} cursos activos
              {archivedCount > 0 && ` · ${archivedCount} archivados`}
              {' · '}evaluación y certificado automático
            </p>
          </div>
          {isAdmin && (
            <div className="flex gap-2 flex-wrap">
              <button onClick={() => setOrganizando(true)} className="terra-btn-outline text-sm py-2.5 px-4"
                style={{ borderColor: 'rgba(139,92,246,0.35)', color: '#C4B5FD' }}
                title="Revisar el tema de cada curso">
                <Tag size={15} /> Organizar por temas
                {sinTema > 0 && (
                  <span className="ml-1 px-1.5 rounded-md text-[10px] font-bold"
                    style={{ background: 'rgba(139,92,246,0.25)' }}>{sinTema}</span>
                )}
              </button>
              <button onClick={openRegister} className="terra-btn-outline text-sm py-2.5 px-4"
                style={{ borderColor: 'rgba(20,184,166,0.35)', color: '#2dd4bf' }}>
                <History size={15} /> Registro de Capacitaciones
              </button>
              <button onClick={() => router.push('/dashboard/trainings/create')} className="terra-btn text-sm py-2.5 px-4">
                <Zap size={15} /> Generar con IA
              </button>
              <button onClick={() => { setIsDirtyCreate(false); setConfirmCreate(false); setShowModal(true) }} className="terra-btn-outline text-sm py-2.5 px-4">
                <Plus size={16} /> Agregar Curso
              </button>
            </div>
          )}
        </div>
      </motion.div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: 'Total activos',  value: activeTrainings.length,                                       icon: BookOpen,      color: 'var(--amber)' },
          { label: 'Completados',    value: activeTrainings.filter(t => t.status === 'completado').length, icon: CheckCircle,   color: '#10B981' },
          { label: 'Vigentes',       value: activeTrainings.filter(t => t.status === 'activo').length,     icon: Clock,         color: '#60A5FA' },
          { label: 'Archivados',     value: archivedCount,                                                 icon: Archive,       color: '#94A3B8' },
        ].map(({ label, value, icon: Icon, color }, i) => (
          <motion.div key={label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
            className="terra-card p-4">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center mb-2"
              style={{ background: `${color}15`, border: `1px solid ${color}30` }}>
              <Icon size={15} style={{ color }} />
            </div>
            <div className="text-2xl font-black" style={{ color }}>{value}</div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>{label}</div>
          </motion.div>
        ))}
      </div>

      {/* Search + Filters */}
      <div className="flex flex-col gap-3 mb-6">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
          <input value={search} onChange={e => setSearch(e.target.value)}
            data-buscador-pagina
            placeholder="Buscar por nombre, categoría, descripción, tipo de riesgo…   (⌘K)"
            className="terra-input pl-9" />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-faint)' }}><X size={14} /></button>
          )}
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          {/* Por filas de tema, o todo junto en una parrilla. */}
          <div className="flex rounded-xl overflow-hidden mr-1" style={{ border: '1px solid var(--border)' }}>
            {([
              { v: 'temas', texto: 'Por temas', icono: <LayoutGrid size={11} /> },
              { v: 'lista', texto: 'Todos', icono: <List size={11} /> },
            ] as const).map(o => (
              <button key={o.v} onClick={() => cambiarVista(o.v)}
                className="px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1 transition-colors"
                style={vista === o.v
                  ? { background: 'rgba(245,158,11,0.14)', color: '#FCD34D' }
                  : { background: 'var(--bg-card)', color: 'var(--text-dim)' }}>
                {o.icono}{o.texto}
              </button>
            ))}
          </div>

          <span className="text-xs flex items-center gap-1 mr-1" style={{ color: 'var(--text-faint)' }}>
            <Filter size={11} /> Estado:
          </span>
          {[
            { key: 'activos',    label: 'Activos' },
            { key: 'vencido',    label: 'Vencidos' },
            { key: 'completado', label: 'Completados' },
            { key: 'archivados', label: 'Archivados' },
          ].map(f => (
            <button key={f.key} onClick={() => setStatusFilter(f.key)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold transition-all"
              style={statusFilter === f.key
                ? { background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.3)', color: '#FCD34D' }
                : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              {f.label}
            </button>
          ))}

          <div className="w-px h-4 mx-1" style={{ background: 'var(--border)' }} />

          <span className="text-xs flex items-center gap-1 mr-1" style={{ color: 'var(--text-faint)' }}>
            <Tag size={11} /> Tema:
          </span>
          <button onClick={() => setTemaFilter('todos')}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold transition-all"
            style={temaFilter === 'todos'
              ? { background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', color: '#6EE7B7' }
              : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            Todos
          </button>
          {TEMAS.map(tema => (
            <button key={tema.id} onClick={() => setTemaFilter(tema.id)} title={tema.pista}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5"
              style={temaFilter === tema.id
                ? { background: `${tema.color}1F`, border: `1px solid ${tema.color}59`, color: tema.color }
                : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: tema.color }} />
              {tema.nombre}
            </button>
          ))}

          <div className="w-px h-4 mx-1" style={{ background: 'var(--border)' }} />

          {/* Con sesenta cursos, lo útil no es verlos todos sino ver cuáles
              están a medio armar. El número dice cuántos saldrían. */}
          <span className="text-xs flex items-center gap-1 mr-1" style={{ color: 'var(--text-faint)' }}>
            <Check size={11} /> Preparación:
          </span>
          {(['todos', 'listo', 'incompleto', 'borrador'] as const).map(e => {
            const n = conteoPrep[e] ?? 0
            const puesto = prepFilter === e
            const col = e === 'todos' ? null : COLOR_PREPARACION[e]
            return (
              <button key={e} onClick={() => setPrepFilter(e)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5"
                style={puesto
                  ? col
                    ? { background: col.fondo, border: `1px solid ${col.borde}`, color: col.color }
                    : { background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.3)', color: '#FCD34D' }
                  : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                {e === 'todos' ? 'Todos' : NOMBRE_PREPARACION[e]}
                <span className="opacity-60">{n}</span>
              </button>
            )
          })}

          {(search || statusFilter !== 'activos' || temaFilter !== 'todos' || prepFilter !== 'todos') && (
            <button onClick={() => { setSearch(''); setStatusFilter('activos'); setTemaFilter('todos'); setPrepFilter('todos') }}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 ml-auto transition-all"
              style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#FCA5A5' }}>
              <RotateCcw size={11} /> Limpiar
            </button>
          )}
        </div>
      </div>

      {/* Migrating */}
      {migrating && (
        <div className="mb-6 rounded-xl p-4 flex items-center gap-3"
          style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)' }}>
          <Loader2 size={20} className="animate-spin" style={{ color: 'var(--amber)' }} />
          <div>
            <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>Migrando capacitaciones al servidor...</p>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Esto solo ocurre una vez. Después podrás verlas desde cualquier dispositivo.</p>
          </div>
        </div>
      )}

      {/* Loading */}
      {loading && !migrating && (
        <div className="py-16 text-center">
          <Loader2 size={32} className="mx-auto mb-3 animate-spin" style={{ color: 'var(--amber)' }} />
          <p style={{ color: 'var(--text-dim)' }}>Cargando biblioteca...</p>
        </div>
      )}

      {/* Search result count */}
      {!loading && search && (
        <p className="text-xs mb-4" style={{ color: 'var(--text-faint)' }}>
          {filtered.length} resultado{filtered.length !== 1 ? 's' : ''} para &ldquo;{search}&rdquo;
        </p>
      )}

      {/* Cards Grid */}
      {!loading && (vista === 'lista' || !!search ? (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((t, i) => tarjeta(t, i))}
        </div>
      ) : (
        <div className="space-y-8">
          {filas.map(fila => (
            <section key={fila.id}>
              <div className="flex items-center gap-2 mb-3">
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: fila.color }} />
                <h2 className="text-base font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
                  {fila.nombre}
                </h2>
                <span className="text-xs" style={{ color: 'var(--text-faint)' }}>{fila.cursos.length}</span>
                {fila.pista && (
                  <span className="text-xs hidden sm:inline" style={{ color: 'var(--text-faint)' }}>· {fila.pista}</span>
                )}
                {fila.tema && (
                  <button onClick={() => { setTemaFilter(fila.tema!); cambiarVista('lista') }}
                    className="ml-auto text-xs font-semibold flex items-center gap-0.5"
                    style={{ color: fila.color }}>
                    Ver todos <ChevronRight size={12} />
                  </button>
                )}
              </div>
              {/* En fila, no en parrilla: una fila por tema se recorre de un
                  vistazo, y lo que no cabe se arrastra de lado. */}
              <div className="flex gap-4 overflow-x-auto pb-2 -mx-1 px-1 snap-x">
                {fila.cursos.map((t, i) => (
                  <div key={t.id} className="w-[290px] flex-shrink-0 snap-start">{tarjeta(t, i)}</div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ))}


      {!loading && filtered.length === 0 && (
        <div className="py-16 text-center">
          <BookOpen size={32} className="mx-auto mb-3 opacity-30" style={{ color: 'var(--text-faint)' }} />
          <p style={{ color: 'var(--text-faint)' }}>
            {search ? `Sin resultados para "${search}"` : 'No hay cursos en esta vista'}
          </p>
          {statusFilter === 'archivados' && (
            <p className="text-xs mt-1" style={{ color: 'var(--text-faint)' }}>Los cursos archivados aparecen aquí</p>
          )}
        </div>
      )}

      {/* Create Course Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
            className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}>
            {confirmCreate && (
              <div className="absolute inset-0 flex items-center justify-center z-10 rounded-2xl"
                style={{ background: 'rgba(0,0,0,0.75)' }}>
                <div className="mx-6 p-5 rounded-xl text-center"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}>
                  <p className="font-bold mb-1" style={{ color: 'var(--text)' }}>Tienes cambios sin guardar</p>
                  <p className="text-sm mb-4" style={{ color: 'var(--text-dim)' }}>¿Deseas salir sin guardar?</p>
                  <div className="flex gap-2">
                    <button onClick={() => setConfirmCreate(false)} className="terra-btn-outline flex-1 py-2 text-sm">Continuar editando</button>
                    <button onClick={() => { setConfirmCreate(false); setIsDirtyCreate(false); setShowModal(false); setUploadedFile(null); setNewCourse({ name: '', duration: '', description: '', category: 'Obligatorio', risk_type: '', valid_from: '', valid_until: '' }) }}
                      className="flex-1 py-2 text-sm font-semibold rounded-lg" style={{ background: '#EF4444', color: '#fff' }}>Salir sin guardar</button>
                  </div>
                </div>
              </div>
            )}
            <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)' }}>
                  <Plus size={15} style={{ color: 'var(--amber)' }} />
                </div>
                <h2 className="font-bold" style={{ color: 'var(--text)' }}>Agregar Curso a la Biblioteca</h2>
              </div>
              <button onClick={() => { if (isDirtyCreate) { setConfirmCreate(true) } else { setShowModal(false); setUploadedFile(null); setNewCourse({ name: '', duration: '', description: '', category: 'Obligatorio', risk_type: '', valid_from: '', valid_until: '' }) } }}
                style={{ color: 'var(--text-dim)' }}><X size={18} /></button>
            </div>
            <div className="p-6 space-y-4" onChange={() => setIsDirtyCreate(true)}>
              <div>
                <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Nombre del curso *</label>
                <input placeholder="Ej: Trabajo en Alturas, Uso de EPP..."
                  value={newCourse.name}
                  onChange={e => setNewCourse({ ...newCourse, name: e.target.value })}
                  className="terra-input" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Duración</label>
                  <select value={newCourse.duration} onChange={e => setNewCourse({ ...newCourse, duration: e.target.value })}
                    className="terra-input" style={{ backgroundColor: '#1a1207', color: '#e8d5b5' }}>
                    <option value="" style={{ backgroundColor: '#1a1207' }}>Seleccionar</option>
                    {['2h','4h','6h','8h','12h','16h','20h','24h','40h'].map(d => (
                      <option key={d} value={d} style={{ backgroundColor: '#1a1207', color: '#e8d5b5' }}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Categoría</label>
                  <select className="terra-input" value={newCourse.category}
                    onChange={e => setNewCourse({ ...newCourse, category: e.target.value })}>
                    {CATEGORIES.map(c => (
                      <option key={c} style={{ background: 'var(--bg-surface)' }}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                  Tipo de riesgo <span style={{ color: 'var(--text-faint)', fontWeight: 400 }}>(opcional)</span>
                </label>
                <select className="terra-input" value={newCourse.risk_type}
                  onChange={e => setNewCourse({ ...newCourse, risk_type: e.target.value })}>
                  <option value="" style={{ background: 'var(--bg-surface)' }}>Sin clasificar</option>
                  {RISK_TYPES.map(r => (
                    <option key={r} style={{ background: 'var(--bg-surface)' }}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Descripción</label>
                <textarea rows={3} placeholder="Describe el contenido del curso..."
                  value={newCourse.description}
                  onChange={e => setNewCourse({ ...newCourse, description: e.target.value })}
                  className="terra-input resize-none" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Vigencia desde</label>
                  <input type="date" value={newCourse.valid_from}
                    onChange={e => setNewCourse({ ...newCourse, valid_from: e.target.value })}
                    className="terra-input" style={{ colorScheme: 'dark' }} />
                </div>
                <div>
                  <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Vigencia hasta</label>
                  <input type="date" value={newCourse.valid_until}
                    onChange={e => setNewCourse({ ...newCourse, valid_until: e.target.value })}
                    className="terra-input" style={{ colorScheme: 'dark' }} />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Material del curso</label>
                <input ref={fileInputRef} type="file" accept=".pdf,.pptx,.ppt,.mp4,.doc,.docx" className="hidden" onChange={handleFileUpload} />
                {uploadedFile ? (
                  <div className="rounded-xl p-4 flex items-center justify-between"
                    style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.25)' }}>
                    <div className="flex items-center gap-3">
                      <FileText size={20} style={{ color: '#6EE7B7' }} />
                      <div>
                        <div className="text-sm font-semibold" style={{ color: 'var(--text)' }}>{uploadedFile.name}</div>
                        <div className="text-xs" style={{ color: 'var(--text-faint)' }}>{(uploadedFile.size / 1024 / 1024).toFixed(2)} MB</div>
                      </div>
                    </div>
                    <button onClick={() => setUploadedFile(null)} className="p-1.5 rounded-lg" style={{ color: '#FCA5A5' }}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                ) : (
                  <div onClick={() => fileInputRef.current?.click()}
                    className="rounded-xl p-6 text-center cursor-pointer transition-all hover:opacity-80"
                    style={{ border: '2px dashed var(--border-strong)', background: 'var(--bg-card)' }}>
                    <Upload size={24} className="mx-auto mb-2" style={{ color: 'var(--amber)' }} />
                    <p className="text-sm font-semibold mb-1" style={{ color: 'var(--text-dim)' }}>Haz clic para subir archivo</p>
                    <p className="text-xs" style={{ color: 'var(--text-faint)' }}>PDF, PPTX, DOC, MP4 hasta 500 MB</p>
                  </div>
                )}
              </div>
            </div>
            {creating && uploadProgress && (
              <div className="px-6 pb-4">
                <div className="rounded-xl px-4 py-3" style={{ background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.2)' }}>
                  <div className="flex items-center gap-2.5">
                    {uploadProgress.startsWith('✓') ? (
                      <div className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: '#10B981' }}>
                        <span className="text-white text-xs">✓</span>
                      </div>
                    ) : uploadProgress.startsWith('⚠') ? (
                      <div className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: '#F59E0B' }}>
                        <span className="text-white text-xs">!</span>
                      </div>
                    ) : (
                      <Loader2 size={16} className="animate-spin flex-shrink-0" style={{ color: 'var(--primary)' }} />
                    )}
                    <span className="text-sm font-medium" style={{ color: 'var(--text)' }}>{uploadProgress}</span>
                  </div>
                  {!uploadProgress.startsWith('✓') && !uploadProgress.startsWith('⚠') && (
                    <p className="text-xs mt-1.5 ml-7" style={{ color: 'var(--text-faint)' }}>
                      No cierres esta ventana mientras se procesa el archivo.
                    </p>
                  )}
                </div>
              </div>
            )}
            <div className="px-6 pb-6 flex gap-3">
              <button onClick={() => { if (isDirtyCreate) { setConfirmCreate(true) } else { setShowModal(false); setUploadedFile(null); setNewCourse({ name: '', duration: '', description: '', category: 'Obligatorio', risk_type: '', valid_from: '', valid_until: '' }) } }}
                className="terra-btn-outline flex-1 py-2.5 justify-center" disabled={creating}>Cancelar</button>
              <button onClick={handleCreateCourse} disabled={!newCourse.name.trim() || creating}
                className="terra-btn flex-1 py-2.5 justify-center">
                {creating ? 'Procesando...' : 'Agregar a Biblioteca'}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* ─── Edit Training Full Modal ──────────────────────────────────── */}
      {editCourse && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
            className="relative w-full max-w-2xl rounded-2xl flex flex-col max-h-[92vh]"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}>

            {confirmEdit && (
              <div className="absolute inset-0 flex items-center justify-center z-10 rounded-2xl"
                style={{ background: 'rgba(0,0,0,0.75)' }}>
                <div className="mx-6 p-5 rounded-xl text-center"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}>
                  <p className="font-bold mb-1" style={{ color: 'var(--text)' }}>Tienes cambios sin guardar</p>
                  <p className="text-sm mb-4" style={{ color: 'var(--text-dim)' }}>¿Deseas salir sin guardar?</p>
                  <div className="flex gap-2">
                    <button onClick={() => setConfirmEdit(false)} className="terra-btn-outline flex-1 py-2 text-sm">Continuar editando</button>
                    <button onClick={() => { setConfirmEdit(false); setIsDirtyEdit(false); setEditCourse(null) }}
                      className="flex-1 py-2 text-sm font-semibold rounded-lg" style={{ background: '#EF4444', color: '#fff' }}>Salir sin guardar</button>
                  </div>
                </div>
              </div>
            )}

            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 flex-shrink-0"
              style={{ borderBottom: '1px solid var(--border)' }}>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{ background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.2)' }}>
                  <Pencil size={14} className="text-blue-400" />
                </div>
                <div>
                  <h2 className="font-bold text-sm" style={{ color: 'var(--text)' }}>Editar Capacitación</h2>
                  <p className="text-[10px]" style={{ color: 'var(--text-faint)' }}>Todos los cambios se reflejan inmediatamente</p>
                </div>
              </div>
              <button onClick={() => { if (isDirtyEdit) { setConfirmEdit(true) } else { setEditCourse(null) } }} disabled={savingEdit} style={{ color: 'var(--text-dim)' }}>
                <X size={18} />
              </button>
            </div>

            {/* Tab bar */}
            <div className="flex flex-shrink-0 px-5" style={{ borderBottom: '1px solid var(--border)' }}>
              {[
                { key: 'info', label: 'Información', icon: <AlignLeft size={13} /> },
                { key: 'questions', label: 'Preguntas', icon: <HelpCircle size={13} /> },
              ].map(tab => (
                <button key={tab.key} onClick={() => setEditTab(tab.key as 'info' | 'questions')}
                  className="flex items-center gap-1.5 px-4 py-3 text-xs font-semibold border-b-2 transition-all -mb-px"
                  style={{
                    borderColor: editTab === tab.key ? 'var(--primary)' : 'transparent',
                    color: editTab === tab.key ? 'var(--primary)' : 'var(--text-dim)',
                  }}>
                  {tab.icon} {tab.label}
                  {tab.key === 'questions' && editCourse?.questions_count > 0 && (
                    <span className="ml-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold"
                      style={{ background: 'rgba(59,130,246,0.15)', color: 'var(--primary)' }}>
                      {editCourse.questions_count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Body */}
            <div className="overflow-y-auto flex-1 p-5 space-y-4" onChange={() => editTab === 'info' && setIsDirtyEdit(true)}>

            {editTab === 'questions' && editCourse && (
              <QuestionBuilder
                trainingId={editCourse.id}
                trainingTitle={editCourse.title}
              />
            )}

            {editTab === 'info' && <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                    Título *
                  </label>
                  <input value={editForm.title} onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))}
                    className="terra-input w-full" placeholder="Nombre de la capacitación" />
                </div>

                {/* El tema agrupa la biblioteca; la obligación la exige la
                    ley. Son dos cosas distintas y antes compartían casilla. */}
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                    Tema
                  </label>
                  <select value={editForm.tema} onChange={e => setEditForm(f => ({ ...f, tema: e.target.value }))}
                    className="terra-input w-full" style={{ background: 'var(--bg-card)' }}>
                    {TEMAS.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                  </select>
                  <p className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
                    {TEMAS.find(x => x.id === editForm.tema)?.pista}
                  </p>
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                    Obligación
                  </label>
                  <label className="terra-input w-full flex items-center gap-2 cursor-pointer"
                    style={{ background: 'var(--bg-card)' }}>
                    <input type="checkbox" checked={!!editForm.obligatorio}
                      onChange={e => setEditForm(f => ({ ...f, obligatorio: e.target.checked }))} />
                    <span className="text-sm" style={{ color: 'var(--text)' }}>La ley lo exige</span>
                  </label>
                  <p className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
                    El plan anual avisa si no está programado
                  </p>
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                    Duración
                  </label>
                  <select value={editForm.duration} onChange={e => setEditForm(f => ({ ...f, duration: e.target.value }))}
                    className="terra-input w-full" style={{ background: 'var(--bg-card)' }}>
                    {['1h','2h','3h','4h','6h','8h','12h','16h','20h','24h','40h'].map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                    Estado
                  </label>
                  <select value={editForm.status} onChange={e => setEditForm(f => ({ ...f, status: e.target.value }))}
                    className="terra-input w-full" style={{ background: 'var(--bg-card)' }}>
                    {Object.entries(statusStyles).map(([v, { label }]) => <option key={v} value={v}>{label}</option>)}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                    Vigencia desde
                  </label>
                  <input type="date" value={editForm.valid_from} onChange={e => setEditForm(f => ({ ...f, valid_from: e.target.value }))}
                    className="terra-input w-full" style={{ colorScheme: 'dark' }} />
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                    Vigencia hasta
                  </label>
                  <input type="date" value={editForm.valid_until} onChange={e => setEditForm(f => ({ ...f, valid_until: e.target.value }))}
                    className="terra-input w-full" style={{ colorScheme: 'dark' }} />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                    Descripción
                  </label>
                  <textarea value={editForm.description} onChange={e => setEditForm(f => ({ ...f, description: e.target.value }))}
                    rows={3} className="terra-input w-full resize-none" placeholder="Descripción general del curso..." />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold uppercase tracking-wider mb-1.5 flex items-center gap-1.5" style={{ color: 'var(--text-dim)' }}>
                    <AlignLeft size={10} style={{ color: '#f59e0b' }} />
                    Temario <span className="text-[9px] normal-case font-normal ml-1" style={{ color: 'var(--text-faint)' }}>— aparece en la planilla de asistencia</span>
                  </label>
                  <textarea value={editForm.temario} onChange={e => setEditForm(f => ({ ...f, temario: e.target.value }))}
                    rows={5} className="terra-input w-full resize-none"
                    placeholder={'• Definición y marco normativo\n• Identificación de riesgos\n• Controles y medidas preventivas\n• Procedimientos de emergencia\n• Evaluación y compromisos'} />
                  <p className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
                    Escribe los temas desarrollados. Este resumen quedará registrado como evidencia en la planilla de asistencia.
                  </p>
                </div>
              </div>

              {/* PPTX replacement section */}
              <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
                <button onClick={() => setShowPPTXSection(p => !p)}
                  className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold transition-all hover:bg-white/5"
                  style={{ color: 'var(--text-dim)' }}>
                  <div className="flex items-center gap-2">
                    <RefreshCw size={13} style={{ color: '#f59e0b' }} />
                    {editCourse.slides_count > 0 ? 'Reemplazar presentación' : 'Subir presentación'}
                    {editCourse.slides_count > 0 && (
                      <span className="text-[10px] px-2 py-0.5 rounded"
                        style={{ background: 'rgba(16,185,129,0.1)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.2)' }}>
                        {editCourse.slides_count} diapositivas actuales
                      </span>
                    )}
                  </div>
                  <ChevronRight size={14} className={`transition-transform ${showPPTXSection ? 'rotate-90' : ''}`} />
                </button>

                {showPPTXSection && (
                  <div className="px-4 pb-4 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
                    <input ref={editFileRef} type="file" accept=".pptx,.pdf" className="hidden"
                      onChange={e => { const f = e.target.files?.[0]; if (f) setEditFile(f); e.target.value = '' }} />

                    {editFile ? (
                      <div className="flex items-center gap-3 p-3 rounded-xl"
                        style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)' }}>
                        <FileUp size={18} className="text-emerald-400 flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold truncate" style={{ color: 'var(--text)' }}>{editFile.name}</div>
                          <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                            {(editFile.size / 1024 / 1024).toFixed(1)} MB · Se procesará al guardar
                          </div>
                        </div>
                        <button onClick={() => setEditFile(null)} style={{ color: '#FCA5A5' }}><X size={14} /></button>
                      </div>
                    ) : (
                      <button onClick={() => editFileRef.current?.click()}
                        className="w-full py-6 rounded-xl border-2 border-dashed text-sm transition-all hover:opacity-80"
                        style={{ borderColor: 'var(--border-strong)', color: 'var(--text-faint)' }}>
                        <FileUp size={20} className="mx-auto mb-1.5 opacity-50" />
                        Haz clic para seleccionar PPTX o PDF
                      </button>
                    )}

                    {editCourse.slides_count > 0 && (
                      <p className="text-[10px] mt-2 text-center" style={{ color: 'rgba(239,68,68,0.7)' }}>
                        ⚠ Las {editCourse.slides_count} diapositivas actuales serán reemplazadas
                      </p>
                    )}
                    {!editCourse.slides_count && (
                      <p className="text-[10px] mt-2 text-center" style={{ color: 'var(--text-faint)' }}>
                        El archivo PPTX también se guardará para poder descargarlo después
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>}

            </div>

            {/* Footer — only show save button when on info tab */}
            {editTab === 'questions' && (
              <div className="px-5 py-3 flex-shrink-0" style={{ borderTop: '1px solid var(--border)' }}>
                <p className="text-xs text-center" style={{ color: 'var(--text-faint)' }}>
                  Las preguntas se guardan automáticamente al agregarlas o editarlas.
                </p>
              </div>
            )}
            {editTab === 'info' && savingEdit && editProgress && (
              <div className="px-5 pb-3">
                <div className="rounded-xl px-4 py-3" style={{ background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.2)' }}>
                  <div className="flex items-center gap-2.5">
                    {editProgress.startsWith('✓') ? (
                      <div className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: '#10B981' }}>
                        <span className="text-white text-xs">✓</span>
                      </div>
                    ) : editProgress.startsWith('⚠') ? (
                      <div className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: '#F59E0B' }}>
                        <span className="text-white text-xs">!</span>
                      </div>
                    ) : (
                      <Loader2 size={14} className="animate-spin flex-shrink-0" style={{ color: 'var(--primary)' }} />
                    )}
                    <span className="text-xs font-medium" style={{ color: 'var(--text)' }}>{editProgress}</span>
                  </div>
                </div>
              </div>
            )}
            {editTab === 'info' && (
              <div className="flex gap-3 px-5 py-4 flex-shrink-0" style={{ borderTop: '1px solid var(--border)' }}>
                <button onClick={() => { if (isDirtyEdit) { setConfirmEdit(true) } else { setEditCourse(null) } }} disabled={savingEdit}
                  className="terra-btn-outline flex-1 py-2.5 justify-center text-sm">
                  Cancelar
                </button>
                <button onClick={handleEditSave} disabled={savingEdit || !editForm.title.trim()}
                  className="terra-btn flex-1 py-2.5 justify-center text-sm disabled:opacity-40">
                  {savingEdit
                    ? <><Loader2 size={14} className="animate-spin" /> Guardando...</>
                    : <><Save size={14} /> Guardar cambios</>}
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}

      {/* Edit validity modal */}
      {editingTraining && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
            className="relative w-full max-w-sm rounded-2xl"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}>

            {confirmValidity && (
              <div className="absolute inset-0 flex items-center justify-center z-10 rounded-2xl"
                style={{ background: 'rgba(0,0,0,0.75)' }}>
                <div className="mx-6 p-5 rounded-xl text-center"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}>
                  <p className="font-bold mb-1" style={{ color: 'var(--text)' }}>Tienes cambios sin guardar</p>
                  <p className="text-sm mb-4" style={{ color: 'var(--text-dim)' }}>¿Deseas salir sin guardar?</p>
                  <div className="flex gap-2">
                    <button onClick={() => setConfirmValidity(false)} className="terra-btn-outline flex-1 py-2 text-sm">Continuar editando</button>
                    <button onClick={() => { setConfirmValidity(false); setIsDirtyValidity(false); setEditingTraining(null) }}
                      className="flex-1 py-2 text-sm font-semibold rounded-lg" style={{ background: '#EF4444', color: '#fff' }}>Salir sin guardar</button>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)' }}>
                  <Calendar size={15} style={{ color: 'var(--amber)' }} />
                </div>
                <h2 className="font-bold text-sm" style={{ color: 'var(--text)' }}>Editar Vigencia</h2>
              </div>
              <button onClick={() => { if (isDirtyValidity) { setConfirmValidity(true) } else { setEditingTraining(null) } }} style={{ color: 'var(--text-dim)' }}><X size={18} /></button>
            </div>
            <div className="p-5 space-y-4" onChange={() => setIsDirtyValidity(true)}>
              <div className="text-sm font-semibold" style={{ color: 'var(--text)' }}>{editingTraining.title}</div>
              <div>
                <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Vigencia desde</label>
                <input type="date" value={editValidFrom} onChange={e => setEditValidFrom(e.target.value)}
                  className="terra-input w-full" style={{ colorScheme: 'dark' }} />
              </div>
              <div>
                <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Vigencia hasta</label>
                <input type="date" value={editValidUntil} onChange={e => setEditValidUntil(e.target.value)}
                  className="terra-input w-full" style={{ colorScheme: 'dark' }} />
              </div>
              <div className="flex gap-3">
                <button onClick={() => { if (isDirtyValidity) { setConfirmValidity(true) } else { setEditingTraining(null) } }} className="terra-btn-outline flex-1 py-2.5 justify-center">Cancelar</button>
                <button onClick={saveValidity} disabled={savingValidity}
                  className="terra-btn flex-1 py-2.5 justify-center flex items-center gap-2">
                  {savingValidity ? <Loader2 size={14} className="animate-spin" /> : <><Save size={14} /> Guardar</>}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* ── Attendance Wizard ─────────────────────────────────────────────── */}
      {organizando && (
        <OrganizarTemas
          cursos={trainings.filter(t => t?.title) as any}
          onCerrar={() => setOrganizando(false)}
          onGuardado={async () => {
            // Se relee para que la pantalla quede con lo que de verdad se
            // guardó, no con lo que se escogió en el modal.
            const r = await fetch('/api/trainings').catch(() => null)
            if (r?.ok) {
              const nuevos = await r.json()
              setTrainings(prev => prev.map(t => {
                const n = (nuevos as any[]).find(x => x.id === t.id)
                return n ? { ...t, tema: n.tema, obligatorio: n.obligatorio } : t
              }))
            }
          }} />
      )}

      {porArchivar && (
        <ConfirmarAccion
          titulo={porArchivar.status === 'archivado' ? 'Restaurar este curso' : 'Archivar este curso'}
          nombre={porArchivar.title}
          mensaje={porArchivar.status === 'archivado'
            ? 'Vuelve a la biblioteca y se le puede volver a asignar a la gente.'
            : 'Sale de la biblioteca y deja de poderse asignar. Lo que ya hizo la gente se conserva, y se puede restaurar cuando quiera.'}
          confirmar={porArchivar.status === 'archivado' ? 'Restaurar' : 'Archivar'}
          onCerrar={() => setPorArchivar(null)}
          onConfirmar={() => {
            handleArchiveCourse({ stopPropagation: () => {} } as any, porArchivar)
            setPorArchivar(null)
          }} />
      )}

      {porEliminar && (
        <ConfirmarAccion
          peligro
          titulo="Eliminar este curso"
          nombre={porEliminar.title}
          mensaje="Se borra de la biblioteca con sus diapositivas y sus preguntas. Esto no se puede deshacer. Si solo quiere sacarlo de circulación, archívelo."
          confirmar={borrando ? 'Eliminando…' : 'Eliminar'}
          trabajando={borrando}
          onCerrar={() => setPorEliminar(null)}
          onConfirmar={() => handleDeleteCourse(porEliminar.id)} />
      )}

      {wizardTraining && (
        <AttendanceWizard
          training={wizardTraining}
          companyName={companyInfo.name}
          companyLogo={companyInfo.logo}
          onClose={() => setWizardTraining(null)}
          onSaved={() => setWizardTraining(null)}
        />
      )}

      {/* ── Registro de Capacitaciones — slide-in panel ──────────────────── */}
      {showRegister && (
        <div className="fixed inset-0 z-50 flex"
          style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)' }}
 >
          <motion.div
            initial={{ x: -360, opacity: 0 }} animate={{ x: 0, opacity: 1 }}
            exit={{ x: -360, opacity: 0 }} transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="relative flex flex-col h-full w-full max-w-sm"
            style={{ background: 'var(--bg-surface)', borderRight: '1px solid var(--border-strong)' }}
            onClick={e => e.stopPropagation()}>

            {/* Panel header */}
            <div className="flex items-center justify-between px-5 py-4 shrink-0"
              style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{ background: 'rgba(20,184,166,0.15)' }}>
                  <History size={15} className="text-teal-400" />
                </div>
                <div>
                  <p className="text-base font-bold" style={{ color: 'var(--text)' }}>Registro de Capacitaciones</p>
                  <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Listas de asistencia generadas</p>
                </div>
              </div>
              <button onClick={() => setShowRegister(false)}
                className="p-1.5 rounded-lg hover:bg-white/5 transition-colors">
                <X size={15} className="text-gray-400" />
              </button>
            </div>

            {/* Search */}
            <div className="px-4 py-3 shrink-0" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                <input value={registerSearch} onChange={e => setRegisterSearch(e.target.value)}
                  placeholder="Buscar capacitación..."
                  className="terra-input pl-8 text-sm py-2" />
              </div>
            </div>

            {/* Session list */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {registerLoading ? (
                <div className="flex items-center justify-center py-16 gap-2 text-gray-500">
                  <Loader2 size={16} className="animate-spin" />
                  <span className="text-sm">Cargando registro...</span>
                </div>
              ) : registerSessions.length === 0 ? (
                <div className="text-center py-16">
                  <FileText size={36} className="text-gray-700 mx-auto mb-3" />
                  <p className="text-sm text-gray-500">No hay sesiones registradas aún.</p>
                </div>
              ) : (() => {
                const filtered = registerSessions.filter(s =>
                  !registerSearch || s.course.toLowerCase().includes(registerSearch.toLowerCase())
                )
                if (filtered.length === 0) return (
                  <p className="text-sm text-center text-gray-500 py-8">Sin resultados para "{registerSearch}"</p>
                )
                return filtered.map((s, i) => {
                  const displayDate = s.date !== 'sin-fecha'
                    ? new Date(s.date + 'T12:00:00').toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
                    : 'Sin fecha'
                  return (
                    <div key={`${s.course}||${s.date}||${i}`}
                      className="flex items-center gap-3 rounded-xl px-3 py-3 group"
                      style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)' }}>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold leading-tight truncate" style={{ color: 'var(--text)' }}>
                          {s.course}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs font-medium" style={{ color: '#2dd4bf' }}>{displayDate}</span>
                          <span className="text-xs" style={{ color: 'var(--text-faint)' }}>·</span>
                          <span className="text-xs" style={{ color: 'var(--text-dim)' }}>
                            {s.count} participante{s.count !== 1 ? 's' : ''}
                          </span>
                        </div>
                      </div>
                      <button
                        title="Descargar lista de asistencia"
                        onClick={() => downloadSessionPDF(s)}
                        className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all opacity-70 group-hover:opacity-100"
                        style={{ background: 'rgba(20,184,166,0.1)', color: '#2dd4bf', border: '1px solid rgba(20,184,166,0.2)' }}>
                        <FileDown size={12} />
                        PDF
                      </button>
                    </div>
                  )
                })
              })()}
            </div>

            {/* Footer count */}
            {!registerLoading && registerSessions.length > 0 && (
              <div className="px-5 py-3 shrink-0 text-center text-xs"
                style={{ borderTop: '1px solid var(--border-subtle)', color: 'var(--text-faint)' }}>
                {registerSessions.length} sesión{registerSessions.length !== 1 ? 'es' : ''} en total
              </div>
            )}
          </motion.div>
        </div>
      )}
    </div>
  )
}
