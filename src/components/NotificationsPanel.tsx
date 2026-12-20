import { X, Bell, Volume2, TestTube } from 'lucide-react';
import type { NotificationSettings, PrayerKey } from '../types';
import { PRAYER_LABELS } from '../utils/prayerTimes';

interface NotificationsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  settings: NotificationSettings;
  onUpdate: (patch: Partial<NotificationSettings>) => void;
  permission: NotificationPermission | 'unsupported';
  onRequestPermission: () => void;
  onTestNotification: () => void;
}

const NOTIF_PRAYERS: Exclude<PrayerKey, 'sunrise'>[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export function NotificationsPanel({
  isOpen,
  onClose,
  settings,
  onUpdate,
  permission,
  onRequestPermission,
  onTestNotification,
}: NotificationsPanelProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-start bg-black/50 backdrop-blur-[2px] animate-fade-in">
      <div
        className="absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative w-full max-w-md h-full bg-[#F8F6F1] dark:bg-[#0F1714] border-l border-[#181A18]/12 dark:border-white/12 shadow-2xl overflow-y-auto p-6 space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-[#181A18]/10 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[#14533C] dark:text-[#66C7A3]" />
            <h2 className="text-lg font-semibold text-[#181A18] dark:text-[#F2EFE9]">
              مركز الإشعارات والتنبيهات
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center"
            aria-label="إغلاق إعدادات الإشعارات"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Browser Permission & Master Switch */}
        <div className="rounded-2xl bg-white dark:bg-[#141E1A] border border-[#181A18]/10 dark:border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#181A18] dark:text-[#F2EFE9]">
                تفعيل جميع التنبيهات
              </h3>
              <p className="text-xs text-[#6B6E68] dark:text-[#9CA5A0] mt-0.5">
                إشعارات داخل التطبيق والمتصفح بدون إنترنت.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.masterEnabled}
              onChange={(e) => onUpdate({ masterEnabled: e.target.checked })}
              className="w-5 h-5 accent-[#14533C] cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#181A18]/6 dark:border-white/6">
            <span className="inline-flex items-center gap-1.5 text-xs text-[#4F534E] dark:text-[#B9BFBA]">
              <Volume2 className="w-4 h-4" />
              نغمة تنبيه هادئة
            </span>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => onUpdate({ soundEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#14533C] cursor-pointer"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            {permission !== 'granted' && permission !== 'unsupported' && (
              <button
                type="button"
                onClick={onRequestPermission}
                className="flex-1 text-xs font-medium px-3 py-2 rounded-lg bg-[#14533C] text-white hover:bg-[#0f422f] transition-colors whitespace-nowrap"
              >
                السماح بإشعارات المتصفح
              </button>
            )}
            <button
              type="button"
              onClick={onTestNotification}
              className="inline-flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-[#181A18]/15 dark:border-white/15 hover:bg-[#F4F1EA] dark:hover:bg-white/5 transition-colors whitespace-nowrap"
            >
              <TestTube className="w-3.5 h-3.5" />
              <span>تجربة إشعار</span>
            </button>
          </div>
          {permission === 'granted' && (
            <p className="text-[11px] text-[#14533C] dark:text-[#66C7A3]">
              إشعارات المتصفح مفعّلة بنجاح.
            </p>
          )}
          {permission === 'denied' && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              تم رفض إشعارات المتصفح من الإعدادات — ستصلك التنبيهات الهادئة داخل التطبيق.
            </p>
          )}
        </div>

        {/* Prayer Alerts */}
        <section className="rounded-2xl bg-white dark:bg-[#141E1A] border border-[#181A18]/10 dark:border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#181A18] dark:text-[#F2EFE9]">
              تنبيهات مواقيت الصلاة
            </h3>
            <select
              value={settings.prayerLeadMinutes}
              onChange={(e) => onUpdate({ prayerLeadMinutes: Number(e.target.value) })}
              className="text-xs px-2 py-1 rounded-md bg-[#F8F6F1] dark:bg-[#0C1311] border border-[#181A18]/15 dark:border-white/15"
            >
              <option value={0}>عند الأذان</option>
              <option value={5}>قبل بـ ٥ دقائق</option>
              <option value={10}>قبل بـ ١٠ دقائق</option>
              <option value={15}>قبل بـ ١٥ دقيقة</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            {NOTIF_PRAYERS.map((pk) => (
              <label
                key={pk}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F8F6F1] dark:bg-[#0C1311] cursor-pointer"
              >
                <span>{PRAYER_LABELS[pk]}</span>
                <input
                  type="checkbox"
                  checked={settings.prayersEnabled[pk]}
                  onChange={(e) =>
                    onUpdate({
                      prayersEnabled: {
                        ...settings.prayersEnabled,
                        [pk]: e.target.checked,
                      },
                    })
                  }
                  className="accent-[#14533C]"
                />
              </label>
            ))}
          </div>
        </section>

        {/* Habits, Medications, Sadaqah, Water */}
        <section className="rounded-2xl bg-white dark:bg-[#141E1A] border border-[#181A18]/10 dark:border-white/10 p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-[#181A18] dark:text-[#F2EFE9]">
            عاداتي والأدوية
          </h3>

          <div className="flex items-center justify-between gap-2">
            <span>تذكير الصدقة اليومي</span>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={settings.sadaqahTime}
                onChange={(e) => onUpdate({ sadaqahTime: e.target.value })}
                className="px-2 py-1 rounded bg-[#F8F6F1] dark:bg-[#0C1311] border border-[#181A18]/12 dark:border-white/12 tabular-nums"
              />
              <input
                type="checkbox"
                checked={settings.sadaqahEnabled}
                onChange={(e) => onUpdate({ sadaqahEnabled: e.target.checked })}
                className="accent-[#14533C]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span>تذكير شرب الماء (كل {settings.waterIntervalHours} س)</span>
            <input
              type="checkbox"
              checked={settings.waterEnabled}
              onChange={(e) => onUpdate({ waterEnabled: e.target.checked })}
              className="accent-[#14533C]"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span>تذكير مواعيد الأدوية</span>
            <input
              type="checkbox"
              checked={settings.medicationsEnabled}
              onChange={(e) => onUpdate({ medicationsEnabled: e.target.checked })}
              className="accent-[#14533C]"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span>تذكير العادات المخصصة</span>
            <input
              type="checkbox"
              checked={settings.customHabitsEnabled}
              onChange={(e) => onUpdate({ customHabitsEnabled: e.target.checked })}
              className="accent-[#14533C]"
            />
          </div>
        </section>

        {/* Friday & Fasting */}
        <section className="rounded-2xl bg-white dark:bg-[#141E1A] border border-[#181A18]/10 dark:border-white/10 p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-[#181A18] dark:text-[#F2EFE9]">
            يوم الجمعة والصيام المستحب
          </h3>

          <div className="flex items-center justify-between gap-2">
            <span>تذكيرات يوم الجمعة (الكهف والصلاة على النبي ﷺ)</span>
            <input
              type="checkbox"
              checked={settings.fridayEnabled}
              onChange={(e) => onUpdate({ fridayEnabled: e.target.checked })}
              className="accent-[#14533C]"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span>تذكير الصيام (ليلة الاثنين والخميس والأيام البيض)</span>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={settings.fastingReminderTime}
                onChange={(e) => onUpdate({ fastingReminderTime: e.target.value })}
                className="px-2 py-1 rounded bg-[#F8F6F1] dark:bg-[#0C1311] border border-[#181A18]/12 dark:border-white/12 tabular-nums"
              />
              <input
                type="checkbox"
                checked={settings.fastingEnabled}
                onChange={(e) => onUpdate({ fastingEnabled: e.target.checked })}
                className="accent-[#14533C]"
              />
            </div>
          </div>
        </section>
      </aside>
    </div>
  );
}
