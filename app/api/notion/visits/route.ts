import { NextResponse } from 'next/server'
import { subDays } from 'date-fns'
import { formatInTimeZone } from 'date-fns-tz'
import {
  extractVisitLanguageFromNotionVisitorProps,
  sortVisitLanguageLabels,
} from '@/lib/visit-language'
import { extractClosedSlotFlag } from '@/lib/special-needs-group'
import { extractVipFlag } from '@/lib/vip-visit'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function normalizeKey(value: string) {
  return value.toLowerCase().replace(/ä/g, 'a').replace(/\s+/g, '')
}

/** Normaliseerib kellaaja vorminguks HH:mm (nt "17" → "17:00") – kalendri ajaslotid vajavad täpset vasteid. */
function normalizeTimeToHHmm(raw: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const match = trimmed.match(/^(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?/)
  if (!match) return null
  const hour = parseInt(match[1], 10)
  if (hour < 0 || hour > 23) return null
  const minute = match[2] ? parseInt(match[2], 10) : 0
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs = 10000) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timeoutId)
  }
}

function extractTime(property: any) {
  if (!property) return null
  if (property.type === 'select') return property.select?.name || null
  if (property.type === 'rich_text') return property.rich_text?.[0]?.plain_text || null
  if (property.type === 'title') return property.title?.[0]?.plain_text || null
  if (property.type === 'multi_select') {
    const item = property.multi_select?.[0]?.name
    return item || null
  }
  return null
}

function extractGuests(property: any) {
  if (!property) return null
  if (property.type === 'number') return property.number ?? null
  if (property.type === 'rollup') {
    if (property.rollup?.type === 'number') return property.rollup?.number ?? null
    if (property.rollup?.type === 'array' && Array.isArray(property.rollup?.array)) {
      const sum = property.rollup.array.reduce((acc: number, item: any) => {
        const v = item?.number ?? item?.rollup?.number
        return acc + (typeof v === 'number' ? v : 0)
      }, 0)
      return sum > 0 ? sum : null
    }
    return null
  }
  if (property.type === 'rich_text') {
    const value = property.rich_text?.[0]?.plain_text
    const parsed = Number.parseInt(value, 10)
    return Number.isNaN(parsed) ? null : parsed
  }
  if (property.type === 'select') {
    const value = property.select?.name
    const parsed = Number.parseInt(value, 10)
    return Number.isNaN(parsed) ? null : parsed
  }
  return null
}

function extractCount(property: any) {
  if (!property) return 0
  if (property.type === 'number') return property.number ?? 0
  if (property.type === 'rollup' && property.rollup?.type === 'number') return property.rollup?.number ?? 0
  if (property.type === 'rich_text') {
    const value = property.rich_text?.[0]?.plain_text
    const parsed = Number.parseInt(value, 10)
    return Number.isNaN(parsed) ? 0 : parsed
  }
  if (property.type === 'select') {
    const value = property.select?.name
    const parsed = Number.parseInt(value, 10)
    return Number.isNaN(parsed) ? 0 : parsed
  }
  return 0
}

async function resolveVisitorsDatabase(
  NOTION_API_KEY: string,
  visitorsDatabaseId: string
) {
  const dbId = visitorsDatabaseId.replace(/-/g, '')
  const response = await fetchWithTimeout(`https://api.notion.com/v1/databases/${dbId}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${NOTION_API_KEY}`,
      'Notion-Version': '2022-06-28',
    },
  })
  if (!response.ok) return null
  const data = await response.json()
  const properties = data.properties || {}
  const relationPropertyName =
    (properties['Külastused']?.type === 'relation' ? 'Külastused' : null) ||
    Object.keys(properties).find((key) => {
      const normalized = normalizeKey(key)
      return properties[key]?.type === 'relation' && normalized.includes('kulastus')
    })
  const countPropertyName =
    (properties['Arv'] ? 'Arv' : null) ||
    Object.keys(properties).find((key) => {
      const normalized = normalizeKey(key)
      return normalized === 'arv' || normalized.includes('arv')
    })
  return {
    databaseId: dbId,
    relationPropertyName,
    countPropertyName,
  }
}

