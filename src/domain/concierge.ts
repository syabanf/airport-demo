import { item } from './catalogue'
import { bookingAmount, loungeAvailable, occupiedIn } from './lounge'
import type { DemoState, Language, ServiceCode } from './model'
import { wita } from './time'
import { idr } from '@/lib/format'

/**
 * Bounded AI concierge (blueprint §7.4). Deterministic intents over the demo state: it never invents
 * flight times, prices or availability, never books from free text and hands anything else to a person.
 */
export interface ConciergeReply {
  text: string
  language: Language
  sources: string[]
  intent: 'transfer' | 'lounge' | 'itinerary' | 'assistance' | 'bill' | 'faq' | 'handover' | 'greeting'
  offer?: ServiceCode
  /** Where the guest does what the answer talks about. */
  link?: { to: string; label: string }
  handover?: boolean
}
type Answer = Omit<ConciergeReply, 'language' | 'text'> & { text: Record<Language, string> }

export const LANGUAGES: Record<Language, string> = { ID: 'Bahasa Indonesia', EN: 'English', ZH: '中文', JA: '日本語' }

function languageOf(text: string): Language {
  if (/[぀-ヿ]/.test(text)) return 'JA'
  if (/[一-鿿]/.test(text)) return 'ZH'
  return /\b(apakah|berapa|bisa|saya|mobil|tolong|terima|kapan|jam|halo|selamat|mau|ada|dimana|di mana|minta|bagasi|tagihan|koper)\b/i.test(text) ? 'ID' : 'EN'
}

/** Latin words match whole words, so "hi" does not match "which". Chinese and Japanese match anywhere. */
const asks = (text: string, words: readonly string[]) => words.some((w) => (/^[a-z -]+$/.test(w) ? new RegExp(`\\b${w}\\b`).test(text) : text.includes(w)))

const SENSITIVE = ['clearance', 'imigrasi', 'immigration', 'customs', 'bea cukai', 'passport', 'paspor', 'visa', 'weapon', 'senjata', 'medical', 'dokter', 'doctor', 'refund', '签证', '护照', '海关', 'ビザ', 'パスポート', '税関']
const HELP = ['wheelchair', 'kursi roda', 'luggage', 'bag', 'bags', 'baggage', 'bagasi', 'koper', 'buggy', 'porter', 'lost', 'hilang', '轮椅', '行李', '車椅子', '荷物']
const QUIET = ['quiet', 'busy', 'full', 'crowded', 'tenang', 'ramai', 'penuh', 'sepi', '安静', '人多', '静か', '混']
const LOUNGE = ['lounge', 'rest', 'istirahat', 'food', 'menu', 'makan', '贵宾室', '休息室', 'ラウンジ']
const CAR = ['car', 'cars', 'mobil', 'transfer', 'hotel', 'pickup', 'pick up', 'jemput', 'limousine', 'driver', 'sopir', 'taxi', '车', '酒店', '司机', '車', 'ホテル', '送迎']
const BILL = ['bill', 'invoice', 'pay', 'tagihan', 'bayar', '账单', '付款', '請求', '支払']
const FLIGHT = ['flight', 'eta', 'arrive', 'land', 'tiba', 'mendarat', 'penerbangan', 'jadwal', 'itinerary', 'schedule', '航班', '到达', '到達', '到着', 'フライト']
const WIFI = ['wifi', 'wi-fi', '无线', 'ワイファイ']
const FACILITY = ['prayer', 'mushola', 'musala', 'toilet', 'shower', 'smoking', 'merokok', '洗手间', 'トイレ']
const HELLO = ['hello', 'hi', 'halo', 'hai', 'selamat', 'good morning', '你好', 'こんにちは']

