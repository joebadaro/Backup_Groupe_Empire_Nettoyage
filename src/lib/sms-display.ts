/** Display-only attribution and short SMS labels. Never include click IDs/query strings. */
const GOOGLE_CAMPAIGNS: Readonly<Record<string, string>> = Object.freeze({
  "23905300314": "Lavage Tapis",
  "23910181088": "Nettoyage Meubles",
  "23910314552": "Nettoyage Matelas",
  "23914747435": "Nettoyage Plancher Ceramique",
  "23928015543": "Carpet Cleaning",
  "23930990526": "Furniture Cleaning",
  "23931096162": "Tile & Grout Cleaning",
  "23936278955": "Mattress Cleaning",
});

const ROUTES: Readonly<Record<string, string>> = Object.freeze({
  "/": "Accueil",
  "/en": "Accueil (anglais)",
  "/services": "Services",
  "/services/meubles-tissu": "Nettoyage de divans, sofas et fauteuils",
  "/services/tapis": "Nettoyage de tapis",
  "/services/matelas": "Nettoyage de matelas",
  "/services/ceramique": "Nettoyage de tuiles de céramique",
  "/en/services": "Services (anglais)",
  "/demande-estimation": "Demande d’estimation gratuite",
  "/en/estimate-request": "Demande d’estimation gratuite (anglais)",
  "/contact": "Contact",
  "/en/contact": "Contact (anglais)",
  "/promotions": "Promotions",
  "/equipe": "Équipe",
  "/a-propos": "À propos",
});

