/**
 * Contexte trafic / page partagé pour les beacons SMS (client uniquement).
 * Indépendant du Meta Pixel.
 */

import { classifyTraffic, cleanPath, externalReferrerOrigin, googleAdSignals, pageDisplayName } from "../lib/sms-display";

const K_UTM = "empire_vit_utm_v1";
const K_FBCLID = "empire_meta_fbclid_v1";
const K_ATTRIBUTION = "empire_sms_attribution_v1";

interface AttributionContext { googleAds: boolean; googleCampaignId: string; entryReferrer: string; entryPath: string; entryLabel: string; }
let attributionFallback: AttributionContext | undefined;
function getAttribution(): AttributionContext | undefined {
  try { const raw = sessionStorage.getItem(K_ATTRIBUTION); if (raw) return JSON.parse(raw); } catch { /* ignore */ }
  return attributionFallback;
}
function captureAttribution(): boolean {
  const signals = googleAdSignals(location.search);
  const ref = externalReferrerOrigin(document.referrer || "", location.hostname);
  const params = new URLSearchParams(location.search);
  const explicit = signals.googleAds || Boolean(params.get("utm_source") || params.get("utm_medium") || params.get("fbclid"));
  const previous = getAttribution();
  // Retain the acquisition source across internal navigation. Refresh on a newly tagged or external entry.
  if (previous && !explicit && (!ref || ref === previous.entryReferrer)) return false;
  if (previous) {
    try { sessionStorage.removeItem(K_UTM); sessionStorage.removeItem(K_FBCLID); } catch { /* ignore */ }
  }
  const context: AttributionContext = { ...signals, entryReferrer: ref, entryPath: cleanPath(location.pathname), entryLabel: pageDisplayName(location.pathname, getPageLabel()) };
  attributionFallback = context;
  try { sessionStorage.setItem(K_ATTRIBUTION, JSON.stringify(context)); } catch { /* ignore */ }
  return true;
}

export interface SmsTrafficContext {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  fbclid: string;
  isMetaTraffic: boolean;
  googleAds: boolean;
  googleCampaignId: string;
  entryReferrer: string;
  entryPath: string;
  entryLabel: string;
}

export function captureSmsTrafficParams(): void {
  const newEntry = captureAttribution();
  try {
    const params = new URLSearchParams(location.search);
    const fbclid = params.get("fbclid") || "";
    if (fbclid) sessionStorage.setItem(K_FBCLID, fbclid);

    if (!newEntry && sessionStorage.getItem(K_UTM)) return;
    const utmSource = params.get("utm_source") || "";
    const utmMedium = params.get("utm_medium") || "";
    const utmCampaign = params.get("utm_campaign") || "";
    if (utmSource || utmMedium || utmCampaign || fbclid || googleAdSignals(location.search).googleAds) {
      sessionStorage.setItem(
        K_UTM,
        JSON.stringify({ utmSource, utmMedium, utmCampaign }),
      );
    }
  } catch {
    /* ignore */
  }
}

export function readSmsTrafficContext(): SmsTrafficContext {
  let utmSource = "";
  let utmMedium = "";
  let utmCampaign = "";
  try {
    const raw = sessionStorage.getItem(K_UTM);
    if (raw) {
      const p = JSON.parse(raw) as {
        utmSource?: string;
        utmMedium?: string;
        utmCampaign?: string;
      };
      utmSource = p.utmSource || "";
      utmMedium = p.utmMedium || "";
      utmCampaign = p.utmCampaign || "";
    }
  } catch {
    /* ignore */
  }
  const fbclid = (() => {
    try {
      return sessionStorage.getItem(K_FBCLID) || "";
    } catch {
      return "";
    }
  })();

  const attribution = getAttribution() || { ...googleAdSignals(location.search), entryReferrer: externalReferrerOrigin(document.referrer || "", location.hostname), entryPath: cleanPath(location.pathname), entryLabel: pageDisplayName(location.pathname, getPageLabel()) };
  return { utmSource, utmMedium, utmCampaign, fbclid, isMetaTraffic: detectMetaTraffic(utmSource, utmMedium, fbclid), ...attribution };
}

function detectMetaTraffic(
  utmSource: string,
  utmMedium: string,
  fbclid: string,
): boolean {
  if (fbclid) return true;
  const src = utmSource.toLowerCase();
  const med = utmMedium.toLowerCase();
  if (
    src.includes("facebook") ||
    src.includes("instagram") ||
    src === "fb" ||
    src === "ig"
  ) {
    return true;
  }
  if (med.includes("facebook") || med.includes("instagram")) return true;
  const ref = (document.referrer || "").toLowerCase();
  if (ref.includes("facebook.com") || ref.includes("instagram.com")) return true;
  if (isMetaInAppBrowser()) return true;
  return false;
}

