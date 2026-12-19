(() => {
  'use strict';

  const shared = {
    morning: [
      ['သာယာတဲ့ မနက်ခင်းလေးပါ။','A lovely morning to you.'],
      ['အေးချမ်းတဲ့ နေ့သစ်လေး ဖြစ်ပါစေ။','Wishing you a peaceful new day.'],
      ['မနက်ခင်းလေး ရောက်လာပြီနော်။','A new morning is here.'],
      ['နူးညံ့တဲ့ မနက်ခင်းလေးပါ။','A gentle morning to you.'],
      ['နေ့သစ်လေးက ကြိုဆိုနေပါတယ်။','A new day welcomes you.'],
      ['မနက်ခင်းလေးမှာ အေးချမ်းပါစေ။','May your morning be peaceful.'],
      ['သာယာလှပတဲ့ နေ့သစ်လေးပါ။','A beautiful new day.'],
      ['မနက်ခင်းလေးကို ကြိုဆိုလိုက်ကြမယ်။','Welcome to a new morning.'],
      ['နွေးထွေးတဲ့ မနက်ခင်းလေး ဖြစ်ပါစေ။','Wishing you a warm morning.'],
      ['နေ့သစ်လေးမှာ အပြုံးတွေရှိပါစေ။','May your new day hold smiles.'],
      ['မနက်ခင်းလေးရဲ့ အေးချမ်းမှုကို ခံစားနိုင်ပါစေ။','May you enjoy a quiet morning.'],
      ['နေ့သစ်လေးအတွက် နွေးထွေးစွာ ကြိုဆိုပါတယ်။','A warm welcome to a new day.'],
      ['ဒီမနက်လေး သာယာပါစေ။','May this morning be lovely.'],
      ['မနက်ခင်းလေးမှာ ပျော်စရာတွေ တွေ့ပါစေ။','May your morning hold little joys.'],
      ['အေးအေးဆေးဆေး မနက်ခင်းလေး ဖြစ်ပါစေ။','Wishing you an unhurried morning.'],
      ['မနက်ခင်းလေးမှာ အလင်းရောင်သစ်တွေ ရှိတယ်။','Morning brings a new light.'],
      ['နေ့သစ်လေးကို နွေးနွေးထွေးထွေး ကြိုဆိုပါတယ်။','A gentle welcome to the day.'],
      ['မနက်ခင်းလေးမှာ စိတ်အေးချမ်းပါစေ။','May your morning bring peace.'],
      ['လှပတဲ့ မနက်ခင်းလေး ဖြစ်ပါစေ။','Have a beautiful morning.'],
      ['ဒီနေ့ရဲ့ အစလေးက သာယာပါစေ။','May your day begin gently.'],
      ['မနက်ခင်းလေးနဲ့အတူ ကြိုဆိုပါတယ်။','Welcome with the morning.'],
      ['နေ့သစ်လေးမှာ ကြည်နူးစရာတွေ ရှိပါစေ။','May the new day hold pleasant moments.'],
      ['ဒီမနက်လေး နွေးထွေးပါစေ။','May this morning feel warm.'],
      ['သာယာတဲ့ မနက်ခင်းအချိန်လေးပါ။','A lovely moment in the morning.'],
      ['နေ့သစ်လေးမှာ အေးချမ်းမှုတွေ ရှိပါစေ။','May the new day hold peaceful moments.'],
      ['မနက်ခင်းလေးမှာ ကိုယ့်အတွက် အချိန်ရှိပါစေ။','May you find a moment for yourself this morning.'],
      ['မနက်ခင်းလေးက နေ့သစ်ရဲ့အစပါ။','Morning is the beginning of a new day.'],
      ['ဒီနေ့လေး သာယာစွာ စတင်နိုင်ပါစေ။','May today have a lovely beginning.'],
      ['မနက်ခင်းလေးမှာ ကြည်လင်အေးချမ်းပါစေ။','Wishing you a calm and clear morning.'],
      ['မင်္ဂလာရှိတဲ့ နေ့သစ်လေးပါ။','A lovely new day to you.']
    ],

    daylight: [
      ['သာယာတဲ့ နေ့လယ်ခင်းလေးပါ။','A lovely afternoon to you.'],
      ['ဒီနေ့လေး အေးချမ်းပါစေ။','May today be peaceful.'],
      ['ကိုယ့်အတွက် အချိန်လေးရှိပါစေ။','May you find a little time for yourself.'],
      ['ပျော်စရာလေးတွေ တွေ့ပါစေ။','May you find little moments of joy.'],
      ['နွေးထွေးတဲ့ နေ့လေးဖြစ်ပါစေ။','Wishing you a warm day.'],
      ['ဒီနေ့လေးမှာ အပြုံးတွေ ရှိပါစေ။','May today hold some smiles.'],
      ['အေးအေးဆေးဆေး နေ့လေးဖြစ်ပါစေ။','May today unfold gently.'],
      ['နေ့လယ်ခင်းလေးမှာ ကြည်နူးစရာတွေ ရှိပါစေ။','May your afternoon hold pleasant moments.'],
      ['သာယာတဲ့ အချိန်လေးပါ။','A lovely moment in the day.'],
      ['ဒီနေ့ရဲ့ အချိန်လေးတွေ တန်ဖိုးရှိပါတယ်။','The little moments of today matter.'],
      ['နေ့လယ်ခင်းလေး အေးချမ်းပါစေ။','Wishing you a peaceful afternoon.'],
      ['ရိုးရိုးလေးနဲ့ သာယာတဲ့နေ့ ဖြစ်ပါစေ။','May your day be simple and lovely.'],
      ['ဒီနေ့လည်း နွေးထွေးစွာ ကြိုဆိုပါတယ်။','A warm welcome to you today.'],
      ['စိတ်အေးချမ်းရတဲ့ အချိန်လေးရှိပါစေ။','May you find a quiet moment.'],
      ['နေ့လယ်ခင်းလေးမှာ အနားယူချိန် ရှိပါစေ။','May you find a little rest this afternoon.'],
      ['ဒီနေ့လေးမှာ ကြည်နူးမှုတွေ ရှိပါစေ။','May today hold moments of delight.'],
      ['သာယာတဲ့ နေ့လေးဖြစ်ပါစေ။','Wishing you a lovely day.'],
      ['နေ့လယ်ခင်းလေးမှာ နွေးထွေးမှုတွေ ရှိပါစေ။','May your afternoon hold warmth.'],
      ['အေးချမ်းတဲ့ ခဏတာလေး ရှိပါစေ။','May you have a peaceful moment.'],
      ['ဒီနေ့လေးကို ကိုယ့်စိတ်ကြိုက် ဖြတ်သန်းနိုင်ပါစေ။','May you enjoy today at your own pace.'],
      ['နူးညံ့တဲ့ နေ့လယ်ခင်းလေး ဖြစ်ပါစေ။','Wishing you a gentle afternoon.'],
      ['အမှတ်တရလေးတွေ ရှိလာနိုင်တဲ့ နေ့တစ်နေ့ပါ။','A day with room for little memories.'],
      ['ဒီနေ့လေးမှာ သက်သောင့်သက်သာ ရှိပါစေ။','May today feel comfortable.'],
      ['နေ့လယ်ခင်းလေးမှာ စိတ်ကြည်လင်ပါစေ။','May your afternoon feel calm and clear.'],
      ['နွေးထွေးတဲ့ အချိန်လေးတွေ ရှိပါစေ။','May your day hold warm moments.'],
      ['ဒီနေ့ရဲ့ ခဏတာလေးတွေကို ခံစားနိုင်ပါစေ။','May you enjoy the little moments of today.'],
      ['နေ့လယ်ခင်းလေးက ဆက်လက်ကြိုဆိုနေပါတယ်။','The afternoon welcomes you.'],
      ['အေးချမ်းသာယာတဲ့ နေ့လေးပါ။','A peaceful and lovely day.'],
      ['ဒီနေ့လေးမှာ စိတ်သက်သာရာ ရပါစေ။','May today offer a little comfort.'],
      ['ကြည်နူးစရာ နေ့လယ်ခင်းလေး ဖြစ်ပါစေ။','Have a delightful afternoon.']
    ],

    twilight: [
      ['သာယာတဲ့ ညနေခင်းလေးပါ။','A lovely evening to you.'],
      ['ညနေခင်းလေး ရောက်လာပြီနော်။','Evening is here.'],
      ['နွေးထွေးတဲ့ ညနေခင်းလေးပါ။','A warm evening to you.'],
      ['အေးချမ်းတဲ့ ညနေခင်းလေး ဖြစ်ပါစေ။','Wishing you a peaceful evening.'],
      ['ညနေခင်းလေးကို အေးအေးဆေးဆေး ဖြတ်သန်းနိုင်ပါစေ။','May your evening unfold gently.'],
      ['နေဝင်ချိန်လေးက လှပပါတယ်။','Sunset is a lovely time.'],
      ['ညနေခင်းလေးမှာ အပြုံးတွေ ရှိပါစေ။','May your evening hold smiles.'],
      ['ဒီညနေလေး သာယာပါစေ။','May this evening be lovely.'],
      ['နူးညံ့တဲ့ ညနေခင်းလေးပါ။','A gentle evening to you.'],
      ['ညနေခင်းလေးမှာ ကိုယ့်အတွက် အချိန်ရှိပါစေ။','May you find a moment for yourself this evening.'],
      ['ညနေခင်းလေးမှာ ကြည်နူးစရာတွေ ရှိပါစေ။','May your evening hold pleasant moments.'],
      ['အေးအေးချမ်းချမ်း ညနေခင်းလေးပါ။','A quiet and peaceful evening.'],
      ['ညနေခင်းလေးမှာ နွေးထွေးစွာ ကြိုဆိုပါတယ်။','A warm evening welcome.'],
      ['ဒီနေ့ရဲ့ ညနေခင်းလေးက သာယာပါစေ။','May the evening of today be lovely.'],
      ['ညနေခင်းလေးမှာ စိတ်အေးချမ်းပါစေ။','May your evening bring peace.'],
      ['နေဝင်ချိန်လေးကို ခံစားနိုင်ပါစေ။','May you enjoy the gentle sunset hours.'],
      ['ညနေခင်းလေးမှာ အနားယူချိန် ရှိပါစေ။','May you find a little rest this evening.'],
      ['နွေးထွေးအေးချမ်းတဲ့ ညနေလေးပါ။','A warm and peaceful evening.'],
      ['ညနေခင်းလေးမှာ ပျော်စရာတွေ တွေ့ပါစေ။','May your evening hold little joys.'],
      ['ဒီညနေလေး သက်သောင့်သက်သာ ရှိပါစေ။','May this evening feel comfortable.'],
      ['ညနေခင်းလေးရဲ့ အေးချမ်းမှုကို ခံစားနိုင်ပါစေ။','May you enjoy the calm of evening.'],
      ['သာယာလှပတဲ့ ညနေခင်းလေး ဖြစ်ပါစေ။','Wishing you a beautiful evening.'],
      ['ညနေခင်းလေးကို ကိုယ့်စိတ်ကြိုက် ဖြတ်သန်းနိုင်ပါစေ။','May you enjoy the evening at your own pace.'],
      ['ညနေခင်းလေးမှာ နူးညံ့တဲ့ အချိန်တွေ ရှိပါစေ။','May your evening hold gentle moments.'],
      ['ဒီညနေလေးမှာ စိတ်သက်သာရာ ရပါစေ။','May this evening offer a little comfort.'],
      ['အလင်းရောင်မှိန်လာတဲ့ ညနေခင်းလေးပါ။','Evening brings a softer light.'],
      ['ညနေခင်းလေးမှာ အမှတ်တရကောင်းတွေ ရှိပါစေ။','May your evening hold lovely memories.'],
      ['နွေးထွေးတဲ့ ညနေခင်းအချိန်လေးပါ။','A warm moment in the evening.'],
      ['ညနေခင်းလေးမှာ ကြည်လင်အေးချမ်းပါစေ။','Wishing you a calm and clear evening.'],
      ['ကြည်နူးစရာ ညနေခင်းလေး ဖြစ်ပါစေ။','Have a delightful evening.']
    ],

    night: [
      ['အေးချမ်းတဲ့ ညလေးဖြစ်ပါစေ။','Wishing you a peaceful night.'],
      ['အိပ်မက်လှလှလေးတွေ မက်ပါစေ။','Sweet dreams to you.'],
      ['နွေးထွေးတဲ့ ညလေးပါ။','A warm night to you.'],
      ['အေးအေးဆေးဆေး အနားယူနိုင်ပါစေ။','May you rest peacefully.'],
      ['သာယာတဲ့ ညလေးဖြစ်ပါစေ။','Wishing you a lovely night.'],
      ['ညလေးမှာ စိတ်အေးချမ်းပါစေ။','May your night bring peace.'],
      ['နှစ်နှစ်ခြိုက်ခြိုက် အနားယူနိုင်ပါစေ။','May you have a restful night.'],
      ['နူးညံ့တဲ့ ညလေး ဖြစ်ပါစေ။','May your night be gentle.'],
      ['ဒီညလေး နွေးထွေးပါစေ။','May tonight feel warm.'],
      ['ညအချိန်လေးမှာ ကြိုဆိုပါတယ်။','A warm welcome tonight.'],
      ['ညလေးမှာ သက်သောင့်သက်သာ ရှိပါစေ။','May your night feel comfortable.'],
      ['ကြယ်လေးတွေနဲ့အတူ သာယာတဲ့ညပါ။','A lovely night beneath the stars.'],
      ['ဒီညလေးမှာ အေးချမ်းမှုတွေ ရှိပါစေ။','May tonight hold peaceful moments.'],
      ['အေးချမ်းတဲ့ အနားယူချိန်လေး ရှိပါစေ။','May you find a peaceful time to rest.'],
      ['ညလေးမှာ ကြည်နူးစရာတွေ ရှိပါစေ။','May your night hold pleasant moments.'],
      ['တိတ်ဆိတ်အေးချမ်းတဲ့ ညလေးဖြစ်ပါစေ။','Wishing you a quiet and peaceful night.'],
      ['ဒီညလေးမှာ စိတ်သက်သာရာ ရပါစေ။','May tonight offer a little comfort.'],
      ['ညအချိန်လေးကို အေးအေးဆေးဆေး ဖြတ်သန်းနိုင်ပါစေ။','May your night unfold gently.'],
      ['အိပ်စက်ချိန်မှာ အေးချမ်းပါစေ။','May your sleep be peaceful.'],
      ['သာယာလှပတဲ့ ညလေးပါ။','A beautiful night to you.'],
      ['ညလေးမှာ ကိုယ့်အတွက် အချိန်ရှိပါစေ။','May you find a moment for yourself tonight.'],
      ['ဒီညလေးမှာ နွေးထွေးမှုတွေ ရှိပါစေ။','May tonight hold warmth.'],
      ['မနက်ဖြန်မှာ နေ့သစ်လေး ရှိဦးမယ်။','Tomorrow brings another new day.'],
      ['ညလေးမှာ ကြည်လင်အေးချမ်းပါစေ။','Wishing you a calm and clear night.'],
      ['နူးညံ့အေးချမ်းတဲ့ ညလေးပါ။','A gentle and peaceful night.'],
      ['အိပ်မက်ကောင်းလေးတွေ မက်နိုင်ပါစေ။','May your dreams be lovely.'],
      ['ဒီညလေး သာယာစွာ ဖြတ်သန်းနိုင်ပါစေ။','May you enjoy a lovely night.'],
      ['ညလေးရဲ့ အေးချမ်းမှုကို ခံစားနိုင်ပါစေ။','May you enjoy the calm of night.'],
      ['နွေးထွေးအေးချမ်းတဲ့ ညလေးဖြစ်ပါစေ။','Wishing you a warm and peaceful night.'],
      ['ကောင်းသောညလေး ဖြစ်ပါစေ။','Have a good night.']
    ]
  };

  const library = {
    shared,
    adult: {},
    child: {},
    guest: {}
  };

  for (const [period, pool] of Object.entries(shared)) {
    if (pool.length !== 30) {
      throw new Error(`${period}: expected 30 pairs`);
    }

    for (const pair of pool) {
      if (
        pair.length !== 2 ||
        pair.some(text => typeof text !== 'string' || !text.trim())
      ) {
        throw new Error(`Invalid bilingual pair: ${period}`);
      }
    }

    for (const lang of [0, 1]) {
      if (new Set(pool.map(pair => pair[lang])).size !== 30) {
        throw new Error(`Duplicate text: ${period}`);
      }
    }
  }

  globalThis.JNGreetingLibrary = library;

  console.log('GREETING LIBRARY: 120 SHARED PAIRS READY');
})();