export function cleanPath(raw: unknown): string {
  if (typeof raw !== "string") return "/";
  const path = raw.split(/[?#]/, 1)[0].replace(/[\r\n\t]/g, "").slice(0, 180);
  return path.startsWith("/") && !path.startsWith("//") ? path : "/";
}
export function cleanLabel(raw: unknown, max = 100): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
}
export function pageDisplayName(path: unknown, ...candidates: unknown[]): string {
  const p = cleanPath(path);
  const known = ROUTES[p.replace(/\/$/, "") || "/"];
  if (known) return known;
  for (const raw of candidates) {
    if (typeof raw !== "string") continue;
    const title = cleanLabel(raw.split("|")[0]);
    if (title && title.toLowerCase() !== "page" && title !== "/") return title;
  }
  const leaf = p.replace(/\/$/, "").split("/").pop() || "";
  return leaf ? cleanLabel(leaf.replace(/-/g, " ")) : "Accueil";
}
function adParams(raw: unknown): { paid: boolean; campaignId: string } {
  if (typeof raw !== "string") return { paid: false, campaignId: "" };
  const i = raw.indexOf("?");
  if (i < 0) return { paid: false, campaignId: "" };
  const p = new URLSearchParams(raw.slice(i + 1).split("#")[0]);
  const paid = ["gclid", "gbraid", "wbraid", "gad_campaignid", "gad_source"].some(k => Boolean(p.get(k)));
  const id = p.get("gad_campaignid") || "";
  return { paid, campaignId: /^\d{1,20}$/.test(id) ? id : "" };
}
export function googleAdSignals(query: string): { googleAds: boolean; googleCampaignId: string } {
  const p = adParams(query);
  return { googleAds: p.paid, googleCampaignId: p.campaignId };
}
function hostOf(ref: unknown): string {
  if (typeof ref !== "string" || !ref) return "";
  try { const u = new URL(ref); return ["http:", "https:"].includes(u.protocol) ? u.hostname.toLowerCase() : ""; }
  catch { return ""; }
}
export function externalReferrerOrigin(ref: string, siteHostname: string): string {
  try {
    const u = new URL(ref);
    if (!["http:", "https:"].includes(u.protocol)) return "";
    if (u.hostname.replace(/^www\./, "") === siteHostname.replace(/^www\./, "")) return "";
    return u.origin;
  } catch { return ""; }
}
export interface TrafficDisplayInput {
  pagePath?: string; googleAds?: boolean; googleCampaignId?: string;
  utmSource?: string; utmMedium?: string; utmCampaign?: string;
  referrer?: string; entryReferrer?: string; isMetaTraffic?: boolean; fbclid?: string;
}
export function classifyTraffic(input: TrafficDisplayInput): { source: string; campaign?: string } {
  const found = adParams(input.pagePath);
  const id = typeof input.googleCampaignId === "string" && /^\d{1,20}$/.test(input.googleCampaignId)
    ? input.googleCampaignId : found.campaignId;
  const src = cleanLabel(input.utmSource, 40).toLowerCase();
  const med = cleanLabel(input.utmMedium, 40).toLowerCase();
  const paid = /^(cpc|ppc|paid|paid_search|paidsearch|paid-social|paid_social|paidsocial|display|cpm|sem)$/.test(med);
  const host = hostOf(input.entryReferrer || input.referrer);
  const isGoogle = /(^|\.)google\.(?:com|ca|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host);
  if (input.googleAds === true || found.paid || (src === "google" && paid)) {
    return { source: "Google Ads", campaign: GOOGLE_CAMPAIGNS[id || ""] || "Non identifiée" };
  }
  const meta = input.isMetaTraffic === true || Boolean(input.fbclid) ||
    /^(facebook|instagram|fb|ig|meta)$/.test(src) ||
    /(^|\.)(facebook\.com|instagram\.com|fb\.com)$/.test(host);
  if (meta) return { source: paid ? "Meta Ads" : "Meta (origine non précisée)" };
  if ((src === "google" && med === "organic") || isGoogle) {
    return { source: "Google organique (probable)" };
  }
  if (src === "google") return { source: "Google (origine non précisée)" };
  if (src === "bing" || /(^|\.)bing\.com$/.test(host)) return { source: paid ? "Bing Ads" : "Bing (recherche probable)" };
  if (src) return { source: paid ? "Autre publicité" : "Autre source" };
  if (host && !/(^|\.)groupenettoyageempire\.com$/.test(host)) return { source: "Autre site référent" };
  return { source: "Direct / origine inconnue" };
}
export function formatVisitEstimateLabel(count: unknown): string {
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 999) return "Inconnue";
  return count === 1 ? "1re visite" : `${count}e visite`;
}
export function deviceLabel(type: unknown): string {
  if (type === "mobile") return "Mobile";
  if (type === "ipad") return "iPad";
  if (type === "tablet") return "Tablette";
  if (type === "desktop") return "Ordinateur";
  return "Inconnu";
}
export function formatTimeToronto(timestamp: Date): string {
  const parts = new Intl.DateTimeFormat("fr-CA", {hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone:"America/Toronto"}).formatToParts(timestamp);
  return `${parts.find(x=>x.type==="hour")?.value ?? "00"} h ${parts.find(x=>x.type==="minute")?.value ?? "00"}`;
}
export interface NotificationFields extends TrafficDisplayInput {
  eventLabel: string; pageTitle?: string; pageLabel?: string; serviceName?: string;
  entryPath?: string; entryLabel?: string; city?: string; deviceType?: string;
  visitCount?: number; videoTitle?: string; time: string; clientName?: string;
}
export function formatNotification(p: NotificationFields): string {
  const page = pageDisplayName(p.pagePath, p.serviceName,p.pageLabel,p.pageTitle);
  const traffic = classifyTraffic(p);
  const city = cleanLabel(p.city, 80) || "Inconnue";
  const client = cleanLabel(p.clientName, 60);
  const title = cleanLabel(p.eventLabel);
  const lines = [title, `Ville estimée : ${city}`, `Page : ${page}`];
  if (p.entryPath && cleanPath(p.entryPath) !== cleanPath(p.pagePath)) {
    lines.push(`Page d’entrée : ${pageDisplayName(p.entryPath,p.entryLabel)}`);
  }
  lines.push(`Source : ${traffic.source}`);
  if (traffic.campaign) lines.push(`Campagne : ${traffic.campaign}`);
  if (p.videoTitle) lines.push(`Vidéo : ${cleanLabel(p.videoTitle)}`);
  lines.push(`Appareil : ${deviceLabel(p.deviceType)}`,`Visite estimée : ${formatVisitEstimateLabel(p.visitCount)}`);
  if (client) lines.push(`Client : ${client}`);
  lines.push(`Heure : ${p.time}`);
  return lines.join("\n");
}