export function isMetaInAppBrowser(): boolean {
  const ua = navigator.userAgent || "";
  const u = ua.toLowerCase();
  if (u.includes("fban/") || u.includes("fbav/") || u.includes("fb_iab")) return true;
  if (u.includes("fbios") || u.includes("[fb")) return true;
  if (u.includes("instagram") && !u.includes("externalhit")) {
    if (/iphone|ipad|android/i.test(ua)) return true;
  }
  return false;
}

export function isLikelyAutomatedClient(): boolean {
  if (navigator.webdriver) return true;
  if (document.visibilityState === "hidden") return true;
  const ua = (navigator.userAgent || "").toLowerCase();
  if (
    ua.includes("headless") ||
    ua.includes("lighthouse") ||
    ua.includes("facebookexternalhit") ||
    ua.includes("facebot")
  ) {
    return true;
  }
  return false;
}

export function isMetaRealVisitor(): boolean {
  const traffic = readSmsTrafficContext();
  if (!traffic.isMetaTraffic) return false;
  if (isMetaInAppBrowser()) return true;
  if (traffic.fbclid) return true;
  const src = traffic.utmSource.toLowerCase();
  const med = traffic.utmMedium.toLowerCase();
  if (
    src.includes("facebook") ||
    src.includes("instagram") ||
    src === "fb" ||
    src === "ig" ||
    med.includes("facebook") ||
    med.includes("instagram")
  ) {
    return true;
  }
  const ref = (document.referrer || "").toLowerCase();
  if (ref.includes("facebook.com") || ref.includes("instagram.com")) return true;
  return false;
}

export function isQuickHumanPageView(): boolean {
  return !isLikelyAutomatedClient();
}

export function formatTrafficSource(
  utmSource?: string,
  utmMedium?: string,
  referrer?: string,
): string {
  const traffic = readSmsTrafficContext();
  return classifyTraffic({ ...traffic, utmSource: utmSource ?? traffic.utmSource, utmMedium: utmMedium ?? traffic.utmMedium, referrer: referrer ?? document.referrer }).source;
}

export type SmsDeviceType = "mobile" | "desktop" | "ipad" | "tablet" | "unknown";
export function getSmsDeviceType(): SmsDeviceType {
  const ua = navigator.userAgent || "";
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "ipad";
  if (/Tablet|Android(?!.*Mobile)|Silk|Kindle/i.test(ua)) return "tablet";
  if (/Android|iPhone|iPod|Mobile|IEMobile|Opera Mini/i.test(ua)) return "mobile";
  return ua ? "desktop" : "unknown";
}

function cleanPageTitle(): string {
  let t = document.title || "";
  const pipe = t.indexOf("|");
  if (pipe > 0) t = t.slice(0, pipe).trim();
  return t.trim() || location.pathname || "Page";
}

export function getServiceFromPage(): string {
  const vit = document.querySelector("[data-vit-service-name]");
  const fromAttr = vit?.getAttribute("data-vit-service-name")?.trim();
  if (fromAttr) return fromAttr.slice(0, 120);
  return "";
}

export function getPageLabel(): string {
  const path = location.pathname.replace(/\/$/, "") || "/";
  const service = getServiceFromPage();
  if (service) return service;

  const labels: Record<string, string> = {
    "/": "Accueil",
    "/services": "Services",
    "/equipements": "Équipements",
    "/realisations": "Réalisations",
    "/equipe": "Équipe",
    "/a-propos": "À propos",
    "/conseils": "Conseils",
    "/produits": "Produits",
    "/contact": "Contact",
    "/demande-estimation": "Demande d'estimation gratuite",
    "/en": "Home",
    "/en/services": "Services",
    "/en/equipment": "Equipment",
    "/en/projects": "Projects",
    "/en/team": "Team",
    "/en/about": "About",
    "/en/tips": "Tips",
    "/en/products": "Products",
    "/en/contact": "Contact",
    "/en/estimate-request": "Free estimate request",
  };

  if (labels[path]) return labels[path];
  if (path.startsWith("/services/") || path.startsWith("/en/services/")) {
    return cleanPageTitle();
  }
  if (
    path.includes("-nettoyage-") ||
    path.includes("-cleaning-") ||
    /\/(montreal|laval|longueuil|quebec|gatineau|sherbrooke|trois-rivieres)/i.test(path)
  ) {
    return cleanPageTitle();
  }
  return cleanPageTitle();
}

export function trafficFieldsForPayload(): Record<string, unknown> {
  const t = readSmsTrafficContext();
  return {
    utmSource: t.utmSource,
    utmMedium: t.utmMedium,
    utmCampaign: t.utmCampaign,
    fbclid: t.fbclid,
    googleAds: t.googleAds,
    googleCampaignId: t.googleCampaignId,
    entryReferrer: t.entryReferrer,
    entryPath: t.entryPath,
    entryLabel: t.entryLabel,
    isMetaTraffic: t.isMetaTraffic,
    referrer: (document.referrer || "").slice(0, 300),
    trafficSource: formatTrafficSource(),
  };
}
