// Uzbek (Latin) texts of the API, picked with "lang": "uz". Same keys as ru.js.
// Machine translation of ru.js by Tilmoch (tahrirchi.uz, model sayqalchi),
// 2026-12-15, not yet read by a native speaker; o‘ and g‘ take U+2018, the
// glottal stop U+2019, as on s.morgunov.tech/uz/privacy. The recommendation
// words are typed into a password, so they keep the keyboard apostrophe.
// Uzbek nouns do not change after a number (5 yil, 1 yil): one form for all.

export default {
  locale: 'uz-UZ',
  plural: (value, forms) => forms.one,

  score: {
    empty: 'Bo\u2018sh',
    very_weak: 'Juda zaif',
    weak: 'Zaif',
    medium: 'O\u2018rtacha',
    strong: 'Kuchli',
    excellent: 'A\u2019lo'
  },

  time: {
    beyond: 'Terib topishning deyarli iloji yo\u2018q',
    instant: 'Bir zumda',
    underSecond: 'Bir soniyadan kam',
    and: ' va ',
    units: {
      year: { one: 'yil', many: 'yil' },
      day: { one: 'kun', many: 'kun' },
      hour: { one: 'soat', many: 'soat' },
      minute: { one: 'daqiqa', many: 'daqiqa' },
      second: { one: 'soniya', many: 'soniya' }
    }
  },

  weaknesses: {
    empty: 'Kamida bitta belgi kiriting.',
    too_short: '8 ta belgidan kam \u2014 bunday parolni terib topish oson.',
    short: 'Mustahkamlikni sezilarli darajada oshirish uchun uzunlikni 12+ belgigacha yetkazing.',
    repeated: 'Takrorlanuvchi belgilar mustahkamlikni oshirmaydi.',
    few_unique: 'Har xil belgilar juda kam ishlatilgan.',
    common_pattern: 'Parolda buzib kirilgan bazalarda uchraydigan ommabop shablon mavjud.',
    sequence: 'Belgilar ketma-ketligi bir zumda topiladi.',
    keyboard: 'Klaviatura bo\u2018ylab terilgan oddiy ketma-ketliklar oson aniqlanadi.',
    date: 'Tug\u2018ilgan yillar va sanalar parollarda ko\u2018p uchraydi.',
    low_entropy: 'Entropiya past \u2014 har xil turdagi belgilarni aralashtiring.',
    no_letters: 'Variantlar ko\u2018lamini kengaytirish uchun harflar qo\u2018shing.',
    no_digits: 'Raqamlar terib topishni qiyinlashtiradi va mustahkamlik uchun foydalidir.',
    no_symbols: 'Maxsus belgilar eslab qolishga qulay bo\u2018lsa, entropiyani oshiradi.'
  },

  strengths: {
    very_long: 'Juda uzun parol yillar davomida mustahkamlikni ta\u2019minlaydi.',
    long: '12+ belgili uzunlik mustahkamlikni keskin oshiradi.',
    mixed_case: 'Katta-kichik harflar aralashmasi topishni qiyinlashtiradi.',
    letters_digits: 'Harf va raqamlar birikmasi ko\u2018proq variantlarni yaratadi.',
    symbols: 'Maxsus belgilar entropiyani oshiradi.',
    unicode: 'Agar xizmat Yunikod belgilarini qo\u2018llab-quvvatlasa, ular alifboni kengaytiradi.',
    high_entropy: 'Entropiya yuqori \u2014 parol terib topishga bardoshli.'
  },

  // Advice on this very password: {fragment} is the piece of it the advice is
  // about, {count} a number, {times} the word for «times» that goes with it.
  // Each tip is followed by an example of the password with that one fix.
  // Tilmoch's translation of ru.js (1.10.0); «lengthen» and the quotes of «shape» by hand.
  tips: {
    breached: 'Bu parol sizdirilgan ma\u2019lumotlar bazalarida {count} marta uchragan. U qanchalik uzun bo\u2018lmasin, birinchilardan bo\u2018lib topiladi: uni ishlatilgan barcha joylarda almashtiring va boshqa foydalanmang. Masalan, bunga:',
    chunk: 'Parol \u2014 bu {count} {times} takrorlangan «{fragment}»: takrorlanish bitta qism sifatida tekshiriladi. «{fragment}» qismini bir marta qoldirib, so\u2018zlar qo\u2018shing:',
    keyboard: '«{fragment}» \u2014 klaviaturadagi ketma-ketlik, uni birinchilardan bo\u2018lib tekshirishadi. Uning o\u2018rniga so\u2018zlar qo\u2018ying:',
    sequence: '«{fragment}» \u2014 ketma-ket raqamlar, ularni darhol topishadi. Ularni tasodifiy raqamlar bilan almashtiring:',
    date: '«{fragment}» yil yoki sanaga o\u2018xshaydi. Tug\u2018ilgan yillar va muhim sanalarni birinchilardan bo\u2018lib tekshirib ko\u2018rishadi \u2014 ularni so\u2018zlar bilan almashtiring:',
    common: '«{fragment}» \u2014 sizdirilgan parollarda eng ko\u2018p uchraydigan so\u2018zlardan biri. Uni sizga aloqador bo\u2018lmagan so\u2018zlar bilan almashtiring:',
    common_leet: '«{fragment}» \u2014 bu harflari raqam va belgilarga almashtirilgan «{word}» so\u2018zidir. Bunday almashtirishlar so\u2018zning o\u2018zi bilan birga tekshiriladi \u2014 uni boshqa so\u2018zlar bilan almashtiring:',
    run: '«{fragment}» \u2014 ketma-ket {count} {times} kelgan bitta belgi, takrorlash deyarli hech qanday naf bermaydi. Bittasini qoldirib, so\u2018z qo\u2018shing:',
    shape: 'Katta harf faqat boshida, raqamlar va belgilar esa faqat oxirida kelgan \u2014 aksariyat parollar («So\u2018z2024!») aynan shunday tuziladi va parolni taxmin qilib topish ham shu andozadan boshlanadi. Ularni parolning o\u2018rtasiga ko\u2018chiring:',
    lengthen: 'Uzunligi \u2014 {length}, 12 tagacha {count} ta belgi yetmaydi. Eng oson yo\u2018li \u2014 so\u2018z qo\u2018shish:',
    upper: 'Katta harflar yo\u2018q. O\u2018rtadagi biror harfni katta qiling \u2014 boshdagi katta harf birinchi navbatda tekshiriladi:',
    digits: 'Raqamlar yo\u2018q. Ikkita raqamni oxiriga emas, o\u2018rtasiga qo\u2018shing \u2014 oxiridagi raqamlar birinchi bo\u2018lib tekshiriladi:',
    symbol: 'Maxsus belgilar yo\u2018q. Belgini parolning oxiriga emas, qismlari orasiga joylashtiring:'
  },

  times: { one: 'marta', many: 'marta' },

  errors: {
    not_string: 'Parol satr ko\u2018rinishida bo\u2018lishi kerak.',
    too_long: 'Parol juda uzun. Ko\u2018pi bilan 128 ta belgi bo\u2018lishi mumkin.',
    internal: 'Xatolik yuz berdi. Keyinroq qayta urinib ko\u2018ring.',
    breach_unavailable: 'Ma\u2019lumotlar sizib chiqqanini tekshirish vaqtincha ishlamayapti.',
    too_large: 'So\u2018rov hajmi juda katta.',
    bad_json: 'JSON xato.',
    rate_limited: 'So\u2018rovlar juda ko\u2018p. Bir daqiqadan keyin urinib ko\u2018ring.'
  }
};