function answer(t: string, s: DemoState): Answer {
  const flight = s.flights.find((f) => f.id === 'FLT-001')
  const tariff = s.tariffs.find((x) => x.status === 'Active')
  const trip = s.trips.find((x) => x.journeyId === 'JRN-001')
  if (asks(t, SENSITIVE)) {
    return {
      intent: 'handover', handover: true, sources: ['Concierge policy'],
      text: {
        ID: 'Pertanyaan ini perlu ditangani petugas berwenang. Saya sudah meneruskan percakapan ke concierge kami.',
        EN: 'An authorised officer needs to handle this. I have passed the conversation to our concierge team.',
        ZH: '这个问题需要由授权人员处理。我已将对话转给礼宾团队。',
        JA: 'この件は権限を持つ係員が対応します。コンシェルジュに引き継ぎました。',
      },
    }
  }
  if (asks(t, HELP)) {
    return {
      intent: 'assistance', sources: ['Service requests'], link: { to: '/guest/requests', label: 'Request assistance' },
      text: {
        ID: 'Petugas kami bisa membantu bagasi, kursi roda, buggy dan barang hilang. Kirim permintaan, lalu pantau petugasnya di layar yang sama.',
        EN: 'Our staff help with luggage, wheelchairs, buggy rides and lost items. Send a request and follow the officer on the same screen.',
        ZH: '我们的工作人员可协助行李、轮椅、摆渡车和失物。请提交请求，并在同一页面查看进度。',
        JA: '荷物、車椅子、バギー、忘れ物をお手伝いします。リクエストを送ると同じ画面で進み具合を確認できます。',
      },
    }
  }
  if (asks(t, QUIET)) {
    const now = s.lounges.map((l) => ({ name: l.name, used: occupiedIn(s, l), free: loungeAvailable(s, l.id), capacity: l.capacity }))
    const list = (word: string) => now.map((l) => `${l.name} ${l.used}/${l.capacity} ${word}`).join(', ')
    const best = now.toSorted((a, b) => a.used / a.capacity - b.used / b.capacity)[0]?.name ?? 'Lounge A'
    return {
      intent: 'lounge', sources: ['Lounge occupancy now'], link: { to: '/guest/lounge', label: 'Open the lounge' },
      text: {
        ID: `Saat ini ${list('kursi terisi')}. ${best} paling tenang.`,
        EN: `Right now ${list('seats taken')}. ${best} is the quieter one.`,
        ZH: `目前 ${list('座位已用')}。${best} 更安静。`,
        JA: `現在 ${list('席使用中')}。${best} のほうが静かです。`,
      },
    }
  }
  if (asks(t, LOUNGE)) {
    const price = idr(bookingAmount(s, 'ACCESS', 1))
    return {
      intent: 'lounge', offer: 'SVC-LNG', sources: ['Lounge Policy', 'Service Catalogue'], link: { to: '/guest/lounge', label: 'Open the lounge' },
      text: {
        ID: `Akses lounge ${price} per tamu untuk tiga jam (tarif demo). Pilih jam di aplikasi, lalu tunjukkan QR di pintu. Makanan bisa dipesan dari kursi.`,
        EN: `Lounge access is ${price} per guest for three hours (demo tariff). Pick a time in the app and show the QR at the door. You can order food from your seat.`,
        ZH: `贵宾室每位 ${price}，可用三小时（演示价格）。在应用中选择时间，到门口出示二维码。可在座位上点餐。`,
        JA: `ラウンジは3時間お一人 ${price} です（デモ料金）。アプリで時間を選び、入口でQRを見せてください。お席から注文できます。`,
      },
    }
  }
  if (asks(t, CAR)) {
    const price = tariff ? idr(tariff.prices['SVC-TRP']) : 'the listed tariff'
    const at = trip && wita(trip.pickupAt)
    return {
      intent: 'transfer', offer: 'SVC-TRP', sources: ['Service Catalogue', 'Itinerary'], link: { to: '/guest/services', label: 'View services' },
      text: {
        ID: `${item('SVC-TRP').name} seharga ${price} (tarif demo). Jadwal penjemputan mengikuti jam tiba pesawat.${at ? ` Penjemputan Anda ${at} WITA.` : ''} Apakah Anda ingin melihat rincian reservasi?`,
        EN: `The ${item('SVC-TRP').name} costs ${price} (demo tariff). Pickup follows your arrival time.${at ? ` Your pickup is at ${at} WITA.` : ''} Would you like to see the reservation details?`,
        ZH: `专车接送价格为 ${price}（演示价格）。接车时间随航班到达时间调整。${at ? `您的接车时间是 ${at} WITA。` : ''}`,
        JA: `専用車の送迎は ${price} です（デモ料金）。お迎えは到着時刻に合わせます。${at ? `お迎えは ${at} WITA です。` : ''}`,
      },
    }
  }
  if (asks(t, BILL)) {
    return {
      intent: 'bill', sources: ['Billing'], link: { to: '/guest/bills', label: 'Open my bills' },
      text: {
        ID: 'Semua tagihan dan struk Anda ada di layar Bills. Pembayaran memakai QRIS, kartu, atau akun perusahaan.',
        EN: 'All your bills and receipts are on the Bills screen. Pay by QRIS, card or company account.',
        ZH: '您的账单和收据都在账单页面。可用 QRIS、银行卡或公司账户付款。',
        JA: '請求書と領収書は「Bills」画面にあります。QRIS、カード、会社アカウントで支払えます。',
      },
    }
  }
  if (asks(t, FLIGHT)) {
    const no = flight?.displayNo ?? 'DEMO-101'
    const eta = flight ? wita(flight.estimatedAt) : '–'
    return {
      intent: 'itinerary', sources: ['Itinerary', 'AODB (simulated)'], link: { to: '/guest/itinerary', label: 'Open my journey' },
      text: {
        ID: `${no} diperkirakan tiba ${eta} WITA menurut data AODB simulasi.`,
        EN: `${no} is expected at ${eta} WITA according to the simulated AODB feed.`,
        ZH: `${no} 预计 ${eta} WITA 到达（模拟数据）。`,
        JA: `${no} の到着予定は ${eta} WITA です（シミュレーション）。`,
      },
    }
  }
  if (asks(t, WIFI)) {
    return {
      intent: 'faq', sources: ['Lounge Policy'],
      text: {
        ID: 'Pilih jaringan BEA-Guest, lalu masukkan kode pass lounge Anda. Gratis dan berlaku 24 jam.',
        EN: 'Choose the network BEA-Guest and enter your lounge pass code. It is free and lasts 24 hours.',
        ZH: '选择 BEA-Guest 网络并输入贵宾室通行码。免费使用 24 小时。',
        JA: 'BEA-Guest を選び、ラウンジのパスコードを入力してください。無料で24時間使えます。',
      },
    }
  }
  if (asks(t, FACILITY)) {
    return {
      intent: 'faq', sources: ['Lounge Policy'], link: { to: '/guest/map', label: 'Open the map' },
      text: {
        ID: 'Musala, toilet dan kamar mandi ada di sebelah Lounge A. Ruang merokok ada di luar pintu kedatangan.',
        EN: 'The prayer room, toilets and showers are beside Lounge A. The smoking area is outside the arrival door.',
        ZH: '祈祷室、洗手间和淋浴间在 Lounge A 旁边。吸烟区在到达门外。',
        JA: '祈祷室、トイレ、シャワーは Lounge A の隣です。喫煙所は到着口の外にあります。',
      },
    }
  }
  if (asks(t, HELLO)) {
    return {
      intent: 'greeting', sources: [],
      text: {
        ID: 'Halo, saya asisten concierge BEA. Saya bisa bantu jadwal, lounge, mobil, bagasi dan tagihan.',
        EN: 'Hello, I am the BEA concierge assistant. I can help with your schedule, lounge, car, luggage and bills.',
        ZH: '您好，我是 BEA 礼宾助手。我可以协助行程、贵宾室、用车、行李和账单。',
        JA: 'こんにちは、BEAのコンシェルジュ・アシスタントです。予定、ラウンジ、車、荷物、お支払いをお手伝いします。',
      },
    }
  }
  return {
    intent: 'handover', handover: true, sources: [],
    text: {
      ID: 'Saya belum bisa menjawab itu dengan pasti. Saya teruskan ke concierge agar Anda dibantu langsung.',
      EN: 'I cannot answer that with confidence. I am handing you to a concierge so a person can help.',
      ZH: '我无法确定地回答这个问题，已转给礼宾人员为您服务。',
      JA: '確実にお答えできないため、コンシェルジュに引き継ぎます。',
    },
  }
}

export function conciergeReply(question: string, s: DemoState): ConciergeReply {
  const language = languageOf(question)
  const a = answer(question.toLowerCase(), s)
  return { ...a, language, text: a.text[language] }
}