async function sumVisitorCountsByPageIds(
  NOTION_API_KEY: string,
  visitorsDb: { countPropertyName?: string } | null,
  pageIds: string[]
) {
  const countPropertyName = visitorsDb?.countPropertyName
  if (!countPropertyName || pageIds.length === 0) return null
  const counts = await Promise.all(
    pageIds.map(async (pageId) => {
      const response = await fetchWithTimeout(`https://api.notion.com/v1/pages/${pageId.replace(/-/g, '')}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${NOTION_API_KEY}`,
          'Notion-Version': '2022-06-28',
        },
      })
      if (!response.ok) return 0
      const page = await response.json()
      const properties = page.properties || {}
      return extractCount(properties[countPropertyName])
    })
  )
  if (!counts.length) return null
  return counts.reduce((sum, value) => sum + value, 0)
}

/** Külastajad DB: kõik kirjed, mis viitavad sellele külastusele — summa + keeled */
async function aggregateVisitorsForVisit(
  NOTION_API_KEY: string,
  visitorsDb: { databaseId: string; relationPropertyName?: string; countPropertyName?: string } | null,
  visitPageId: string
): Promise<{ guestSum: number; languages: string[] }> {
  const relationPropertyName = visitorsDb?.relationPropertyName
  const countPropertyName = visitorsDb?.countPropertyName
  if (!relationPropertyName || !visitorsDb?.databaseId) {
    return { guestSum: 0, languages: [] }
  }
  let total = 0
  const langSet = new Set<string>()
  let cursor: string | undefined
  do {
    const body: Record<string, unknown> = {
      filter: {
        property: relationPropertyName,
        relation: { contains: visitPageId },
      },
      page_size: 100,
    }
    if (cursor) body.start_cursor = cursor
    const response = await fetchWithTimeout(`https://api.notion.com/v1/databases/${visitorsDb.databaseId}/query`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${NOTION_API_KEY}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    if (!response.ok)
      return { guestSum: total, languages: sortVisitLanguageLabels(Array.from(langSet)) }
    const data = await response.json()
    const pages = data.results || []
    for (const page of pages) {
      const props = (page as any).properties || {}
      if (countPropertyName) {
        total += extractCount(props[countPropertyName])
      }
      const lang = extractVisitLanguageFromNotionVisitorProps(props as Record<string, unknown>)
      if (lang?.trim()) langSet.add(lang.trim())
    }
    cursor = data.has_more ? data.next_cursor : undefined
  } while (cursor)
  return { guestSum: total, languages: sortVisitLanguageLabels(Array.from(langSet)) }
}

function findGuestsPropertyName(properties: Record<string, any>) {
  const rollupProps = Object.keys(properties).filter((key) => properties[key]?.type === 'rollup')
  if (rollupProps.length >= 1) {
    const priceLike = (n: string) => n.includes('summa') || n.includes('hind') || n.includes('price') || n.includes('euro')
    const kulastajadRollup = rollupProps.find((key) => {
      const n = normalizeKey(key)
      if (priceLike(n)) return false
      return (
        n.includes('kulastaj') ||
        n.includes('kulal') ||
        n.includes('arv') ||
        n.includes('kokku') ||
        n.includes('inimest') ||
        n.includes('osalejad') ||
        n.includes('kulastajate')
      )
    })
    if (kulastajadRollup) return kulastajadRollup
    const nonPriceRollup = rollupProps.find((key) => !priceLike(normalizeKey(key)))
    return nonPriceRollup ?? null
  }

  const directMatch = Object.keys(properties).find((key) => {
    const normalized = normalizeKey(key)
    return (
      normalized === 'kulalised' ||
      normalized.includes('kulal') ||
      normalized === 'arv' ||
      (normalized.includes('kulastaj') && normalized.includes('arv')) ||
      normalized.includes('inimest') ||
      (normalized.includes('grupi') && normalized.includes('suurus'))
    )
  })
  if (directMatch) return directMatch

  const numberProps = Object.keys(properties).filter((key) => properties[key]?.type === 'number')
  if (numberProps.length === 1) return numberProps[0]

  const selectProps = Object.keys(properties).filter((key) => properties[key]?.type === 'select')
  const numericSelect = selectProps.find((key) => {
    const options = properties[key]?.select?.options || []
    if (!options.length) return false
    return options.every((option: any) => {
      const parsed = Number.parseInt(option?.name, 10)
      return Number.isFinite(parsed)
    })
  })
  if (numericSelect) return numericSelect
  if (selectProps.length === 1) return selectProps[0]
  return null
}

function findGuestsRelationPropertyName(properties: Record<string, any>) {
  return Object.keys(properties).find((key) => {
    const normalized = normalizeKey(key)
    return properties[key]?.type === 'relation' && (normalized.includes('kulastaj') || normalized.includes('kulaline'))
  })
}

async function resolveDatabase(NOTION_API_KEY: string, inputId: string) {
  const baseId = inputId.replace(/-/g, '')
  const response = await fetchWithTimeout(`https://api.notion.com/v1/databases/${baseId}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${NOTION_API_KEY}`,
      'Notion-Version': '2022-06-28',
    },
  })
  if (!response.ok) return null
  const data = await response.json()
  return { databaseId: baseId, data }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const debug = searchParams.get('debug') === '1'
    const NOTION_API_KEY = process.env.NOTION_API_KEY
    const NOTION_VISITS_DATABASE_ID = process.env.NOTION_VISITS_DATABASE_ID
    const NOTION_VISITORS_DATABASE_ID =
      process.env.NOTION_VISITORS_DATABASE_ID || '21744b6080df4f26b265aec71051bed7'

    if (!NOTION_API_KEY || !NOTION_VISITS_DATABASE_ID) {
      return NextResponse.json({ bookings: [] })
    }

    const resolved = await resolveDatabase(NOTION_API_KEY, NOTION_VISITS_DATABASE_ID)
    if (!resolved) {
      console.warn('Notion visits: database not resolved')
      return NextResponse.json({ bookings: [] })
    }

    const { databaseId, data: dbData } = resolved
    const properties = dbData.properties || {}
    const datePropertyName =
      Object.keys(properties).find(
        (key) =>
          properties[key]?.type === 'date' &&
          (normalizeKey(key) === 'kuupaev' || normalizeKey(key).includes('kuupaev'))
      ) ||
      Object.keys(properties).find((key) => properties[key]?.type === 'date')

    if (!datePropertyName) {
      console.warn('Notion visits: Kuupäev veerg puudub', Object.keys(properties))
      return NextResponse.json({ bookings: [] })
    }

    const timePropertyName = Object.keys(properties).find((key) => {
      const normalized = normalizeKey(key)
      return normalized === 'kellaaeg' || normalized === 'aeg' || normalized.includes('kellaaeg')
    })
    const guestsPropertyName = findGuestsPropertyName(properties)
    const guestsRelationPropertyName = findGuestsRelationPropertyName(properties)

    const now = new Date()
    const today = formatInTimeZone(now, 'Europe/Tallinn', 'yyyy-MM-dd')
    const weekAgo = formatInTimeZone(subDays(now, 7), 'Europe/Tallinn', 'yyyy-MM-dd')
    const allResults: any[] = []
    let cursor: string | undefined

    do {
      const body: Record<string, unknown> = {
        filter: {
          property: datePropertyName,
          date: { on_or_after: weekAgo },
        },
        sorts: [{ property: datePropertyName, direction: 'ascending' }],
        page_size: 100,
      }
      if (cursor) body.start_cursor = cursor

      const queryResponse = await fetchWithTimeout(`https://api.notion.com/v1/databases/${databaseId}/query`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${NOTION_API_KEY}`,
          'Notion-Version': '2022-06-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })

      if (!queryResponse.ok) {
        const errorText = await queryResponse.text()
        throw new Error(`Notion query viga: ${queryResponse.status} - ${errorText}`)
      }

      const data = await queryResponse.json()
      allResults.push(...(data.results || []))
      cursor = data.has_more ? data.next_cursor : undefined
    } while (cursor)

    const results = allResults
    const visitorsDb = await resolveVisitorsDatabase(NOTION_API_KEY, NOTION_VISITORS_DATABASE_ID)
    const bookings: {
      date: string
      time: string | null
      guests: number | null
      languages: string[]
      vip: boolean
    }[] = (
      await Promise.all(
        results.map(async (page: any) => {
          const pageProperties = page.properties || {}
          const dateValue = pageProperties[datePropertyName]?.date?.start || null
          if (!dateValue) return null
          const dateKey = dateValue.split('T')[0]
          if (dateKey < today) return null
          const timeValue = timePropertyName ? extractTime(pageProperties[timePropertyName]) : null
          const derivedTime = dateValue.includes('T')
            ? formatInTimeZone(dateValue, 'Europe/Tallinn', 'HH:mm')
            : null
          const normalizedTime = normalizeTimeToHHmm(timeValue || derivedTime) || timeValue || derivedTime
          let guestsValue = guestsPropertyName ? extractGuests(pageProperties[guestsPropertyName]) : null
          if (guestsValue === null && guestsRelationPropertyName) {
            const relation = pageProperties[guestsRelationPropertyName]?.relation || []
            const relationIds = Array.isArray(relation) ? relation.map((item: any) => item.id) : []
            if (relationIds.length > 0) {
              guestsValue = await sumVisitorCountsByPageIds(NOTION_API_KEY, visitorsDb, relationIds)
            }
          }
          const visitorAgg = await aggregateVisitorsForVisit(NOTION_API_KEY, visitorsDb, page.id)
          if (guestsValue === null) {
            guestsValue = visitorAgg.guestSum > 0 ? visitorAgg.guestSum : null
          }
          const languages = visitorAgg.languages
          const vip = extractVipFlag(pageProperties) || extractClosedSlotFlag(pageProperties)
          return { date: dateValue, time: normalizedTime, guests: guestsValue, languages, vip }
        })
      )
    ).filter((b): b is NonNullable<typeof b> => b !== null)

    const payload: Record<string, unknown> = { bookings }
    if (debug) {
      payload._debug = {
        guestsPropertyName,
        guestsRelationPropertyName,
        visitorsDb: visitorsDb ? { databaseId: visitorsDb.databaseId, relationPropertyName: visitorsDb.relationPropertyName, countPropertyName: visitorsDb.countPropertyName } : null,
        sampleVisit: (() => {
          const page = results.find((p: any) => {
            const dateVal = p.properties?.[datePropertyName]?.date?.start
            return dateVal && dateVal.startsWith('2026-02-17') && dateVal.includes('12:00')
          }) || results[0]
          if (!page) return null
          const props = page.properties || {}
          const guestsProp = guestsPropertyName ? props[guestsPropertyName] : null
          return {
            date: props[datePropertyName]?.date?.start,
            time: extractTime((timePropertyName ? props[timePropertyName] : null) || props[datePropertyName]),
            guestsPropertyRaw: guestsProp ? { type: guestsProp.type, rollup: guestsProp.rollup?.type, value: guestsProp.rollup?.number ?? guestsProp.number } : null,
            relationIds: guestsRelationPropertyName ? (props[guestsRelationPropertyName]?.relation || []).map((r: any) => r.id) : [],
          }
        })(),
      }
    }

    return NextResponse.json(
      payload,
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    )
  } catch (error: any) {
    console.error('Notion visits error:', error)
    // Tagasta 200 tühja nimekirjaga – leht jätkab tööd, broneerimine toimub
    return NextResponse.json({ bookings: [] })
  }
}
