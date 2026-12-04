
'use client'
import { useEffect, useMemo, useState } from 'react'
import { addMinutes, addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isAfter, isBefore, isSameDay, isSameMonth, isToday, startOfDay, startOfMonth, startOfWeek } from 'date-fns'
import { et, enUS as en, ru } from 'date-fns/locale'
import { toast } from 'sonner'
import { Phone, Mail, Calendar, Users, Clock, Euro, AlertCircle } from 'lucide-react'
import { useTranslations, useLocale } from 'next-intl'
import { sortVisitLanguageLabels, visitMailLocaleToNotionSelectLabel } from '@/lib/visit-language'
import { utmParamsFromSearch } from '@/lib/booking-utm'
import { trackGoogleAdsBooking } from '@/lib/google-ads'
import { trackBooking } from '@/lib/meta'
import {
  BABY_MORNING_GROUP_TYPE,
  isBabyMorningGroupType,
} from '@/lib/baby-morning-group'
import { minGroupSizeForBooking } from '@/lib/booking-min-people'
import {
  SPECIAL_NEEDS_GROUP_TYPE,
  isSpecialNeedsGroupType,
} from '@/lib/special-needs-group'
import {
  VIP_GROUP_TYPE,
  VIP_MAX_PEOPLE,
  groupTypeFromQuery,
  isVipGroupType,
  vipSlotsForDate,
  vipVisitPrice,
} from '@/lib/vip-visit'

export type VisitLanguageCode = 'et' | 'en' | 'ru'

export type BookedSlotEntry = { time: string; guests: number | null; languages: string[]; vip?: boolean }

function visitLanguageFromLocale(locale: string): VisitLanguageCode {
  if (locale === 'en') return 'en'
  if (locale === 'ru') return 'ru'
  return 'et'
}

