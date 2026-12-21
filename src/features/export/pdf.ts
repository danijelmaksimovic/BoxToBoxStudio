import interBold from '@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf?url'
import interRegular from '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf?url'
import type { jsPDF as JsPdf } from 'jspdf'
import { t } from '@/i18n'
import type { BoardDocument } from '@/domain/board/types'
import { LONG_TEXT_FIELDS } from '@/domain/exercise/types'
import { totalMinutes } from '@/domain/session/session'
import type { SessionDetail } from '@/domain/session/types'
import { formatSessionDate } from '@/features/sessions/format'
import { boardMarkup } from './boardMarkup'
import { exerciseFacts, type ExerciseExport } from './facts'
import { fileSlug, toBase64, type ExportFile } from './files'

const PAGE = { width: 210, height: 297, margin: 15 }
const CONTENT = PAGE.width - PAGE.margin * 2
const TEXT = '#0F172A'
const MUTED = '#64748B'
const ACCENT = '#15803D'
const FONT = 'Inter'

async function loadFonts(pdf: JsPdf) {
  const [regular, bold] = await Promise.all([interRegular, interBold].map(async (url) => toBase64(await (await fetch(url)).arrayBuffer())))
  pdf.addFileToVFS('Inter-Regular.ttf', regular!)
  pdf.addFont('Inter-Regular.ttf', FONT, 'normal')
  pdf.addFileToVFS('Inter-Bold.ttf', bold!)
  pdf.addFont('Inter-Bold.ttf', FONT, 'bold')
  pdf.setFont(FONT, 'normal')
}

/** A4 portrait document with a flowing cursor and automatic page breaks. */
class Writer {
  y = PAGE.margin + 8
  private svg2pdf: typeof import('svg2pdf.js').svg2pdf
  constructor(
    readonly pdf: JsPdf,
    svg2pdf: typeof import('svg2pdf.js').svg2pdf,
    private readonly kind: string,
  ) {
    this.svg2pdf = svg2pdf
    this.header()
  }

  private header() {
    const { pdf } = this
    pdf.setFont(FONT, 'bold').setFontSize(9).setTextColor(ACCENT).text('BOX TO BOX', PAGE.margin, 10)
    pdf.setFont(FONT, 'normal').setTextColor(MUTED).text(this.kind, PAGE.width - PAGE.margin, 10, { align: 'right' })
    pdf.setDrawColor('#CBD5E1').setLineWidth(0.2).line(PAGE.margin, 12.5, PAGE.width - PAGE.margin, 12.5)
    this.y = PAGE.margin + 5
  }

  newPage() {
    this.pdf.addPage()
    this.header()
  }

  /** Starts a new page when `height` mm do not fit any more. */
  ensure(height: number) {
    if (this.y + height > PAGE.height - PAGE.margin) this.newPage()
  }

  title(text: string, size = 18) {
    const lines = this.pdf.setFont(FONT, 'bold').setFontSize(size).splitTextToSize(text, CONTENT) as string[]
    const lh = size * 0.42
    this.ensure(lines.length * lh + 2)
    this.pdf.setTextColor(TEXT).text(lines, PAGE.margin, this.y + lh * 0.8)
    this.y += lines.length * lh + 2
  }

  line(text: string, { size = 10, color = MUTED, bold = false } = {}) {
    if (!text) return
    const lines = this.pdf.setFont(FONT, bold ? 'bold' : 'normal').setFontSize(size).splitTextToSize(text, CONTENT) as string[]
    const lh = size * 0.45
    for (const l of lines) {
      this.ensure(lh)
      this.pdf.setTextColor(color).text(l, PAGE.margin, this.y + lh * 0.75)
      this.y += lh
    }
    this.y += 1
  }

  section(heading: string, body: string) {
    if (!body.trim()) return
    this.y += 2
    this.ensure(14)
    this.line(heading, { size: 11, color: TEXT, bold: true })
    this.line(body.trim(), { size: 10, color: TEXT })
  }

  space(mm: number) {
    this.y += mm
  }

  /** The board as vector graphics, as wide as the page and at most `maxHeight` mm high. */
  async board(document: BoardDocument, maxHeight = 125) {
    const { markup, width, height } = boardMarkup(document, 'pitch', FONT)
    let w = CONTENT
    let h = (w * height) / width
    if (h > maxHeight) {
      h = maxHeight
      w = (h * width) / height
    }
    this.ensure(h + 3)
    const host = window.document.createElement('div')
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px'
    host.innerHTML = markup
    window.document.body.append(host)
    try {
      await this.svg2pdf(host.querySelector('svg')!, this.pdf, { x: PAGE.margin + (CONTENT - w) / 2, y: this.y, width: w, height: h })
    } finally {
      host.remove()
    }
    // svg2pdf leaves its own font and colours behind
    this.pdf.setFont(FONT, 'normal')
    this.y += h + 3
  }

