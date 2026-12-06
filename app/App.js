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
  StyleSheet,
  StatusBar,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import * as Sharing from 'expo-sharing';
import { supabase } from './supabase';

const WARRANTY_CATEGORIES = ['Tümü', 'Beyaz Eşya', 'Elektronik', 'Araç', 'Ev Bakım', 'Sigorta'];
const BILL_CATEGORIES = ['Elektrik', 'Doğalgaz', 'Su', 'İnternet', 'Telefon', 'Aidat', 'Abonelik', 'Diğer'];

const DURATIONS = [
  { label: '6 Ay', months: 6 },
  { label: '1 Yıl', months: 12 },
  { label: '2 Yıl', months: 24 },
  { label: '3 Yıl', months: 36 },
];

const MONTH_NAMES_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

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

function parseDateTR(str) {
  const parts = str.trim().split('.');
  if (parts.length !== 3) return null;
  const d = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const y = parseInt(parts[2], 10);
  const date = new Date(y, m, d);
  if (
    isNaN(date.getTime()) ||
    date.getDate() !== d ||
    date.getMonth() !== m ||
    date.getFullYear() !== y
  ) {
    return null;
  }
  return date;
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

function formatMonthKeyTR(key) {
  const [y, m] = key.split('-');
  const idx = parseInt(m, 10) - 1;
  return `${MONTH_NAMES_TR[idx] || m} ${y}`;
}

function formatMoney(num) {
  const val = Number(num) || 0;
  return `${val.toLocaleString('tr-TR')} ₺`;
}

function getWarrantyStatus(days) {
  if (days < 0) {
    return { bg: '#FEE2E2', text: '#B91C1C', badge: `Süresi ${Math.abs(days)} gün geçti` };
  }
  if (days <= 7) {
    return { bg: '#FEE2E2', text: '#DC2626', badge: days === 0 ? 'Bugün son gün!' : `Son ${days} gün` };
  }
  if (days <= 30) {
    return { bg: '#FEF3C7', text: '#B45309', badge: `${days} gün kaldı` };
  }
  return { bg: '#DCFCE7', text: '#15803D', badge: `${days} gün kaldı` };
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

// --- Otomatik Yerel Bildirimler ---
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

async function scheduleWarrantyReminders(title, endDate) {
  try {
    const now = new Date();
    const offsets = [
      { daysBefore: 30, text: 'garanti/bakım süresinin dolmasına 30 gün kaldı.' },
      { daysBefore: 7, text: 'garanti/bakım süresinin dolmasına son 7 gün!' },
    ];
    for (const item of offsets) {
      const triggerDate = addDays(endDate, -item.daysBefore);
      triggerDate.setHours(10, 0, 0, 0);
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

// --- Belge Fotoğrafını Supabase Bulutuna Yükleme ---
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

export default function App() {
  // Oturum state'leri
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authInfo, setAuthInfo] = useState('');

  // Uygulama verileri
  const [isSynced, setIsSynced] = useState(false);
  const [syncText, setSyncText] = useState('Yükleniyor...');
  const [activeTab, setActiveTab] = useState('warranty');
  const [billSubTab, setBillSubTab] = useState('current');

  const [warranties, setWarranties] = useState([]);
  const [bills, setBills] = useState([]);
  const [billHistory, setBillHistory] = useState([]);
  const [installments, setInstallments] = useState([]);

  // Filtreler & Modallar
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Tümü');
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const [selectedWarranty, setSelectedWarranty] = useState(null);
  const [detailPhotoUrl, setDetailPhotoUrl] = useState(null);
  const [editingBillId, setEditingBillId] = useState(null);
  const [savingRecord, setSavingRecord] = useState(false);
  const [errorText, setErrorText] = useState('');

  // Garanti formu
  const [wTitle, setWTitle] = useState('');
  const [wCategory, setWCategory] = useState('Beyaz Eşya');
  const [wStartText, setWStartText] = useState(formatDateTR(new Date()));
  const [wMonths, setWMonths] = useState(24);
  const [wNote, setWNote] = useState('');
  const [wPhotoUri, setWPhotoUri] = useState(null);

  // Fatura formu
  const [bTitle, setBTitle] = useState('');
  const [bCategory, setBCategory] = useState('Elektrik');
  const [bAmount, setBAmount] = useState('');
  const [bDueDay, setBDueDay] = useState('15');

  // Taksit formu
  const [iTitle, setITitle] = useState('');
  const [iMonthly, setIMonthly] = useState('');
  const [iTotal, setITotal] = useState('6');
  const [iPaid, setIPaid] = useState('0');

  // 1. Oturum kontrolü
  useEffect(() => {
    setupNotifications();
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session || null);
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession || null);
      if (!nextSession) {
        setIsSynced(false);
        setWarranties([]);
        setBills([]);
        setBillHistory([]);
        setInstallments([]);
      }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  // 2. Giriş yapılınca yerel önbellek + Supabase bulut verisini yükle
  useEffect(() => {
    if (!session || !session.user) return;
    const userId = session.user.id;
    const localKey = `@garanti_butce_${userId}`;
    let cancelled = false;

    (async () => {
      setIsSynced(false);
      setSyncText('Bulut verileri yükleniyor...');
      try {
        const localRaw = await AsyncStorage.getItem(localKey);
        if (localRaw && !cancelled) {
          const parsed = JSON.parse(localRaw);
          setWarranties(reviveWarranties(parsed.warranties));
          setBills(parsed.bills || []);
          setBillHistory(parsed.billHistory || []);
          setInstallments(parsed.installments || []);
        }

        const { data, error } = await supabase
          .from('user_data')
          .select('warranties, bills, bill_history, installments')
          .eq('user_id', userId)
          .maybeSingle();

        if (!cancelled && !error && data) {
          setWarranties(reviveWarranties(data.warranties));
          setBills(data.bills || []);
          setBillHistory(data.bill_history || []);
          setInstallments(data.installments || []);
        }
        if (!cancelled) setSyncText('Bulut yedekleme aktif');
      } catch (e) {
        if (!cancelled) setSyncText('Çevrimdışı mod (cihaz hafızası)');
      } finally {
        if (!cancelled) setIsSynced(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [session]);

  // 3. Her değişiklikte hem cihaza hem Supabase bulutuna otomatik kaydet
  useEffect(() => {
    if (!isSynced || !session || !session.user) return;
    const userId = session.user.id;
    const localKey = `@garanti_butce_${userId}`;

    AsyncStorage.setItem(
      localKey,
      JSON.stringify({ warranties, bills, billHistory, installments })
    ).catch(() => {});

    supabase
      .from('user_data')
      .upsert({
        user_id: userId,
        warranties,
        bills,
        bill_history: billHistory,
        installments,
        updated_at: new Date().toISOString(),
      })
      .then(({ error }) => {
        setSyncText(error ? 'Çevrimdışı (cihaza kaydedildi)' : 'Buluta yedeklendi');
      })
      .catch(() => {});
  }, [isSynced, session, warranties, bills, billHistory, installments]);

  // 4. Garanti detayı açıldığında buluttaki belge fotoğrafı için güvenli link üret
  useEffect(() => {
    let active = true;
    if (!selectedWarranty) {
      setDetailPhotoUrl(null);
      return;
    }
    if (selectedWarranty.photoPath) {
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
  }, [selectedWarranty]);

  // --- Giriş / Kayıt / Hesap İşlemleri ---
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
          setAuthInfo(
            'Kayıt başarılı! E-posta adresine gelen onay bağlantısına tıkladıktan sonra giriş yapabilirsin.'
          );
          setAuthMode('login');
        }
      }
    } catch (e) {
      setAuthError('Bağlantı hatası. İnternetini kontrol edip tekrar dene.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    setAccountModalVisible(false);
    await supabase.auth.signOut();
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
              if (userId) await AsyncStorage.removeItem(`@garanti_butce_${userId}`);
              setAccountModalVisible(false);
              await supabase.auth.signOut();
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
    return { unpaidTotal, paidTotal, unpaidCount };
  }, [bills]);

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

  // --- Kamera / Galeri / Paylaş ---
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

  // --- Modal Açma & Kaydetme ---
  function openAddModal() {
    setErrorText('');
    setEditingBillId(null);
    if (activeTab === 'warranty') {
      setWTitle('');
      setWCategory('Beyaz Eşya');
      setWStartText(formatDateTR(new Date()));
      setWMonths(24);
      setWNote('');
      setWPhotoUri(null);
    } else if (activeTab === 'bills') {
      setBTitle('');
      setBCategory('Elektrik');
      setBAmount('');
      setBDueDay('15');
    } else {
      setITitle('');
      setIMonthly('');
      setITotal('6');
      setIPaid('0');
    }
    setAddModalVisible(true);
  }

  function openEditBillModal(bill) {
    setErrorText('');
    setEditingBillId(bill.id);
    setBTitle(bill.title);
    setBCategory(bill.category);
    setBAmount(String(bill.amount));
    setBDueDay(String(bill.dueDay));
    setAddModalVisible(true);
  }

  async function handleSave() {
    if (activeTab === 'warranty') {
      if (!wTitle.trim()) return setErrorText('Lütfen ürün veya bakım adını yazın.');
      const parsedStart = parseDateTR(wStartText);
      if (!parsedStart) return setErrorText('Tarihi GG.AA.YYYY formatında girin (ör. 02.12.2026).');
      const endDate = addMonths(parsedStart, wMonths);
      const durObj = DURATIONS.find((d) => d.months === wMonths);
      const cleanTitle = wTitle.trim();

      setSavingRecord(true);
      let uploadedPath = null;
      if (wPhotoUri && session?.user?.id) {
        uploadedPath = await uploadDocumentPhoto(session.user.id, wPhotoUri);
      }

      setWarranties((prev) => [
        {
          id: 'w_' + Date.now(),
          title: cleanTitle,
          category: wCategory,
          startDate: parsedStart,
          endDate,
          durationLabel: durObj ? durObj.label : `${wMonths} Ay`,
          note: wNote.trim(),
          photoUri: wPhotoUri,
          photoPath: uploadedPath,
        },
        ...prev,
      ]);
      scheduleWarrantyReminders(cleanTitle, endDate);
      setSavingRecord(false);
      setAddModalVisible(false);
    } else if (activeTab === 'bills') {
      const amt = parseFloat(bAmount.replace(',', '.'));
      const day = parseInt(bDueDay, 10);
      if (!bTitle.trim()) return setErrorText('Fatura adını yazın (ör. Doğalgaz).');
      if (isNaN(amt) || amt <= 0) return setErrorText('Geçerli bir tutar girin.');
      if (isNaN(day) || day < 1 || day > 31) return setErrorText('Son ödeme günü 1 ile 31 arasında olmalı.');

      if (editingBillId) {
        setBills((prev) =>
          prev.map((b) =>
            b.id === editingBillId
              ? { ...b, title: bTitle.trim(), category: bCategory, amount: amt, dueDay: day }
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
          },
          ...prev,
        ]);
      }
      setEditingBillId(null);
      setAddModalVisible(false);
    } else {
      const monthly = parseFloat(iMonthly.replace(',', '.'));
      const total = parseInt(iTotal, 10);
      const paid = parseInt(iPaid, 10) || 0;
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
        },
        ...prev,
      ]);
      setAddModalVisible(false);
    }
  }

  // --- Liste Aksiyonları ---
  function toggleBillPaid(bill) {
    const currentMonth = getMonthKey(new Date());
    const nextPaid = !bill.paid;
    setBills((prev) => prev.map((b) => (b.id === bill.id ? { ...b, paid: nextPaid } : b)));

    if (nextPaid) {
      setBillHistory((prev) => {
        const filtered = prev.filter(
          (h) => !(h.billId === bill.id && h.monthKey === currentMonth)
        );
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
    if (item.photoPath) {
      supabase.storage.from('belgeler').remove([item.photoPath]).catch(() => {});
    }
    setWarranties((prev) => prev.filter((w) => w.id !== item.id));
    setSelectedWarranty(null);
  }

  // --- Yükleniyor Ekranı ---
  if (authLoading) {
    return (
      <SafeAreaView style={[styles.safe, styles.centerBox]}>
        <ActivityIndicator size="large" color="#2563EB" />
      </SafeAreaView>
    );
  }

  // --- GİRİŞ YAP / KAYIT OL EKRANI ---
  if (!session) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
        <ScrollView contentContainerStyle={styles.authContainer}>
          <View style={styles.authCard}>
            <Text style={styles.authBrand}>Garanti & Bütçe</Text>
            <Text style={styles.authSub}>
              Garantilerin, faturaların ve taksitlerin bulutta güvende. Telefon değiştirsen de
              verilerin kaybolmaz.
            </Text>

            <View style={styles.tabBar}>
              <TouchableOpacity
                style={[styles.tabBtn, authMode === 'login' && styles.tabBtnActive]}
                onPress={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
              >
                <Text style={[styles.tabText, authMode === 'login' && styles.tabTextActive]}>
                  Giriş Yap
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabBtn, authMode === 'register' && styles.tabBtnActive]}
                onPress={() => {
                  setAuthMode('register');
                  setAuthError('');
                }}
              >
                <Text style={[styles.tabText, authMode === 'register' && styles.tabTextActive]}>
                  Kayıt Ol
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>E-posta Adresi</Text>
            <TextInput
              style={styles.input}
              placeholder="ornek@mail.com"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />

            <Text style={styles.label}>Şifre (En az 6 karakter)</Text>
            <TextInput
              style={styles.input}
              placeholder="••••••"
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
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // --- Kartlar ---
  function renderWarranty({ item }) {
    const days = getDaysLeft(item.endDate);
    const status = getWarrantyStatus(days);
    return (
      <TouchableOpacity style={styles.card} onPress={() => setSelectedWarranty(item)}>
        <View style={styles.cardTop}>
          <View style={{ flex: 1, paddingRight: 8 }}>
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
            {item.note || 'Not yok'}
          </Text>
          {item.photoPath || item.photoUri ? <Text style={styles.docTag}>Belge Var</Text> : null}
        </View>
      </TouchableOpacity>
    );
  }

  function renderBill({ item }) {
    return (
      <View style={[styles.card, item.paid && styles.cardPaid]}>
        <View style={styles.cardTop}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, item.paid && styles.strikeText]}>{item.title}</Text>
            <Text style={styles.cardSub}>
              {item.category} • Her ayın {item.dueDay}. günü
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

  function renderHistoryGroup({ item }) {
    return (
      <View style={styles.card}>
        <View style={styles.historyHeader}>
          <Text style={styles.historyMonthTitle}>{formatMonthKeyTR(item.monthKey)}</Text>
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
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.cardSub}>
              Aylık: {formatMoney(item.monthlyAmount)} • Ödenen: {item.paidCount}/{item.totalCount}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: finished ? '#DCFCE7' : '#DBEAFE' }]}>
            <Text style={[styles.badgeText, { color: finished ? '#15803D' : '#1D4ED8' }]}>
              {finished ? 'Tamamlandı' : `${leftCount} taksit kaldı`}
            </Text>
          </View>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>

        <View style={styles.inlineActions}>
          <Text style={styles.remainingLabel}>
            Kalan Borç:{' '}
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
            <TouchableOpacity
              style={styles.smallDeleteBtn}
              onPress={() => deleteInstallment(item.id)}
            >
              <Text style={styles.smallDeleteText}>Sil</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
      <View style={styles.container}>
        {/* Üst Başlık + Hesap + Ekle */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.appTitle}>Garanti & Bütçe</Text>
            <Text style={styles.appSubtitle}>{syncText}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              style={styles.accountBtn}
              onPress={() => setAccountModalVisible(true)}
            >
              <Text style={styles.accountBtnText}>Hesap</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.addBtn} onPress={openAddModal}>
              <Text style={styles.addBtnText}>+ Ekle</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 3 Ana Sekme */}
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'warranty' && styles.tabBtnActive]}
            onPress={() => setActiveTab('warranty')}
          >
            <Text style={[styles.tabText, activeTab === 'warranty' && styles.tabTextActive]}>
              Garanti
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'bills' && styles.tabBtnActive]}
            onPress={() => setActiveTab('bills')}
          >
            <Text style={[styles.tabText, activeTab === 'bills' && styles.tabTextActive]}>
              Faturalar
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'installments' && styles.tabBtnActive]}
            onPress={() => setActiveTab('installments')}
          >
            <Text style={[styles.tabText, activeTab === 'installments' && styles.tabTextActive]}>
              Taksitler
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'warranty' && (
          <>
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{warrantyStats.total}</Text>
                <Text style={styles.statLabel}>Toplam</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: '#FEF3C7' }]}>
                <Text style={[styles.statNum, { color: '#B45309' }]}>{warrantyStats.soon}</Text>
                <Text style={[styles.statLabel, { color: '#92400E' }]}>Son 30 Gün</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: '#FEE2E2' }]}>
                <Text style={[styles.statNum, { color: '#B91C1C' }]}>{warrantyStats.urgent}</Text>
                <Text style={[styles.statLabel, { color: '#991B1B' }]}>Acil / Geçmiş</Text>
              </View>
            </View>

            <TextInput
              style={styles.searchInput}
              placeholder="Ürün, bakım veya not ara..."
              placeholderTextColor="#94A3B8"
              value={search}
              onChangeText={setSearch}
            />

            <View style={{ height: 42, marginBottom: 8 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {WARRANTY_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[styles.catChip, active && styles.catChipActive]}
                      onPress={() => setSelectedCategory(cat)}
                    >
                      <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            <FlatList
              data={filteredWarranties}
              keyExtractor={(item) => item.id}
              renderItem={renderWarranty}
              contentContainerStyle={{ paddingBottom: 16 }}
              ListEmptyComponent={
                <Text style={styles.emptyText}>
                  Henüz garanti kaydı yok. Sağ üstteki "+ Ekle" ile ilk ürününü ekle.
                </Text>
              }
            />
          </>
        )}

        {activeTab === 'bills' && (
          <>
            <View style={styles.statsRow}>
              <View style={[styles.statBox, { backgroundColor: '#FEE2E2' }]}>
                <Text style={[styles.statNum, { color: '#B91C1C' }]}>
                  {formatMoney(billStats.unpaidTotal)}
                </Text>
                <Text style={[styles.statLabel, { color: '#991B1B' }]}>
                  Ödenecek ({billStats.unpaidCount})
                </Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: '#DCFCE7' }]}>
                <Text style={[styles.statNum, { color: '#15803D' }]}>
                  {formatMoney(billStats.paidTotal)}
                </Text>
                <Text style={[styles.statLabel, { color: '#166534' }]}>Bu Ay Ödenen</Text>
              </View>
            </View>

            <View style={styles.subTabRow}>
              <TouchableOpacity
                style={[styles.subTabBtn, billSubTab === 'current' && styles.subTabBtnActive]}
                onPress={() => setBillSubTab('current')}
              >
                <Text
                  style={[styles.subTabText, billSubTab === 'current' && styles.subTabTextActive]}
                >
                  Bu Ay ({formatMonthKeyTR(getMonthKey())})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.subTabBtn, billSubTab === 'history' && styles.subTabBtnActive]}
                onPress={() => setBillSubTab('history')}
              >
                <Text
                  style={[styles.subTabText, billSubTab === 'history' && styles.subTabTextActive]}
                >
                  Geçmiş Aylar ({groupedHistory.length})
                </Text>
              </TouchableOpacity>
            </View>

            {billSubTab === 'current' ? (
              <>
                <TouchableOpacity style={styles.resetMonthBtn} onPress={startNewMonth}>
                  <Text style={styles.resetMonthText}>
                    Yeni Ayı Başlat (Ödendi işaretlerini sıfırla, geçmiş saklanır)
                  </Text>
                </TouchableOpacity>
                <FlatList
                  data={bills}
                  keyExtractor={(item) => item.id}
                  renderItem={renderBill}
                  contentContainerStyle={{ paddingBottom: 16 }}
                  ListEmptyComponent={
                    <Text style={styles.emptyText}>
                      Henüz fatura eklenmedi. "+ Ekle" ile elektrik, internet vb. ekleyebilirsin.
                    </Text>
                  }
                />
              </>
            ) : (
              <FlatList
                data={groupedHistory}
                keyExtractor={(item) => item.monthKey}
                renderItem={renderHistoryGroup}
                contentContainerStyle={{ paddingBottom: 16 }}
                ListEmptyComponent={
                  <Text style={styles.emptyText}>Henüz ödenmiş fatura geçmişi yok.</Text>
                }
              />
            )}
          </>
        )}

        {activeTab === 'installments' && (
          <>
            <View style={styles.statsRow}>
              <View style={[styles.statBox, { backgroundColor: '#DBEAFE' }]}>
                <Text style={[styles.statNum, { color: '#1D4ED8' }]}>
                  {formatMoney(installmentStats.monthlyLoad)}
                </Text>
                <Text style={[styles.statLabel, { color: '#1E40AF' }]}>Aylık Taksit Yükü</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: '#F1F5F9' }]}>
                <Text style={styles.statNum}>
                  {formatMoney(installmentStats.totalRemaining)}
                </Text>
                <Text style={styles.statLabel}>Toplam Kalan Borç</Text>
              </View>
            </View>

            <FlatList
              data={installments}
              keyExtractor={(item) => item.id}
              renderItem={renderInstallment}
              contentContainerStyle={{ paddingBottom: 16 }}
              ListEmptyComponent={
                <Text style={styles.emptyText}>
                  Aktif taksit bulunmuyor. "+ Ekle" ile taksitli alışverişlerini takip edebilirsin.
                </Text>
              }
            />
          </>
        )}

        {/* AdMob Banner Alanı */}
        <View style={styles.adPlaceholder}>
          <Text style={styles.adPlaceholderText}>AdMob Banner Alanı</Text>
        </View>
      </View>

      {/* HESAP MODALI (Çıkış Yap + Hesabımı Sil) */}
      <Modal visible={accountModalVisible} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { margin: 16 }]}>
            <Text style={styles.modalTitle}>Hesap Bilgileri</Text>
            <Text style={styles.detailRow}>E-posta: {session.user.email}</Text>
            <Text style={styles.detailRow}>Durum: {syncText}</Text>

            <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut}>
              <Text style={styles.signOutText}>Çıkış Yap</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.deleteAccountBtn} onPress={confirmDeleteAccount}>
              <Text style={styles.deleteAccountText}>Hesabımı ve Verilerimi Kalıcı Sil</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionBtn, styles.cancelBtn, { marginTop: 10 }]}
              onPress={() => setAccountModalVisible(false)}
            >
              <Text style={styles.cancelBtnText}>Kapat</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* EKLEME / DÜZENLEME MODALI */}
      <Modal visible={addModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>
                {activeTab === 'warranty'
                  ? 'Yeni Garanti / Bakım Ekle'
                  : activeTab === 'bills'
                  ? editingBillId
                    ? 'Faturayı Düzenle'
                    : 'Yeni Aylık Fatura Ekle'
                  : 'Yeni Taksit Planı Ekle'}
              </Text>

              {activeTab === 'warranty' && (
                <>
                  <Text style={styles.label}>Ürün veya İş Adı</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Örn: Buzdolabı, Kombi Bakımı"
                    value={wTitle}
                    onChangeText={setWTitle}
                  />

                  <Text style={styles.label}>Kategori</Text>
                  <View style={styles.optionWrap}>
                    {WARRANTY_CATEGORIES.filter((c) => c !== 'Tümü').map((cat) => (
                      <TouchableOpacity
                        key={cat}
                        style={[styles.optBtn, wCategory === cat && styles.optBtnActive]}
                        onPress={() => setWCategory(cat)}
                      >
                        <Text style={[styles.optText, wCategory === cat && styles.optTextActive]}>
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.label}>Fatura / Başlangıç Tarihi (GG.AA.YYYY)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="02.12.2026"
                    value={wStartText}
                    onChangeText={setWStartText}
                  />

                  <Text style={styles.label}>Garanti / Yenileme Süresi</Text>
                  <View style={styles.optionWrap}>
                    {DURATIONS.map((dur) => (
                      <TouchableOpacity
                        key={dur.months}
                        style={[styles.optBtn, wMonths === dur.months && styles.optBtnActive]}
                        onPress={() => setWMonths(dur.months)}
                      >
                        <Text
                          style={[styles.optText, wMonths === dur.months && styles.optTextActive]}
                        >
                          {dur.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.label}>Fatura / Garanti Belgesi Fotoğrafı</Text>
                  <View style={styles.photoBtnRow}>
                    <TouchableOpacity style={styles.photoBtn} onPress={takeWithCamera}>
                      <Text style={styles.photoBtnText}>Kamera ile Çek</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.photoBtn} onPress={pickFromGallery}>
                      <Text style={styles.photoBtnText}>Galeriden Seç</Text>
                    </TouchableOpacity>
                  </View>
                  {wPhotoUri ? (
                    <View style={styles.previewBox}>
                      <Image source={{ uri: wPhotoUri }} style={styles.previewImg} />
                      <TouchableOpacity onPress={() => setWPhotoUri(null)}>
                        <Text style={styles.removePhotoText}>Fotoğrafı Kaldır</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}

                  <Text style={styles.label}>Not (İsteğe Bağlı)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Servis telefonu, mağaza adı vb."
                    value={wNote}
                    onChangeText={setWNote}
                  />
                </>
              )}

              {activeTab === 'bills' && (
                <>
                  <Text style={styles.label}>Fatura / Abonelik Adı</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Örn: Ev Doğalgaz, Netflix"
                    value={bTitle}
                    onChangeText={setBTitle}
                  />

                  <Text style={styles.label}>Tür</Text>
                  <View style={styles.optionWrap}>
                    {BILL_CATEGORIES.map((cat) => (
                      <TouchableOpacity
                        key={cat}
                        style={[styles.optBtn, bCategory === cat && styles.optBtnActive]}
                        onPress={() => setBCategory(cat)}
                      >
                        <Text style={[styles.optText, bCategory === cat && styles.optTextActive]}>
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.label}>Tutar (₺)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Örn: 650"
                    keyboardType="numeric"
                    value={bAmount}
                    onChangeText={setBAmount}
                  />

                  <Text style={styles.label}>Her Ayın Son Ödeme Günü (1-31)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Örn: 15"
                    keyboardType="numeric"
                    value={bDueDay}
                    onChangeText={setBDueDay}
                  />
                </>
              )}

              {activeTab === 'installments' && (
                <>
                  <Text style={styles.label}>Ürün / Harcama Adı</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Örn: Televizyon, Laptop"
                    value={iTitle}
                    onChangeText={setITitle}
                  />

                  <Text style={styles.label}>Aylık Taksit Tutarı (₺)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Örn: 2500"
                    keyboardType="numeric"
                    value={iMonthly}
                    onChangeText={setIMonthly}
                  />

                  <Text style={styles.label}>Toplam Taksit Sayısı</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Örn: 6"
                    keyboardType="numeric"
                    value={iTotal}
                    onChangeText={setITotal}
                  />

                  <Text style={styles.label}>Şimdiye Kadar Ödenen Taksit Sayısı</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Örn: 0"
                    keyboardType="numeric"
                    value={iPaid}
                    onChangeText={setIPaid}
                  />
                </>
              )}

              {errorText ? <Text style={styles.errorText}>{errorText}</Text> : null}

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.cancelBtn]}
                  onPress={() => {
                    setEditingBillId(null);
                    setAddModalVisible(false);
                  }}
                >
                  <Text style={styles.cancelBtnText}>Vazgeç</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.saveBtn]}
                  onPress={handleSave}
                  disabled={savingRecord}
                >
                  {savingRecord ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveBtnText}>Kaydet</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* GARANTİ DETAY & BELGE PAYLAŞMA MODALI */}
      <Modal visible={!!selectedWarranty} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          {selectedWarranty && (
            <ScrollView contentContainerStyle={styles.modalScroll}>
              <View style={styles.modalCard}>
                <Text style={styles.modalTitle}>{selectedWarranty.title}</Text>
                <Text style={styles.detailRow}>Kategori: {selectedWarranty.category}</Text>
                <Text style={styles.detailRow}>
                  Başlangıç: {formatDateTR(selectedWarranty.startDate)}
                </Text>
                <Text style={styles.detailRow}>
                  Bitiş: {formatDateTR(selectedWarranty.endDate)} ({selectedWarranty.durationLabel})
                </Text>
                <Text style={styles.detailRow}>
                  Durum: {getWarrantyStatus(getDaysLeft(selectedWarranty.endDate)).badge}
                </Text>
                {selectedWarranty.note ? (
                  <Text style={styles.detailRow}>Not: {selectedWarranty.note}</Text>
                ) : null}

                {detailPhotoUrl ? (
                  <View style={{ marginTop: 10 }}>
                    <Text style={styles.label}>Ekli Fatura / Garanti Belgesi</Text>
                    <Image
                      source={{ uri: detailPhotoUrl }}
                      style={styles.detailImg}
                      resizeMode="contain"
                    />
                    {selectedWarranty.photoUri ? (
                      <TouchableOpacity
                        style={styles.shareDocBtn}
                        onPress={() => shareWarrantyDoc(selectedWarranty.photoUri)}
                      >
                        <Text style={styles.shareDocText}>Belgeyi Paylaş (WhatsApp / Mail)</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : (
                  <Text style={styles.noPhotoText}>Bu kayda henüz belge fotoğrafı eklenmemiş.</Text>
                )}

                <View style={styles.modalActions}>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.deleteBtn]}
                    onPress={() => deleteWarranty(selectedWarranty)}
                  >
                    <Text style={styles.deleteBtnText}>Kaydı Sil</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.saveBtn]}
                    onPress={() => setSelectedWarranty(null)}
                  >
                    <Text style={styles.saveBtnText}>Kapat</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  centerBox: { justifyContent: 'center', alignItems: 'center' },
  authContainer: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  authCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  authBrand: { fontSize: 24, fontWeight: '700', color: '#0F172A', textAlign: 'center' },
  authSub: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 16,
  },
  authSubmitBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 16,
  },
  authSubmitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  infoText: { color: '#15803D', fontSize: 12, marginTop: 8, fontWeight: '600' },

  container: { flex: 1, paddingHorizontal: 16, paddingTop: 12 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  appTitle: { fontSize: 20, fontWeight: '700', color: '#0F172A' },
  appSubtitle: { fontSize: 11, color: '#64748B', marginTop: 2 },
  accountBtn: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  accountBtnText: { color: '#334155', fontWeight: '700', fontSize: 13 },
  addBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },

  signOutBtn: {
    backgroundColor: '#EFF6FF',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 12,
  },
  signOutText: { color: '#1D4ED8', fontWeight: '700', fontSize: 14 },
  deleteAccountBtn: {
    backgroundColor: '#FEE2E2',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  deleteAccountText: { color: '#DC2626', fontWeight: '700', fontSize: 13 },

  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    padding: 4,
    marginBottom: 12,
  },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#FFFFFF' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  tabTextActive: { color: '#0F172A', fontWeight: '700' },

  subTabRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  subTabBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
  },
  subTabBtnActive: { backgroundColor: '#0F172A' },
  subTabText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  subTabTextActive: { color: '#FFFFFF' },

  resetMonthBtn: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginBottom: 10,
    alignItems: 'center',
  },
  resetMonthText: { fontSize: 11, fontWeight: '600', color: '#1D4ED8' },

  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 8,
    marginBottom: 8,
  },
  historyMonthTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  historyMonthTotal: { fontSize: 15, fontWeight: '700', color: '#15803D' },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
  },
  historyItemTitle: { fontSize: 13, fontWeight: '600', color: '#334155' },
  historyItemSub: { fontSize: 11, color: '#64748B' },
  historyItemAmount: { fontSize: 13, fontWeight: '700', color: '#0F172A' },

  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  statBox: {
    flex: 1,
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  statNum: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  statLabel: { fontSize: 11, color: '#475569', marginTop: 2 },

  searchInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 10,
  },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#E2E8F0',
    marginRight: 8,
    height: 34,
    justifyContent: 'center',
  },
  catChipActive: { backgroundColor: '#0F172A' },
  catChipText: { fontSize: 13, color: '#334155', fontWeight: '600' },
  catChipTextActive: { color: '#FFFFFF' },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardPaid: { opacity: 0.72, backgroundColor: '#F8FAFC' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  strikeText: { textDecorationLine: 'line-through', color: '#64748B' },
  cardSub: { fontSize: 12, color: '#64748B', marginTop: 3 },
  cardFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  cardNote: { fontSize: 12, color: '#475569', flex: 1, paddingRight: 8 },
  docTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  amountText: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 11, fontWeight: '700' },

  progressTrack: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 6,
    overflow: 'hidden',
    marginTop: 10,
  },
  progressFill: { height: '100%', backgroundColor: '#2563EB', borderRadius: 6 },
  remainingLabel: { fontSize: 12, color: '#475569' },

  inlineActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  btnPaid: { backgroundColor: '#DCFCE7' },
  btnUnpaid: { backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE' },
  btnPrimarySmall: { backgroundColor: '#2563EB' },
  smallBtnText: { fontSize: 12, fontWeight: '700' },
  txtPaid: { color: '#15803D' },
  txtUnpaid: { color: '#1D4ED8' },
  smallEditBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  smallEditText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  smallDeleteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
  },
  smallDeleteText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },

  emptyText: { textAlign: 'center', color: '#64748B', marginTop: 32, fontSize: 14, paddingHorizontal: 16 },
  adPlaceholder: {
    height: 50,
    backgroundColor: '#E2E8F0',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  adPlaceholderText: { fontSize: 12, color: '#64748B', fontWeight: '600' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)', justifyContent: 'center' },
  modalScroll: { flexGrow: 1, justifyContent: 'center', padding: 16 },
  modalCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A', marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '600', color: '#475569', marginTop: 8, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#0F172A',
  },
  optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  optBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: '#F1F5F9' },
  optBtnActive: { backgroundColor: '#2563EB' },
  optText: { fontSize: 12, color: '#334155', fontWeight: '600' },
  optTextActive: { color: '#FFFFFF' },

  photoBtnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  photoBtn: {
    flex: 1,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  photoBtnText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  previewBox: { marginTop: 8, alignItems: 'center' },
  previewImg: { width: '100%', height: 140, borderRadius: 8, backgroundColor: '#F1F5F9' },
  removePhotoText: { color: '#DC2626', fontSize: 12, fontWeight: '600', marginTop: 4 },
  detailImg: { width: '100%', height: 220, borderRadius: 10, backgroundColor: '#F1F5F9', marginTop: 4 },
  shareDocBtn: {
    marginTop: 8,
    backgroundColor: '#DCFCE7',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  shareDocText: { color: '#15803D', fontSize: 13, fontWeight: '700' },
  noPhotoText: { fontSize: 12, color: '#94A3B8', marginTop: 8, fontStyle: 'italic' },

  errorText: { color: '#DC2626', fontSize: 12, marginTop: 8 },
  detailRow: { fontSize: 14, color: '#334155', marginBottom: 6 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  actionBtn: { flex: 1, paddingVertical: 11, borderRadius: 10, alignItems: 'center' },
  cancelBtn: { backgroundColor: '#F1F5F9' },
  cancelBtnText: { color: '#334155', fontWeight: '700' },
  saveBtn: { backgroundColor: '#2563EB' },
  saveBtnText: { color: '#FFFFFF', fontWeight: '700' },
  deleteBtn: { backgroundColor: '#FEE2E2' },
  deleteBtnText: { color: '#DC2626', fontWeight: '700' },
});