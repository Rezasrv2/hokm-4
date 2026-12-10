import React, { useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Crown,
  Flame,
  Sparkles,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import type { ThemeColor } from '../game/types';
import { getThemePalette } from '../utils/themeStyles';

interface RulesModalProps {
  themeColor: ThemeColor;
  onClose: () => void;
}

type RulesTabId = 'classic4p' | 'mode2p' | 'mode3p' | 'joker6p' | 'hotspot';

const RULE_TABS: Array<{ id: RulesTabId; label: string }> = [
  { id: 'classic4p', label: '۴ نفره و اصول' },
  { id: 'mode2p', label: '۲ نفره' },
  { id: 'mode3p', label: '۳ نفره و جریمه' },
  { id: 'joker6p', label: '۶ نفره جوکر' },
  { id: 'hotspot', label: 'چندنفره محلی' },
];

export const RulesModal: React.FC<RulesModalProps> = ({ themeColor, onClose }) => {
  const palette = getThemePalette(themeColor);
  const [activeTab, setActiveTab] = useState<RulesTabId>('classic4p');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="قوانین کامل بازی حکم"
      data-testid="rules-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-[540px] max-h-[90dvh] flex flex-col rounded-3xl bg-gradient-to-b from-[#17130d] via-[#0d0a07] to-[#14100b] border-2 ${palette.frameBorder} ${palette.frameGlow} p-4 sm:p-6 text-white animate-card-in overflow-hidden`}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-3.5 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center">
              <BookOpen className={`w-4 h-4 ${palette.accentText}`} />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                قوانین جامع بازی حکم
              </h2>
              <p className="text-[11px] text-white/65">
                راهنمای کامل تمام حالت‌های ۲، ۳، ۴، ۶ نفره جوکر و چندنفره محلی
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن قوانین"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div
          className="grid grid-cols-5 gap-1.5 mb-3.5 shrink-0"
          role="tablist"
          aria-label="حالت‌های بازی"
        >
          {RULE_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`rules-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`py-2 px-1 rounded-xl border text-[10px] sm:text-xs font-extrabold text-center transition-all cursor-pointer leading-tight ${
                  active
                    ? `bg-gradient-to-b ${palette.secondaryBtnGradient} ${palette.secondaryBtnBorder} ${palette.secondaryBtnText} shadow-md`
                    : 'bg-white/6 border-white/12 text-white/75 hover:bg-white/10'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Rule Content */}
        <div
          className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1 text-xs sm:text-[13px] leading-relaxed"
          data-testid="rules-content"
        >
          {activeTab === 'classic4p' && (
            <>
              <div className="rounded-2xl bg-black/50 border border-white/12 p-3.5 space-y-2">
                <div className={`flex items-center gap-1.5 font-extrabold ${palette.accentText}`}>
                  <Crown className="w-4 h-4" />
                  <span>۱. تعیین حاکم و پخش کارت</span>
                </div>
                <p className="text-white/85">
                  در شروع مسابقه، کارت‌ها یکی‌یکی رو می‌شوند و اولین نفری که <strong>آس (تک)</strong> بیاورد، <strong>حاکم</strong> می‌شود. ابتدا ۵ کارت به هر بازیکن داده می‌شود تا حاکم با دیدن ۵ کارت اول، <strong>خال حکم</strong> را انتخاب کند؛ سپس ۸ کارت باقی‌مانده در دو نوبت ۴تایی پخش می‌شود (جمعاً ۱۳ کارت).
                </p>
              </div>

              <div className="rounded-2xl bg-black/50 border border-white/12 p-3.5 space-y-2">
                <div className={`flex items-center gap-1.5 font-extrabold ${palette.accentText}`}>
                  <Sparkles className="w-4 h-4" />
                  <span>۲. ترتیب ارزش کارت‌ها و بازی کردن</span>
                </div>
                <p className="text-white/85">
                  ارزش کارت‌ها از بیشترین به کمترین: <strong>تک (A)، شاه (K)، بی‌بی (Q)، سرباز (J)، ۱۰، ۹، ۸، ۷، ۶، ۵، ۴، ۳، ۲</strong>.
                </p>
                <ul className="space-y-1.5 text-white/80">
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-1" />
                    <span>هر دست یک بازیکن کارت اول (خال زمینه) را می‌اندازد و بقیه اگر آن خال را داشته باشند <strong>باید</strong> همان خال را بازی کنند.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-1" />
                    <span>اگر خال زمینه را نداشته باشید می‌توانید با <strong>خال حکم</strong> ببرید یا کارت دیگری رد کنید.</span>
                  </li>
                </ul>
              </div>

              <div className="rounded-2xl bg-black/50 border border-white/12 p-3.5 space-y-2">
                <div className={`flex items-center gap-1.5 font-extrabold ${palette.accentText}`}>
                  <Award className="w-4 h-4" />
                  <span>۳. امتیازدهی و کُت در بازی ۴ نفره</span>
                </div>
                <p className="text-white/85">
                  بازی تیمی است (شما و یار روبرو در برابر دو حریف چپ و راست). تیمی که زودتر <strong>۷ دست</strong> ببرد، برنده دست می‌شود و مسابقه تا <strong>۷ امتیاز</strong> ادامه دارد.
                </p>
                <ul className="space-y-1 text-white/80">
                  <li>• برد عادی: <strong>۱ امتیاز</strong></li>
                  <li>• <strong>کُت (۷ دست به ۰)</strong>: حریف هیچ دستی نگیرد — <strong>۲ امتیاز</strong></li>
                  <li>• <strong>حاکم‌کُت</strong>: تیم حاکم صفر شود — <strong>۳ امتیاز</strong></li>
                </ul>
              </div>
            </>
          )}

          {activeTab === 'mode2p' && (
            <>
              <div className="rounded-2xl bg-black/50 border border-white/12 p-3.5 space-y-2">
                <div className={`flex items-center gap-1.5 font-extrabold ${palette.accentText}`}>
                  <Users className="w-4 h-4" />
                  <span>ساختار حکم ۲ نفره (دور انداختن و بانک)</span>
                </div>
                <p className="text-white/85">
                  پس از انتخاب خال حکم روی ۵ کارت اول، مرحله آماده‌سازی دست ۱۳تایی با <strong>بانک میانی</strong> انجام می‌شود:
                </p>
                <ul className="space-y-1.5 text-white/80">
                  <li>۱. هر دو بازیکن باید از بین ۵ کارت اولیه خود، <strong>۲ یا ۳ کارت ضعیف را دور بیندازند</strong>.</li>
                  <li>۲. سپس به‌نوبت از روی بانک کارت می‌کشند: هر کارت جدید را می‌توانید <strong>نگه دارید</strong> یا اگر در بانک کارت کافی باشد آن را <strong>رد کرده</strong> و کارت بعدی را اجباری بردارید.</li>
                  <li>۳. این روند تا کامل شدن <strong>۱۳ کارت برای هر نفر</strong> ادامه پیدا می‌کند و سپس بازی مانند حکم کلاسیک تا ۷ دست و ۷ امتیاز کل انجام می‌شود.</li>
                </ul>
              </div>
            </>
          )}

          {activeTab === 'mode3p' && (
            <>
              <div className="rounded-2xl bg-black/50 border border-white/12 p-3.5 space-y-2">
                <div className={`flex items-center gap-1.5 font-extrabold ${palette.accentText}`}>
                  <Users className="w-4 h-4" />
                  <span>حکم ۳ نفره عادی (۵۱ کارت)</span>
                </div>
                <p className="text-white/85">
                  برای تقسیم مساوی بین ۳ نفر، کارت <strong>۲ لو (۲ خشت یا ۲ گشنیز)</strong> از دسته ۵۲تایی حذف می‌شود و به هر بازیکن <strong>۱۷ کارت</strong> می‌رسد (۵ کارت + سه نوبت ۴تایی). بازی فردی است و برنده هر دست ۱ امتیاز می‌گیرد تا کسی به <strong>۷ امتیاز</strong> برسد.
                </p>
              </div>

              <div className="rounded-2xl bg-rose-950/35 border border-rose-400/40 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 font-extrabold text-rose-300">
                  <Flame className="w-4 h-4" />
                  <span>حالت ۳ نفره جریمه (قانون ۹ - ۵ - ۳)</span>
                </div>
                <p className="text-white/85">
                  در هر دور بر اساس جایگاه نسبت به حاکم، هر بازیکن یک سهمیه دقیق دست دارد:
                </p>
                <ul className="space-y-1 text-white/85">
                  <li>• <strong>حاکم</strong>: سهمیه <strong>۹ دست</strong></li>
                  <li>• <strong>وزیر</strong> (نفر بعد از حاکم): سهمیه <strong>۵ دست</strong></li>
                  <li>• <strong>کارگر</strong> (نفر سوم): سهمیه <strong>۳ دست</strong></li>
                </ul>
                <p className="text-white/80">
                  هر دست کمتر از سهمیه باعث ثبت جریمه می‌شود و در شروع دور بعد، بازیکنان جریمه‌دار به صورت <strong>محرمانه</strong> کارت رد و بدل می‌کنند (کمترها بهترین کارت یا کارت دلخواه می‌دهند و گیرنده کارت مازاد برمی‌گرداند). هر کسی زودتر مجموع جریمه‌اش به <strong>۱۲</strong> برسد بازنده و کمترین جریمه برنده است.
                </p>
              </div>
            </>
          )}

          {activeTab === 'joker6p' && (
            <>
              <div className="rounded-2xl bg-black/50 border border-white/12 p-3.5 space-y-2">
                <div className={`flex items-center gap-1.5 font-extrabold ${palette.accentText}`}>
                  <Sparkles className="w-4 h-4" />
                  <span>حکم ۶ نفره با ۲ جوکر (۵۴ کارت)</span>
                </div>
                <p className="text-white/85">
                  دو تیم ۳ نفره به‌صورت یکی‌درمیان دور میز می‌نشینند. دسته کارت شامل ۵۲ کارت کامل به اضافه <strong>جوکر قرمز (بزرگ‌تر)</strong> و <strong>جوکر سیاه</strong> است؛ یعنی به هر بازیکن <strong>۹ کارت</strong> می‌رسد (۵ + ۴) و برنده دست تیمی است که به <strong>۵ دست</strong> (از ۹ دست) برسد.
                </p>
              </div>

              <div className="rounded-2xl bg-amber-950/45 border border-amber-400/55 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 font-extrabold text-amber-300">
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                  <span>قانون طلایی جوکر قرمز و جوکر سیاه</span>
                </div>
                <ul className="space-y-1.5 text-white/90">
                  <li>
                    • وقتی بازیکن خال زمینه را <strong>نداشته باشد</strong>، می‌تواند در صورت تمایل یک کارت دیگر بازی کند یا <strong>جوکر قرمز</strong> بزند؛ اما <strong>نباید قبل از بازی شدن جوکر قرمز، جوکر سیاه را بازی کند</strong>.
                  </li>
                  <li>
                    • ترتیب مجاز: <strong>ابتدا جوکر قرمز</strong> باید در دست‌های مسابقه بازی شود و تنها پس از آمدن جوکر قرمز، بازی کردن <strong>جوکر سیاه</strong> بدون خطا مجاز است.
                  </li>
                  <li>
                    • <strong>خطای کُت ۲ امتیازی:</strong> اگر بازیکنی پیش از بازی شدن جوکر قرمز (چه در شروع دست و چه هنگام خال‌نداشتن و بریدن)، <strong>جوکر سیاه</strong> را بازی کند، بلافاصله <strong>کُت</strong> محسوب شده و تیم مقابل <strong>۲ امتیاز کامل</strong> می‌گیرد!
                  </li>
                </ul>
              </div>
            </>
          )}

          {activeTab === 'hotspot' && (
            <>
              <div className="rounded-2xl bg-black/50 border border-white/12 p-3.5 space-y-2">
                <div className={`flex items-center gap-1.5 font-extrabold ${palette.accentText}`}>
                  <Wifi className="w-4 h-4" />
                  <span>راهنمای چندنفره آفلاین (نقطه اتصال و وای‌فای)</span>
                </div>
                <p className="text-white/85">
                  بدون نیاز به اینترنت، فیلترشکن یا وارد کردن آدرس پیچیده با دوستانتان بازی کنید:
                </p>
                <ol className="space-y-1.5 text-white/85 list-decimal list-inside">
                  <li>
                    <strong>میزبان:</strong> نقطه اتصال گوشی را روشن کند یا همه به یک وای‌فای مشترک وصل شوند؛ سپس از بخش «چندنفره محلی» اتاق بسازد.
                  </li>
                  <li>
                    <strong>دوستان:</strong> به وای‌فای نقطه اتصال میزبان وصل شوند، وارد «چندنفره محلی» شوند و <strong>فقط کد اتاق</strong> را وارد کنند (یا روی میز پیداشده بزنند).
                  </li>
                  <li>
                    <strong>چت و اتصال مجدد:</strong> در حین بازی می‌توانید در چت اتاق گفتگو کنید؛ با هر پیام جدید یک نقطه قرمز چشمک‌زن روی آیکون چت ظاهر می‌شود و اگر وای‌فای لحظه‌ای قطع شود، پس از وصل مجدد بازی ادامه می‌یابد.
                  </li>
                </ol>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className={`mt-4 w-full py-2.5 rounded-xl bg-gradient-to-b ${palette.secondaryBtnGradient} border ${palette.secondaryBtnBorder} ${palette.secondaryBtnText} font-extrabold text-xs sm:text-sm cursor-pointer hover:brightness-105 shrink-0`}
        >
          متوجه شدم
        </button>
      </div>
    </div>
  );
};