  table(rows: { cells: string[]; bold?: boolean }[], widths: number[]) {
    const lh = 6
    for (const row of rows) {
      this.ensure(lh)
      let x = PAGE.margin
      row.cells.forEach((cell, i) => {
        const w = widths[i]!
        const text = (this.pdf.setFont(FONT, row.bold ? 'bold' : 'normal').setFontSize(10).splitTextToSize(cell, w - 2) as string[])[0] ?? ''
        this.pdf.setTextColor(TEXT).text(text, i === widths.length - 1 ? x + w : x, this.y + 4.2, i === widths.length - 1 ? { align: 'right' } : undefined)
        x += w
      })
      this.y += lh
      this.pdf.setDrawColor('#E2E8F0').line(PAGE.margin, this.y, PAGE.margin + CONTENT, this.y)
    }
    this.y += 2
  }

  /** "1 / 3" at the bottom of every page. */
  finish() {
    const pages = this.pdf.getNumberOfPages()
    for (let i = 1; i <= pages; i++) {
      this.pdf.setPage(i)
      this.pdf.setFont(FONT, 'normal').setFontSize(8).setTextColor(MUTED).text(`${i} / ${pages}`, PAGE.width / 2, PAGE.height - 8, { align: 'center' })
    }
  }
}

async function createWriter(kind: string, title: string) {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import('jspdf'), import('svg2pdf.js')])
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  pdf.setProperties({ title, creator: 'BOX TO BOX' })
  await loadFonts(pdf)
  return new Writer(pdf, svg2pdf, kind)
}

async function exerciseBody(w: Writer, e: ExerciseExport) {
  w.line(exerciseFacts(e).join('  ·  '))
  w.space(2)
  await w.board(e.document)
  for (const key of LONG_TEXT_FIELDS) w.section(t(`exercises.fields.${key}`), e.fields[key])
  if (e.fields.equipment.length) w.section(t('exercises.fields.equipment'), e.fields.equipment.join(', '))
}

export async function exercisePdf(e: ExerciseExport): Promise<ExportFile> {
  const w = await createWriter(t('export.exercise'), e.fields.title)
  w.title(e.fields.title)
  await exerciseBody(w, e)
  w.finish()
  return { blob: w.pdf.output('blob'), filename: `vezba-${fileSlug(e.fields.title)}.pdf` }
}

/** Cover with the session data and the list of exercises, then one section (page) per exercise. */
export async function sessionPdf(session: SessionDetail, categoryName: (id: string | null) => string | null): Promise<ExportFile> {
  const f = session.fields
  const w = await createWriter(t('export.session'), f.title)
  w.title(f.title, 20)
  const facts = [formatSessionDate(f.sessionDate), f.ageGroup, f.playerCount ? `${t('sessions.fields.playerCount')}: ${f.playerCount}` : '']
  w.line(facts.filter(Boolean).join('  ·  '))
  w.section(t('sessions.fields.objective'), f.objective)
  w.section(t('sessions.fields.notes'), f.notes)
  if (session.items.length) {
    w.space(3)
    w.line(t('sessions.exercisesTitle'), { size: 12, color: TEXT, bold: true })
    w.table(
      [
        ...session.items.map((item, i) => ({
          cells: [`${i + 1}.`, item.snapshot.fields.title, categoryName(item.snapshot.fields.categoryId) ?? '', item.durationMin ? t('count.minutes', { count: item.durationMin }) : '–'],
        })),
        { cells: ['', t('export.total'), '', t('count.minutes', { count: totalMinutes(session.items) })], bold: true },
      ],
      [10, 100, 45, 25],
    )
  }
  for (const [i, item] of session.items.entries()) {
    w.newPage()
    w.title(`${i + 1}. ${item.snapshot.fields.title}`)
    if (item.durationMin) w.line(`${t('export.inSession')}: ${t('count.minutes', { count: item.durationMin })}`, { color: ACCENT, bold: true })
    if (item.sessionNotes) w.line(`${t('sessions.item.notes')}: ${item.sessionNotes}`, { color: TEXT })
    // the session duration is shown above; the library duration would only confuse
    await exerciseBody(w, { fields: { ...item.snapshot.fields, durationMin: null }, categoryName: categoryName(item.snapshot.fields.categoryId), document: item.snapshot.document })
  }
  w.finish()
  return { blob: w.pdf.output('blob'), filename: `trening-${fileSlug(f.title)}${f.sessionDate ? `-${f.sessionDate}` : ''}.pdf` }
}
