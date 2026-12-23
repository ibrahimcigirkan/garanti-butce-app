import React, { useState, useMemo, useEffect } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Modal,
  ScrollView,
  Image,
  ImageBackground,
  StyleSheet,
  StatusBar,
  Platform,
  Alert,
  ActivityIndicator,
  Linking,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';
import { AdBanner, maybeShowInterstitial } from './ads';

WebBrowser.maybeCompleteAuthSession();

const PRIVACY_URL = 'https://ibrahimcigirkan.github.io/garanti-butce-gizlilik/';
const GOOGLE_REDIRECT_URL = 'garantibutce://auth/callback';

const CURRENCIES = [
  { code: 'TRY', symbol: '₺', label: 'TL (₺)' },
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)' },
];

const WARRANTY_CATEGORIES = ['Tümü', 'Beyaz Eşya', 'Elektronik', 'Araç', 'Ev Bakım', 'Sigorta'];

const WARRANTY_ICON_MAP = {
  'Beyaz Eşya': { icon: 'cube-outline', color: '#2563EB', bg: '#DBEAFE' },
  Elektronik: { icon: 'phone-portrait-outline', color: '#7C3AED', bg: '#EDE9FE' },
  Araç: { icon: 'car-outline', color: '#0891B2', bg: '#CFFAFE' },
  'Ev Bakım': { icon: 'home-outline', color: '#D97706', bg: '#FEF3C7' },
  Sigorta: { icon: 'shield-checkmark-outline', color: '#059669', bg: '#D1FAE5' },
};

const BILL_CATEGORIES = ['Elektrik', 'Doğalgaz', 'Su', 'İnternet', 'Telefon', 'Aidat', 'Abonelik', 'Diğer'];

const BILL_ICON_MAP = {
  Elektrik: { icon: 'flash', color: '#D97706', bg: '#FEF3C7' },
  Doğalgaz: { icon: 'flame', color: '#EA580C', bg: '#FFEDD5' },
  Su: { icon: 'water', color: '#0284C7', bg: '#E0F2FE' },
  İnternet: { icon: 'wifi', color: '#2563EB', bg: '#DBEAFE' },
  Telefon: { icon: 'call', color: '#4F46E5', bg: '#E0E7FF' },
  Aidat: { icon: 'business', color: '#0D9488', bg: '#CCFBF1' },
  Abonelik: { icon: 'repeat', color: '#9333EA', bg: '#F3E8FF' },
  Diğer: { icon: 'receipt', color: '#475569', bg: '#E2E8F0' },
};

const SUB_CATEGORIES = ['Video', 'Müzik', 'Bulut', 'Oyun', 'Eğitim', 'Alışveriş', 'Haber', 'Diğer'];

const SUB_ICON_MAP = {
  Video: { icon: 'play-circle', color: '#DC2626', bg: '#FEE2E2' },
  Müzik: { icon: 'musical-notes', color: '#16A34A', bg: '#DCFCE7' },
  Bulut: { icon: 'cloud', color: '#2563EB', bg: '#DBEAFE' },
  Oyun: { icon: 'game-controller', color: '#7C3AED', bg: '#EDE9FE' },
  Eğitim: { icon: 'school', color: '#D97706', bg: '#FEF3C7' },
  Alışveriş: { icon: 'bag-handle', color: '#EA580C', bg: '#FFEDD5' },
  Haber: { icon: 'newspaper', color: '#0D9488', bg: '#CCFBF1' },
  Diğer: { icon: 'apps', color: '#475569', bg: '#E2E8F0' },
};

const DURATIONS = [
  { label: '6 Ay', months: 6 },
  { label: '1 Yıl', months: 12 },
  { label: '2 Yıl', months: 24 },
  { label: '3 Yıl', months: 36 },
];

const REMINDER_HOURS = ['09:00', '10:00', '12:00', '15:00', '18:00', '20:00', '21:00'];

const MONTH_NAMES_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];
const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS_TR = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];

const I18N = {
  tr: {
    appName: 'Garanti & Bütçe',
    appSubCloud: 'Bulut yedekleme aktif',
    appSubGuest: 'Misafir mod (yalnızca bu cihaz)',
    add: 'Ekle',
    tabs: {
      warranty: 'Garanti',
      bills: 'Faturalar',
      subs: 'Abonelik',
      installments: 'Taksitler',
      account: 'Hesabım',
    },
    emptyWarrantyTitle: 'Henüz garanti kaydı yok',
    emptyWarrantySub: 'Ürünlerinin fatura ve garanti tarihlerini ekleyerek süresi dolmadan bildirim al.',
    emptyWarrantyBtn: 'İlk Garantini Ekle',
    emptyBillTitle: 'Aylık fatura eklenmedi',
    emptyBillSub: 'Elektrik, doğalgaz, internet ve aidatlarını takvimle takip edip geciktirmeden öde.',
    emptyBillBtn: 'İlk Faturanı Ekle',
    emptySubTitle: 'Henüz abonelik yok',
    emptySubSub: 'Video, müzik, bulut ve oyun aboneliklerini tek yerde görüp yenileme günlerini takip et.',
    emptySubBtn: 'İlk Aboneliğini Ekle',
    emptyInstTitle: 'Aktif taksit bulunmuyor',
    emptyInstSub: 'Taksitli alışverişlerini ekleyip kalan borcunu ve ilerlemeni anında gör.',
    emptyInstBtn: 'İlk Taksitini Ekle',
  },
  en: {
    appName: 'Warranty & Budget',
    appSubCloud: 'Cloud backup active',
    appSubGuest: 'Guest mode (this device only)',
    add: 'Add',
    tabs: {
      warranty: 'Warranty',
      bills: 'Bills',
      subs: 'Subs',
      installments: 'Plans',
      account: 'Account',
    },
    emptyWarrantyTitle: 'No warranty records yet',
    emptyWarrantySub: 'Add receipts and warranties to get notified before they expire.',
    emptyWarrantyBtn: 'Add First Warranty',
    emptyBillTitle: 'No monthly bills yet',
    emptyBillSub: 'Track utilities and recurring bills with calendar reminders.',
    emptyBillBtn: 'Add First Bill',
    emptySubTitle: 'No subscriptions yet',
    emptySubSub: 'Keep video, music, cloud, and gaming subscriptions in one place.',
    emptySubBtn: 'Add First Subscription',
    emptyInstTitle: 'No installment plans yet',
    emptyInstSub: 'Track monthly payments, progress, and remaining balances.',
    emptyInstBtn: 'Add First Plan',
  },
};

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// --- Yardımcı Fonksiyonlar ---
function formatDateTR(date) {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}.${m}.${y}`;
}

function addMonths(date, months) {
  const result = new Date(date.getTime());
  result.setMonth(result.getMonth() + months);
  return result;
}

function addDays(date, days) {
  const result = new Date(date.getTime());
  result.setDate(result.getDate() + days);
  return result;
}

function getDaysLeft(endDate) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(endDate.getTime());
  target.setHours(0, 0, 0, 0);
  return Math.ceil((target - today) / (1000 * 60 * 60 * 24));
}

function getMonthKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatMonthKeyTR(key, lang = 'tr') {
  const [y, m] = key.split('-');
  const idx = parseInt(m, 10) - 1;
  const names = lang === 'en' ? MONTH_NAMES_EN : MONTH_NAMES_TR;
  return `${names[idx] || m} ${y}`;
}

function getWarrantyStatus(days) {
  if (days < 0) {
    return { bg: '#FEE2E2', text: '#B91C1C', border: '#DC2626', badge: `Süresi ${Math.abs(days)} gün geçti` };
  }
  if (days <= 7) {
    return { bg: '#FEE2E2', text: '#DC2626', border: '#DC2626', badge: days === 0 ? 'Bugün son gün!' : `Son ${days} gün` };
  }
  if (days <= 30) {
    return { bg: '#FEF3C7', text: '#B45309', border: '#D97706', badge: `${days} gün kaldı` };
  }
  return { bg: '#DCFCE7', text: '#15803D', border: '#16A34A', badge: `${days} gün kaldı` };
}

function reviveWarranties(list) {
  return (list || []).map((w) => ({
    ...w,
    startDate: new Date(w.startDate),
    endDate: new Date(w.endDate),
  }));
}

function translateAuthError(msg) {
  if (!msg) return 'Bir hata oluştu, lütfen tekrar deneyin.';
  const lower = msg.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'E-posta veya şifre hatalı.';
  if (lower.includes('already registered')) return 'Bu e-posta ile zaten bir hesap var.';
  if (lower.includes('email not confirmed')) return 'Giriş yapmadan önce e-postana gelen onay bağlantısına tıkla.';
  if (lower.includes('password')) return 'Şifre en az 6 karakter olmalıdır.';
  return msg;
}

function parseHourMinute(hm) {
  const [h, m] = (hm || '10:00').split(':').map((n) => parseInt(n, 10));
  return { hour: isNaN(h) ? 10 : h, minute: isNaN(m) ? 0 : m };
}

function getNextMonthlyDate(dayOfMonth, hour, minute) {
  const now = new Date();
  const safeDay = Math.min(Math.max(1, dayOfMonth), 28);
  let target = new Date(now.getFullYear(), now.getMonth(), safeDay, hour, minute, 0, 0);
  if (target <= now) {
    target = new Date(now.getFullYear(), now.getMonth() + 1, safeDay, hour, minute, 0, 0);
  }
  return target;
}

// --- Yerel Bildirimler ---
async function setupNotifications() {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('hatirlaticilar', {
        name: 'Garanti ve Fatura Hatırlatıcıları',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    await Notifications.requestPermissionsAsync();
  } catch (e) {}
}

async function scheduleWarrantyReminders(title, endDate, hourStr) {
  try {
    const { hour, minute } = parseHourMinute(hourStr);
    const now = new Date();
    const offsets = [
      { daysBefore: 30, text: 'garanti/bakım süresinin dolmasına 30 gün kaldı.' },
      { daysBefore: 7, text: 'garanti/bakım süresinin dolmasına son 7 gün!' },
    ];
    for (const item of offsets) {
      const triggerDate = addDays(endDate, -item.daysBefore);
      triggerDate.setHours(hour, minute, 0, 0);
      if (triggerDate > now) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `Hatırlatma: ${title}`,
            body: `${title} için ${item.text}`,
          },
          trigger: { type: 'date', date: triggerDate },
        });
      }
    }
  } catch (e) {}
}

async function schedulePaymentReminder(title, dayOfMonth, hourStr, kindLabel = 'ödeme') {
  try {
    const { hour, minute } = parseHourMinute(hourStr);
    const triggerDate = getNextMonthlyDate(dayOfMonth, hour, minute);
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Hatırlatma: ${title}`,
        body: `${title} için ${kindLabel} günü geldi!`,
      },
      trigger: { type: 'date', date: triggerDate },
    });
  } catch (e) {}
}

// --- Supabase Belge Yükleme ---
async function uploadDocumentPhoto(userId, localUri) {
  try {
    const response = await fetch(localUri);
    const arrayBuffer = await response.arrayBuffer();
    const filePath = `${userId}/${Date.now()}.jpg`;
    const { error } = await supabase.storage
      .from('belgeler')
      .upload(filePath, arrayBuffer, { contentType: 'image/jpeg', upsert: true });
    if (error) return null;
    return filePath;
  } catch (e) {
    return null;
  }
}

