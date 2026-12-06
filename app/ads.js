import React, { useState } from 'react';
import { View } from 'react-native';
import mobileAds, {
  BannerAd,
  BannerAdSize,
  InterstitialAd,
  AdEventType,
  TestIds,
} from 'react-native-google-mobile-ads';

// Reklam SDK'sını başlat
mobileAds().initialize().catch(() => {});

const BANNER_ID = __DEV__
  ? TestIds.ADAPTIVE_BANNER
  : 'ca-app-pub-1557813503228961/5035848911';

const INTERSTITIAL_ID = __DEV__
  ? TestIds.INTERSTITIAL
  : 'ca-app-pub-1557813503228961/6407981190';

// Geçiş reklamını arka planda hazırla
let interstitialLoaded = false;
let saveCounter = 0;

const interstitial = InterstitialAd.createForAdRequest(INTERSTITIAL_ID);

interstitial.addAdEventListener(AdEventType.LOADED, () => {
  interstitialLoaded = true;
});

interstitial.addAdEventListener(AdEventType.CLOSED, () => {
  interstitialLoaded = false;
  interstitial.load();
});

interstitial.addAdEventListener(AdEventType.ERROR, () => {
  interstitialLoaded = false;
});

interstitial.load();

// Her 3 kayıtta 1 kez tam ekran geçiş reklamı gösterir
export function maybeShowInterstitial() {
  saveCounter += 1;
  if (saveCounter % 3 === 0 && interstitialLoaded) {
    try {
      interstitial.show();
    } catch (e) {}
  }
}

// Ekranın altındaki sabit Banner reklamı
export function AdBanner() {
  const [failed, setFailed] = useState(false);
  if (failed) return null;

  return (
    <View style={{ alignItems: 'center', marginBottom: 4 }}>
      <BannerAd
        unitId={BANNER_ID}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        onAdFailedToLoad={() => setFailed(true)}
      />
    </View>
  );
}