// JN-CHILD-GREETING-LIBRARY
(() => {
  const child = {
    morning: [
      ['မနက်ခင်းလေး ရောက်လာပြီနော်။','A new morning is here.'],
      ['မင်္ဂလာရှိတဲ့ နေ့သစ်လေးပါ။','Hello to a lovely new day.'],
      ['ဒီမနက်လေး သာယာပါစေ။','Have a lovely morning.'],
      ['နေ့သစ်လေးမှာ ပျော်စရာတွေ တွေ့ပါစေနော်။','Hope you find some joy today.'],
      ['မနက်ခင်းလေးက ကြိုဆိုနေတယ်နော်။','The morning welcomes you.'],
      ['အေးချမ်းတဲ့ မနက်ခင်းလေးပါ။','A peaceful morning to you.'],
      ['နေ့သစ်လေး စပြီနော်။','A brand-new day begins.'],
      ['ဒီမနက်လေးမှာ အပြုံးတွေ ရှိပါစေ။','May this morning bring smiles.'],
      ['မနက်ခင်းလေးမှာ တွေ့ရတာ ဝမ်းသာတယ်။','Lovely to see you this morning.'],
      ['နွေးထွေးတဲ့ မနက်ခင်းလေး ဖြစ်ပါစေ။','Have a warm and lovely morning.'],
      ['နေ့သစ်လေးမှာ စိတ်ချမ်းသာပါစေ။','May your new day feel good.'],
      ['မနက်ခင်းလေးကို ကြိုဆိုလိုက်ရအောင်။','Hello, new morning!'],
      ['ဒီနေ့လေးမှာ စိတ်ဝင်စားစရာတွေ တွေ့ပါစေ။','Hope you discover something interesting today.'],
      ['သာယာတဲ့ နေ့သစ်လေးကို ကြိုဆိုပါတယ်။','Welcome to a lovely new day.'],
      ['ဒီမနက်လေး အေးအေးဆေးဆေး ရှိပါစေ။','Have a gentle, unhurried morning.'],
      ['နေ့သစ်လေးမှာ အကြိုက်ဆုံးအရာလေးတွေ တွေ့ပါစေ။','Hope today brings things you enjoy.'],
      ['မနက်ခင်းလေးမှာ စိတ်ကြည်လင်ပါစေ။','May your morning feel calm and bright.'],
      ['ဒီနေ့လေးကလည်း ကိုယ့်အတွက်ပါပဲ။','This new day is yours too.'],
      ['မနက်ခင်းလေးမှာ ပျော်စရာအချိန် ရှိပါစေ။','Hope your morning holds some fun.'],
      ['နေ့သစ်လေးကို အေးအေးချမ်းချမ်း ကြိုဆိုပါတယ်။','A peaceful welcome to the new day.'],
      ['မနက်ခင်းလေးမှာ ခဏနားလို့လည်း ရတယ်နော်။','There is room to rest this morning too.'],
      ['ဒီနေ့လေး သက်သောင့်သက်သာ ရှိပါစေ။','May today feel comfortable.'],
      ['မနက်ခင်းလေးနဲ့အတူ နှုတ်ဆက်ပါတယ်။','A little hello this morning.'],
      ['နေ့သစ်လေးမှာ စိတ်ကူးအသစ်တွေ ရှိလာနိုင်တယ်နော်။','A new day can bring new ideas.'],
      ['ဒီမနက်လေးမှာ ကြည်နူးစရာတွေ ရှိပါစေ။','Hope your morning brings little delights.'],
      ['မနက်ခင်းလေးကို ကိုယ့်စိတ်ကြိုက် ဖြတ်သန်းနိုင်ပါစေ။','Enjoy the morning at your own pace.'],
      ['နေ့သစ်လေးမှာ အေးချမ်းမှုတွေ ရှိပါစေ။','May your new day hold peaceful moments.'],
      ['ဒီမနက်လေးမှာ စိတ်ပေါ့ပါးပါစေ။','May your morning feel light and easy.'],
      ['မနက်ခင်းလေးမှာ နွေးနွေးထွေးထွေး ကြိုဆိုပါတယ်။','A warm welcome this morning.'],
      ['နေ့သစ်လေးအတွက် ဆုမွန်ကောင်းတောင်းပေးပါတယ်။','Sending good wishes for your new day.']
    ],

    daylight: [
      ['သာယာတဲ့ နေ့လယ်ခင်းလေးပါနော်။','Have a lovely afternoon.'],
      ['ပျော်စရာလေးတွေ တွေ့ပါစေနော်။','Hope you find something fun.'],
      ['နေ့လယ်ခင်းလေးမှာ တွေ့ရတာ ဝမ်းသာတယ်။','Lovely to see you this afternoon.'],
      ['ဒီနေ့လေးမှာ စိတ်ချမ်းသာပါစေ။','May today feel good.'],
      ['ခဏလေး အနားယူလို့ရတယ်နော်။','It is okay to take a little rest.'],
      ['နေ့လယ်ခင်းလေးကို ကြိုဆိုပါတယ်။','Hello to the afternoon.'],
      ['ကိုယ်ကြိုက်တာလေးတွေအတွက် အချိန်ရှိပါစေ။','Hope you have time for things you enjoy.'],
      ['ဒီနေ့လေးမှာ စိတ်ဝင်စားစရာတွေ တွေ့ပါစေ။','Hope you discover something interesting today.'],
      ['အေးချမ်းတဲ့ နေ့လယ်ခင်းလေးပါ။','A peaceful afternoon to you.'],
      ['ပုံလေးတွေဆွဲဖို့ စိတ်ကူးလေးတွေ ရှိလာနိုင်တယ်နော်။','Maybe a little drawing idea will come to you.'],
      ['ဒီနေ့လေးကို ကိုယ့်စိတ်ကြိုက် ဖြတ်သန်းနိုင်ပါစေ။','Enjoy today at your own pace.'],
      ['နေ့လယ်ခင်းလေးမှာ အပြုံးတွေ ရှိပါစေ။','May your afternoon hold smiles.'],
      ['စိတ်ကူးလေးတွေက ပျော်စရာကောင်းတယ်နော်။','Little ideas can be fun.'],
      ['နေ့လယ်ခင်းလေးမှာ စိတ်အေးချမ်းပါစေ။','May your afternoon feel peaceful.'],
      ['ပုံပြင်လေးတွေလို စိတ်ဝင်စားစရာတွေ တွေ့ပါစေ။','Hope you find something as interesting as a story.'],
      ['ဒီနေ့လေးမှာ ကြည်နူးစရာအချိန် ရှိပါစေ။','Hope today holds a lovely moment.'],
      ['အေးအေးဆေးဆေး နေ့လေးဖြစ်ပါစေ။','Have a gentle, easy day.'],
      ['နေ့လယ်ခင်းလေးမှာ နွေးထွေးစွာ ကြိုဆိုပါတယ်။','A warm welcome this afternoon.'],
      ['ကိုယ့်အတွက် ခဏတာလေး ရှိပါစေ။','Hope you have a little moment for yourself.'],
      ['ဒီနေ့လေးမှာ စိတ်ပေါ့ပါးပါစေ။','May today feel light and easy.'],
      ['ပျော်စရာကောင်းတဲ့ အချိန်လေးတွေ ရှိပါစေ။','Hope your day holds some fun moments.'],
      ['နေ့လယ်ခင်းလေး သက်သောင့်သက်သာ ရှိပါစေ။','May your afternoon feel comfortable.'],
      ['စိတ်ကူးအသစ်လေးတွေ ရှိလာနိုင်တဲ့ နေ့လေးပါ။','A day with room for new ideas.'],
      ['ဒီနေ့လေးမှာ သဘောကျစရာတွေ တွေ့ပါစေ။','Hope you find something you like today.'],
      ['နေ့လယ်ခင်းလေးမှာ ခဏနားချိန် ရှိပါစေ။','Hope you have a little time to rest this afternoon.'],
      ['ကိုယ့်စိတ်ကူးလေးတွေကို တန်ဖိုးထားလို့ရတယ်နော်။','Your own little ideas matter.'],
      ['ဒီနေ့လေးမှာ နွေးထွေးမှုတွေ ရှိပါစေ။','May your day hold warmth.'],
      ['ကြည်နူးစရာ နေ့လယ်ခင်းလေး ဖြစ်ပါစေ။','Have a delightful afternoon.'],
      ['နေ့လယ်ခင်းလေးမှာ နှုတ်ဆက်လိုက်ပါတယ်။','A little hello this afternoon.'],
      ['သာယာတဲ့ အချိန်လေးတွေ ရှိပါစေနော်။','Hope you have some lovely moments.']
    ],

    twilight: [
      ['ညနေခင်းလေး ရောက်လာပြီနော်။','Evening is here.'],
      ['သာယာတဲ့ ညနေခင်းလေးပါ။','A lovely evening to you.'],
      ['နေဝင်ချိန်လေးက လှတယ်နော်။','Sunset is a lovely time.'],
      ['ဒီညနေလေးမှာ ပျော်စရာတွေ ရှိပါစေ။','Hope your evening holds some fun.'],
      ['ညနေခင်းလေးမှာ တွေ့ရတာ ဝမ်းသာတယ်။','Lovely to see you this evening.'],
      ['အေးချမ်းတဲ့ ညနေခင်းလေးပါနော်။','Have a peaceful evening.'],
      ['ညနေခင်းလေးမှာ ခဏနားလို့ရတယ်နော်။','There is room for a little rest this evening.'],
      ['နွေးထွေးတဲ့ ညနေခင်းလေး ဖြစ်ပါစေ။','Have a warm and lovely evening.'],
      ['ညနေခင်းလေးကို ကြိုဆိုပါတယ်။','Hello to the evening.'],
      ['ဒီညနေလေးမှာ အပြုံးတွေ ရှိပါစေ။','May your evening hold smiles.'],
      ['ညနေခင်းလေးမှာ စိတ်ချမ်းသာပါစေ။','May your evening feel good.'],
      ['ကောင်းကင်ရဲ့ ညနေခင်းအရောင်လေးတွေက စိတ်ဝင်စားစရာပါ။','The colours of evening can be wonderful.'],
      ['ကိုယ်ကြိုက်တာလေးတွေအတွက် ညနေခင်းမှာ အချိန်ရှိပါစေ။','Hope your evening has time for things you enjoy.'],
      ['ညနေခင်းလေးကို အေးအေးဆေးဆေး ဖြတ်သန်းနိုင်ပါစေ။','Enjoy a gentle, unhurried evening.'],
      ['ဒီညနေလေးမှာ ကြည်နူးစရာတွေ ရှိပါစေ။','Hope your evening brings little delights.'],
      ['ညနေခင်းလေးမှာ နွေးနွေးထွေးထွေး ကြိုဆိုပါတယ်။','A warm welcome this evening.'],
      ['အလင်းရောင်လေးတွေ မှိန်လာတဲ့ အချိန်ပါ။','It is the time when daylight grows softer.'],
      ['ညနေခင်းလေးမှာ စိတ်ပေါ့ပါးပါစေ။','May your evening feel light and easy.'],
      ['ပုံပြင်လေးတစ်ပုဒ်အတွက် အချိန်ရှိပါစေ။','Hope there is time for a little story.'],
      ['ဒီညနေလေး သက်သောင့်သက်သာ ရှိပါစေ။','May this evening feel comfortable.'],
      ['ညနေခင်းလေးမှာ စိတ်ကူးအသစ်တွေ ရှိလာနိုင်တယ်နော်။','Evening can bring new little ideas.'],
      ['ဒီညနေလေးကို ကိုယ့်စိတ်ကြိုက် ဖြတ်သန်းနိုင်ပါစေ။','Enjoy this evening at your own pace.'],
      ['ညနေခင်းလေးမှာ နှုတ်ဆက်လိုက်ပါတယ်။','A little hello this evening.'],
      ['အေးအေးချမ်းချမ်း ညနေလေးဖြစ်ပါစေ။','Wishing you a calm little evening.'],
      ['ညနေခင်းလေးမှာ အမှတ်တရကောင်းတွေ ရှိပါစေ။','May your evening hold lovely memories.'],
      ['ဒီညနေလေးမှာ စိတ်ကြည်လင်ပါစေ။','May your evening feel calm and clear.'],
      ['ညနေခင်းလေးမှာ သဘောကျစရာတွေ တွေ့ပါစေ။','Hope you find something you like this evening.'],
      ['နေဝင်ချိန်လေးကို ခံစားနိုင်ပါစေ။','Hope you enjoy the sunset hours.'],
      ['နူးညံ့တဲ့ ညနေခင်းလေး ဖြစ်ပါစေ။','Have a gentle evening.'],
      ['ညနေခင်းလေးအတွက် ဆုမွန်ကောင်းတွေ ပို့လိုက်ပါတယ်။','Sending good wishes for your evening.']
    ],

    night: [
      ['အေးချမ်းတဲ့ ညလေးဖြစ်ပါစေနော်။','Have a peaceful night.'],
      ['အိပ်မက်လှလှလေးတွေ မက်ပါစေ။','Sweet dreams to you.'],
      ['ညလေး ရောက်လာပြီနော်။','Night is here.'],
      ['နွေးထွေးတဲ့ ညလေးပါ။','A warm night to you.'],
      ['ဒီညလေးမှာ တွေ့ရတာ ဝမ်းသာတယ်။','Lovely to see you tonight.'],
      ['အေးအေးဆေးဆေး အနားယူနိုင်ပါစေ။','May you rest peacefully.'],
      ['မနက်ဖြန်မှာ နေ့သစ်လေး ရှိဦးမယ်နော်။','Tomorrow brings another new day.'],
      ['ဒီညလေး သာယာပါစေ။','Have a lovely night.'],
      ['ကြယ်လေးတွေကို စိတ်ကူးကြည့်ရတာ ပျော်စရာပါ။','It can be fun to imagine the stars.'],
      ['ညလေးမှာ စိတ်ချမ်းသာပါစေ။','May your night feel good.'],
      ['ပုံပြင်လေးတစ်ပုဒ်လို သာယာတဲ့ည ဖြစ်ပါစေ။','May your night be as lovely as a story.'],
      ['ဒီညလေးမှာ နွေးထွေးစွာ ကြိုဆိုပါတယ်။','A warm welcome tonight.'],
      ['အိပ်စက်ချိန်လေး အေးချမ်းပါစေ။','May your sleep be peaceful.'],
      ['ညလေးမှာ စိတ်ပေါ့ပါးပါစေ။','May your night feel light and easy.'],
      ['ဒီညလေး သက်သောင့်သက်သာ ရှိပါစေ။','May tonight feel comfortable.'],
      ['နူးညံ့တဲ့ ညလေးဖြစ်ပါစေ။','Have a gentle night.'],
      ['ညအချိန်လေးမှာ နှုတ်ဆက်လိုက်ပါတယ်။','A little hello tonight.'],
      ['လမင်းလေးအကြောင်း စိတ်ကူးကြည့်လို့ရတယ်နော်။','You can imagine the little moon.'],
      ['ဒီညလေးမှာ ကြည်နူးစရာတွေ ရှိပါစေ။','Hope tonight holds little delights.'],
      ['နှစ်နှစ်ခြိုက်ခြိုက် အိပ်စက်နိုင်ပါစေ။','May you sleep soundly.'],
      ['ညလေးမှာ ခဏတာ အေးချမ်းမှု ရှိပါစေ။','Hope you find a quiet moment tonight.'],
      ['မနက်ဖြန်လေးအတွက် ဆုမွန်ကောင်းတွေ ပို့လိုက်ပါတယ်။','Sending good wishes for tomorrow.'],
      ['ဒီညလေးမှာ စိတ်အေးချမ်းပါစေ။','May tonight bring you peace.'],
      ['ညလေးမှာ ကိုယ့်အတွက် အချိန်ရှိပါစေ။','Hope you have a little time for yourself tonight.'],
      ['အိပ်မက်ထဲမှာ ပျော်စရာတွေ တွေ့ပါစေ။','Hope your dreams hold happy things.'],
      ['ညအချိန်လေးကို အေးအေးဆေးဆေး ဖြတ်သန်းနိုင်ပါစေ။','Enjoy a gentle, unhurried night.'],
      ['ဒီညလေးမှာ အပြုံးတွေ ရှိပါစေ။','May tonight hold some smiles.'],
      ['နွေးထွေးအေးချမ်းတဲ့ ညလေးပါနော်။','A warm and peaceful night to you.'],
      ['ညလေးအတွက် ဆုမွန်ကောင်း တောင်းပေးပါတယ်။','Sending good wishes for your night.'],
      ['ကောင်းသောညလေး ဖြစ်ပါစေနော်။','Have a good night.']
    ]
  };

  for (const [period, pool] of Object.entries(child)) {
    if (pool.length !== 30) {
      throw new Error(`${period}: expected 30 child pairs`);
    }

    for (const pair of pool) {
      if (
        pair.length !== 2 ||
        pair.some(text =>
          typeof text !== 'string' || !text.trim()
        )
      ) {
        throw new Error(`Invalid child pair: ${period}`);
      }
    }

    for (const lang of [0, 1]) {
      if (
        new Set(pool.map(pair => pair[lang])).size !== 30
      ) {
        throw new Error(`Duplicate child text: ${period}`);
      }
    }
  }

  globalThis.JNGreetingLibrary.child = child;

  console.log('CHILD GREETING LIBRARY: 120 PAIRS READY');
})();
// END JN-CHILD-GREETING-LIBRARY


