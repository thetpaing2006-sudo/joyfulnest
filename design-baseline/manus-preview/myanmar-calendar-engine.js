(() => {
  'use strict';

  const cache = new Map();

  const months = [
    'ပထမဝါဆို',
    'တန်ခူး',
    'ကဆုန်',
    'နယုန်',
    'ဝါဆို',
    'ဝါခေါင်',
    'တော်သလင်း',
    'သီတင်းကျွတ်',
    'တန်ဆောင်မုန်း',
    'နတ်တော်',
    'ပြာသို',
    'တပို့တွဲ',
    'တပေါင်း',
    'နှောင်းတန်ခူး',
    'နှောင်းကဆုန်'
  ];

  const digits = '၀၁၂၃၄၅၆၇၈၉';

  function myNumber(value) {
    return String(value).replace(
      /[0-9]/g, n => digits[Number(n)]
    );
  }

  function convert(dateKey) {
    if (cache.has(dateKey)) {
      return cache.get(dateKey);
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      throw new Error('Invalid date key');
    }

    const [y,m,d] = dateKey.split('-').map(Number);

    const check = new Date(y,m-1,d,12);

    if (
      check.getFullYear() !== y ||
      check.getMonth() !== m-1 ||
      check.getDate() !== d
    ) {
      throw new Error('Invalid civil date');
    }

    const jd = Math.round(
      ceMmDateTime.w2j(y,m,d,12,0,0,1)
    );

    const mm = ceMmDateTime.j2m(jd);

    const phase = ceMmDateTime.cal_mp(
      mm.md, mm.mm, mm.myt
    );

    const fortnight = ceMmDateTime.cal_mf(mm.md);

    const phaseText = [
      'ဆန်း','ပြည့်','ဆုတ်','ကွယ်'
    ][phase];

    const special = phase === 1 || phase === 3;

    const monthName =
      mm.mm === 4 && mm.myt > 0
        ? 'ဒုတိယဝါဆို'
        : months[mm.mm];

    const result = Object.freeze({
      dateKey,
      year: mm.my,
      yearMM: myNumber(mm.my),
      month: mm.mm,
      monthName,
      phase,
      phaseText,
      fortnight,
      numberMM: special ? '' : myNumber(fortnight),
      special,
      yearType: mm.myt,
      fullDate:
        myNumber(mm.my) + ' ခုနှစ်၊ ' +
        monthName + 'လ' +
        phaseText +
        (special ? 'နေ့' :
          ' ' + myNumber(fortnight) + ' ရက်')
    });

    if (cache.size >= 128) {
      cache.delete(cache.keys().next().value);
    }

    cache.set(dateKey,result);

    return result;
  }

  globalThis.JNMyanmarCalendar = Object.freeze({
    convert,
    myNumber,
    cacheSize: () => cache.size
  });

})();
