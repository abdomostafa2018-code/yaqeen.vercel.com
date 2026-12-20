import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sun,
  Moon,
  Bell,
  Menu,
  X,
  Play,
  Pause,
  Volume2,
  SkipBack,
  SkipForward,
  Repeat,
  Search,
  Download,
} from 'lucide-react';
import type {
  ActiveToast,
  AppRoute,
  AudioTrackState,
  CalculationMethodId,
  CalendarSubTab,
  CardMakerPreset,
  CityInfo,
  CustomHabit,
  HadithSubTab,
  HabitsSubTab,
  MedicationItem,
  NotificationSettings,
  PrayerGuideSubTab,
  PrayerKey,
  PrayerLogStatus,
  QuranAyah,
  ReciterInfo,
  SadaqahEntry,
} from './types';
import { CITIES, PRAYER_LABELS, calculatePrayerTimes, getNextPrayer } from './utils/prayerTimes';
import { getDateKey, isFastingDayTomorrow } from './utils/hijriCalendar';
import {
  buildAyahAudioUrl,
  buildSurahAudioUrl,
  fetchAllReciters,
  RECITERS,
  resolveRealSurahNumber,
  toArabicIndic,
} from './data/quranData';
import { playGentleChime } from './utils/sound';
import { HomeView } from './components/HomeView';
import { PrayerGuideView } from './components/PrayerGuideView';
import { MushafAudioView } from './components/MushafAudioView';
import { HadithAdhkarView } from './components/HadithAdhkarView';
import { StoriesView } from './components/StoriesView';
import { HabitsFridayView } from './components/HabitsFridayView';
import { CalendarImamsView } from './components/CalendarImamsView';
import { CardMakerView } from './components/CardMakerView';
import { NotificationsPanel } from './components/NotificationsPanel';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { SerenitySanctuaryModal } from './components/SerenitySanctuaryModal';

const DEFAULT_NOTIF_SETTINGS: NotificationSettings = {
  masterEnabled: true,
  soundEnabled: true,
  prayersEnabled: {
    fajr: true,
    dhuhr: true,
    asr: true,
    maghrib: true,
    isha: true,
  },
  prayerLeadMinutes: 0,
  sadaqahEnabled: true,
  sadaqahTime: '11:00',
  waterEnabled: false,
  waterIntervalHours: 2,
  waterStartHour: 8,
  waterEndHour: 22,
  fridayEnabled: true,
  fridayKahfTime: '09:30',
  fridaySalawatTime: '14:00',
  fastingEnabled: true,
  fastingReminderTime: '20:30',
  medicationsEnabled: true,
  customHabitsEnabled: true,
};

const DEFAULT_HABITS: CustomHabit[] = [
  {
    id: 'h-adhkar-morning',
    title: 'أذكار الصباح والمساء',
    category: 'عبادة',
    reminderTime: '07:00',
    reminderEnabled: false,
    completedDates: [],
  },
  {
    id: 'h-quran-wird',
    title: 'ورد القرآن اليومي',
    category: 'عبادة',
    reminderTime: '21:00',
    reminderEnabled: false,
    completedDates: [],
  },
];

function loadLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getWeekStamp(date: Date): string {
  const start = new Date(date.getFullYear(), 0, 1);
  const diffDays = Math.floor((date.getTime() - start.getTime()) / (24 * 3600 * 1000));
  return `${date.getFullYear()}-W${Math.floor(diffDays / 7)}`;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  // Navigation state
  const [route, setRoute] = useState<AppRoute>('home');
  const [prayerGuideTab, setPrayerGuideTab] = useState<PrayerGuideSubTab>('steps');
  const [habitsTab, setHabitsTab] = useState<HabitsSubTab>('habits');
  const [calendarTab, setCalendarTab] = useState<CalendarSubTab>('calendar');
  const [hadithTab, setHadithTab] = useState<HadithSubTab>('hadith');
  const [mushafTargetSurah, setMushafTargetSurah] = useState<number | undefined>(undefined);
  const [cardPreset, setCardPreset] = useState<CardMakerPreset | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [serenityOpen, setSerenityOpen] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: string }>;
  } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(
        e as unknown as {
          prompt: () => Promise<void>;
          userChoice: Promise<{ outcome: string }>;
        }
      );
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  // Theme state (synced with .dark class on <html>)
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('yaqeen_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('yaqeen_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  // Live clock (ticks every second for countdown accuracy)
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Offline Prayer Settings
  const [selectedCity, setSelectedCity] = useState<CityInfo>(() =>
    loadLS<CityInfo>('yaqeen_city', CITIES[0])
  );
  const [methodId, setMethodId] = useState<CalculationMethodId>(() =>
    loadLS<CalculationMethodId>('yaqeen_method', CITIES[0].method)
  );
  const [hijriOffset, setHijriOffset] = useState<number>(() =>
    loadLS<number>('yaqeen_hijri_offset', 0)
  );

  useEffect(() => {
    try {
      localStorage.setItem('yaqeen_city', JSON.stringify(selectedCity));
      localStorage.setItem('yaqeen_method', JSON.stringify(methodId));
      localStorage.setItem('yaqeen_hijri_offset', JSON.stringify(hijriOffset));
    } catch {
      // ignore
    }
  }, [selectedCity, methodId, hijriOffset]);

  const dateKey = getDateKey(now);
  const weekStamp = getWeekStamp(now);

  const todayTimes = useMemo(() => {
    return calculatePrayerTimes(
      now,
      selectedCity.lat,
      selectedCity.lng,
      methodId,
      selectedCity.timezoneOffset
    );
  }, [dateKey, selectedCity, methodId]);

  const tomorrowTimes = useMemo(() => {
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return calculatePrayerTimes(
      t,
      selectedCity.lat,
      selectedCity.lng,
      methodId,
      selectedCity.timezoneOffset
    );
  }, [dateKey, selectedCity, methodId]);

  const nextPrayer = useMemo(
    () => getNextPrayer(now, todayTimes, tomorrowTimes),
    [now, todayTimes, tomorrowTimes]
  );

  // Habits State (persisted locally — medications start EMPTY so users add their own!)
  const [sadaqahEntries, setSadaqahEntries] = useState<SadaqahEntry[]>(() =>
    loadLS<SadaqahEntry[]>('yaqeen_sadaqah', [])
  );
  const [waterGoal, setWaterGoal] = useState<number>(() => loadLS<number>('yaqeen_water_goal', 8));
  const [waterByDate, setWaterByDate] = useState<Record<string, number>>(() =>
    loadLS<Record<string, number>>('yaqeen_water_by_date', {})
  );
  const [medications, setMedications] = useState<MedicationItem[]>(() =>
    loadLS<MedicationItem[]>('yaqeen_medications', [])
  );
  const [customHabits, setCustomHabits] = useState<CustomHabit[]>(() =>
    loadLS<CustomHabit[]>('yaqeen_habits', DEFAULT_HABITS)
  );
  const [fridayStore, setFridayStore] = useState<{ week: string; checks: Record<string, boolean> }>(() =>
    loadLS('yaqeen_friday_checks', { week: weekStamp, checks: {} })
  );
  const [salawatCount, setSalawatCount] = useState<number>(() =>
    loadLS<number>('yaqeen_salawat_count', 0)
  );
  const [prayerLogByDate, setPrayerLogByDate] = useState<
    Record<string, Partial<Record<Exclude<PrayerKey, 'sunrise'>, PrayerLogStatus>>>
  >(() => loadLS('yaqeen_prayer_log', {}));

  useEffect(() => {
    try {
      localStorage.setItem('yaqeen_sadaqah', JSON.stringify(sadaqahEntries));
      localStorage.setItem('yaqeen_water_goal', JSON.stringify(waterGoal));
      localStorage.setItem('yaqeen_water_by_date', JSON.stringify(waterByDate));
      localStorage.setItem('yaqeen_medications', JSON.stringify(medications));
      localStorage.setItem('yaqeen_habits', JSON.stringify(customHabits));
      localStorage.setItem('yaqeen_friday_checks', JSON.stringify(fridayStore));
      localStorage.setItem('yaqeen_salawat_count', JSON.stringify(salawatCount));
      localStorage.setItem('yaqeen_prayer_log', JSON.stringify(prayerLogByDate));
    } catch {
      // ignore
    }
  }, [sadaqahEntries, waterGoal, waterByDate, medications, customHabits, fridayStore, salawatCount, prayerLogByDate]);

  const handleSetPrayerStatus = (
    dKey: string,
    prayer: Exclude<PrayerKey, 'sunrise'>,
    status: PrayerLogStatus
  ) => {
    setPrayerLogByDate((prev) => ({
      ...prev,
      [dKey]: {
        ...(prev[dKey] ?? {}),
        [prayer]: status,
      },
    }));
  };

  const fridayChecklist = fridayStore.week === weekStamp ? fridayStore.checks : {};
  const waterCups = waterByDate[dateKey] ?? 0;

  // Notification settings & panel
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifSettings, setNotifSettings] = useState<NotificationSettings>(() => ({
    ...DEFAULT_NOTIF_SETTINGS,
    ...loadLS<Partial<NotificationSettings>>('yaqeen_notif_settings', {}),
  }));
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [toasts, setToasts] = useState<ActiveToast[]>([]);
  const firedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    try {
      localStorage.setItem('yaqeen_notif_settings', JSON.stringify(notifSettings));
    } catch {
      // ignore
    }
  }, [notifSettings]);

  const pushAlert = (title: string, body: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [{ id, title, body, timestamp: Date.now() }, ...prev.slice(0, 2)]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6500);

    if (notifSettings.soundEnabled) {
      playGentleChime();
    }

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body, dir: 'rtl', lang: 'ar' });
      } catch {
        // ignore
      }
    }
  };

  const handleRequestPermission = () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    Notification.requestPermission().then((perm) => setNotifPermission(perm)).catch(() => undefined);
  };

  // Real-time reminder scheduler (runs every 20s)
  useEffect(() => {
    if (!notifSettings.masterEnabled) return;

    const checkReminders = () => {
      const current = new Date();
      const dKey = getDateKey(current);
      const hh = String(current.getHours()).padStart(2, '0');
      const mm = String(current.getMinutes()).padStart(2, '0');
      const hhmm = `${hh}:${mm}`;

      const fireOnce = (key: string, title: string, body: string) => {
        const fullKey = `${dKey}-${hhmm}-${key}`;
        if (firedRef.current.has(fullKey)) return;
        firedRef.current.add(fullKey);
        pushAlert(title, body);
      };

      // 1. Prayer time alerts
      const prayerKeys = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
      prayerKeys.forEach((pk) => {
        if (!notifSettings.prayersEnabled[pk]) return;
        const target = new Date(todayTimes[pk].getTime() - notifSettings.prayerLeadMinutes * 60 * 1000);
        const tStr = `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`;
        if (hhmm === tStr) {
          const msg =
            notifSettings.prayerLeadMinutes > 0
              ? `متبقي ${notifSettings.prayerLeadMinutes} دقائق على أذان ${PRAYER_LABELS[pk]}`
              : `حان الآن موعد أذان ${PRAYER_LABELS[pk]}`;
          fireOnce(`prayer-${pk}`, `صلاة ${PRAYER_LABELS[pk]}`, msg);
        }
      });

      // 2. Sadaqah reminder
      if (notifSettings.sadaqahEnabled && hhmm === notifSettings.sadaqahTime) {
        fireOnce('sadaqah', 'تذكير الصدقة اليومية', 'تصدّق اليوم ولو بالقليل، فالصدقة تطفئ الخطيئة وتبارك في الرزق.');
      }

      // 3. Water reminder
      if (
        notifSettings.waterEnabled &&
        current.getMinutes() === 0 &&
        current.getHours() >= notifSettings.waterStartHour &&
        current.getHours() <= notifSettings.waterEndHour &&
        current.getHours() % notifSettings.waterIntervalHours === 0
      ) {
        fireOnce(`water-${hh}`, 'تذكير شرب الماء', 'حان وقت شرب كوب من الماء للحفاظ على نشاطك وصحتك.');
      }

      // 4. Medications (strictly user-entered)
      if (notifSettings.medicationsEnabled) {
        medications.forEach((med) => {
          if (!med.enabled) return;
          if (med.times.includes(hhmm)) {
            fireOnce(
              `med-${med.id}-${hhmm}`,
              `موعد الدواء: ${med.name}`,
              med.dosage ? `الجرعة: ${med.dosage}${med.notes ? ` · ${med.notes}` : ''}` : 'حان موعد تناول دوائك.'
            );
          }
        });
      }

      // 5. Custom habits
      if (notifSettings.customHabitsEnabled) {
        customHabits.forEach((h) => {
          if (h.reminderEnabled && h.reminderTime === hhmm) {
            fireOnce(`habit-${h.id}`, `تذكير عادتك: ${h.title}`, 'لا تنسَ إنجاز عادتك اليومية.');
          }
        });
      }

      // 6. Friday reminders
      if (notifSettings.fridayEnabled && current.getDay() === 5) {
        if (hhmm === notifSettings.fridayKahfTime) {
          fireOnce('friday-kahf', 'يوم الجمعة المبارك', 'لا تنسَ قراءة سورة الكهف، نور ما بين الجمعتين.');
        }
        if (hhmm === notifSettings.fridaySalawatTime) {
          fireOnce('friday-salawat', 'الصلاة على النبي ﷺ', 'أكثروا من الصلاة على النبي ﷺ في يوم الجمعة وليلتها.');
        }
      }

      // 7. Fasting tomorrow reminder
      if (notifSettings.fastingEnabled && hhmm === notifSettings.fastingReminderTime) {
        const fastLabel = isFastingDayTomorrow(current, hijriOffset);
        if (fastLabel) {
          fireOnce('fasting', `تذكير بصيام غداً`, `غداً بمشيئة الله: ${fastLabel}. لا تنسَ النية والسحور.`);
        }
      }
    };

    const id = window.setInterval(checkReminders, 20000);
    return () => window.clearInterval(id);
  }, [notifSettings, todayTimes, medications, customHabits, hijriOffset]);

  // Full Reciters Catalog (32 curated + 200+ loaded live from mp3quran.net API v3)
  const [allReciters, setAllReciters] = useState<ReciterInfo[]>(RECITERS);
  const [recitersLoading, setRecitersLoading] = useState(false);
  const [recitersError, setRecitersError] = useState<string | null>(null);
  const [selectedReciterId, setSelectedReciterId] = useState<string>(() =>
    loadLS<string>('yaqeen_selected_reciter_id', RECITERS[0].id)
  );

  const selectedReciter = useMemo(
    () => allReciters.find((r) => r.id === selectedReciterId) ?? RECITERS[0],
    [allReciters, selectedReciterId]
  );

  useEffect(() => {
    try {
      localStorage.setItem('yaqeen_selected_reciter_id', JSON.stringify(selectedReciterId));
    } catch {
      // ignore
    }
  }, [selectedReciterId]);

  const loadFullReciters = async (forceRefresh = false) => {
    setRecitersLoading(true);
    setRecitersError(null);
    try {
      const result = await fetchAllReciters(forceRefresh);
      setAllReciters(result.reciters);
    } catch {
      setRecitersError('تعذّر تحميل باقي القراء الآن (يظهر حالياً ٣٢ قارئاً معتمداً).');
    } finally {
      setRecitersLoading(false);
    }
  };

  useEffect(() => {
    loadFullReciters(false);
  }, []);

  // Persistent Global Audio Recitation Player (Full Surah + Verse-by-Verse Queue)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTrack, setCurrentTrack] = useState<AudioTrackState | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [repeatAyah, setRepeatAyah] = useState(false);
  const repeatAyahRef = useRef(false);
  repeatAyahRef.current = repeatAyah;

  const ayahQueueRef = useRef<{
    reciter: ReciterInfo;
    surahNumber: number;
    surahName: string;
    ayahs: QuranAyah[];
    currentIndex: number;
    usedFallback: boolean;
  } | null>(null);

  const playAyahAtIndex = (index: number, useFallback = false) => {
    const queue = ayahQueueRef.current;
    const audio = audioRef.current;
    if (!queue || !audio) return;
    if (index < 0 || index >= queue.ayahs.length) {
      setIsAudioPlaying(false);
      return;
    }

    const ayah = queue.ayahs[index];
    const url = buildAyahAudioUrl(queue.reciter, queue.surahNumber, ayah.numberInSurah, useFallback);
    if (!url) {
      setIsAudioPlaying(false);
      setAudioError('هذا القارئ يدعم بث السور كاملة فقط — اختر قارئاً يدعم تلاوة الآيات.');
      return;
    }

    queue.currentIndex = index;
    queue.usedFallback = useFallback;
    setAudioError(null);
    setAudioCurrentTime(0);
    setAudioDuration(0);
    setCurrentTrack({
      reciterId: queue.reciter.id,
      reciterName: queue.reciter.name,
      surahNumber: queue.surahNumber,
      realSurahNumber: resolveRealSurahNumber(queue.surahNumber),
      surahName: queue.surahName,
      url,
      mode: 'ayah',
      ayahNumber: ayah.numberInSurah,
      ayahText: ayah.text,
    });

    audio.src = url;
    audio
      .play()
      .then(() => setIsAudioPlaying(true))
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        if (!useFallback && queue.reciter.everyAyahFallbackFolder) {
          playAyahAtIndex(index, true);
          return;
        }
        setIsAudioPlaying(false);
        setAudioError('تعذّر تشغيل صوت الآية الآن (تأكد من الاتصال بالإنترنت للبث الصوتي).');
      });
  };

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setAudioCurrentTime(audio.currentTime || 0);
    const onMeta = () => setAudioDuration(audio.duration || 0);
    const onEnd = () => {
      const queue = ayahQueueRef.current;
      if (queue) {
        if (repeatAyahRef.current) {
          playAyahAtIndex(queue.currentIndex, queue.usedFallback);
          return;
        }
        if (queue.currentIndex + 1 < queue.ayahs.length) {
          playAyahAtIndex(queue.currentIndex + 1, false);
          return;
        }
      }
      setIsAudioPlaying(false);
    };
    const onErr = () => {
      const queue = ayahQueueRef.current;
      if (queue && !queue.usedFallback && queue.reciter.everyAyahFallbackFolder) {
        playAyahAtIndex(queue.currentIndex, true);
        return;
      }
      setIsAudioPlaying(false);
      setAudioError('تعذّر تشغيل التلاوة الآن (تأكد من الاتصال بالإنترنت للبث الصوتي).');
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('ended', onEnd);
    audio.addEventListener('error', onErr);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('ended', onEnd);
      audio.removeEventListener('error', onErr);
    };
  }, []);

  const handlePlayTrack = (reciter: ReciterInfo, surahNumber: number, surahName: string) => {
    ayahQueueRef.current = null;
    const url = buildSurahAudioUrl(reciter, surahNumber);
    setAudioError(null);
    setAudioCurrentTime(0);
    setAudioDuration(0);
    setCurrentTrack({
      reciterId: reciter.id,
      reciterName: reciter.name,
      surahNumber,
      realSurahNumber: resolveRealSurahNumber(surahNumber),
      surahName,
      url,
      mode: 'surah',
    });
    const audio = audioRef.current;
    if (audio) {
      audio.src = url;
      audio
        .play()
        .then(() => setIsAudioPlaying(true))
        .catch(() => {
          setIsAudioPlaying(false);
          setAudioError('تعذّر تشغيل التلاوة الآن (يتطلب البث الصوتي اتصالاً بالإنترنت).');
        });
    }
  };

  const handlePlayAyahQueue = (
    reciter: ReciterInfo,
    surahNumber: number,
    surahName: string,
    ayahs: QuranAyah[],
    startIndex: number
  ) => {
    const playableReciter = reciter.everyAyahFolder ? reciter : RECITERS[0];
    if (!reciter.everyAyahFolder) {
      setSelectedReciterId(playableReciter.id);
    }
    ayahQueueRef.current = {
      reciter: playableReciter,
      surahNumber,
      surahName,
      ayahs,
      currentIndex: startIndex,
      usedFallback: false,
    };
    playAyahAtIndex(startIndex, false);
  };

  const handleStepAyah = (delta: number) => {
    const queue = ayahQueueRef.current;
    if (!queue) return;
    const nextIdx = queue.currentIndex + delta;
    if (nextIdx >= 0 && nextIdx < queue.ayahs.length) {
      playAyahAtIndex(nextIdx, false);
    }
  };

  const handleToggleAudioPlay = () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (isAudioPlaying) {
      audio.pause();
      setIsAudioPlaying(false);
    } else {
      audio
        .play()
        .then(() => {
          setIsAudioPlaying(true);
          setAudioError(null);
        })
        .catch(() => setAudioError('تعذّر تشغيل البث الصوتي الآن.'));
    }
  };

  const handleNavigate = (
    target: AppRoute,
    options?: {
      prayerGuideTab?: PrayerGuideSubTab;
      habitsTab?: HabitsSubTab;
      calendarTab?: CalendarSubTab;
      hadithTab?: HadithSubTab;
      cardPreset?: CardMakerPreset;
      surahNumber?: number;
    }
  ) => {
    setRoute(target);
    if (options?.prayerGuideTab) setPrayerGuideTab(options.prayerGuideTab);
    if (options?.habitsTab) setHabitsTab(options.habitsTab);
    if (options?.calendarTab) setCalendarTab(options.calendarTab);
    if (options?.hadithTab) setHadithTab(options.hadithTab);
    if (options?.cardPreset) setCardPreset(options.cardPreset);
    if (options?.surahNumber) setMushafTargetSurah(options.surahNumber);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navItems: { id: AppRoute; label: string }[] = [
    { id: 'home', label: 'الرئيسية' },
    { id: 'prayer-guide', label: 'الصلاة' },
    { id: 'mushaf', label: 'المصحف' },
    { id: 'hadith-adhkar', label: 'الأحاديث والأذكار' },
    { id: 'stories', label: 'القصص' },
    { id: 'habits', label: 'عاداتي' },
    { id: 'calendar', label: 'التقويم' },
  ];

  const activeReciterName =
    currentTrack?.reciterName ??
    allReciters.find((r) => r.id === currentTrack?.reciterId)?.name ??
    '';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F1] text-[#181A18] dark:bg-[#0B110F] dark:text-[#EFECE6] transition-colors">
      {/* Hidden Global Audio Element */}
      <audio ref={audioRef} preload="none" />

      {/* Top Navigation Bar — strict 3-zone single-line contract */}
      <header className="sticky top-0 z-40 bg-[#F8F6F1]/92 dark:bg-[#0B110F]/92 backdrop-blur-md border-b border-[#181A18]/10 dark:border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="font-editorial text-2xl sm:text-[26px] font-bold tracking-normal text-[#14533C] dark:text-[#66C7A3] whitespace-nowrap shrink-0"
          >
            يقين
          </button>

          {/* Zone 2: 5 clean single-line navigation links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-[#14533C] dark:text-[#66C7A3] border-[#14533C] dark:border-[#66C7A3]'
                      : 'text-[#4F534E] dark:text-[#B4B9B3] border-transparent hover:text-[#181A18] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary action + crisp search/install/theme/notification icons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="w-9 h-9 rounded-lg border border-[#181A18]/12 dark:border-white/12 flex items-center justify-center text-[#3F433E] dark:text-[#DCE0DB] hover:bg-[#EFECE5] dark:hover:bg-white/10 transition-colors"
              aria-label="بحث سريع في يقين"
              title="بحث سريع (Ctrl+K)"
            >
              <Search className="w-4 h-4" />
            </button>

            {installPromptEvent && (
              <button
                type="button"
                onClick={() => {
                  installPromptEvent.prompt().catch(() => undefined);
                  installPromptEvent.userChoice
                    .then(() => setInstallPromptEvent(null))
                    .catch(() => setInstallPromptEvent(null));
                }}
                className="w-9 h-9 rounded-lg border border-[#14533C]/35 text-[#14533C] dark:text-[#66C7A3] flex items-center justify-center hover:bg-[#14533C]/10 transition-colors"
                aria-label="تثبيت تطبيق يقين"
                title="تثبيت تطبيق يقين على جهازك"
              >
                <Download className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              className="w-9 h-9 rounded-lg border border-[#181A18]/12 dark:border-white/12 flex items-center justify-center text-[#3F433E] dark:text-[#DCE0DB] hover:bg-[#EFECE5] dark:hover:bg-white/10 transition-colors"
              aria-label={isDark ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي'}
              title={isDark ? 'الوضع النهاري' : 'الوضع الليلي'}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="w-9 h-9 rounded-lg border border-[#181A18]/12 dark:border-white/12 flex items-center justify-center text-[#3F433E] dark:text-[#DCE0DB] hover:bg-[#EFECE5] dark:hover:bg-white/10 transition-colors"
              aria-label="إعدادات الإشعارات"
              title="الإشعارات"
            >
              <Bell className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('cards')}
              className="hidden sm:inline-flex items-center px-4 py-2 rounded-lg bg-[#14533C] text-white text-xs font-medium hover:bg-[#0f422f] transition-colors whitespace-nowrap shrink-0"
            >
              صانع البطاقات
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden w-9 h-9 rounded-lg border border-[#181A18]/12 dark:border-white/12 flex items-center justify-center"
              aria-label="القائمة"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#181A18]/10 dark:border-white/10 bg-[#F8F6F1] dark:bg-[#0F1714] px-4 py-3 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium ${
                  route === item.id
                    ? 'bg-[#14533C] text-white'
                    : 'hover:bg-[#EFECE5] dark:hover:bg-white/5'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleNavigate('cards')}
              className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-[#14533C] dark:text-[#66C7A3] hover:bg-[#EFECE5] dark:hover:bg-white/5"
            >
              صانع البطاقات والفيديو
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 ${
          currentTrack ? 'pb-28' : ''
        }`}
      >
        {route === 'home' && (
          <HomeView
            now={now}
            selectedCity={selectedCity}
            onSelectCity={setSelectedCity}
            methodId={methodId}
            onSelectMethod={setMethodId}
            todayTimes={todayTimes}
            nextPrayer={nextPrayer}
            hijriOffset={hijriOffset}
            reciters={allReciters}
            selectedReciter={selectedReciter}
            onSelectReciter={(r) => setSelectedReciterId(r.id)}
            globalAudioPlaying={isAudioPlaying}
            todayPrayerLog={prayerLogByDate[dateKey] ?? {}}
            onSetPrayerStatus={(prayer, status) => handleSetPrayerStatus(dateKey, prayer, status)}
            onNavigate={handleNavigate}
            onOpenSerenity={() => setSerenityOpen(true)}
          />
        )}

        {route === 'prayer-guide' && (
          <PrayerGuideView
            selectedCity={selectedCity}
            onSelectCity={setSelectedCity}
            initialTab={prayerGuideTab}
          />
        )}

        {route === 'mushaf' && (
          <MushafAudioView
            reciters={allReciters}
            selectedReciter={selectedReciter}
            onSelectReciter={(r) => setSelectedReciterId(r.id)}
            recitersLoading={recitersLoading}
            recitersError={recitersError}
            onRefreshReciters={() => loadFullReciters(true)}
            currentTrack={currentTrack}
            isAudioPlaying={isAudioPlaying}
            repeatAyah={repeatAyah}
            onToggleRepeatAyah={() => setRepeatAyah((v) => !v)}
            onPlayTrack={handlePlayTrack}
            onPlayAyahQueue={handlePlayAyahQueue}
            onTogglePlay={handleToggleAudioPlay}
            onOpenCardMaker={(text, source, meta) =>
              handleNavigate('cards', {
                cardPreset: {
                  text,
                  source,
                  surahNumber: meta?.surahNumber,
                  ayahNumbers: meta?.ayahNumbers,
                },
              })
            }
            initialSurahNumber={mushafTargetSurah}
          />
        )}

        {route === 'hadith-adhkar' && (
          <HadithAdhkarView
            activeTab={hadithTab}
            onChangeTab={setHadithTab}
            onOpenCardMaker={(text, source) => handleNavigate('cards', { cardPreset: { text, source } })}
            onOpenSurah={(surahNumber) => handleNavigate('mushaf', { surahNumber })}
          />
        )}

        {route === 'stories' && (
          <StoriesView
            onOpenCardMaker={(text, source) => handleNavigate('cards', { cardPreset: { text, source } })}
          />
        )}

        {route === 'habits' && (
          <HabitsFridayView
            now={now}
            activeTab={habitsTab}
            onChangeTab={setHabitsTab}
            todayTimes={todayTimes}
            onOpenKahf={() => handleNavigate('mushaf', { surahNumber: 18 })}
            sadaqahEntries={sadaqahEntries}
            onAddSadaqah={(entry) =>
              setSadaqahEntries((prev) => [
                { ...entry, id: `${Date.now()}`, createdAt: Date.now() },
                ...prev,
              ])
            }
            onDeleteSadaqah={(id) =>
              setSadaqahEntries((prev) => prev.filter((e) => e.id !== id))
            }
            waterCups={waterCups}
            waterGoal={waterGoal}
            onSetWaterCups={(cups) =>
              setWaterByDate((prev) => ({ ...prev, [dateKey]: cups }))
            }
            onSetWaterGoal={setWaterGoal}
            medications={medications}
            onAddMedication={(med) =>
              setMedications((prev) => [
                { ...med, id: `med-${Date.now()}`, takenByDate: {} },
                ...prev,
              ])
            }
            onDeleteMedication={(id) =>
              setMedications((prev) => prev.filter((m) => m.id !== id))
            }
            onToggleMedicationEnabled={(id) =>
              setMedications((prev) =>
                prev.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m))
              )
            }
            onToggleMedicationDose={(id, time) =>
              setMedications((prev) =>
                prev.map((m) => {
                  if (m.id !== id) return m;
                  const currentList = m.takenByDate[dateKey] ?? [];
                  const updated = currentList.includes(time)
                    ? currentList.filter((t) => t !== time)
                    : [...currentList, time];
                  return {
                    ...m,
                    takenByDate: { ...m.takenByDate, [dateKey]: updated },
                  };
                })
              )
            }
            customHabits={customHabits}
            onAddHabit={(habit) =>
              setCustomHabits((prev) => [
                { ...habit, id: `hab-${Date.now()}`, completedDates: [] },
                ...prev,
              ])
            }
            onToggleHabitDone={(id) =>
              setCustomHabits((prev) =>
                prev.map((h) => {
                  if (h.id !== id) return h;
                  const done = h.completedDates.includes(dateKey);
                  return {
                    ...h,
                    completedDates: done
                      ? h.completedDates.filter((d) => d !== dateKey)
                      : [...h.completedDates, dateKey],
                  };
                })
              )
            }
            onToggleHabitReminder={(id) =>
              setCustomHabits((prev) =>
                prev.map((h) =>
                  h.id === id ? { ...h, reminderEnabled: !h.reminderEnabled } : h
                )
              )
            }
            onDeleteHabit={(id) =>
              setCustomHabits((prev) => prev.filter((h) => h.id !== id))
            }
            fridayChecklist={fridayChecklist}
            onToggleFridayItem={(id) =>
              setFridayStore((prev) => {
                const base = prev.week === weekStamp ? prev.checks : {};
                return { week: weekStamp, checks: { ...base, [id]: !base[id] } };
              })
            }
            salawatCount={salawatCount}
            onIncrementSalawat={() => setSalawatCount((c) => c + 1)}
            onResetSalawat={() => setSalawatCount(0)}
            prayerLogByDate={prayerLogByDate}
            onSetPrayerStatus={handleSetPrayerStatus}
            notifSettings={notifSettings}
            onUpdateNotifSettings={(patch) =>
              setNotifSettings((prev) => ({ ...prev, ...patch }))
            }
          />
        )}

        {route === 'calendar' && (
          <CalendarImamsView
            now={now}
            hijriOffset={hijriOffset}
            onChangeHijriOffset={setHijriOffset}
            activeTab={calendarTab}
            onChangeTab={setCalendarTab}
          />
        )}

        {route === 'cards' && (
          <CardMakerView
            initialPreset={cardPreset}
            reciters={allReciters}
            selectedReciter={selectedReciter}
            onSelectReciter={(r) => setSelectedReciterId(r.id)}
            globalAudioPlaying={isAudioPlaying}
          />
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-[#181A18]/10 dark:border-white/10 py-6 mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B6E68] dark:text-[#9CA5A0]">
          <div className="flex items-center gap-2">
            <span className="font-editorial text-base font-bold text-[#14533C] dark:text-[#66C7A3]">
              يقين
            </span>
            <span aria-hidden="true">·</span>
            <span>رفيقك اليومي في الصلاة والقرآن والعادات الصالحة</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <button type="button" onClick={() => handleNavigate('prayer-guide', { prayerGuideTab: 'steps' })} className="hover:underline">
              تعليم الصلاة
            </button>
            <button type="button" onClick={() => handleNavigate('prayer-guide', { prayerGuideTab: 'qibla' })} className="hover:underline">
              اتجاه القبلة
            </button>
            <button type="button" onClick={() => handleNavigate('habits', { habitsTab: 'prayers' })} className="hover:underline">
              متابعة الصلوات
            </button>
            <button type="button" onClick={() => handleNavigate('habits', { habitsTab: 'zakat' })} className="hover:underline">
              حاسبة الزكاة
            </button>
            <button type="button" onClick={() => handleNavigate('mushaf')} className="hover:underline">
              المصحف
            </button>
            <button type="button" onClick={() => handleNavigate('hadith-adhkar', { hadithTab: 'hadith' })} className="hover:underline">
              الأحاديث
            </button>
            <button type="button" onClick={() => handleNavigate('hadith-adhkar', { hadithTab: 'adhkar' })} className="hover:underline">
              الأذكار
            </button>
            <button type="button" onClick={() => handleNavigate('hadith-adhkar', { hadithTab: 'asma' })} className="hover:underline">
              أسماء الله الحسنى
            </button>
            <button type="button" onClick={() => handleNavigate('hadith-adhkar', { hadithTab: 'ruqyah' })} className="hover:underline">
              الرقية الشرعية
            </button>
            <button type="button" onClick={() => handleNavigate('habits', { habitsTab: 'friday' })} className="hover:underline">
              يوم الجمعة
            </button>
            <button type="button" onClick={() => handleNavigate('stories')} className="hover:underline">
              القصص الدينية
            </button>
            <button type="button" onClick={() => handleNavigate('calendar', { calendarTab: 'ten-promised' })} className="hover:underline">
              العشرة المبشرون
            </button>
            <button type="button" onClick={() => handleNavigate('calendar', { calendarTab: 'imams' })} className="hover:underline">
              الأئمة الأربعة
            </button>
            <button type="button" onClick={() => handleNavigate('prayer-guide', { prayerGuideTab: 'umrah' })} className="hover:underline">
              العمرة والطواف
            </button>
            <button type="button" onClick={() => handleNavigate('habits', { habitsTab: 'journal' })} className="hover:underline">
              دفتر الدعاء
            </button>
            <button type="button" onClick={() => setSerenityOpen(true)} className="hover:underline">
              غرفة السكينة
            </button>
          </div>
        </div>
      </footer>

      {/* Persistent Bottom Audio Recitation Bar */}
      {currentTrack && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#101916]/95 backdrop-blur-md border-t border-[#181A18]/12 dark:border-white/12 px-4 py-3 shadow-lg">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center gap-3">
            <div className="flex items-center gap-2.5 w-full sm:w-auto sm:min-w-[260px]">
              {currentTrack.mode === 'ayah' && (
                <button
                  type="button"
                  onClick={() => handleStepAyah(-1)}
                  className="w-8 h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center shrink-0 text-[#3F433E] dark:text-[#DCE0DB]"
                  aria-label="الآية السابقة"
                  title="الآية السابقة"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleToggleAudioPlay}
                className="w-10 h-10 rounded-full bg-[#14533C] text-white flex items-center justify-center shrink-0 hover:bg-[#0f422f]"
                aria-label={isAudioPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              >
                {isAudioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
              {currentTrack.mode === 'ayah' && (
                <button
                  type="button"
                  onClick={() => handleStepAyah(1)}
                  className="w-8 h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center shrink-0 text-[#3F433E] dark:text-[#DCE0DB]"
                  aria-label="الآية التالية"
                  title="الآية التالية"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
              )}
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#181A18] dark:text-[#F2EFE9] truncate">
                  {currentTrack.surahName}
                  {currentTrack.mode === 'ayah' && currentTrack.ayahNumber ? (
                    <span className="text-xs font-medium text-[#14533C] dark:text-[#66C7A3] mr-2">
                      · الآية {toArabicIndic(currentTrack.ayahNumber)}
                    </span>
                  ) : null}
                </div>
                <div className="text-xs text-[#6B6E68] dark:text-[#9CA5A0] truncate">
                  {activeReciterName}
                </div>
              </div>
            </div>

            <div className="flex-1 w-full flex items-center gap-3">
              <Volume2 className="w-4 h-4 text-[#6B6E68] shrink-0 hidden sm:block" />
              <span className="text-xs text-[#6B6E68] tabular-nums w-11 text-center">
                {formatSec(audioCurrentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(1, audioDuration)}
                value={audioCurrentTime}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (audioRef.current) audioRef.current.currentTime = val;
                  setAudioCurrentTime(val);
                }}
                className="flex-1 accent-[#14533C]"
                aria-label="تقديم أو تأخير التلاوة"
              />
              <span className="text-xs text-[#6B6E68] tabular-nums w-11 text-center">
                {formatSec(audioDuration)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {currentTrack.mode === 'ayah' && (
                <button
                  type="button"
                  onClick={() => setRepeatAyah((v) => !v)}
                  className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-medium transition-colors ${
                    repeatAyah
                      ? 'bg-[#14533C] text-white'
                      : 'hover:bg-black/5 dark:hover:bg-white/10 text-[#575A55] dark:text-[#B4B9B3]'
                  }`}
                  aria-label="تكرار الآية"
                  title="تكرار الآية للحفظ"
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">تكرار</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  ayahQueueRef.current = null;
                  audioRef.current?.pause();
                  setIsAudioPlaying(false);
                  setCurrentTrack(null);
                  setAudioError(null);
                }}
                className="w-8 h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center shrink-0"
                aria-label="إغلاق مشغل الصوت"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          {audioError && (
            <p className="max-w-7xl mx-auto mt-1 text-xs text-amber-700 dark:text-amber-300 text-center">
              {audioError}
            </p>
          )}
        </div>
      )}

      {/* Notifications Drawer */}
      <NotificationsPanel
        isOpen={notifOpen}
        onClose={() => setNotifOpen(false)}
        settings={notifSettings}
        onUpdate={(patch) => setNotifSettings((prev) => ({ ...prev, ...patch }))}
        permission={notifPermission}
        onRequestPermission={handleRequestPermission}
        onTestNotification={() =>
          pushAlert('تنبيه تجريبي من يقين', 'الإشعارات والتنبيهات تعمل بنجاح وبهدوء.')
        }
      />

      {/* Global Quick Search Modal (Ctrl+K) */}
      <GlobalSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={handleNavigate}
      />

      {/* Serenity Dhikr Sanctuary Modal */}
      <SerenitySanctuaryModal
        isOpen={serenityOpen}
        onClose={() => setSerenityOpen(false)}
      />

      {/* Gentle In-App Toasts */}
      <div className="fixed bottom-5 left-5 z-50 space-y-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto rounded-xl bg-[#14533C] text-white border border-white/15 shadow-xl px-4 py-3 animate-fade-in"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{t.title}</p>
                <p className="text-xs text-white/85 mt-0.5 leading-relaxed">{t.body}</p>
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="text-white/75 hover:text-white"
                aria-label="إغلاق التنبيه"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