// JN-GUEST-GREETING-LIBRARY
(() => {
  const guest = {
    morning: [
      ['သာယာတဲ့ မနက်ခင်းလေးပါ။','A lovely morning to you.'],
      ['မနက်ခင်းလေးမှာ ကြိုဆိုပါတယ်။','Welcome this morning.'],
      ['ဒီမနက် လာလည်တဲ့အတွက် ဝမ်းသာပါတယ်။','Lovely to have you here this morning.'],
      ['အေးချမ်းတဲ့ နေ့သစ်လေး ဖြစ်ပါစေ။','Wishing you a peaceful new day.'],
      ['မနက်ခင်းလေးမှာ စိတ်ချမ်းသာပါစေ။','May your morning bring comfort.'],
      ['နေ့သစ်လေးကို ကြိုဆိုပါတယ်။','Welcome to a new day.'],
      ['ဒီမနက်လေး သာယာပါစေ။','May this morning be lovely.'],
      ['မနက်ခင်းလေးမှာ တွေ့ရတာ ဝမ်းသာပါတယ်။','Lovely to see you this morning.'],
      ['နွေးထွေးတဲ့ မနက်ခင်းလေး ဖြစ်ပါစေ။','Wishing you a warm morning.'],
      ['နေ့သစ်လေးမှာ အပြုံးတွေ ရှိပါစေ။','May your new day hold smiles.'],
      ['သာယာလှပတဲ့ မနက်ခင်းလေးပါ။','A beautiful morning to you.'],
      ['ဒီမနက် နွေးနွေးထွေးထွေး ကြိုဆိုပါတယ်။','A warm welcome this morning.'],
      ['နေ့သစ်လေးမှာ ကြည်နူးစရာတွေ ရှိပါစေ။','May the new day hold pleasant moments.'],
      ['မနက်ခင်းလေးကို အေးအေးဆေးဆေး ဖြတ်သန်းနိုင်ပါစေ။','May your morning unfold gently.'],
      ['ဒီနေ့ရဲ့ အစလေး သာယာပါစေ။','May your day begin beautifully.'],
      ['မနက်ခင်းအတွက် ဆုမွန်ကောင်းတွေ ပို့လိုက်ပါတယ်။','Sending good wishes for your morning.'],
      ['နေ့သစ်လေးမှာ စိတ်အေးချမ်းပါစေ။','May your new day bring peace.'],
      ['မနက်ခင်းလေးမှာ ခဏတာ အေးချမ်းမှု ရှိပါစေ။','May you find a peaceful moment this morning.'],
      ['ဒီမနက်လေးမှာ ပျော်စရာတွေ တွေ့ပါစေ။','Hope this morning holds little joys.'],
      ['အေးအေးချမ်းချမ်း မနက်ခင်းလေးပါ။','A calm and peaceful morning.'],
      ['နေ့သစ်လေးအတွက် နွေးထွေးတဲ့ နှုတ်ဆက်စကားပါ။','A warm hello for the new day.'],
      ['မနက်ခင်းလေးမှာ သက်သောင့်သက်သာ ရှိပါစေ။','May your morning feel comfortable.'],
      ['ဒီနေ့လေး သာယာစွာ စတင်နိုင်ပါစေ။','May today have a lovely beginning.'],
      ['မနက်ခင်းလေးမှာ စိတ်ပေါ့ပါးပါစေ။','May your morning feel light and easy.'],
      ['မင်္ဂလာရှိတဲ့ မနက်ခင်းလေးပါ။','A wonderful morning to you.'],
      ['နေ့သစ်လေးမှာ ကောင်းမွန်တဲ့ အချိန်တွေ ရှိပါစေ။','May your new day hold good moments.'],
      ['ဒီမနက်လေး အေးချမ်းပါစေ။','May this morning be peaceful.'],
      ['မနက်ခင်းလေးရဲ့ အေးချမ်းမှုကို ခံစားနိုင်ပါစေ။','May you enjoy the calm of morning.'],
      ['သာယာတဲ့ နေ့သစ်လေးအတွက် ကြိုဆိုပါတယ်။','A warm welcome to a lovely new day.'],
      ['ကြည်နူးစရာ မနက်ခင်းလေး ဖြစ်ပါစေ။','Wishing you a delightful morning.']
    ],

    daylight: [
      ['သာယာတဲ့ နေ့လယ်ခင်းလေးပါ။','A lovely afternoon to you.'],
      ['လာလည်တဲ့အတွက် ဝမ်းသာပါတယ်။','Lovely to have you here.'],
      ['နေ့လယ်ခင်းလေးမှာ ကြိုဆိုပါတယ်။','Welcome this afternoon.'],
      ['ဒီနေ့လေး အေးချမ်းပါစေ။','May today be peaceful.'],
      ['သာယာတဲ့ နေ့လေးဖြစ်ပါစေ။','Wishing you a lovely day.'],
      ['နေ့လယ်ခင်းလေးမှာ တွေ့ရတာ ဝမ်းသာပါတယ်။','Lovely to see you this afternoon.'],
      ['ဒီနေ့လေးမှာ ကြည်နူးစရာတွေ ရှိပါစေ။','May today hold pleasant moments.'],
      ['နွေးထွေးတဲ့ နေ့လေးဖြစ်ပါစေ။','Wishing you a warm day.'],
      ['နေ့လယ်ခင်းလေးမှာ စိတ်အေးချမ်းပါစေ။','May your afternoon bring peace.'],
      ['အေးအေးဆေးဆေး နေ့လေးဖြစ်ပါစေ။','May today unfold gently.'],
      ['ဒီနေ့လည်း နွေးထွေးစွာ ကြိုဆိုပါတယ်။','A warm welcome to you today.'],
      ['နေ့လယ်ခင်းလေးမှာ အပြုံးတွေ ရှိပါစေ။','May your afternoon hold smiles.'],
      ['ဒီနေ့လေး သက်သောင့်သက်သာ ရှိပါစေ။','May today feel comfortable.'],
      ['သာယာအေးချမ်းတဲ့ နေ့လယ်ခင်းလေးပါ။','A calm and lovely afternoon.'],
      ['နေ့လယ်ခင်းအတွက် ဆုမွန်ကောင်းတွေ ပို့လိုက်ပါတယ်။','Sending good wishes for your afternoon.'],
      ['ဒီနေ့လေးမှာ ပျော်စရာတွေ တွေ့ပါစေ။','Hope today brings little joys.'],
      ['အေးချမ်းတဲ့ ခဏတာလေး ရှိပါစေ။','May you find a peaceful moment.'],
      ['နေ့လယ်ခင်းလေးကို အေးအေးဆေးဆေး ဖြတ်သန်းနိုင်ပါစေ။','May your afternoon unfold at an easy pace.'],
      ['ဒီနေ့လေးမှာ စိတ်ပေါ့ပါးပါစေ။','May today feel light and easy.'],
      ['နွေးနွေးထွေးထွေး နှုတ်ဆက်လိုက်ပါတယ်။','A warm hello to you.'],
      ['နေ့လယ်ခင်းလေးမှာ သာယာတဲ့ အချိန်တွေ ရှိပါစေ။','May your afternoon hold lovely moments.'],
      ['ဒီနေ့လေးမှာ စိတ်ချမ်းသာပါစေ။','May today bring you comfort.'],
      ['နေ့လယ်ခင်းလေး သာယာပါစေ။','May this afternoon be lovely.'],
      ['ဒီနေ့အတွက် ဆုမွန်ကောင်း တောင်းပေးပါတယ်။','Sending good wishes for today.'],
      ['နေ့လယ်ခင်းလေးမှာ စိတ်ကြည်လင်ပါစေ။','May your afternoon feel calm and clear.'],
      ['ဒီနေ့လေးမှာ နွေးထွေးမှုတွေ ရှိပါစေ။','May today hold warmth.'],
      ['နေ့လယ်ခင်းလေးမှာ သက်သောင့်သက်သာ ရှိပါစေ။','May your afternoon feel comfortable.'],
      ['သာယာတဲ့ အချိန်လေးတွေ ရှိပါစေ။','Wishing you some lovely moments.'],
      ['နေ့လယ်ခင်းလေးရဲ့ အေးချမ်းမှုကို ခံစားနိုင်ပါစေ။','May you enjoy the calm of the afternoon.'],
      ['ကြည်နူးစရာ နေ့လယ်ခင်းလေး ဖြစ်ပါစေ။','Wishing you a delightful afternoon.']
    ],

    twilight: [
      ['သာယာတဲ့ ညနေခင်းလေးပါ။','A lovely evening to you.'],
      ['ညနေခင်းလေးမှာ ကြိုဆိုပါတယ်။','Welcome this evening.'],
      ['ဒီညနေ လာလည်တဲ့အတွက် ဝမ်းသာပါတယ်။','Lovely to have you here this evening.'],
      ['အေးချမ်းတဲ့ ညနေခင်းလေး ဖြစ်ပါစေ။','Wishing you a peaceful evening.'],
      ['နွေးထွေးတဲ့ ညနေခင်းလေးပါ။','A warm evening to you.'],
      ['ညနေခင်းလေးမှာ တွေ့ရတာ ဝမ်းသာပါတယ်။','Lovely to see you this evening.'],
      ['ဒီညနေလေး သာယာပါစေ။','May this evening be lovely.'],
      ['ညနေခင်းလေးမှာ စိတ်ချမ်းသာပါစေ။','May your evening bring comfort.'],
      ['ညနေခင်းလေးကို အေးအေးဆေးဆေး ဖြတ်သန်းနိုင်ပါစေ။','May your evening unfold gently.'],
      ['ဒီညနေ နွေးနွေးထွေးထွေး ကြိုဆိုပါတယ်။','A warm welcome this evening.'],
      ['ညနေခင်းလေးမှာ ကြည်နူးစရာတွေ ရှိပါစေ။','May your evening hold pleasant moments.'],
      ['သာယာလှပတဲ့ ညနေခင်းလေးပါ။','A beautiful evening to you.'],
      ['နေဝင်ချိန်လေးကို ခံစားနိုင်ပါစေ။','May you enjoy the sunset hours.'],
      ['ညနေခင်းလေးမှာ အပြုံးတွေ ရှိပါစေ။','May your evening hold smiles.'],
      ['ဒီညနေလေး သက်သောင့်သက်သာ ရှိပါစေ။','May this evening feel comfortable.'],
      ['ညနေခင်းအတွက် ဆုမွန်ကောင်းတွေ ပို့လိုက်ပါတယ်။','Sending good wishes for your evening.'],
      ['အေးအေးချမ်းချမ်း ညနေခင်းလေးပါ။','A calm and peaceful evening.'],
      ['ညနေခင်းလေးမှာ စိတ်ပေါ့ပါးပါစေ။','May your evening feel light and easy.'],
      ['ဒီညနေလေးမှာ ပျော်စရာတွေ တွေ့ပါစေ။','Hope this evening holds little joys.'],
      ['ညနေခင်းလေးမှာ နွေးထွေးမှုတွေ ရှိပါစေ။','May your evening hold warmth.'],
      ['ညနေခင်းလေးအတွက် နှုတ်ဆက်စကားပါ။','A little hello for the evening.'],
      ['ဒီညနေလေးမှာ စိတ်အေးချမ်းပါစေ။','May this evening bring peace.'],
      ['ညနေခင်းလေးမှာ ခဏတာ အေးချမ်းမှု ရှိပါစေ။','May you find a peaceful moment this evening.'],
      ['ညနေခင်းလေးကို ကိုယ့်စိတ်ကြိုက် ဖြတ်သန်းနိုင်ပါစေ။','May you enjoy the evening at your own pace.'],
      ['ဒီညနေလေးမှာ သာယာတဲ့ အချိန်တွေ ရှိပါစေ။','May this evening hold lovely moments.'],
      ['ညနေခင်းလေးရဲ့ အေးချမ်းမှုကို ခံစားနိုင်ပါစေ။','May you enjoy the calm of evening.'],
      ['နွေးထွေးအေးချမ်းတဲ့ ညနေလေးပါ။','A warm and peaceful evening.'],
      ['ညနေခင်းလေးမှာ စိတ်ကြည်လင်ပါစေ။','May your evening feel calm and clear.'],
      ['သာယာတဲ့ ညနေခင်းလေး ဖြစ်ပါစေ။','Wishing you a lovely evening.'],
      ['ကြည်နူးစရာ ညနေခင်းလေး ဖြစ်ပါစေ။','Wishing you a delightful evening.']
    ],

    night: [
      ['အေးချမ်းတဲ့ ညလေးဖြစ်ပါစေ။','Wishing you a peaceful night.'],
      ['ညအချိန်လေးမှာ ကြိုဆိုပါတယ်။','Welcome tonight.'],
      ['ဒီည လာလည်တဲ့အတွက် ဝမ်းသာပါတယ်။','Lovely to have you here tonight.'],
      ['သာယာတဲ့ ညလေးဖြစ်ပါစေ။','Wishing you a lovely night.'],
      ['နွေးထွေးတဲ့ ညလေးပါ။','A warm night to you.'],
      ['ဒီညလေးမှာ တွေ့ရတာ ဝမ်းသာပါတယ်။','Lovely to see you tonight.'],
      ['ညလေးမှာ စိတ်အေးချမ်းပါစေ။','May your night bring peace.'],
      ['အေးအေးဆေးဆေး အနားယူနိုင်ပါစေ။','May you rest peacefully.'],
      ['ဒီညလေး သက်သောင့်သက်သာ ရှိပါစေ။','May tonight feel comfortable.'],
      ['ညအချိန်လေးမှာ နွေးထွေးစွာ ကြိုဆိုပါတယ်။','A warm welcome tonight.'],
      ['ဒီညလေးမှာ ကြည်နူးစရာတွေ ရှိပါစေ။','May tonight hold pleasant moments.'],
      ['သာယာလှပတဲ့ ညလေးပါ။','A beautiful night to you.'],
      ['ညလေးမှာ စိတ်ချမ်းသာပါစေ။','May your night bring comfort.'],
      ['ဒီညလေး နွေးထွေးပါစေ။','May tonight feel warm.'],
      ['နှစ်နှစ်ခြိုက်ခြိုက် အနားယူနိုင်ပါစေ။','May you have a restful night.'],
      ['ညလေးအတွက် ဆုမွန်ကောင်းတွေ ပို့လိုက်ပါတယ်။','Sending good wishes for your night.'],
      ['ညအချိန်လေးကို အေးအေးဆေးဆေး ဖြတ်သန်းနိုင်ပါစေ။','May your night unfold gently.'],
      ['ဒီညလေးမှာ အေးချမ်းမှုတွေ ရှိပါစေ။','May tonight hold peaceful moments.'],
      ['ညလေးမှာ စိတ်ပေါ့ပါးပါစေ။','May your night feel light and easy.'],
      ['အိပ်စက်ချိန်မှာ အေးချမ်းပါစေ။','May your sleep be peaceful.'],
      ['ညအချိန်လေးအတွက် နှုတ်ဆက်စကားပါ။','A little hello for the night.'],
      ['ဒီညလေးမှာ နွေးထွေးမှုတွေ ရှိပါစေ။','May tonight hold warmth.'],
      ['ညလေးမှာ ခဏတာ အေးချမ်းမှု ရှိပါစေ။','May you find a quiet moment tonight.'],
      ['မနက်ဖြန်အတွက် ဆုမွန်ကောင်း တောင်းပေးပါတယ်။','Sending good wishes for tomorrow.'],
      ['အိပ်မက်ကောင်းလေးတွေ မက်ပါစေ။','May you have lovely dreams.'],
      ['ညလေးရဲ့ အေးချမ်းမှုကို ခံစားနိုင်ပါစေ။','May you enjoy the calm of night.'],
      ['ဒီညလေး သာယာပါစေ။','May this night be lovely.'],
      ['ညလေးမှာ စိတ်ကြည်လင်ပါစေ။','May your night feel calm and clear.'],
      ['နွေးထွေးအေးချမ်းတဲ့ ညလေးဖြစ်ပါစေ။','Wishing you a warm and peaceful night.'],
      ['ကောင်းသောညလေး ဖြစ်ပါစေ။','Have a good night.']
    ]
  };

  const library = globalThis.JNGreetingLibrary;

  library.adult = library.shared;
  library.guest = guest;

  const roles = ['adult', 'child', 'guest'];
  const periods = ['morning', 'daylight', 'twilight', 'night'];

  let total = 0;

  for (const role of roles) {
    for (const period of periods) {
      const pool = library[role][period];

      if (!Array.isArray(pool) || pool.length !== 30) {
        throw new Error(`${role}/${period}: invalid pool size`);
      }

      for (const pair of pool) {
        if (
          !Array.isArray(pair) ||
          pair.length !== 2 ||
          pair.some(text =>
            typeof text !== 'string' || !text.trim()
          )
        ) {
          throw new Error(`${role}/${period}: invalid pair`);
        }
      }

      for (const lang of [0, 1]) {
        if (
          new Set(pool.map(pair => pair[lang].trim())).size !== 30
        ) {
          throw new Error(`${role}/${period}: duplicate text`);
        }
      }

      total += pool.length;

      console.log(`${role}/${period}: 30/30 PASS`);
    }
  }

  if (total !== 360) {
    throw new Error('Expected 360 bilingual entries');
  }

  console.log('GUEST GREETING LIBRARY: 120 PAIRS READY');
  console.log('FULL GREETING LIBRARY: 360/360 PASS');
})();
// END JN-GUEST-GREETING-LIBRARY
