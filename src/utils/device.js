/**
 * Rilevamento dispositivo e adattamento layout (phone / tablet / desktop).
 */
export function detectDevice() {
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isMobileUA = isIOS || isAndroid || /Mobile/i.test(ua);
  const touch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
  const w = Math.min(window.innerWidth || screen.width, window.innerHeight || screen.height);
  const long = Math.max(window.innerWidth || screen.width, window.innerHeight || screen.height);
  // Tablet: schermo largo + touch (o UA tablet)
  const isTablet =
    (/iPad/.test(ua) || (isIOS && w >= 600) || (isAndroid && !/Mobile/i.test(ua)) || (touch && w >= 600 && w < 1100)) &&
    w >= 600;
  const isPhone = (isMobileUA || touch) && w < 600;
  const isDesktop = !isPhone && !isTablet;
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.navigator.standalone === true ||
    (document.referrer || '').includes('android-app://');
  const orientation =
    (window.screen?.orientation?.type || '').startsWith('portrait') || window.innerHeight >= window.innerWidth
      ? 'portrait'
      : 'landscape';
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const hover = window.matchMedia('(hover: hover)').matches;

  let label = 'Desktop';
  let icon = '💻';
  if (isIOS && isTablet) {
    label = 'iPad';
    icon = '📱';
  } else if (isIOS) {
    label = 'iPhone';
    icon = '📱';
  } else if (isAndroid && isTablet) {
    label = 'Android tablet';
    icon = '📱';
  } else if (isAndroid) {
    label = 'Android';
    icon = '📱';
  } else if (isPhone) {
    label = 'Smartphone';
    icon = '📱';
  } else if (isTablet) {
    label = 'Tablet';
    icon = '📱';
  }
  if (isStandalone) label += ' · App installata';

  return {
    isIOS,
    isAndroid,
    isMobile: isPhone || isTablet,
    isPhone,
    isTablet,
    isDesktop,
    isStandalone,
    touch,
    coarse,
    hover,
    orientation,
    dpr,
    width: window.innerWidth,
    height: window.innerHeight,
    shortSide: w,
    longSide: long,
    label,
    icon,
    ua,
  };
}

/** Applica classi e data-* su <body> + CSS variables */
export function applyDeviceClasses(d = detectDevice()) {
  const b = document.body;
  b.dataset.device = d.isIOS ? 'ios' : d.isAndroid ? 'android' : d.isPhone ? 'phone' : d.isTablet ? 'tablet' : 'desktop';
  b.dataset.form = d.isPhone ? 'phone' : d.isTablet ? 'tablet' : 'desktop';
  b.dataset.orientation = d.orientation;
  b.dataset.installed = d.isStandalone ? '1' : '0';
  b.dataset.touch = d.touch ? '1' : '0';
  b.classList.toggle('is-phone', !!d.isPhone);
  b.classList.toggle('is-tablet', !!d.isTablet);
  b.classList.toggle('is-desktop', !!d.isDesktop);
  b.classList.toggle('is-ios', !!d.isIOS);
  b.classList.toggle('is-android', !!d.isAndroid);
  b.classList.toggle('is-standalone', !!d.isStandalone);
  b.classList.toggle('is-touch', !!d.touch);
  // variabili utili al layout
  const root = document.documentElement;
  root.style.setProperty('--vvh', `${window.innerHeight * 0.01}px`);
  root.style.setProperty('--device-dpr', String(d.dpr));
  root.style.setProperty('--safe-top', 'env(safe-area-inset-top, 0px)');
  root.style.setProperty('--safe-bottom', 'env(safe-area-inset-bottom, 0px)');
  return d;
}

export function watchDevice(onChange) {
  const fire = () => onChange(applyDeviceClasses());
  window.addEventListener('resize', fire, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(fire, 120), { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fire, { passive: true });
  }
  return fire;
}
