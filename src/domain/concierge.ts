import { item } from './catalogue'
import type { DemoState, ServiceCode } from './model'
import { wita } from './time'
import { idr } from '@/lib/format'

/**
 * Bounded AI concierge (blueprint §7.4). Deterministic intents over seeded sources: it never invents
 * flight times, prices or availability, never books from free text and hands anything else to a person.
 */
export interface ConciergeReply {
  text: string
  sources: string[]
  intent: 'transfer' | 'lounge' | 'itinerary' | 'faq' | 'handover' | 'greeting'
  offer?: ServiceCode
  handover?: boolean
}

const has = (t: string, words: string[]) => words.some((w) => t.includes(w))

export function conciergeReply(question: string, s: DemoState): ConciergeReply {
  const t = question.toLowerCase()
  const id = /\b(bisa|saya|mobil|tolong|terima|kapan|jam)\b/.test(t)
  const flight = s.flights.find((f) => f.id === 'FLT-001')
  const tariff = s.tariffs.find((x) => x.status === 'Active')
  const trip = s.trips.find((x) => x.journeyId === 'JRN-001')
  if (has(t, ['clearance', 'imigrasi', 'immigration', 'customs', 'passport', 'paspor', 'visa', 'weapon', 'senjata', 'medical', 'refund'])) {
    return {
      intent: 'handover',
      handover: true,
      sources: ['Concierge policy'],
      text: id
        ? 'Pertanyaan ini perlu ditangani petugas berwenang. Saya sudah meneruskan percakapan ke concierge kami.'
        : 'An authorised officer needs to handle this. I have passed the conversation to our concierge team.',
    }
  }
  if (has(t, ['car', 'mobil', 'transfer', 'hotel', 'pickup', 'jemput', 'limousine', 'driver'])) {
    const price = tariff ? idr(tariff.prices['SVC-TRP']) : 'the listed tariff'
    const timing = trip ? (id ? ` Penjemputan dijadwalkan ${wita(trip.pickupAt)} WITA.` : ` Pickup is planned for ${wita(trip.pickupAt)} WITA.`) : ''
    return {
      intent: 'transfer',
      offer: 'SVC-TRP',
      sources: ['Service Catalogue', 'Itinerary'],
      text: id
        ? `Saya menemukan ${item('SVC-TRP').name} seharga ${price} (tarif demo). Jadwal penjemputan mengikuti ETA penerbangan.${timing} Apakah Anda ingin melihat rincian reservasi?`
        : `I found the ${item('SVC-TRP').name} at ${price} (demo tariff). Pickup follows your flight ETA.${timing} Would you like to see the reservation details?`,
    }
  }
  if (has(t, ['lounge', 'quiet', 'tenang', 'rest', 'istirahat'])) {
    return {
      intent: 'lounge',
      offer: 'SVC-LNG',
      sources: ['Lounge Policy', 'Service Catalogue'],
      text: id
        ? `Premium lounge access ${tariff ? idr(tariff.prices['SVC-LNG']) : ''} per tamu (tarif demo). Ketersediaan dicek saat konfirmasi, tanpa overbooking.`
        : `Premium lounge access is ${tariff ? idr(tariff.prices['SVC-LNG']) : 'listed'} per guest (demo tariff). Seats are checked when you confirm, so we never overbook.`,
    }
  }
  if (has(t, ['flight', 'eta', 'arrive', 'land', 'tiba', 'mendarat', 'jadwal', 'itinerary', 'when', 'kapan'])) {
    const eta = flight ? wita(flight.estimatedAt) : '—'
    return {
      intent: 'itinerary',
      sources: ['Itinerary', 'AODB (simulated)'],
      text: id
        ? `${flight?.displayNo ?? 'Penerbangan Anda'} diperkirakan tiba ${eta} WITA menurut data AODB simulasi.`
        : `${flight?.displayNo ?? 'Your flight'} is expected at ${eta} WITA according to the simulated AODB feed.`,
    }
  }
  if (has(t, ['wifi', 'baggage', 'bagasi', 'prayer', 'mushola', 'toilet', 'smoking'])) {
    return {
      intent: 'faq',
      sources: ['Lounge Policy'],
      text: id ? 'Lounge A menyediakan Wi-Fi, ruang ibadah dan penyimpanan bagasi kabin. Tanyakan concierge untuk kebutuhan lain.' : 'Lounge A has Wi-Fi, a prayer room and cabin baggage storage. Ask the concierge for anything else.',
    }
  }
  if (has(t, ['hello', 'hi', 'halo', 'selamat', 'good morning'])) {
    return { intent: 'greeting', sources: [], text: id ? 'Halo, saya asisten concierge BEA. Saya bisa bantu itinerary, lounge dan transfer.' : 'Hello, I am the BEA concierge assistant. I can help with your itinerary, lounge and transfer.' }
  }
  return {
    intent: 'handover',
    handover: true,
    sources: [],
    text: id ? 'Saya belum bisa menjawab itu dengan pasti. Saya teruskan ke concierge agar Anda dibantu langsung.' : 'I cannot answer that with confidence. I am handing you to a concierge so a person can help.',
  }
}