export default function StaticBookingInfo({ initialGroupType = '' }: { initialGroupType?: string }) {
  const t = useTranslations('StaticBookingInfo')
  const locale = useLocale()
  const dateFnsLocale = locale === 'ru' ? ru : locale === 'en' ? en : et
  const weekDayLetters = useMemo(
    () => [1, 2, 3, 4, 5, 6, 7].map((d) => format(new Date(2024, 0, d), 'EEEEE', { locale: dateFnsLocale })),
    [dateFnsLocale]
  )
  const currentMonth = startOfMonth(new Date())
  const [monthDate, setMonthDate] = useState(() => currentMonth)
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)
  const [selectedTime, setSelectedTime] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitMessage, setSubmitMessage] = useState<string | null>(null)
  const [hasConsent, setHasConsent] = useState(false)
  const [newsletterConsent, setNewsletterConsent] = useState(false)
  const [bookingsLoadError, setBookingsLoadError] = useState<string | null>(null)
  const [bookingsByDate, setBookingsByDate] = useState<Record<string, BookedSlotEntry[]>>({})
  const [isLoadingBookings, setIsLoadingBookings] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    groupSize: '',
    groupType: groupTypeFromQuery(initialGroupType),
    visitLanguage: visitLanguageFromLocale(locale) as VisitLanguageCode,
    message: '',
    website: '',
  })
  const isVip = isVipGroupType(formData.groupType)
  const isSpecialNeeds = isSpecialNeedsGroupType(formData.groupType)
  const isBabyMorning = isBabyMorningGroupType(formData.groupType)
  const isPrivateSlot = isVip || isSpecialNeeds
  const showMinSixHint = isSpecialNeeds || isBabyMorning
  const calendarDays = eachDayOfInterval({
    start: startOfWeek(monthDate, { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(monthDate), { weekStartsOn: 1 }),
  })
  const canGoBack = isAfter(monthDate, currentMonth)
  const timeSlots = Array.from({ length: 9 }, (_, index) => `${String(10 + index).padStart(2, '0')}:00`)
  const selectedDateValue = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : ''
  /** Kõik broneeringud kuupäeva kohta – blokeerimiseks (1h enne/järele) ja Liitu-nupu kuvamiseks. */
  const getAllBookingsForDate = (_date: Date, entries: BookedSlotEntry[]) => {
    return entries
  }

  const isTodayClosedForBooking = () => {
    const now = new Date()
    const lastSlot = new Date(now)
    lastSlot.setHours(18, 0, 0, 0)
    const cutoff = addMinutes(lastSlot, -30)
    return !isBefore(now, cutoff)
  }

  const bookedEntriesForSelectedDate = useMemo(() => {
    if (!selectedDateValue || !selectedDate) return []
    const entries = bookingsByDate[selectedDateValue] || []
    return getAllBookingsForDate(selectedDate, entries)
  }, [bookingsByDate, selectedDate, selectedDateValue])

  useEffect(() => {
    if (!selectedDate) return
    if (isSameDay(selectedDate, new Date()) && isTodayClosedForBooking()) {
      setSelectedDate(null)
      setSelectedTime(null)
    }
  }, [selectedDate])
  const bookedTimesForSelectedDate = useMemo(
    () => bookedEntriesForSelectedDate.map((entry) => entry.time),
    [bookedEntriesForSelectedDate]
  )
  const selectedBookingEntry = useMemo(
    () => bookedEntriesForSelectedDate.find((entry) => entry.time === selectedTime) || null,
    [bookedEntriesForSelectedDate, selectedTime]
  )
  const minGroupSize = minGroupSizeForBooking(
    formData.groupType,
    Boolean(selectedBookingEntry)
  )
  const remainingSeats = useMemo(() => {
    if (isVip) return VIP_MAX_PEOPLE
    if (isSpecialNeeds) return 20
    if (!selectedTime) return 20
    if (!selectedBookingEntry) return 20
    if (selectedBookingEntry.vip) return 0
    if (selectedBookingEntry.guests === null) return null
    return Math.max(0, 20 - selectedBookingEntry.guests)
  }, [selectedBookingEntry, selectedTime, isVip, isSpecialNeeds])
  const formatJoinPlaces = (remaining: number | null) => {
    if (remaining === null) return t('guestsNotSet')
    return t('joinPlaces', { count: remaining })
  }
  const restBlockedTimes = useMemo(() => {
    return bookedTimesForSelectedDate
      .filter((time) => /^\d{2}:\d{2}$/.test(time))
      .flatMap((time) => {
        const [hour] = time.split(':')
        const currentHour = Number(hour)
        const nextHour = currentHour + 1
        const prevHour = currentHour - 1
        return [
          `${String(prevHour).padStart(2, '0')}:00`,
          `${String(nextHour).padStart(2, '0')}:00`,
        ]
      })
      .filter((time) => timeSlots.includes(time))
  }, [bookedTimesForSelectedDate, timeSlots])
  const fullSlots = useMemo(() => {
    return bookedEntriesForSelectedDate
      .filter((e) => e.vip || (e.guests !== null && e.guests >= 20))
      .map((e) => e.time)
  }, [bookedEntriesForSelectedDate])

  const visibleTimeSlots = useMemo(() => {
    if (!selectedDate) return []
    const now = new Date()
    const isSelectedToday = isSameDay(selectedDate, now)
    const canJoinSlot = (time: string) => {
      if (!/^\d{2}:\d{2}$/.test(time)) return false
      const [h, m] = time.split(':').map(Number)
      const slotStart = new Date(selectedDate)
      slotStart.setHours(h, m, 0, 0)
      if (isBefore(slotStart, now)) return false
      if (!isSelectedToday) return true
      return isBefore(now, addMinutes(slotStart, -30))
    }
    const vipAllowed = isVip && selectedDate ? vipSlotsForDate(format(selectedDate, 'yyyy-MM-dd')) : null
    return timeSlots.filter((time) => {
      if (vipAllowed && !vipAllowed.includes(time)) return false
      if (restBlockedTimes.includes(time)) return false
      if (fullSlots.includes(time)) return false
      const bookedEntry = bookedEntriesForSelectedDate.find((e) => e.time === time)
      if (bookedEntry?.vip) return false
      if (isPrivateSlot) {
        const occupied =
          Boolean(bookedEntry) &&
          (bookedEntry!.vip || bookedEntry!.guests === null || (bookedEntry!.guests ?? 0) > 0)
        if (occupied) return false
      } else if (bookedEntry) {
        const remaining = bookedEntry.guests === null ? null : Math.max(0, 20 - bookedEntry.guests)
        if (remaining === 0) return false
        return remaining !== null && remaining > 0 && canJoinSlot(time)
      }
      const [hour, minute] = time.split(':').map(Number)
      const slotStart = new Date(selectedDate)
      slotStart.setHours(hour, minute, 0, 0)
      if (isBefore(slotStart, now)) return false
      if (!isSelectedToday) return true
      const cutoff = addMinutes(slotStart, -30)
      return isBefore(now, cutoff)
    })
  }, [restBlockedTimes, selectedDate, timeSlots, fullSlots, bookedEntriesForSelectedDate, isVip, isPrivateSlot])

  const isJoinableTime = (time: string) => {
    if (!selectedDate) return false
    if (!/^\d{2}:\d{2}$/.test(time)) return false
    const now = new Date()
    const [hour, minute] = time.split(':').map(Number)
    const slotStart = new Date(selectedDate)
    slotStart.setHours(hour, minute, 0, 0)
    if (isBefore(slotStart, now)) return false
    if (!isSameDay(selectedDate, now)) return true
    const cutoff = addMinutes(slotStart, -30)
    return isBefore(now, cutoff)
  }
  const handleTimeClick = (time: string) => {
    if (!selectedDate) return
    setSelectedTime(time)
    // Mobiilis kerib vorm nähtavale (klaviatuur / cookie-bänner ei kata voogu ära)
    requestAnimationFrame(() => {
      document.getElementById('booking-form')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }
  const displayedTimeSlots = useMemo(() => {
    if (!isVip || !selectedDate) return timeSlots
    return vipSlotsForDate(format(selectedDate, 'yyyy-MM-dd'))
  }, [isVip, selectedDate, timeSlots])
  const vipPricePreview = isVip ? vipVisitPrice(Number(formData.groupSize)) : null
  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value }
      return next
    })
    if (field === 'groupType') {
      setSelectedTime(null)
    }
  }
  const normalizeEstonianPhone = (value: string) => {
    const trimmed = value.trim()
    if (!trimmed) return ''
    if (trimmed === '+') return '+'
    const digits = trimmed.replace(/\D/g, '')
    if (!digits) return '+372'
    if (digits.startsWith('372')) {
      return `+${digits}`
    }
    return `+372${digits}`
  }
  const loadBookings = async (signal?: AbortSignal, silent = false) => {
    if (!silent) {
      setIsLoadingBookings(true)
      setBookingsLoadError(null)
    }
    try {
      const opts: RequestInit = { cache: 'no-store', headers: { Pragma: 'no-cache', 'Cache-Control': 'no-cache' } }
      if (signal) opts.signal = signal
      const response = await fetch(`/api/notion/visits?t=${Date.now()}`, opts)
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }
      const data = await response.json()
      const grouped: Record<
        string,
        Record<string, { guests: number | null; languages: Set<string>; vip: boolean }>
      > = {}
      const bookings = Array.isArray(data?.bookings) ? data.bookings : []
      bookings.forEach(
        (booking: {
          date?: string
          time?: string | null
          guests?: number | null
          languages?: string[]
          vip?: boolean
        }) => {
          if (!booking?.date) return
          const key = booking.date.split('T')[0]
          if (!grouped[key]) grouped[key] = {}
          const timeKey = booking.time || 'Määramata'
          const guestsValue = Number.isFinite(booking.guests) ? Number(booking.guests) : null
          const langArr = Array.isArray(booking.languages) ? booking.languages : []
          if (!(timeKey in grouped[key])) {
            grouped[key][timeKey] = {
              guests: guestsValue,
              languages: new Set(langArr),
              vip: Boolean(booking.vip),
            }
          } else {
            const cell = grouped[key][timeKey]
            langArr.forEach((l) => cell.languages.add(l))
            if (booking.vip) cell.vip = true
            if (cell.guests !== null && guestsValue !== null) {
              cell.guests = cell.guests + guestsValue
            } else {
              cell.guests = null
            }
          }
        }
      )
      const normalized: Record<string, BookedSlotEntry[]> = {}
      Object.keys(grouped).forEach((key) => {
        normalized[key] = Object.entries(grouped[key])
          .map(([time, cell]) => ({
            time,
            guests: cell.guests,
            languages: sortVisitLanguageLabels(Array.from(cell.languages)),
            vip: cell.vip,
          }))
          .sort((a, b) => {
            if (a.time === 'Määramata') return 1
            if (b.time === 'Määramata') return -1
            return a.time.localeCompare(b.time)
          })
      })
      setBookingsByDate(normalized)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setBookingsLoadError(t('bookingsLoadTimeout'))
      } else {
        setBookingsLoadError(t('bookingsLoadError'))
      }
    } finally {
      if (!silent) setIsLoadingBookings(false)
    }
  }

  useEffect(() => {
    if (selectedDate || selectedTime) {
      loadBookings(undefined, true)
    }
  }, [selectedDate, selectedTime])

  useEffect(() => {
    if (!selectedDate || !selectedTime) return
    const interval = setInterval(() => loadBookings(undefined, true), 30000)
    return () => clearInterval(interval)
  }, [selectedDate, selectedTime])

  useEffect(() => {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 45000)
    loadBookings(controller.signal)
    return () => {
      clearTimeout(timeoutId)
      controller.abort()
    }
  }, [])
  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedDate || !selectedTime) return
    const groupSizeNum = Number(formData.groupSize)
    if (!Number.isFinite(groupSizeNum) || groupSizeNum <= 0) {
      toast.error(t('errorEnterGroupSize'))
      return
    }
    if (isVip && (groupSizeNum < 1 || groupSizeNum > VIP_MAX_PEOPLE || vipVisitPrice(groupSizeNum) == null)) {
      toast.error(t('errorVipPeople'))
      return
    }
    if (!isVip && remainingSeats !== null && groupSizeNum > remainingSeats) {
      toast.error(t('errorSeatsLeft', { count: remainingSeats }))
      return
    }
    if (!hasConsent) {
      setSubmitMessage(t('submitConsentError'))
      return
    }
    setIsSubmitting(true)

    try {
      const response = await fetch('/api/bookings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...formData,
          date: selectedDateValue,
          timeSlot: selectedTime,
          joinExisting: isPrivateSlot ? false : Boolean(selectedBookingEntry),
          newsletter: newsletterConsent,
          ...utmParamsFromSearch(window.location.search),
        }),
      })

      const result = await response.json()

      if (response.ok) {
        const trackingValue = isVip ? vipVisitPrice(groupSizeNum) ?? groupSizeNum * 10 : groupSizeNum * 10
        void trackBooking({
          email: formData.email.trim(),
          phone: formData.phone.trim(),
          value: trackingValue,
        })
        trackGoogleAdsBooking()
        setSubmitMessage(result.message || t('submitSuccess'))
        setFormData({
          name: '',
          email: '',
          phone: '',
          groupSize: '',
          groupType: isVip
            ? VIP_GROUP_TYPE
            : isSpecialNeeds
              ? SPECIAL_NEEDS_GROUP_TYPE
              : isBabyMorning
                ? BABY_MORNING_GROUP_TYPE
                : '',
          visitLanguage: visitLanguageFromLocale(locale),
          message: '',
          website: '',
        })
        setHasConsent(false)
        setNewsletterConsent(false)
        setSelectedTime(null)
        setBookingsByDate((prev) => {
          const key = selectedDateValue
          const entries = prev[key] || []
          const notionLang = visitMailLocaleToNotionSelectLabel(formData.visitLanguage)
          const existing = entries.find((e) => e.time === selectedTime)
          const newEntries = existing
            ? entries.map((e) =>
                e.time === selectedTime
                  ? {
                      ...e,
                      guests: (e.guests ?? 0) + groupSizeNum,
                      languages: sortVisitLanguageLabels([...e.languages, notionLang]),
                      vip: e.vip || isPrivateSlot,
                    }
                  : e
              )
            : [
                ...entries,
                { time: selectedTime, guests: groupSizeNum, languages: [notionLang], vip: isPrivateSlot },
              ].sort((a, b) => a.time.localeCompare(b.time))
          return { ...prev, [key]: newEntries }
        })
        loadBookings()
      } else {
        let errorMessage =
          typeof result.error === 'string'
            ? result.error
            : result?.error?.message || t('errorSubmit')
        if (result?.error?.details) {
          errorMessage += ` (${result.error.details})`
        }
        setSubmitMessage(errorMessage)
      }
    } catch (error) {
      setSubmitMessage(t('submitNetworkError'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="bg-papagoi-beige-100 rounded-2xl shadow-2xl p-4 sm:p-6 md:p-8 border border-papagoi-beige-200 overflow-x-clip">
      <h2 className="text-2xl font-bold text-deep-anthracite mb-6 sm:mb-8 font-heading">{t('title')}</h2>
      
      {/* Important Notice */}
      <div className="bg-papagoi-orange-50 border-l-4 border-papagoi-orange rounded-r-lg p-4 sm:p-6 mb-6 sm:mb-8">
        <div className="flex items-center space-x-3 mb-3">
          <AlertCircle className="w-6 h-6 text-papagoi-orange flex-shrink-0" />
          <h3 className="text-lg sm:text-xl font-bold text-papagoi-orange-800 font-heading">{t('importantTitle')}</h3>
        </div>
        <p className="text-papagoi-orange-800 font-medium mb-1">{t('importantLine1')}</p>
        <p className="text-papagoi-orange-800">{t('importantLine2')}</p>
      </div>

        {/* Calendar — grid-cols-7 (mitte minmax(44px)), et mahuks kitsasse telefoniekraani */}
        <div className="bg-papagoi-beige-50 rounded-xl p-3 sm:p-6 border border-papagoi-green/20 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4 sm:mb-6">
            <div>
              <h3 className="text-xl font-bold text-deep-anthracite">{t('calendar')}</h3>
              <p className="text-sm text-warm-gray-600">
                {format(monthDate, 'MMMM yyyy', { locale: dateFnsLocale })}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canGoBack && (
                <button
                  type="button"
                  onClick={() => setMonthDate(currentMonth)}
                  className="min-h-[44px] px-4 py-2 rounded-full border border-papagoi-green text-papagoi-green text-sm font-semibold hover:bg-papagoi-green/10 transition-colors touch-manipulation"
                >
                  {t('backToCurrentMonth')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setMonthDate((current) => addMonths(current, 1))}
                className="min-h-[44px] px-4 rounded-full bg-papagoi-green text-white text-sm font-semibold hover:bg-papagoi-green/90 transition-colors touch-manipulation"
              >
                {t('nextMonth')}
              </button>
            </div>
          </div>

          <div className="mb-6 rounded-lg border border-papagoi-green/20 bg-papagoi-beige-100 p-3 text-sm text-deep-anthracite">
            <p className="font-semibold mb-1">{t('selectDateAndTime')}</p>
            <p className="text-warm-gray-600">{isVip ? t('vipTimesHint') : t('typicalTimes')}</p>
            <div className="h-2" />
            <blockquote className="border-l-2 border-papagoi-green/40 pl-3 text-warm-gray-600 italic">
              {t('parrotsRestQuote')}
            </blockquote>
            <div className="h-2" />
            <p className="rounded-md border border-papagoi-orange/40 bg-papagoi-orange-50 px-3 py-2 font-medium text-papagoi-orange-800">
              {t('morningTip')}
            </p>
          </div>

          <div className="mb-6 space-y-2">
            <label htmlFor="booking-group-type-top" className="text-sm font-semibold text-deep-anthracite">
              {t('labelGroupType')}
            </label>
            <select
              id="booking-group-type-top"
              value={formData.groupType}
              onChange={(event) => handleInputChange('groupType', event.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-warm-gray-200 px-3 py-2 text-base bg-white"
            >
              <option value="">{t('groupTypePlaceholder')}</option>
              <option value={VIP_GROUP_TYPE}>{t('groupTypeVip')}</option>
              <option value="perevisit">{t('groupTypeFamily')}</option>
              <option value={BABY_MORNING_GROUP_TYPE}>{t('groupTypeBabyMorning')}</option>
              <option value="kool">{t('groupTypeSchool')}</option>
              <option value={SPECIAL_NEEDS_GROUP_TYPE}>{t('groupTypeSpecialNeeds')}</option>
              <option value="ettevote">{t('groupTypeBusiness')}</option>
              <option value="muu">{t('groupTypeOther')}</option>
            </select>
            {isVip && <p className="text-sm text-deep-anthracite">{t('vipHint')}</p>}
            {showMinSixHint && <p className="text-sm text-deep-anthracite">{t('groupTypeSpecialNeedsHint')}</p>}
          </div>

          {bookingsLoadError && !isLoadingBookings && (
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-papagoi-red/30 bg-papagoi-red/5 p-3">
              <p className="text-sm text-papagoi-red flex-1">{bookingsLoadError}</p>
              <button
                type="button"
                onClick={() => {
                  setBookingsLoadError(null)
                  loadBookings()
                }}
                className="text-sm font-semibold text-papagoi-green hover:underline whitespace-nowrap h-[44px] px-3 rounded-md"
              >
                {t('tryAgain')}
              </button>
              <button
                type="button"
                onClick={() => setBookingsLoadError(null)}
                className="h-11 w-11 inline-flex items-center justify-center rounded-md text-lg text-warm-gray-500 hover:text-warm-gray-700 leading-none"
                aria-label={t('close')}
              >
                ×
              </button>
            </div>
          )}

          <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center text-xs font-semibold text-warm-gray-500 mb-2">
            {weekDayLetters.map((day, index) => (
              <div key={`${day}-${index}`} className="py-1 sm:py-2">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {calendarDays.map((day) => {
              const isCurrentMonth = isSameMonth(day, monthDate)
              const isTodayDate = isToday(day)
              const isSelected = selectedDate ? format(day, 'yyyy-MM-dd') === format(selectedDate, 'yyyy-MM-dd') : false
              const dateKey = format(day, 'yyyy-MM-dd')
              const dayBookings = bookingsByDate[dateKey] || []
              const hasBookings = Boolean(getAllBookingsForDate(day, dayBookings).length)
              const isPastDate = isBefore(startOfDay(day), startOfDay(new Date()))
              const isTodayClosed = isSameDay(day, new Date()) && isTodayClosedForBooking()

              return (
                <button
                  type="button"
                  key={day.toISOString()}
                  onClick={() => {
                    if (isPastDate || isTodayClosed) return
                    setSelectedDate(day)
                    setSelectedTime(null)
                  }}
                  disabled={isPastDate || isTodayClosed}
                  className={[
                    'w-full min-h-[40px] h-10 sm:h-[44px] rounded-lg flex items-center justify-center text-sm border transition-colors touch-manipulation',
                    isPastDate || isTodayClosed
                      ? 'text-warm-gray-300 border-warm-gray-200 cursor-not-allowed'
                      : isCurrentMonth
                        ? 'text-deep-anthracite border-papagoi-green/20 hover:bg-papagoi-green/10'
                        : 'text-warm-gray-400 border-papagoi-green/10 hover:bg-papagoi-green/5',
                    isTodayDate ? 'bg-papagoi-green text-white border-papagoi-green' : 'bg-papagoi-beige-50',
                    isSelected && !isTodayDate ? 'bg-papagoi-green/20 border-papagoi-green text-deep-anthracite' : '',
                  ].join(' ')}
                >
                  <span className="relative">
                    {format(day, 'd')}
                    {hasBookings && (
                      <span className="absolute -right-2 -top-1 h-2 w-2 rounded-full bg-papagoi-orange" />
                    )}
                  </span>
                </button>
              )
            })}
          </div>

          {selectedDate && (
            <div className="mt-6 border-t border-warm-gray-200 pt-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h4 className="text-lg font-semibold text-deep-anthracite">{t('selectedDate')}</h4>
                  <p className="text-sm text-warm-gray-600">
                    {format(selectedDate, 'EEEE, dd. MMMM yyyy', { locale: dateFnsLocale })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="text-sm text-warm-gray-500 hover:text-warm-gray-700"
                >
                  {t('close')}
                </button>
              </div>

              <div className="mb-4 rounded-lg border border-papagoi-green/20 bg-papagoi-beige-100 p-3 text-sm text-deep-anthracite">
                {isVip ? t('vipNbTimes') : t('nbTimes')}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 sm:gap-3">
                {displayedTimeSlots.map((time) => {
                  const isActive = selectedTime === time
                  const isBooked = bookedTimesForSelectedDate.includes(time)
                  const isRestBlocked = restBlockedTimes.includes(time)
                  const isAvailable = visibleTimeSlots.includes(time)
                  const disabled = !isAvailable
                  return (
                    <button
                      key={time}
                      type="button"
                      onClick={() => handleTimeClick(time)}
                      disabled={disabled}
                      title={
                        bookedEntriesForSelectedDate.find((e) => e.time === time)?.vip
                          ? t('titleVipBlocked')
                          : isBooked
                            ? t('titleBooked')
                            : isRestBlocked
                              ? t('titleRestBlocked')
                              : undefined
                      }
                      className={[
                        'min-h-[44px] px-3 sm:px-4 py-2 rounded-lg border font-semibold transition-colors touch-manipulation',
                        disabled ? 'border-warm-gray-200 text-warm-gray-400 bg-warm-gray-50 cursor-not-allowed' : '',
                        isActive
                          ? 'bg-papagoi-green text-white border-papagoi-green'
                          : !disabled ? 'border-papagoi-green/30 text-papagoi-green hover:bg-papagoi-green hover:text-white' : '',
                      ].join(' ')}
                    >
                      {time}
                    </button>
                  )
                })}
              </div>

              {bookedEntriesForSelectedDate.length > 0 && (
                <div className="mt-4 rounded-lg border border-papagoi-orange/30 bg-papagoi-orange/10 p-4">
                  <p className="text-sm font-semibold text-deep-anthracite">{t('bookedSlots')}</p>
                  <p className="text-xs text-warm-gray-600 mt-1 mb-3 leading-relaxed">{t('bookedSlotsLanguageIntro')}</p>
                  <div className="space-y-2">
                    {bookedEntriesForSelectedDate.map((entry) => {
                      const remaining = entry.vip
                        ? 0
                        : entry.guests === null
                          ? null
                          : Math.max(0, 20 - entry.guests)
                      const canJoin =
                        !isPrivateSlot &&
                        !entry.vip &&
                        entry.time !== 'Määramata' &&
                        remaining !== null &&
                        remaining > 0 &&
                        isJoinableTime(entry.time)
                      return (
                        <div
                          key={entry.time}
                          className="flex flex-col gap-2 rounded-lg bg-papagoi-beige-100 px-3 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
                        >
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="text-sm font-semibold text-deep-anthracite">{entry.time}</span>
                            {entry.vip && (
                              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-800">
                                {t('vipSlotLabel')}
                              </span>
                            )}
                            {entry.languages.length > 0 && (
                              <span className="text-xs text-warm-gray-700">
                                <span className="font-semibold text-deep-anthracite">{t('bookedSlotLanguagesLabel')}:</span>{' '}
                                {entry.languages.join(', ')}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs text-warm-gray-600">{formatJoinPlaces(remaining)}</span>
                            {canJoin && (
                              <button
                                type="button"
                                onClick={() => setSelectedTime(entry.time)}
                                className="px-3 py-1 rounded-full text-xs font-semibold bg-papagoi-green text-white hover:bg-papagoi-green/90 transition-colors"
                              >
                                {t('join')}
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {isLoadingBookings && (
                <p className="mt-4 text-sm text-warm-gray-500">{t('loadingBookings')}</p>
              )}
              {selectedTime && selectedBookingEntry && remainingSeats === 0 && (
                <div className="mt-6 rounded-lg border border-warm-gray-200 bg-warm-gray-50 p-4 text-center text-warm-gray-600">
                  <p className="font-semibold">{t('groupFull')}</p>
                  <p className="text-sm mt-1">{t('groupFullDesc')}</p>
                </div>
              )}
              {selectedTime && !(selectedBookingEntry && remainingSeats === 0) && (
                <form
                  id="booking-form"
                  onSubmit={handleSubmit}
                  className="relative mt-6 space-y-4 pb-28 sm:pb-6"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label htmlFor="booking-name" className="text-sm font-semibold text-deep-anthracite">
                        {t('labelName')}
                      </label>
                      <input
                        id="booking-name"
                        type="text"
                        value={formData.name}
                        onChange={(event) => handleInputChange('name', event.target.value)}
                        placeholder={t('placeholderName')}
                        required
                        autoComplete="name"
                        className="w-full min-h-[44px] rounded-lg border border-warm-gray-200 px-3 py-2 text-base"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="booking-email" className="text-sm font-semibold text-deep-anthracite">
                        {t('labelEmail')}
                      </label>
                      <input
                        id="booking-email"
                        type="email"
                        value={formData.email}
                        onChange={(event) => handleInputChange('email', event.target.value)}
                        placeholder={t('placeholderEmail')}
                        required
                        autoComplete="email"
                        className="w-full min-h-[44px] rounded-lg border border-warm-gray-200 px-3 py-2 text-base"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label htmlFor="booking-phone" className="text-sm font-semibold text-deep-anthracite">
                        {t('labelPhone')}
                      </label>
                      <input
                        id="booking-phone"
                        type="tel"
                        inputMode="tel"
                        value={formData.phone}
                        onChange={(event) => handleInputChange('phone', normalizeEstonianPhone(event.target.value))}
                        onFocus={(event) => {
                          if (!event.target.value) {
                            handleInputChange('phone', '+372')
                          }
                        }}
                        placeholder={t('placeholderPhone')}
                        required
                        autoComplete="tel"
                        className="w-full min-h-[44px] rounded-lg border border-warm-gray-200 px-3 py-2 text-base"
                      />
                      <p className="text-xs text-warm-gray-500">{t('phoneHint')}</p>
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="booking-group-size" className="text-sm font-semibold text-deep-anthracite">
                        {t('labelGroupSize')}
                        {isVip
                          ? ` (${t('labelGroupSizeVip')})`
                          : minGroupSize >= 3
                            ? ` (${t('labelGroupSizeMin', { min: minGroupSize })})`
                            : ` (${t('labelGroupSizeMinOne')})`}{' '}
                        *
                      </label>
                      <input
                        id="booking-group-size"
                        type="number"
                        inputMode="numeric"
                        min={minGroupSize}
                        max={isVip ? VIP_MAX_PEOPLE : remainingSeats ?? 50}
                        value={formData.groupSize}
                        onChange={(event) => handleInputChange('groupSize', event.target.value)}
                        placeholder={t('placeholderGroupSize')}
                        required
                        className="w-full min-h-[44px] rounded-lg border border-warm-gray-200 px-3 py-2 text-base"
                      />
                      <p className="text-xs text-warm-gray-500">
                        {isVip
                          ? t('vipGroupSizeHint')
                          : `${t('minGroupSize', { min: minGroupSize })}${
                              !isPrivateSlot && remainingSeats !== null
                                ? ` • ${t('freePlaces', { count: remainingSeats })}`
                                : ''
                            }`}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-semibold text-deep-anthracite">{t('labelDate')}</label>
                      <div className="min-h-[44px] rounded-lg border border-warm-gray-200 px-3 py-2 bg-warm-gray-50 text-sm text-deep-anthracite flex items-center">
                        {selectedDateValue}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-semibold text-deep-anthracite">{t('labelTime')}</label>
                      <div className="min-h-[44px] rounded-lg border border-warm-gray-200 px-3 py-2 bg-warm-gray-50 text-sm text-deep-anthracite flex items-center">
                        {selectedTime}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-x-6">
                    <div className="space-y-2 w-full">
                      <label htmlFor="booking-group-type" className="text-sm font-semibold text-deep-anthracite">
                        {t('labelGroupType')}
                      </label>
                      <select
                        id="booking-group-type"
                        value={formData.groupType}
                        onChange={(event) => handleInputChange('groupType', event.target.value)}
                        className="w-full min-h-[44px] rounded-lg border border-warm-gray-200 px-3 py-2 text-base bg-white"
                      >
                        <option value="">{t('groupTypePlaceholder')}</option>
                        <option value={VIP_GROUP_TYPE}>{t('groupTypeVip')}</option>
                        <option value="perevisit">{t('groupTypeFamily')}</option>
                        <option value={BABY_MORNING_GROUP_TYPE}>{t('groupTypeBabyMorning')}</option>
                        <option value="kool">{t('groupTypeSchool')}</option>
                        <option value={SPECIAL_NEEDS_GROUP_TYPE}>{t('groupTypeSpecialNeeds')}</option>
                        <option value="ettevote">{t('groupTypeBusiness')}</option>
                        <option value="muu">{t('groupTypeOther')}</option>
                      </select>
                      {showMinSixHint && (
                        <p className="text-sm text-deep-anthracite">{t('groupTypeSpecialNeedsHint')}</p>
                      )}
                    </div>
                    <div className="space-y-2 w-full">
                      <label htmlFor="booking-visit-language" className="text-sm font-semibold text-deep-anthracite">
                        {t('labelVisitLanguage')}
                      </label>
                      <select
                        id="booking-visit-language"
                        value={formData.visitLanguage}
                        onChange={(event) =>
                          handleInputChange('visitLanguage', event.target.value as VisitLanguageCode)
                        }
                        required
                        className="w-full min-h-[44px] rounded-lg border border-warm-gray-200 px-3 py-2 text-base bg-white"
                      >
                        <option value="et">{t('visitLangEt')}</option>
                        <option value="en">{t('visitLangEn')}</option>
                        <option value="ru">{t('visitLangRu')}</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="booking-message" className="text-sm font-semibold text-deep-anthracite">
                      {t('labelMessage')}
                    </label>
                    <textarea
                      id="booking-message"
                      value={formData.message}
                      onChange={(event) => handleInputChange('message', event.target.value)}
                      placeholder={t('placeholderMessage')}
                      rows={4}
                      className="w-full rounded-lg border border-warm-gray-200 px-3 py-2 text-base"
                    />
                  </div>

                  <div className="absolute -left-[9999px]" aria-hidden="true">
                    <label htmlFor="booking-website">Veebileht</label>
                    <input
                      id="booking-website"
                      type="text"
                      value={formData.website}
                      onChange={(event) => handleInputChange('website', event.target.value)}
                      tabIndex={-1}
                      autoComplete="off"
                    />
                  </div>

                  {isVip && vipPricePreview != null && (
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-4">
                      <p className="text-sm font-semibold text-indigo-900">
                        {t('vipPricePreview', { price: vipPricePreview })}
                      </p>
                    </div>
                  )}
                  {isVip && vipPricePreview == null && Number(formData.groupSize) > 0 && (
                    <p className="text-sm text-papagoi-red">{t('errorVipPeople')}</p>
                  )}

                  <label className="flex items-start gap-3 text-sm text-warm-gray-700">
                    <input
                      type="checkbox"
                      checked={hasConsent}
                      onChange={(event) => setHasConsent(event.target.checked)}
                      className="mt-0.5 h-5 w-5 shrink-0 rounded border-warm-gray-300"
                    />
                    <span>{t('consent')}</span>
                  </label>

                  <label htmlFor="booking-newsletter" className="flex items-start gap-3 text-sm text-warm-gray-700">
                    <input
                      id="booking-newsletter"
                      type="checkbox"
                      checked={newsletterConsent}
                      onChange={(event) => setNewsletterConsent(event.target.checked)}
                      className="mt-0.5 h-5 w-5 shrink-0 rounded border-warm-gray-300"
                    />
                    <span>{t('newsletterConsent')}</span>
                  </label>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full min-h-[48px] rounded-lg bg-papagoi-green text-white font-semibold py-3 hover:bg-papagoi-green/90 transition-colors touch-manipulation"
                  >
                    {isSubmitting ? t('submitting') : t('submitButton')}
                  </button>

                </form>
              )}

              {submitMessage && (
                <div className="mt-4 rounded-lg border border-papagoi-green/30 bg-papagoi-green/10 p-3 text-sm text-deep-anthracite">
                  {submitMessage}
                </div>
              )}
            </div>
          )}
        </div>
    </div>
  )
}
