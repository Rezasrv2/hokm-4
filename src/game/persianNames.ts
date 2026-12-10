export const PERSIAN_NAMES: readonly string[] = [
  'آرش',
  'سهراب',
  'دارا',
  'کیان',
  'پارسا',
  'رهام',
  'سروش',
  'ماهان',
  'بردیا',
  'شایان',
  'نیما',
  'امیر',
  'کاوه',
  'فرهاد',
  'بهرام',
  'پویا',
  'رامتین',
  'سپهر',
  'سینا',
  'مانی',
  'هومن',
  'کسری',
  'مهرزاد',
  'نوید',
  'وحید',
  'یاشار',
  'هیربد',
  'آرمان',
  'اشکان',
  'بابک',
  'پدرام',
  'تورج',
  'جهانگیر',
  'خشایار',
  'سامان',
  'شهاب',
  'فرزاد',
  'کامران',
  'کیومرث',
  'مجید',
  'مسعود',
  'مهران',
  'میلاد',
  'هادی',
  'همایون',
  'یزدان',
  'سیاوش',
  'پژمان',
  'فریدون',
  'ساسان',
  'سارا',
  'نیلوفر',
  'مهسا',
  'آوا',
  'رها',
  'باران',
  'ترانه',
  'درسا',
  'ستاره',
  'سوگند',
  'شیدا',
  'غزل',
  'کیانا',
  'لادن',
  'مانیا',
  'مرجان',
  'مریم',
  'مونا',
  'نازنین',
  'نگار',
  'نگین',
  'هستی',
  'هلیا',
  'یاسمین',
  'آتنا',
  'آذین',
  'الناز',
  'بهار',
  'پانته‌آ',
  'پریا',
  'پریسا',
  'پونه',
  'تارا',
  'دلارام',
  'رویا',
  'زرین',
  'ساحل',
  'ساغر',
  'ساناز',
  'سپیده',
  'سحر',
  'سمیرا',
  'شقایق',
  'شهرزاد',
  'شیوا',
  'طنین',
  'فرناز',
  'کتایون',
  'مهتاب',
  'نرگس',
];

export function pickThreePlayerNames(
  rng: () => number = Math.random
): { top: string; right: string; left: string } {
  const pool = [...PERSIAN_NAMES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return {
    top: pool[0],
    right: pool[1],
    left: pool[2],
  };
}

export function pickFivePlayerNames(
  rng: () => number = Math.random
): {
  bottomRight: string;
  topRight: string;
  top: string;
  topLeft: string;
  bottomLeft: string;
} {
  const pool = [...PERSIAN_NAMES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return {
    bottomRight: pool[0],
    topRight: pool[1],
    top: pool[2],
    topLeft: pool[3],
    bottomLeft: pool[4],
  };
}