// --- Basit, Şık Türkçe Takvim Bileşeni ---
function CalendarModal({ visible, initialDate, title, onClose, onSelectDate }) {
  const baseDate = initialDate instanceof Date && !isNaN(initialDate.getTime()) ? initialDate : new Date();
  const [viewYear, setViewYear] = useState(baseDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(baseDate.getMonth());

  useEffect(() => {
    if (visible) {
      const d = initialDate instanceof Date && !isNaN(initialDate.getTime()) ? initialDate : new Date();
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    }
  }, [visible, initialDate]);

  const firstDayJS = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun
  const leadingEmpty = (firstDayJS + 6) % 7; // Monday start
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < leadingEmpty; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  function prevMonth() {
    if (viewMonth === 0) {
      setViewYear(viewYear - 1);
      setViewMonth(11);
    } else {
      setViewMonth(viewMonth - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewYear(viewYear + 1);
      setViewMonth(0);
    } else {
      setViewMonth(viewMonth + 1);
    }
  }

  const today = new Date();
  const selDay = baseDate.getDate();
  const selMonth = baseDate.getMonth();
  const selYear = baseDate.getFullYear();

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.calOverlay}>
        <View style={styles.calCard}>
          <View style={styles.calHeader}>
            <Text style={styles.calModalTitle}>{title || 'Tarih Seç'}</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close-circle" size={26} color="#64748B" />
            </TouchableOpacity>
          </View>

          <View style={styles.calNav}>
            <TouchableOpacity style={styles.calNavBtn} onPress={prevMonth}>
              <Ionicons name="chevron-back" size={20} color="#1E3A8A" />
            </TouchableOpacity>
            <Text style={styles.calMonthText}>
              {MONTH_NAMES_TR[viewMonth]} {viewYear}
            </Text>
            <TouchableOpacity style={styles.calNavBtn} onPress={nextMonth}>
              <Ionicons name="chevron-forward" size={20} color="#1E3A8A" />
            </TouchableOpacity>
          </View>

          <View style={styles.calWeekRow}>
            {WEEKDAYS_TR.map((wd) => (
              <Text key={wd} style={styles.calWeekText}>
                {wd}
              </Text>
            ))}
          </View>

          <View style={styles.calGrid}>
            {cells.map((day, idx) => {
              if (!day) return <View key={`empty_${idx}`} style={styles.calCell} />;
              const isSelected = day === selDay && viewMonth === selMonth && viewYear === selYear;
              const isToday =
                day === today.getDate() && viewMonth === today.getMonth() && viewYear === today.getFullYear();
              return (
                <TouchableOpacity
                  key={`day_${day}`}
                  style={[
                    styles.calCell,
                    isToday && !isSelected && styles.calCellToday,
                    isSelected && styles.calCellSelected,
                  ]}
                  onPress={() => {
                    onSelectDate(new Date(viewYear, viewMonth, day));
                    onClose();
                  }}
                >
                  <Text
                    style={[
                      styles.calCellText,
                      isToday && !isSelected && { color: '#2563EB', fontWeight: '700' },
                      isSelected && { color: '#FFFFFF', fontWeight: '700' },
                    ]}
                  >
                    {day}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

// --- Hatırlatıcı Seçici Bileşeni ---
function ReminderSelector({ enabled, setEnabled, hour, setHour, label }) {
  return (
    <View style={styles.reminderBox}>
      <Text style={styles.label}>{label || 'Hatırlatıcı'}</Text>
      <View style={styles.reminderToggleRow}>
        <TouchableOpacity
          style={[styles.reminderToggleBtn, enabled && styles.reminderToggleActive]}
          onPress={() => setEnabled(true)}
        >
          <Ionicons
            name="notifications-outline"
            size={16}
            color={enabled ? '#FFFFFF' : '#475569'}
          />
          <Text style={[styles.reminderToggleText, enabled && { color: '#FFFFFF' }]}>
            Hatırlatıcı Kur
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.reminderToggleBtn, !enabled && styles.reminderToggleOff]}
          onPress={() => setEnabled(false)}
        >
          <Ionicons
            name="notifications-off-outline"
            size={16}
            color={!enabled ? '#DC2626' : '#475569'}
          />
          <Text style={[styles.reminderToggleText, !enabled && { color: '#DC2626' }]}>
            İstemiyorum
          </Text>
        </TouchableOpacity>
      </View>

      {enabled && (
        <View style={{ marginTop: 10 }}>
          <Text style={styles.reminderSubLabel}>Bildirim Saati:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
            {REMINDER_HOURS.map((h) => {
              const active = hour === h;
              return (
                <TouchableOpacity
                  key={h}
                  style={[styles.hourChip, active && styles.hourChipActive]}
                  onPress={() => setHour(h)}
                >
                  <Text style={[styles.hourChipText, active && { color: '#FFFFFF' }]}>{h}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

export default function App() {
  // Oturum & Misafir mode
  const [session, setSession] = useState(null);
  const [guestMode, setGuestMode] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authInfo, setAuthInfo] = useState('');

  // Dil & Para Birimi
  const [lang, setLang] = useState('tr');
  const [currencyCode, setCurrencyCode] = useState('TRY');
  const t = I18N[lang] || I18N.tr;
  const currencyObj = CURRENCIES.find((c) => c.code === currencyCode) || CURRENCIES[0];

  function formatMoney(num) {
    const val = Number(num) || 0;
    return `${val.toLocaleString(lang === 'en' ? 'en-US' : 'tr-TR')} ${currencyObj.symbol}`;
  }

  // Uygulama verileri
  const [isSynced, setIsSynced] = useState(false);
  const [syncText, setSyncText] = useState('Yükleniyor...');
  const [activeTab, setActiveTab] = useState('warranty'); // warranty | bills | subs | installments | account
  const [billSubTab, setBillSubTab] = useState('current');

  const [warranties, setWarranties] = useState([]);
  const [bills, setBills] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [billHistory, setBillHistory] = useState([]);
  const [installments, setInstallments] = useState([]);

  // Filtreler & Modallar
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Tümü');
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [selectedWarranty, setSelectedWarranty] = useState(null);
  const [detailPhotoUrl, setDetailPhotoUrl] = useState(null);
  const [editingBillId, setEditingBillId] = useState(null);
  const [savingRecord, setSavingRecord] = useState(false);
  const [errorText, setErrorText] = useState('');

  // Takvim Modalı
  const [calendarConfig, setCalendarConfig] = useState({ visible: false, target: 'bill' });

  // Garanti formu
  const [wTitle, setWTitle] = useState('');
  const [wCategory, setWCategory] = useState('Beyaz Eşya');
  const [wStartDate, setWStartDate] = useState(new Date());
  const [wMonths, setWMonths] = useState(24);
  const [wNote, setWNote] = useState('');
  const [wPhotoUri, setWPhotoUri] = useState(null);
  const [wRemindOn, setWRemindOn] = useState(true);
  const [wRemindHour, setWRemindHour] = useState('10:00');

  // Fatura formu
  const [bTitle, setBTitle] = useState('');
  const [bCategory, setBCategory] = useState('Elektrik');
  const [bAmount, setBAmount] = useState('');
  const [bDueDate, setBDueDate] = useState(new Date());
  const [bRemindOn, setBRemindOn] = useState(true);
  const [bRemindHour, setBRemindHour] = useState('10:00');

  // Abonelik formu
  const [sTitle, setSTitle] = useState('');
  const [sCategory, setSCategory] = useState('Video');
  const [sAmount, setSAmount] = useState('');
  const [sCycle, setSCycle] = useState('monthly'); // monthly | yearly
  const [sRenewDate, setSRenewDate] = useState(new Date());
  const [sRemindOn, setSRemindOn] = useState(true);
  const [sRemindHour, setSRemindHour] = useState('10:00');

  // Taksit formu
  const [iTitle, setITitle] = useState('');
  const [iMonthly, setIMonthly] = useState('');
  const [iTotal, setITotal] = useState('6');
  const [iPaid, setIPaid] = useState('0');
  const [iDueDate, setIDueDate] = useState(new Date());
  const [iRemindOn, setIRemindOn] = useState(true);
  const [iRemindHour, setIRemindHour] = useState('10:00');

  const isLoggedIn = !!(session && session.user);
  const storageKey = isLoggedIn ? `@garanti_butce_${session.user.id}` : '@garanti_butce_guest';
  const subsStorageKey = isLoggedIn ? `@garanti_butce_subs_${session.user.id}` : '@garanti_butce_subs_guest';

  // 1. Başlangıç: tercihler + oturum kontrolü
  useEffect(() => {
    setupNotifications();
    AsyncStorage.getItem('@garanti_butce_prefs')
      .then((raw) => {
        if (raw) {
          const p = JSON.parse(raw);
          if (p.lang) setLang(p.lang);
          if (p.currencyCode) setCurrencyCode(p.currencyCode);
        }
      })
      .catch(() => {});

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session || null);
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession || null);
      if (nextSession) {
        setGuestMode(false);
      } else {
        setIsSynced(false);
      }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  // Tercihleri kaydet
  useEffect(() => {
    AsyncStorage.setItem('@garanti_butce_prefs', JSON.stringify({ lang, currencyCode })).catch(() => {});
  }, [lang, currencyCode]);

  // 2. Verileri yükle (Bulut veya Misafir)
  useEffect(() => {
    if (!isLoggedIn && !guestMode) return;
    let cancelled = false;

    (async () => {
      setIsSynced(false);
      setSyncText(isLoggedIn ? 'Bulut verileri yükleniyor...' : 'Cihaz hafızası aktif');
      try {
        const localRaw = await AsyncStorage.getItem(storageKey);
        if (localRaw && !cancelled) {
          const parsed = JSON.parse(localRaw);
          setWarranties(reviveWarranties(parsed.warranties));
          setBills(parsed.bills || []);
          setBillHistory(parsed.billHistory || []);
          setInstallments(parsed.installments || []);
        } else if (!cancelled && !isLoggedIn) {
          setWarranties([]);
          setBills([]);
          setBillHistory([]);
          setInstallments([]);
        }

        const subsRaw = await AsyncStorage.getItem(subsStorageKey);
        if (!cancelled) {
          setSubscriptions(subsRaw ? JSON.parse(subsRaw) : []);
        }

        if (isLoggedIn) {
          const { data, error } = await supabase
            .from('user_data')
            .select('warranties, bills, bill_history, installments')
            .eq('user_id', session.user.id)
            .maybeSingle();

          if (!cancelled && !error && data) {
            setWarranties(reviveWarranties(data.warranties));
            setBills(data.bills || []);
            setBillHistory(data.bill_history || []);
            setInstallments(data.installments || []);
          }
          if (!cancelled) setSyncText(error ? 'Çevrimdışı (cihazda)' : 'Buluta yedeklendi');
        }
      } catch (e) {
        if (!cancelled) setSyncText('Çevrimdışı (cihazda)');
      } finally {
        if (!cancelled) setIsSynced(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, guestMode, storageKey, subsStorageKey]);

  // 3. Değişiklikleri kaydet
  useEffect(() => {
    if (!isSynced || (!isLoggedIn && !guestMode)) return;

    AsyncStorage.setItem(
      storageKey,
      JSON.stringify({ warranties, bills, billHistory, installments })
    ).catch(() => {});

    AsyncStorage.setItem(subsStorageKey, JSON.stringify(subscriptions)).catch(() => {});

    if (isLoggedIn && session?.user?.id) {
      supabase
        .from('user_data')
        .upsert({
          user_id: session.user.id,
          warranties,
          bills,
          bill_history: billHistory,
          installments,
          updated_at: new Date().toISOString(),
        })
        .then(({ error }) => {
          setSyncText(error ? 'Çevrimdışı (cihazda)' : 'Buluta yedeklendi');
        })
        .catch(() => {});
    }
  }, [isSynced, isLoggedIn, guestMode, session, warranties, bills, subscriptions, billHistory, installments]);

  // 4. Belge fotoğrafı için güvenli imzalı link
  useEffect(() => {
    let active = true;
    if (!selectedWarranty) {
      setDetailPhotoUrl(null);
      return;
    }
    if (selectedWarranty.photoPath && isLoggedIn) {
      supabase.storage
        .from('belgeler')
        .createSignedUrl(selectedWarranty.photoPath, 3600)
        .then(({ data }) => {
          if (!active) return;
          setDetailPhotoUrl(data?.signedUrl || selectedWarranty.photoUri || null);
        })
        .catch(() => {
          if (active) setDetailPhotoUrl(selectedWarranty.photoUri || null);
        });
    } else {
      setDetailPhotoUrl(selectedWarranty.photoUri || null);
    }
    return () => {
      active = false;
    };
  }, [selectedWarranty, isLoggedIn]);

  // --- Giriş / Kayıt / Misafir ---
  async function handleAuthSubmit() {
    setAuthError('');
    setAuthInfo('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return setAuthError('Geçerli bir e-posta adresi girin.');
    }
    if (password.length < 6) {
      return setAuthError('Şifre en az 6 karakter olmalıdır.');
    }

    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) setAuthError(translateAuthError(error.message));
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (error) {
          setAuthError(translateAuthError(error.message));
        } else if (!data.session) {
          setAuthInfo('Kayıt başarılı! Şimdi giriş yapabilirsin.');
          setAuthMode('login');
        }
      }
    } catch (e) {
      setAuthError('Bağlantı hatası. İnternetini kontrol edip tekrar dene.');
    } finally {
      setAuthBusy(false);
    }
  }

  function handleGuestContinue() {
    Alert.alert(
      'Misafir Modu Uyarısı',
      'Başka bir telefona geçtiğinizde veya uygulama silindiğinde tüm bilgileriniz silinecektir. Verilerinizi güvende tutmak için ücretsiz hesap oluşturmanızı öneririz.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Anladım, Devam Et',
          onPress: () => {
            setGuestMode(true);
            setActiveTab('warranty');
          },
        },
      ]
    );
  }

  async function handleGoogleLogin() {
    try {
      setAuthBusy(true);
      setAuthError('');
      setAuthInfo('');

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: GOOGLE_REDIRECT_URL,
          skipBrowserRedirect: true,
        },
      });
      if (error || !data?.url) {
        setAuthError(translateAuthError(error?.message || 'Google giriş başlatılamadı.'));
        return;
      }

      const result = await WebBrowser.openAuthSessionAsync(data.url, GOOGLE_REDIRECT_URL);
      if (result.type === 'success' && result.url) {
        const urlStr = result.url;
        const hashPart = urlStr.includes('#') ? urlStr.split('#')[1] : '';
        const queryPart = urlStr.includes('?') ? urlStr.split('?')[1].split('#')[0] : '';
        const hashParams = new URLSearchParams(hashPart);
        const queryParams = new URLSearchParams(queryPart);

        const accessToken = hashParams.get('access_token') || queryParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token') || queryParams.get('refresh_token');
        const codeParam = queryParams.get('code') || hashParams.get('code');
        const errDesc = queryParams.get('error_description') || hashParams.get('error_description');

        if (errDesc) {
          setAuthError(decodeURIComponent(errDesc));
          return;
        }

        if (accessToken && refreshToken) {
          const { error: sessErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessErr) {
            setAuthError(translateAuthError(sessErr.message));
            return;
          }
          setGuestMode(false);
          setActiveTab('warranty');
        } else if (codeParam) {
          const { error: exErr } = await supabase.auth.exchangeCodeForSession(codeParam);
          if (exErr) {
            setAuthError(translateAuthError(exErr.message));
            return;
          }
          setGuestMode(false);
          setActiveTab('warranty');
        } else {
          setAuthError('Google oturum bilgisi alınamadı, lütfen tekrar deneyin.');
        }
      }
    } catch (e) {
      setAuthError('Google ile giriş sırasında bir hata oluştu, lütfen tekrar deneyin.');
    } finally {
      setAuthBusy(false);
    }
  }

  function confirmSignOut() {
    Alert.alert(
      isLoggedIn ? 'Çıkış Yap' : 'Giriş Ekranına Dön',
      isLoggedIn
        ? 'Hesabınızdan çıkış yapmak istediğinize emin misiniz?'
        : 'Giriş ekranına dönmek istiyor musunuz?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: isLoggedIn ? 'Çıkış Yap' : 'Dön',
          style: 'destructive',
          onPress: async () => {
            if (isLoggedIn) {
              await supabase.auth.signOut();
            }
            setGuestMode(false);
            setActiveTab('warranty');
          },
        },
      ]
    );
  }

  function confirmDeleteAccount() {
    Alert.alert(
      'Hesabını Sil',
      'Hesabın ve buluttaki tüm garanti, fatura ve taksit kayıtların kalıcı olarak silinecek. Emin misin?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Kalıcı Olarak Sil',
          style: 'destructive',
          onPress: async () => {
            try {
              const userId = session?.user?.id;
              const { error } = await supabase.rpc('delete_my_account');
              if (error) {
                Alert.alert('Hata', 'Hesap silinemedi: ' + error.message);
                return;
              }
              if (userId) {
                await AsyncStorage.removeItem(`@garanti_butce_${userId}`);
                await AsyncStorage.removeItem(`@garanti_butce_subs_${userId}`);
              }
              await supabase.auth.signOut();
              setGuestMode(false);
            } catch (e) {
              Alert.alert('Hata', 'İşlem sırasında bir sorun oluştu.');
            }
          },
        },
      ]
    );
  }

  // --- Hesaplamalar ---
  const filteredWarranties = useMemo(() => {
    return warranties
      .filter((item) => {
        const matchCat = selectedCategory === 'Tümü' || item.category === selectedCategory;
        const q = search.trim().toLowerCase();
        const matchSearch =
          !q ||
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          (item.note && item.note.toLowerCase().includes(q));
        return matchCat && matchSearch;
      })
      .sort((a, b) => getDaysLeft(a.endDate) - getDaysLeft(b.endDate));
  }, [warranties, search, selectedCategory]);

  const warrantyStats = useMemo(() => {
    let urgent = 0;
    let soon = 0;
    warranties.forEach((item) => {
      const d = getDaysLeft(item.endDate);
      if (d <= 7) urgent += 1;
      else if (d <= 30) soon += 1;
    });
    return { total: warranties.length, urgent, soon };
  }, [warranties]);

  const billStats = useMemo(() => {
    const unpaidTotal = bills.filter((b) => !b.paid).reduce((sum, b) => sum + b.amount, 0);
    const paidTotal = bills.filter((b) => b.paid).reduce((sum, b) => sum + b.amount, 0);
    const unpaidCount = bills.filter((b) => !b.paid).length;
    const total = unpaidTotal + paidTotal;
    const pct = total > 0 ? Math.round((paidTotal / total) * 100) : 0;
    return { unpaidTotal, paidTotal, unpaidCount, total, pct };
  }, [bills]);

  const subStats = useMemo(() => {
    let monthlyTotal = 0;
    subscriptions.forEach((s) => {
      if (s.active === false) return;
      monthlyTotal += s.cycle === 'yearly' ? s.amount / 12 : s.amount;
    });
    return { monthlyTotal: Math.round(monthlyTotal), count: subscriptions.length };
  }, [subscriptions]);

  const groupedHistory = useMemo(() => {
    const map = {};
    billHistory.forEach((entry) => {
      if (!map[entry.monthKey]) {
        map[entry.monthKey] = { monthKey: entry.monthKey, total: 0, items: [] };
      }
      map[entry.monthKey].total += Number(entry.amount) || 0;
      map[entry.monthKey].items.push(entry);
    });
    return Object.values(map).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [billHistory]);

  const installmentStats = useMemo(() => {
    let monthlyLoad = 0;
    let totalRemaining = 0;
    installments.forEach((inst) => {
      const left = Math.max(0, inst.totalCount - inst.paidCount);
      if (left > 0) {
        monthlyLoad += inst.monthlyAmount;
        totalRemaining += left * inst.monthlyAmount;
      }
    });
    return { monthlyLoad, totalRemaining };
  }, [installments]);

  // --- Kamera / Galeri / Paylaş / Yazdır ---
  async function pickFromGallery() {
    try {
      setErrorText('');
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('İzin Gerekli', 'Belge seçebilmek için galeri izni vermelisiniz.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        allowsEditing: false,
        quality: 0.65,
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        setWPhotoUri(res.assets[0].uri);
      }
    } catch (e) {
      setErrorText('Galeri açılamadı.');
    }
  }

  async function takeWithCamera() {
    try {
      setErrorText('');
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('İzin Gerekli', 'Fatura fotoğrafı çekmek için kamera izni vermelisiniz.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.65,
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        setWPhotoUri(res.assets[0].uri);
      }
    } catch (e) {
      setErrorText('Kamera açılamadı.');
    }
  }

  async function shareWarrantyDoc(uri) {
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('Paylaşım', 'Bu cihazda belge paylaşımı desteklenmiyor.');
        return;
      }
      await Sharing.shareAsync(uri);
    } catch (e) {
      Alert.alert('Hata', 'Belge paylaşılamadı.');
    }
  }

  async function printWarrantyDoc(item, photoUrl) {
    try {
      const imgBlock = photoUrl
        ? `<div style="margin-top:20px;text-align:center;"><img src="${photoUrl}" style="max-width:100%;max-height:700px;border-radius:10px;border:1px solid #e2e8f0;" /></div>`
        : '';
      const html = `
        <html><body style="font-family:sans-serif;padding:28px;color:#0f172a;">
          <h1 style="color:#1e3a8a;margin-bottom:6px;">${item.title}</h1>
          <p style="color:#64748b;margin-top:0;">Kategori: ${item.category} • Süre: ${item.durationLabel || '-'}</p>
          <hr style="border:none;border-top:1px solid #cbd5e1;margin:16px 0;" />
          <p><strong>Başlangıç Tarihi:</strong> ${formatDateTR(item.startDate)}</p>
          <p><strong>Bitiş Tarihi:</strong> ${formatDateTR(item.endDate)}</p>
          ${item.note ? `<p><strong>Not:</strong> ${item.note}</p>` : ''}
          ${imgBlock}
          <p style="margin-top:28px;font-size:12px;color:#94a3b8;">Garanti &amp; Bütçe • Veyrox Studios</p>
        </body></html>`;
      await Print.printAsync({ html });
    } catch (e) {
      Alert.alert('Yazdırma Hatası', 'Belge yazdırılamadı. Lütfen tekrar deneyin.');
    }
  }

  // --- Modal Açma & Kaydetme ---
  function openAddModal() {
    setErrorText('');
    setEditingBillId(null);
    if (activeTab === 'warranty') {
      setWTitle('');
      setWCategory('Beyaz Eşya');
      setWStartDate(new Date());
      setWMonths(24);
      setWNote('');
      setWPhotoUri(null);
      setWRemindOn(true);
      setWRemindHour('10:00');
    } else if (activeTab === 'bills') {
      setBTitle('');
      setBCategory('Elektrik');
      setBAmount('');
      setBDueDate(new Date());
      setBRemindOn(true);
      setBRemindHour('10:00');
    } else if (activeTab === 'subs') {
      setSTitle('');
      setSCategory('Video');
      setSAmount('');
      setSCycle('monthly');
      setSRenewDate(new Date());
      setSRemindOn(true);
      setSRemindHour('10:00');
    } else if (activeTab === 'installments') {
      setITitle('');
      setIMonthly('');
      setITotal('6');
      setIPaid('0');
      setIDueDate(new Date());
      setIRemindOn(true);
      setIRemindHour('10:00');
    }
    setAddModalVisible(true);
  }

  function openEditBillModal(bill) {
    setErrorText('');
    setEditingBillId(bill.id);
    setBTitle(bill.title);
    setBCategory(bill.category);
    setBAmount(String(bill.amount));
    const d = new Date();
    d.setDate(Math.min(28, bill.dueDay || 15));
    setBDueDate(d);
    setBRemindOn(bill.remindOn !== false);
    setBRemindHour(bill.remindHour || '10:00');
    setAddModalVisible(true);
  }

  async function handleSave() {
    if (activeTab === 'warranty') {
      if (!wTitle.trim()) return setErrorText('Lütfen ürün veya bakım adını yazın.');
      const endDate = addMonths(wStartDate, wMonths);
      const durObj = DURATIONS.find((d) => d.months === wMonths);
      const cleanTitle = wTitle.trim();

      setSavingRecord(true);
      let uploadedPath = null;
      if (wPhotoUri && isLoggedIn && session?.user?.id) {
        uploadedPath = await uploadDocumentPhoto(session.user.id, wPhotoUri);
      }

      setWarranties((prev) => [
        {
          id: 'w_' + Date.now(),
          title: cleanTitle,
          category: wCategory,
          startDate: wStartDate,
          endDate,
          durationLabel: durObj ? durObj.label : `${wMonths} Ay`,
          note: wNote.trim(),
          photoUri: wPhotoUri,
          photoPath: uploadedPath,
          remindOn: wRemindOn,
          remindHour: wRemindOn ? wRemindHour : null,
        },
        ...prev,
      ]);
      if (wRemindOn) {
        scheduleWarrantyReminders(cleanTitle, endDate, wRemindHour);
      }
      setSavingRecord(false);
      setAddModalVisible(false);
      maybeShowInterstitial();
    } else if (activeTab === 'bills') {
      const amt = parseFloat(bAmount.replace(',', '.'));
      const day = bDueDate.getDate();
      if (!bTitle.trim()) return setErrorText('Fatura adını yazın (ör. Doğalgaz).');
      if (isNaN(amt) || amt <= 0) return setErrorText('Geçerli bir tutar girin.');

      if (editingBillId) {
        setBills((prev) =>
          prev.map((b) =>
            b.id === editingBillId
              ? {
                  ...b,
                  title: bTitle.trim(),
                  category: bCategory,
                  amount: amt,
                  dueDay: day,
                  remindOn: bRemindOn,
                  remindHour: bRemindOn ? bRemindHour : null,
                }
              : b
          )
        );
      } else {
        setBills((prev) => [
          {
            id: 'b_' + Date.now(),
            title: bTitle.trim(),
            category: bCategory,
            amount: amt,
            dueDay: day,
            paid: false,
            remindOn: bRemindOn,
            remindHour: bRemindOn ? bRemindHour : null,
          },
          ...prev,
        ]);
      }
      if (bRemindOn) {
        schedulePaymentReminder(bTitle.trim(), day, bRemindHour, 'son ödeme');
      }
      setEditingBillId(null);
      setAddModalVisible(false);
      maybeShowInterstitial();
    } else if (activeTab === 'subs') {
      const amt = parseFloat(sAmount.replace(',', '.'));
      const day = sRenewDate.getDate();
      if (!sTitle.trim()) return setErrorText('Abonelik adını yazın (ör. Video Üyeliği).');
      if (isNaN(amt) || amt <= 0) return setErrorText('Geçerli bir tutar girin.');

      setSubscriptions((prev) => [
        {
          id: 's_' + Date.now(),
          title: sTitle.trim(),
          category: sCategory,
          amount: amt,
          cycle: sCycle,
          renewDay: day,
          active: true,
          remindOn: sRemindOn,
          remindHour: sRemindOn ? sRemindHour : null,
        },
        ...prev,
      ]);
      if (sRemindOn) {
        schedulePaymentReminder(sTitle.trim(), day, sRemindHour, 'abonelik yenileme');
      }
      setAddModalVisible(false);
      maybeShowInterstitial();
    } else {
      const monthly = parseFloat(iMonthly.replace(',', '.'));
      const total = parseInt(iTotal, 10);
      const paid = parseInt(iPaid, 10) || 0;
      const day = iDueDate.getDate();
      if (!iTitle.trim()) return setErrorText('Ürün veya harcama adını yazın.');
      if (isNaN(monthly) || monthly <= 0) return setErrorText('Geçerli bir aylık taksit tutarı girin.');
      if (isNaN(total) || total < 1) return setErrorText('Toplam taksit en az 1 olmalı.');
      if (paid < 0 || paid > total) return setErrorText('Ödenen taksit, toplam taksitten büyük olamaz.');

      setInstallments((prev) => [
        {
          id: 'i_' + Date.now(),
          title: iTitle.trim(),
          monthlyAmount: monthly,
          totalCount: total,
          paidCount: paid,
          dueDay: day,
          remindOn: iRemindOn,
          remindHour: iRemindOn ? iRemindHour : null,
        },
        ...prev,
      ]);
      if (iRemindOn) {
        schedulePaymentReminder(iTitle.trim(), day, iRemindHour, 'taksit ödeme');
      }
      setAddModalVisible(false);
      maybeShowInterstitial();
    }
  }

  // --- Liste Aksiyonları ---
  function toggleBillPaid(bill) {
    const currentMonth = getMonthKey(new Date());
    const nextPaid = !bill.paid;
    setBills((prev) => prev.map((b) => (b.id === bill.id ? { ...b, paid: nextPaid } : b)));

    if (nextPaid) {
      setBillHistory((prev) => {
        const filtered = prev.filter((h) => !(h.billId === bill.id && h.monthKey === currentMonth));
        return [
          {
            id: 'h_' + Date.now(),
            billId: bill.id,
            monthKey: currentMonth,
            title: bill.title,
            category: bill.category,
            amount: bill.amount,
            paidDate: formatDateTR(new Date()),
          },
          ...filtered,
        ];
      });
    } else {
      setBillHistory((prev) =>
        prev.filter((h) => !(h.billId === bill.id && h.monthKey === currentMonth))
      );
    }
  }

  function startNewMonth() {
    setBills((prev) => prev.map((b) => ({ ...b, paid: false })));
  }

  function deleteBill(id) {
    setBills((prev) => prev.filter((b) => b.id !== id));
  }

  function deleteSub(id) {
    setSubscriptions((prev) => prev.filter((s) => s.id !== id));
  }

  function toggleSubActive(id) {
    setSubscriptions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, active: s.active === false ? true : false } : s))
    );
  }

  function payNextInstallment(id) {
    setInstallments((prev) =>
      prev.map((inst) =>
        inst.id === id && inst.paidCount < inst.totalCount
          ? { ...inst, paidCount: inst.paidCount + 1 }
          : inst
      )
    );
  }

  function deleteInstallment(id) {
    setInstallments((prev) => prev.filter((inst) => inst.id !== id));
  }

  function deleteWarranty(item) {
    if (item.photoPath && isLoggedIn) {
      supabase.storage.from('belgeler').remove([item.photoPath]).catch(() => {});
    }
    setWarranties((prev) => prev.filter((w) => w.id !== item.id));
    setSelectedWarranty(null);
  }

  // --- Yükleniyor ---
  if (authLoading) {
    return (
      <SafeAreaView style={[styles.authSafe, styles.centerBox]}>
        <StatusBar barStyle="light-content" backgroundColor="#0F172A" />
        <ActivityIndicator size="large" color="#60A5FA" />
      </SafeAreaView>
    );
  }

  // --- YENİ MAVİ TEMALI GİRİŞ / KAYIT EKRANI ---
  if (!isLoggedIn && !guestMode) {
    return (
      <SafeAreaView style={styles.authSafe}>
        <StatusBar barStyle="light-content" backgroundColor="#0F172A" />
        <View style={styles.authGlowTop} />
        <View style={styles.authGlowBottom} />
        <ScrollView contentContainerStyle={styles.authContainer} showsVerticalScrollIndicator={false}>
          <View style={styles.authHero}>
            <View style={styles.authLogoBadge}>
              <Ionicons name="shield-checkmark" size={38} color="#FFFFFF" />
            </View>
            <Text style={styles.authHeroTitle}>Garanti & Bütçe</Text>
            <Text style={styles.authHeroSub}>
              Garanti belgelerin, faturaların, aboneliklerin ve taksitlerin tek ekranda güvende.
            </Text>
          </View>

          <View style={styles.authCard}>
            <View style={styles.authSegment}>
              <TouchableOpacity
                style={[styles.authSegBtn, authMode === 'login' && styles.authSegBtnActive]}
                onPress={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
              >
                <Text style={[styles.authSegText, authMode === 'login' && styles.authSegTextActive]}>
                  Giriş Yap
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.authSegBtn, authMode === 'register' && styles.authSegBtnActive]}
                onPress={() => {
                  setAuthMode('register');
                  setAuthError('');
                }}
              >
                <Text style={[styles.authSegText, authMode === 'register' && styles.authSegTextActive]}>
                  Kayıt Ol
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>E-posta Adresi</Text>
            <TextInput
              style={styles.input}
              placeholder="ornek@mail.com"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />

            <Text style={styles.label}>Şifre (En az 6 karakter)</Text>
            <TextInput
              style={styles.input}
              placeholder="••••••"
              placeholderTextColor="#94A3B8"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />

            {authError ? <Text style={styles.errorText}>{authError}</Text> : null}
            {authInfo ? <Text style={styles.infoText}>{authInfo}</Text> : null}

            <TouchableOpacity
              style={[styles.authSubmitBtn, authBusy && { opacity: 0.7 }]}
              onPress={handleAuthSubmit}
              disabled={authBusy}
            >
              {authBusy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.authSubmitText}>
                  {authMode === 'login' ? 'Giriş Yap' : 'Ücretsiz Hesap Oluştur'}
                </Text>
              )}
            </TouchableOpacity>

            <View style={styles.authDividerRow}>
              <View style={styles.authDividerLine} />
              <Text style={styles.authDividerText}>veya</Text>
              <View style={styles.authDividerLine} />
            </View>

            <TouchableOpacity style={[styles.googleBtn, authBusy && { opacity: 0.7 }]} onPress={handleGoogleLogin} disabled={authBusy}>
              <Ionicons name="logo-google" size={18} color="#EA4335" style={{ marginRight: 10 }} />
              <Text style={styles.googleBtnText}>Google ile Giriş Yap</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.guestBtn} onPress={handleGuestContinue}>
              <Ionicons name="person-outline" size={18} color="#1E3A8A" style={{ marginRight: 8 }} />
              <Text style={styles.guestBtnText}>Üye Olmadan Devam Et</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.authFooter}>
            <TouchableOpacity onPress={() => Linking.openURL(PRIVACY_URL)}>
              <Text style={styles.authPrivacyLink}>Gizlilik Politikası ve Kullanım Koşulları</Text>
            </TouchableOpacity>
            <Text style={styles.authStudioTag}>Veyrox Studios • Ücretsiz</Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // --- Boş Ekran Kartı ---
  function renderEmptyCard(icon, color, bg, title, sub, btnLabel) {
    return (
      <View style={styles.emptyCard}>
        <View style={[styles.emptyIconCircle, { backgroundColor: bg }]}>
          <Ionicons name={icon} size={38} color={color} />
        </View>
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.emptySub}>{sub}</Text>
        <TouchableOpacity style={styles.emptyBtn} onPress={openAddModal}>
          <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text style={styles.emptyBtnText}>{btnLabel}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // --- Liste Kartları ---
  function renderWarranty({ item }) {
    const days = getDaysLeft(item.endDate);
    const status = getWarrantyStatus(days);
    const iconMeta = WARRANTY_ICON_MAP[item.category] || {
      icon: 'shield-outline',
      color: '#2563EB',
      bg: '#DBEAFE',
    };
    return (
      <TouchableOpacity
        style={[styles.card, { borderLeftWidth: 5, borderLeftColor: status.border }]}
        onPress={() => setSelectedWarranty(item)}
      >
        <View style={styles.cardTop}>
          <View style={[styles.catIconBox, { backgroundColor: iconMeta.bg }]}>
            <Ionicons name={iconMeta.icon} size={22} color={iconMeta.color} />
          </View>
          <View style={{ flex: 1, paddingHorizontal: 10 }}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.cardSub}>
              {item.category} • Bitiş: {formatDateTR(item.endDate)}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: status.bg }]}>
            <Text style={[styles.badgeText, { color: status.text }]}>{status.badge}</Text>
          </View>
        </View>
        <View style={styles.cardFooterRow}>
          <Text style={styles.cardNote} numberOfLines={1}>
            {item.remindOn !== false && item.remindHour ? `🔔 ${item.remindHour} • ` : ''}
            {item.note || 'Not yok'}
          </Text>
          {item.photoPath || item.photoUri ? (
            <View style={styles.docTag}>
              <Ionicons name="document-attach-outline" size={12} color="#1D4ED8" />
              <Text style={styles.docTagText}> Belge</Text>
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  }

  function renderBill({ item }) {
    const iconMeta = BILL_ICON_MAP[item.category] || BILL_ICON_MAP.Diğer;
    return (
      <View style={[styles.card, item.paid && styles.cardPaid]}>
        <View style={styles.cardTop}>
          <View style={[styles.catIconBox, { backgroundColor: iconMeta.bg }]}>
            <Ionicons name={iconMeta.icon} size={22} color={iconMeta.color} />
          </View>
          <View style={{ flex: 1, paddingHorizontal: 10 }}>
            <Text style={[styles.cardTitle, item.paid && styles.strikeText]}>{item.title}</Text>
            <Text style={styles.cardSub}>
              {item.category} • Her ayın {item.dueDay}. günü
              {item.remindOn !== false && item.remindHour ? ` • 🔔 ${item.remindHour}` : ''}
            </Text>
          </View>
          <Text style={styles.amountText}>{formatMoney(item.amount)}</Text>
        </View>
        <View style={styles.inlineActions}>
          <TouchableOpacity
            style={[styles.smallBtn, item.paid ? styles.btnPaid : styles.btnUnpaid]}
            onPress={() => toggleBillPaid(item)}
          >
            <Text style={[styles.smallBtnText, item.paid ? styles.txtPaid : styles.txtUnpaid]}>
              {item.paid ? 'Ödendi ✓' : 'Ödendi İşaretle'}
            </Text>
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TouchableOpacity style={styles.smallEditBtn} onPress={() => openEditBillModal(item)}>
              <Text style={styles.smallEditText}>Düzenle</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.smallDeleteBtn} onPress={() => deleteBill(item.id)}>
              <Text style={styles.smallDeleteText}>Sil</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  function renderSubscription({ item }) {
    const iconMeta = SUB_ICON_MAP[item.category] || SUB_ICON_MAP.Diğer;
    const isActive = item.active !== false;
    return (
      <View style={[styles.card, !isActive && styles.cardPaid]}>
        <View style={styles.cardTop}>
          <View style={[styles.catIconBox, { backgroundColor: iconMeta.bg }]}>
            <Ionicons name={iconMeta.icon} size={23} color={iconMeta.color} />
          </View>
          <View style={{ flex: 1, paddingHorizontal: 10 }}>
            <Text style={[styles.cardTitle, !isActive && styles.strikeText]}>{item.title}</Text>
            <Text style={styles.cardSub}>
              {item.category} • {item.cycle === 'yearly' ? 'Yıllık' : 'Aylık'} • Ayın {item.renewDay}. günü
              {item.remindOn !== false && item.remindHour ? ` • 🔔 ${item.remindHour}` : ''}
            </Text>
          </View>
          <Text style={styles.amountText}>{formatMoney(item.amount)}</Text>
        </View>
        <View style={styles.inlineActions}>
          <TouchableOpacity
            style={[styles.smallBtn, isActive ? styles.btnPaid : styles.btnUnpaid]}
            onPress={() => toggleSubActive(item.id)}
          >
            <Text style={[styles.smallBtnText, isActive ? styles.txtPaid : styles.txtUnpaid]}>
              {isActive ? 'Aktif' : 'Durduruldu'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.smallDeleteBtn} onPress={() => deleteSub(item.id)}>
            <Text style={styles.smallDeleteText}>Sil</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  function renderHistoryGroup({ item }) {
    return (
      <View style={styles.card}>
        <View style={styles.historyHeader}>
          <Text style={styles.historyMonthTitle}>{formatMonthKeyTR(item.monthKey, lang)}</Text>
          <Text style={styles.historyMonthTotal}>{formatMoney(item.total)}</Text>
        </View>
        {item.items.map((entry) => (
          <View key={entry.id} style={styles.historyRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.historyItemTitle}>{entry.title}</Text>
              <Text style={styles.historyItemSub}>
                {entry.category} • Ödeme: {entry.paidDate}
              </Text>
            </View>
            <Text style={styles.historyItemAmount}>{formatMoney(entry.amount)}</Text>
          </View>
        ))}
      </View>
    );
  }

  function renderInstallment({ item }) {
    const leftCount = Math.max(0, item.totalCount - item.paidCount);
    const remainingMoney = leftCount * item.monthlyAmount;
    const progress = Math.min(100, Math.round((item.paidCount / item.totalCount) * 100));
    const finished = leftCount === 0;

    return (
      <View style={[styles.card, finished && styles.cardPaid]}>
        <View style={styles.cardTop}>
          <View style={[styles.catIconBox, { backgroundColor: '#DBEAFE' }]}>
            <Ionicons name="card" size={22} color="#1D4ED8" />
          </View>
          <View style={{ flex: 1, paddingHorizontal: 10 }}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.cardSub}>
              Aylık: {formatMoney(item.monthlyAmount)} • {item.paidCount}/{item.totalCount}
              {item.remindOn !== false && item.remindHour ? ` • 🔔 ${item.remindHour}` : ''}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: finished ? '#DCFCE7' : '#DBEAFE' }]}>
            <Text style={[styles.badgeText, { color: finished ? '#15803D' : '#1D4ED8' }]}>
              {finished ? 'Bitti' : `${leftCount} kaldı`}
            </Text>
          </View>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>

        <View style={styles.inlineActions}>
          <Text style={styles.remainingLabel}>
            Kalan:{' '}
            <Text style={{ fontWeight: '700', color: '#0F172A' }}>
              {formatMoney(remainingMoney)}
            </Text>
          </Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {!finished && (
              <TouchableOpacity
                style={[styles.smallBtn, styles.btnPrimarySmall]}
                onPress={() => payNextInstallment(item.id)}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>+1 Öde</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.smallDeleteBtn} onPress={() => deleteInstallment(item.id)}>
              <Text style={styles.smallDeleteText}>Sil</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  // --- Ana Ekran ---
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor="#1E3A8A" translucent />
      <ImageBackground
        source={require('./assets/bg_ana_ekran.jpg')}
        style={styles.containerBg}
        resizeMode="cover"
      >
        {/* Uzun Lacivert-Mavi Üst Banner */}
        <View style={styles.heroBanner}>
          <View style={styles.heroGlowRight} />
          <View style={styles.heroTopRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <View style={styles.heroIconWrap}>
                <Ionicons name="shield-checkmark" size={24} color="#FFFFFF" />
              </View>
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={styles.heroTitle}>{t.appName}</Text>
                <Text style={styles.heroSub}>
                  {isLoggedIn ? syncText : t.appSubGuest}
                </Text>
              </View>
            </View>
            {activeTab !== 'account' && (
              <TouchableOpacity style={styles.heroAddBtn} onPress={openAddModal}>
                <Ionicons name="add" size={18} color="#1D4ED8" />
                <Text style={styles.heroAddText}>{t.add}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* İÇERİK ALANI */}
        <View style={styles.contentArea}>
          {/* 1. GARANTİ SEKMESİ */}
          {activeTab === 'warranty' && (
            <>
              <View style={styles.statsRow}>
                <View style={[styles.statCard, { backgroundColor: '#FFFFFF' }]}>
                  <Text style={[styles.statNum, { color: '#1E3A8A' }]}>{warrantyStats.total}</Text>
                  <Text style={styles.statLabel}>Toplam</Text>
                </View>
                <View style={[styles.statCard, { backgroundColor: '#FEF3C7' }]}>
                  <Text style={[styles.statNum, { color: '#B45309' }]}>{warrantyStats.soon}</Text>
                  <Text style={styles.statLabel}>Son 30 Gün</Text>
                </View>
                <View style={[styles.statCard, { backgroundColor: '#FEE2E2' }]}>
                  <Text style={[styles.statNum, { color: '#DC2626' }]}>{warrantyStats.urgent}</Text>
                  <Text style={styles.statLabel}>Acil / Geçmiş</Text>
                </View>
              </View>

              <View style={styles.searchWrap}>
                <Ionicons name="search" size={18} color="#94A3B8" style={{ marginRight: 8 }} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Ürün, bakım veya not ara..."
                  placeholderTextColor="#94A3B8"
                  value={search}
                  onChangeText={setSearch}
                />
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ maxHeight: 42, marginBottom: 12 }}
              >
                {WARRANTY_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setSelectedCategory(cat)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <FlatList
                data={filteredWarranties}
                keyExtractor={(item) => item.id}
                renderItem={renderWarranty}
                contentContainerStyle={{ paddingBottom: 20 }}
                ListEmptyComponent={renderEmptyCard(
                  'shield-checkmark-outline',
                  '#2563EB',
                  '#DBEAFE',
                  t.emptyWarrantyTitle,
                  t.emptyWarrantySub,
                  t.emptyWarrantyBtn
                )}
              />
            </>
          )}

          {/* 2. FATURALAR SEKMESİ */}
          {activeTab === 'bills' && (
            <>
              <View style={styles.summaryHeroCard}>
                <View style={styles.summaryHeroTop}>
                  <Text style={styles.summaryHeroLabel}>BU AY FATURA ÖZETİ</Text>
                  <TouchableOpacity style={styles.newMonthPill} onPress={startNewMonth}>
                    <Text style={styles.newMonthPillText}>Yeni Ayı Başlat</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.summaryHeroAmount}>{formatMoney(billStats.total)}</Text>
                <View style={styles.summaryTrack}>
                  <View style={[styles.summaryFill, { width: `${billStats.pct}%` }]} />
                </View>
                <View style={styles.summaryBottomRow}>
                  <Text style={styles.summaryMeta}>Ödenen: {formatMoney(billStats.paidTotal)}</Text>
                  <Text style={styles.summaryMeta}>Kalan: {formatMoney(billStats.unpaidTotal)}</Text>
                </View>
              </View>

              <View style={styles.subTabBar}>
                <TouchableOpacity
                  style={[styles.subTabBtn, billSubTab === 'current' && styles.subTabActive]}
                  onPress={() => setBillSubTab('current')}
                >
                  <Text style={[styles.subTabText, billSubTab === 'current' && styles.subTabTextActive]}>
                    Bu Ay ({bills.length})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.subTabBtn, billSubTab === 'history' && styles.subTabActive]}
                  onPress={() => setBillSubTab('history')}
                >
                  <Text style={[styles.subTabText, billSubTab === 'history' && styles.subTabTextActive]}>
                    Geçmiş Aylar ({groupedHistory.length})
                  </Text>
                </TouchableOpacity>
              </View>

              {billSubTab === 'current' ? (
                <FlatList
                  data={bills}
                  keyExtractor={(item) => item.id}
                  renderItem={renderBill}
                  contentContainerStyle={{ paddingBottom: 20 }}
                  ListEmptyComponent={renderEmptyCard(
                    'receipt-outline',
                    '#2563EB',
                    '#DBEAFE',
                    t.emptyBillTitle,
                    t.emptyBillSub,
                    t.emptyBillBtn
                  )}
                />
              ) : (
                <FlatList
                  data={groupedHistory}
                  keyExtractor={(item) => item.monthKey}
                  renderItem={renderHistoryGroup}
                  contentContainerStyle={{ paddingBottom: 20 }}
                  ListEmptyComponent={
                    <View style={styles.emptyCard}>
                      <Ionicons name="time-outline" size={38} color="#64748B" />
                      <Text style={[styles.emptyTitle, { marginTop: 10 }]}>Arşiv henüz boş</Text>
                      <Text style={styles.emptySub}>
                        Faturalarını "Ödendi" işaretledikçe burada ay ay listelenir.
                      </Text>
                    </View>
                  }
                />
              )}
            </>
          )}

          {/* 3. ABONELİKLERİM SEKMESİ */}
          {activeTab === 'subs' && (
            <>
              <View style={styles.summaryHeroCard}>
                <View style={styles.summaryHeroTop}>
                  <Text style={styles.summaryHeroLabel}>ABONELİKLERİM</Text>
                  <View style={styles.newMonthPill}>
                    <Text style={styles.newMonthPillText}>{subStats.count} Abonelik</Text>
                  </View>
                </View>
                <Text style={styles.summaryHeroAmount}>{formatMoney(subStats.monthlyTotal)}</Text>
                <Text style={styles.summaryMeta}>Aylık tahmini toplam abonelik tutarı</Text>
              </View>

              <FlatList
                data={subscriptions}
                keyExtractor={(item) => item.id}
                renderItem={renderSubscription}
                contentContainerStyle={{ paddingBottom: 20 }}
                ListEmptyComponent={renderEmptyCard(
                  'repeat-outline',
                  '#7C3AED',
                  '#EDE9FE',
                  t.emptySubTitle,
                  t.emptySubSub,
                  t.emptySubBtn
                )}
              />
            </>
          )}

          {/* 4. TAKSİTLER SEKMESİ */}
          {activeTab === 'installments' && (
            <>
              <View style={styles.summaryHeroCard}>
                <View style={styles.summaryHeroTop}>
                  <Text style={styles.summaryHeroLabel}>AYLIK TAKSİT YÜKÜ</Text>
                  <View style={styles.newMonthPill}>
                    <Text style={styles.newMonthPillText}>{installments.length} Plan</Text>
                  </View>
                </View>
                <Text style={styles.summaryHeroAmount}>{formatMoney(installmentStats.monthlyLoad)}</Text>
                <Text style={styles.summaryMeta}>
                  Toplam Kalan Borç: {formatMoney(installmentStats.totalRemaining)}
                </Text>
              </View>

              <FlatList
                data={installments}
                keyExtractor={(item) => item.id}
                renderItem={renderInstallment}
                contentContainerStyle={{ paddingBottom: 20 }}
                ListEmptyComponent={renderEmptyCard(
                  'card-outline',
                  '#059669',
                  '#D1FAE5',
                  t.emptyInstTitle,
                  t.emptyInstSub,
                  t.emptyInstBtn
                )}
              />
            </>
          )}

          {/* 5. HESABIM SEKMESİ */}
          {activeTab === 'account' && (
            <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
              <View style={styles.card}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
                  <View style={[styles.catIconBox, { backgroundColor: isLoggedIn ? '#DBEAFE' : '#FEF3C7', width: 52, height: 52, borderRadius: 16 }]}>
                    <Ionicons
                      name={isLoggedIn ? 'cloud-done' : 'person'}
                      size={26}
                      color={isLoggedIn ? '#1D4ED8' : '#B45309'}
                    />
                  </View>
                  <View style={{ marginLeft: 12, flex: 1 }}>
                    <Text style={styles.cardTitle}>
                      {isLoggedIn ? session?.user?.email : 'Misafir Kullanıcı'}
                    </Text>
                    <Text style={styles.cardSub}>
                      {isLoggedIn
                        ? syncText
                        : 'Veriler yalnızca bu cihazda tutuluyor.'}
                    </Text>
                  </View>
                </View>

                {!isLoggedIn && (
                  <TouchableOpacity
                    style={[styles.authSubmitBtn, { marginTop: 4 }]}
                    onPress={() => setGuestMode(false)}
                  >
                    <Text style={styles.authSubmitText}>Bulut Yedekleme İçin Giriş Yap</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Para Birimi</Text>
                <View style={[styles.chipRowWrap, { marginTop: 10 }]}>
                  {CURRENCIES.map((c) => {
                    const active = currencyCode === c.code;
                    return (
                      <TouchableOpacity
                        key={c.code}
                        style={[styles.optChip, active && styles.optChipActive]}
                        onPress={() => setCurrencyCode(c.code)}
                      >
                        <Text style={[styles.optChipText, active && styles.optChipTextActive]}>
                          {c.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={[styles.cardTitle, { marginTop: 14 }]}>Dil / Language</Text>
                <View style={[styles.chipRowWrap, { marginTop: 10 }]}>
                  <TouchableOpacity
                    style={[styles.optChip, lang === 'tr' && styles.optChipActive]}
                    onPress={() => setLang('tr')}
                  >
                    <Text style={[styles.optChipText, lang === 'tr' && styles.optChipTextActive]}>
                      Türkçe
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.optChip, lang === 'en' && styles.optChipActive]}
                    onPress={() => setLang('en')}
                  >
                    <Text style={[styles.optChipText, lang === 'en' && styles.optChipTextActive]}>
                      English
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.card}>
                <TouchableOpacity
                  style={styles.accountMenuRow}
                  onPress={() => Linking.openURL(PRIVACY_URL)}
                >
                  <Ionicons name="document-text-outline" size={20} color="#1E3A8A" />
                  <Text style={styles.accountMenuText}>Gizlilik Politikası</Text>
                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.accountMenuRow, { borderTopWidth: 1, borderTopColor: '#F1F5F9' }]}
                  onPress={confirmSignOut}
                >
                  <Ionicons name="log-out-outline" size={20} color="#1D4ED8" />
                  <Text style={styles.accountMenuText}>
                    {isLoggedIn ? 'Çıkış Yap' : 'Giriş Ekranına Dön'}
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                </TouchableOpacity>

                {isLoggedIn && (
                  <TouchableOpacity
                    style={[styles.accountMenuRow, { borderTopWidth: 1, borderTopColor: '#F1F5F9' }]}
                    onPress={confirmDeleteAccount}
                  >
                    <Ionicons name="trash-outline" size={20} color="#DC2626" />
                    <Text style={[styles.accountMenuText, { color: '#DC2626' }]}>
                      Hesabımı ve Verilerimi Kalıcı Sil
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              <Text style={styles.versionFooter}>Garanti & Bütçe v1.1.0 • Veyrox Studios</Text>
            </ScrollView>
          )}
        </View>

        {/* AdMob Banner */}
        <AdBanner />

        {/* Alt Menü (5 Sekme) */}
        <View style={styles.bottomNav}>
          {[
            { key: 'warranty', label: t.tabs.warranty, icon: 'shield-checkmark' },
            { key: 'bills', label: t.tabs.bills, icon: 'receipt' },
            { key: 'subs', label: t.tabs.subs, icon: 'repeat' },
            { key: 'installments', label: t.tabs.installments, icon: 'card' },
            { key: 'account', label: t.tabs.account, icon: 'person-circle' },
          ].map((tabItem) => {
            const active = activeTab === tabItem.key;
            return (
              <TouchableOpacity
                key={tabItem.key}
                style={styles.bottomNavItem}
                onPress={() => setActiveTab(tabItem.key)}
              >
                <View style={[styles.bottomNavIndicator, active && styles.bottomNavIndicatorOn]} />
                <View style={[styles.bottomNavIconWrap, active && styles.bottomNavIconWrapActive]}>
                  <Ionicons
                    name={active ? tabItem.icon : `${tabItem.icon}-outline`}
                    size={21}
                    color={active ? '#FFFFFF' : '#CBD5E1'}
                  />
                </View>
                <Text style={[styles.bottomNavText, active && styles.bottomNavTextActive]}>
                  {tabItem.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ImageBackground>

      {/* --- EKLE / DÜZENLE MODALI --- */}
      <Modal visible={addModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {activeTab === 'warranty'
                  ? 'Yeni Garanti / Bakım'
                  : activeTab === 'bills'
                  ? editingBillId
                    ? 'Faturayı Düzenle'
                    : 'Yeni Aylık Fatura'
                  : activeTab === 'subs'
                  ? 'Yeni Abonelik'
                  : 'Yeni Taksit Planı'}
              </Text>
              <TouchableOpacity onPress={() => setAddModalVisible(false)}>
                <Ionicons name="close-circle" size={28} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Garanti Formu */}
              {activeTab === 'warranty' && (
                <>
                  <Text style={styles.label}>Ürün veya Bakım Adı</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="ör. Çamaşır Makinesi, Kombi Bakımı"
                    placeholderTextColor="#94A3B8"
                    value={wTitle}
                    onChangeText={setWTitle}
                  />

                  <Text style={styles.label}>Kategori</Text>
                  <View style={styles.chipRowWrap}>
                    {WARRANTY_CATEGORIES.filter((c) => c !== 'Tümü').map((cat) => (
                      <TouchableOpacity
                        key={cat}
                        style={[styles.optChip, wCategory === cat && styles.optChipActive]}
                        onPress={() => setWCategory(cat)}
                      >
                        <Text style={[styles.optChipText, wCategory === cat && styles.optChipTextActive]}>
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.label}>Başlangıç Tarihi</Text>
                  <TouchableOpacity
                    style={styles.datePickerBtn}
                    onPress={() => setCalendarConfig({ visible: true, target: 'warranty' })}
                  >
                    <Ionicons name="calendar-outline" size={19} color="#2563EB" />
                    <Text style={styles.datePickerText}>{formatDateTR(wStartDate)}</Text>
                    <Text style={styles.datePickerHint}>Takvimden Seç</Text>
                  </TouchableOpacity>

                  <Text style={styles.label}>Garanti / Bakım Süresi</Text>
                  <View style={styles.chipRowWrap}>
                    {DURATIONS.map((d) => (
                      <TouchableOpacity
                        key={d.months}
                        style={[styles.optChip, wMonths === d.months && styles.optChipActive]}
                        onPress={() => setWMonths(d.months)}
                      >
                        <Text style={[styles.optChipText, wMonths === d.months && styles.optChipTextActive]}>
                          {d.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <ReminderSelector
                    enabled={wRemindOn}
                    setEnabled={setWRemindOn}
                    hour={wRemindHour}
                    setHour={setWRemindHour}
                    label="Garanti Bitim Hatırlatıcısı"
                  />

                  <Text style={styles.label}>Not (İsteğe Bağlı)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Servis numarası, mağaza vb."
                    placeholderTextColor="#94A3B8"
                    value={wNote}
                    onChangeText={setWNote}
                  />

                  <Text style={styles.label}>Belge / Fatura Fotoğrafı</Text>
                  <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                    <TouchableOpacity style={styles.photoBtn} onPress={takeWithCamera}>
                      <Ionicons name="camera-outline" size={18} color="#1D4ED8" />
                      <Text style={styles.photoBtnText}> Kamera</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.photoBtn} onPress={pickFromGallery}>
                      <Ionicons name="images-outline" size={18} color="#1D4ED8" />
                      <Text style={styles.photoBtnText}> Galeri</Text>
                    </TouchableOpacity>
                  </View>
                  {wPhotoUri && <Image source={{ uri: wPhotoUri }} style={styles.previewImg} />}
                </>
              )}

              {/* Fatura Formu */}
              {activeTab === 'bills' && (
                <>
                  <Text style={styles.label}>Fatura Adı</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="ör. Elektrik, Doğalgaz, Ev İnterneti"
                    placeholderTextColor="#94A3B8"
                    value={bTitle}
                    onChangeText={setBTitle}
                  />

                  <Text style={styles.label}>Kategori & Simge</Text>
                  <View style={styles.chipRowWrap}>
                    {BILL_CATEGORIES.map((cat) => {
                      const ic = BILL_ICON_MAP[cat] || BILL_ICON_MAP.Diğer;
                      const active = bCategory === cat;
                      return (
                        <TouchableOpacity
                          key={cat}
                          style={[styles.iconOptChip, active && styles.optChipActive]}
                          onPress={() => setBCategory(cat)}
                        >
                          <Ionicons name={ic.icon} size={15} color={active ? '#1D4ED8' : ic.color} />
                          <Text style={[styles.optChipText, { marginLeft: 5 }, active && styles.optChipTextActive]}>
                            {cat}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={styles.label}>Tutar ({currencyObj.symbol})</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="ör. 850"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numeric"
                    value={bAmount}
                    onChangeText={setBAmount}
                  />

                  <Text style={styles.label}>Son Ödeme Günü</Text>
                  <TouchableOpacity
                    style={styles.datePickerBtn}
                    onPress={() => setCalendarConfig({ visible: true, target: 'bill' })}
                  >
                    <Ionicons name="calendar-outline" size={19} color="#2563EB" />
                    <Text style={styles.datePickerText}>
                      Her ayın {bDueDate.getDate()}. günü ({formatDateTR(bDueDate)})
                    </Text>
                  </TouchableOpacity>

                  <ReminderSelector
                    enabled={bRemindOn}
                    setEnabled={setBRemindOn}
                    hour={bRemindHour}
                    setHour={setBRemindHour}
                    label="Ödeme Günü Hatırlatıcısı"
                  />
                </>
              )}

              {/* Abonelik Formu */}
              {activeTab === 'subs' && (
                <>
                  <Text style={styles.label}>Abonelik Adı</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="ör. Video Platformu, Müzik Üyeliği"
                    placeholderTextColor="#94A3B8"
                    value={sTitle}
                    onChangeText={setSTitle}
                  />

                  <Text style={styles.label}>Tür & Renkli Simge</Text>
                  <View style={styles.chipRowWrap}>
                    {SUB_CATEGORIES.map((cat) => {
                      const ic = SUB_ICON_MAP[cat] || SUB_ICON_MAP.Diğer;
                      const active = sCategory === cat;
                      return (
                        <TouchableOpacity
                          key={cat}
                          style={[styles.iconOptChip, active && styles.optChipActive]}
                          onPress={() => setSCategory(cat)}
                        >
                          <Ionicons name={ic.icon} size={15} color={active ? '#1D4ED8' : ic.color} />
                          <Text style={[styles.optChipText, { marginLeft: 5 }, active && styles.optChipTextActive]}>
                            {cat}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={styles.label}>Ücret ({currencyObj.symbol})</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="ör. 199"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numeric"
                    value={sAmount}
                    onChangeText={setSAmount}
                  />

                  <Text style={styles.label}>Ödeme Sıklığı</Text>
                  <View style={styles.chipRowWrap}>
                    <TouchableOpacity
                      style={[styles.optChip, sCycle === 'monthly' && styles.optChipActive]}
                      onPress={() => setSCycle('monthly')}
                    >
                      <Text style={[styles.optChipText, sCycle === 'monthly' && styles.optChipTextActive]}>
                        Aylık
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.optChip, sCycle === 'yearly' && styles.optChipActive]}
                      onPress={() => setSCycle('yearly')}
                    >
                      <Text style={[styles.optChipText, sCycle === 'yearly' && styles.optChipTextActive]}>
                        Yıllık
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.label}>Yenileme Günü</Text>
                  <TouchableOpacity
                    style={styles.datePickerBtn}
                    onPress={() => setCalendarConfig({ visible: true, target: 'sub' })}
                  >
                    <Ionicons name="calendar-outline" size={19} color="#2563EB" />
                    <Text style={styles.datePickerText}>
                      Her ayın {sRenewDate.getDate()}. günü
                    </Text>
                  </TouchableOpacity>

                  <ReminderSelector
                    enabled={sRemindOn}
                    setEnabled={setSRemindOn}
                    hour={sRemindHour}
                    setHour={setSRemindHour}
                    label="Yenileme Hatırlatıcısı"
                  />
                </>
              )}

              {/* Taksit Formu */}
              {activeTab === 'installments' && (
                <>
                  <Text style={styles.label}>Ürün / Harcama Adı</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="ör. Dizüstü Bilgisayar, Mobilya"
                    placeholderTextColor="#94A3B8"
                    value={iTitle}
                    onChangeText={setITitle}
                  />

                  <Text style={styles.label}>Aylık Taksit Tutarı ({currencyObj.symbol})</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="ör. 2500"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numeric"
                    value={iMonthly}
                    onChangeText={setIMonthly}
                  />

                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Toplam Taksit</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={iTotal}
                        onChangeText={setITotal}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Ödenen</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={iPaid}
                        onChangeText={setIPaid}
                      />
                    </View>
                  </View>

                  <Text style={styles.label}>Aylık Ödeme Günü</Text>
                  <TouchableOpacity
                    style={styles.datePickerBtn}
                    onPress={() => setCalendarConfig({ visible: true, target: 'inst' })}
                  >
                    <Ionicons name="calendar-outline" size={19} color="#2563EB" />
                    <Text style={styles.datePickerText}>Her ayın {iDueDate.getDate()}. günü</Text>
                  </TouchableOpacity>

                  <ReminderSelector
                    enabled={iRemindOn}
                    setEnabled={setIRemindOn}
                    hour={iRemindHour}
                    setHour={setIRemindHour}
                    label="Taksit Günü Hatırlatıcısı"
                  />
                </>
              )}

              {errorText ? <Text style={styles.errorText}>{errorText}</Text> : null}

              <TouchableOpacity
                style={[styles.authSubmitBtn, { marginTop: 8, marginBottom: 20 }, savingRecord && { opacity: 0.7 }]}
                onPress={handleSave}
                disabled={savingRecord}
              >
                {savingRecord ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.authSubmitText}>Kaydet</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* --- TAKVİM MODALI --- */}
      <CalendarModal
        visible={calendarConfig.visible}
        initialDate={
          calendarConfig.target === 'warranty'
            ? wStartDate
            : calendarConfig.target === 'bill'
            ? bDueDate
            : calendarConfig.target === 'sub'
            ? sRenewDate
            : iDueDate
        }
        title={
          calendarConfig.target === 'warranty'
            ? 'Başlangıç Tarihi Seç'
            : calendarConfig.target === 'bill'
            ? 'Son Ödeme Günü Seç'
            : calendarConfig.target === 'sub'
            ? 'Yenileme Günü Seç'
            : 'Taksit Ödeme Günü Seç'
        }
        onClose={() => setCalendarConfig((c) => ({ ...c, visible: false }))}
        onSelectDate={(date) => {
          if (calendarConfig.target === 'warranty') setWStartDate(date);
          else if (calendarConfig.target === 'bill') setBDueDate(date);
          else if (calendarConfig.target === 'sub') setSRenewDate(date);
          else setIDueDate(date);
        }}
      />

      {/* --- GARANTİ DETAY + PAYLAŞ + YAZDIR / PDF MODALI --- */}
      <Modal visible={!!selectedWarranty} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.detailCard}>
            {selectedWarranty && (
              <ScrollView>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>{selectedWarranty.title}</Text>
                  <TouchableOpacity onPress={() => setSelectedWarranty(null)}>
                    <Ionicons name="close-circle" size={28} color="#64748B" />
                  </TouchableOpacity>
                </View>

                <Text style={styles.detailMeta}>
                  Kategori: {selectedWarranty.category} • Süre: {selectedWarranty.durationLabel}
                </Text>
                <Text style={styles.detailMeta}>
                  Başlangıç: {formatDateTR(selectedWarranty.startDate)}
                </Text>
                <Text style={styles.detailMeta}>
                  Bitiş: {formatDateTR(selectedWarranty.endDate)}
                </Text>
                {selectedWarranty.note ? (
                  <Text style={styles.detailNote}>Not: {selectedWarranty.note}</Text>
                ) : null}

                {detailPhotoUrl ? (
                  <Image source={{ uri: detailPhotoUrl }} style={styles.detailImg} />
                ) : null}

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                  <TouchableOpacity
                    style={[styles.actionWideBtn, { backgroundColor: '#2563EB' }]}
                    onPress={() => printWarrantyDoc(selectedWarranty, detailPhotoUrl)}
                  >
                    <Ionicons name="print-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.actionWideBtnText}> Yazdır / PDF</Text>
                  </TouchableOpacity>
                  {selectedWarranty.photoUri || detailPhotoUrl ? (
                    <TouchableOpacity
                      style={[styles.actionWideBtn, { backgroundColor: '#059669' }]}
                      onPress={() => shareWarrantyDoc(selectedWarranty.photoUri || detailPhotoUrl)}
                    >
                      <Ionicons name="share-social-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.actionWideBtnText}> Paylaş</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                <TouchableOpacity
                  style={styles.detailDeleteBtn}
                  onPress={() => deleteWarranty(selectedWarranty)}
                >
                  <Ionicons name="trash-outline" size={17} color="#DC2626" />
                  <Text style={styles.detailDeleteText}> Kaydı Sil</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0F172A' },
  centerBox: { justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, backgroundColor: '#EEF2F7' },
  containerBg: { flex: 1, backgroundColor: '#EAF3FF' },

  // --- Auth Screen (Rich Navy/Blue) ---
  authSafe: { flex: 1, backgroundColor: '#0F172A' },
  authGlowTop: {
    position: 'absolute',
    top: -120,
    right: -100,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(37, 99, 235, 0.35)',
  },
  authGlowBottom: {
    position: 'absolute',
    bottom: -140,
    left: -120,
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: 'rgba(14, 165, 233, 0.22)',
  },
  authContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 36) + 28 : 42,
    paddingBottom: Platform.OS === 'android' ? 56 : 28,
  },
  authHero: { alignItems: 'center', marginBottom: 24 },
  authLogoBadge: {
    width: 74,
    height: 74,
    borderRadius: 22,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.28)',
    elevation: 8,
  },
  authHeroTitle: { fontSize: 28, fontWeight: '800', color: '#FFFFFF' },
  authHeroSub: {
    fontSize: 14,
    color: '#BFDBFE',
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 16,
    lineHeight: 20,
  },
  authCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  authSegment: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
  },
  authSegBtn: { flex: 1, paddingVertical: 10, borderRadius: 11, alignItems: 'center' },
  authSegBtnActive: { backgroundColor: '#FFFFFF', elevation: 2 },
  authSegText: { fontSize: 14, fontWeight: '700', color: '#475569' },
  authSegTextActive: { color: '#1D4ED8' },
  authSubmitBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  authSubmitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  authDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 14,
  },
  authDividerLine: { flex: 1, height: 1, backgroundColor: '#E2E8F0' },
  authDividerText: { marginHorizontal: 10, fontSize: 12, color: '#64748B', fontWeight: '600' },
  googleBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingVertical: 12,
    marginBottom: 10,
  },
  googleBtnText: { color: '#0F172A', fontSize: 14, fontWeight: '700' },
  guestBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    borderRadius: 14,
    paddingVertical: 12,
  },
  guestBtnText: { color: '#1E3A8A', fontSize: 14, fontWeight: '700' },
  authFooter: { alignItems: 'center', marginTop: 22 },
  authPrivacyLink: { color: '#93C5FD', fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
  authStudioTag: { color: 'rgba(255,255,255,0.55)', fontSize: 12, marginTop: 6 },

  // --- Hero Banner ---
  heroBanner: {
    backgroundColor: '#1E3A8A',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 36) + 20 : 14,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
    elevation: 6,
  },
  heroGlowRight: {
    position: 'absolute',
    top: -40,
    right: -30,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(56, 189, 248, 0.25)',
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  heroTitle: { fontSize: 21, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 12, color: '#BFDBFE', marginTop: 1 },
  heroAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    elevation: 2,
  },
  heroAddText: { color: '#1D4ED8', fontWeight: '800', fontSize: 14, marginLeft: 3 },

  contentArea: { flex: 1, paddingHorizontal: 14, paddingTop: 14 },

  // --- Stats & Summary Hero ---
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  statCard: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  statNum: { fontSize: 22, fontWeight: '800' },
  statLabel: { fontSize: 11, fontWeight: '700', color: '#475569', marginTop: 2 },

  summaryHeroCard: {
    backgroundColor: '#0F172A',
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
    elevation: 4,
  },
  summaryHeroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  summaryHeroLabel: { fontSize: 11, fontWeight: '700', color: '#93C5FD', letterSpacing: 0.6 },
  summaryHeroAmount: { fontSize: 28, fontWeight: '800', color: '#FFFFFF', marginBottom: 8 },
  summaryTrack: { height: 8, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 4, overflow: 'hidden', marginBottom: 8 },
  summaryFill: { height: '100%', backgroundColor: '#34D399', borderRadius: 4 },
  summaryBottomRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryMeta: { fontSize: 12, color: '#CBD5E1', fontWeight: '600' },
  newMonthPill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  newMonthPillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },

  // --- Search & Chips ---
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 14,
    paddingHorizontal: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: '#0F172A' },
  chip: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    marginRight: 8,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  chipTextActive: { color: '#FFFFFF' },

  subTabBar: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    padding: 4,
    marginBottom: 10,
  },
  subTabBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 9 },
  subTabActive: { backgroundColor: '#FFFFFF', elevation: 1 },
  subTabText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  subTabTextActive: { color: '#1D4ED8' },

  // --- Cards ---
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 18,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 2,
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  cardPaid: { opacity: 0.72 },
  cardTop: { flexDirection: 'row', alignItems: 'center' },
  catIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  cardSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  strikeText: { textDecorationLine: 'line-through', color: '#64748B' },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  amountText: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  cardFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  cardNote: { fontSize: 12, color: '#64748B', flex: 1 },
  docTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  docTagText: { fontSize: 11, fontWeight: '700', color: '#1D4ED8' },
  inlineActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  btnPaid: { backgroundColor: '#DCFCE7' },
  btnUnpaid: { backgroundColor: '#2563EB' },
  btnPrimarySmall: { backgroundColor: '#2563EB' },
  smallBtnText: { fontSize: 12, fontWeight: '700' },
  txtPaid: { color: '#15803D' },
  txtUnpaid: { color: '#FFFFFF' },
  smallEditBtn: { backgroundColor: '#EFF6FF', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  smallEditText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  smallDeleteBtn: { backgroundColor: '#FEE2E2', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  smallDeleteText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },

  progressTrack: { height: 8, backgroundColor: '#E2E8F0', borderRadius: 4, marginTop: 12, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#2563EB', borderRadius: 4 },
  remainingLabel: { fontSize: 12, color: '#64748B' },

  historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  historyMonthTitle: { fontSize: 15, fontWeight: '800', color: '#1E3A8A' },
  historyMonthTotal: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  historyRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  historyItemTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  historyItemSub: { fontSize: 11, color: '#64748B' },
  historyItemAmount: { fontSize: 13, fontWeight: '800', color: '#0F172A' },

  // --- Empty State Card ---
  emptyCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.90)',
    borderRadius: 22,
    padding: 28,
    alignItems: 'center',
    marginTop: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    elevation: 2,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginBottom: 6, textAlign: 'center' },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 19, marginBottom: 18 },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 14,
  },
  emptyBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },

  // --- Bottom Nav (5 Tabs) ---
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#0F172A',
    borderTopWidth: 1.5,
    borderTopColor: '#1E3A8A',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingBottom: Platform.OS === 'ios' ? 16 : 54,
    paddingTop: 6,
    paddingHorizontal: 4,
    elevation: 14,
  },
  bottomNavItem: { flex: 1, alignItems: 'center', paddingVertical: 2 },
  bottomNavIndicator: { width: 26, height: 3, borderRadius: 2, backgroundColor: 'transparent', marginBottom: 4 },
  bottomNavIndicatorOn: { backgroundColor: '#38BDF8' },
  bottomNavIconWrap: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: 'transparent',
  },
  bottomNavIconWrapActive: {
    backgroundColor: '#2563EB',
  },
  bottomNavText: { fontSize: 10, fontWeight: '700', color: '#CBD5E1', marginTop: 2 },
  bottomNavTextActive: { color: '#FFFFFF', fontWeight: '800' },

  // --- Account Tab ---
  accountMenuRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  accountMenuText: { flex: 1, marginLeft: 12, fontSize: 14, fontWeight: '700', color: '#0F172A' },
  versionFooter: { textAlign: 'center', fontSize: 12, color: '#94A3B8', marginTop: 8 },

  // --- Forms & Modals ---
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 20,
    maxHeight: '90%',
  },
  detailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    margin: 18,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A', flex: 1 },
  label: { fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 6, marginTop: 8 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 6,
  },
  chipRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  optChip: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  iconOptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
  },
  optChipActive: { backgroundColor: '#EFF6FF', borderColor: '#2563EB' },
  optChipText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  optChipTextActive: { color: '#1D4ED8' },
  datePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
  },
  datePickerText: { flex: 1, marginLeft: 10, fontSize: 14, fontWeight: '700', color: '#1E3A8A' },
  datePickerHint: { fontSize: 11, fontWeight: '700', color: '#2563EB' },

  // --- Reminder Selector ---
  reminderBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
    marginVertical: 8,
  },
  reminderToggleRow: { flexDirection: 'row', gap: 8 },
  reminderToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
  },
  reminderToggleActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  reminderToggleOff: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
  reminderToggleText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  reminderSubLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
  hourChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    marginRight: 8,
  },
  hourChipActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
  hourChipText: { fontSize: 12, fontWeight: '700', color: '#334155' },

  // --- Calendar Modal ---
  calOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', padding: 20 },
  calCard: { backgroundColor: '#FFFFFF', borderRadius: 22, padding: 18 },
  calHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  calModalTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  calNav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  calNavBtn: { backgroundColor: '#EFF6FF', padding: 8, borderRadius: 10 },
  calMonthText: { fontSize: 15, fontWeight: '800', color: '#1E3A8A' },
  calWeekRow: { flexDirection: 'row', marginBottom: 6 },
  calWeekText: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '700', color: '#64748B' },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: {
    width: '14.28%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 10,
  },
  calCellToday: { backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#93C5FD' },
  calCellSelected: { backgroundColor: '#2563EB' },
  calCellText: { fontSize: 14, color: '#0F172A', fontWeight: '600' },

  photoBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    paddingVertical: 11,
    borderRadius: 12,
  },
  photoBtnText: { fontSize: 13, fontWeight: '700', color: '#1D4ED8' },
  previewImg: { width: '100%', height: 150, borderRadius: 12, marginBottom: 10 },
  detailMeta: { fontSize: 13, color: '#334155', marginBottom: 4 },
  detailNote: { fontSize: 13, color: '#475569', backgroundColor: '#F8FAFC', padding: 10, borderRadius: 10, marginTop: 6 },
  detailImg: { width: '100%', height: 220, borderRadius: 14, marginTop: 12, backgroundColor: '#F1F5F9' },
  actionWideBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  actionWideBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  detailDeleteBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    paddingVertical: 11,
    borderRadius: 12,
    marginTop: 10,
  },
  detailDeleteText: { color: '#DC2626', fontSize: 13, fontWeight: '700' },

  errorText: { color: '#DC2626', fontSize: 12, fontWeight: '600', marginBottom: 8 },
  infoText: { color: '#15803D', fontSize: 12, fontWeight: '600', marginBottom: 8 },
});
