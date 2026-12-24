"use server";

import { PAGE_TOP_STYLES, type PageTopStyle } from "@/lib/site-theme";
import {
  cleanAnnouncementHref,
  MAX_ANNOUNCEMENT_HREF,
  MAX_ANNOUNCEMENT_LINE,
  MAX_ANNOUNCEMENT_LINK_LABEL,
  MAX_ANNOUNCEMENT_TITLE,
} from "@/lib/announcement";
import { changedWalkWording, MAX_WALK_WORDING, parseWalkWording } from "@/lib/walk-wording";
import { z } from "zod";
import { parseTabStyle } from "@/lib/tab-style";
import { WALK_PAGE_CHOICE_TAG } from "@/lib/walk-page-choice";
import { extractWalkDesignCopy } from "@/lib/walk-design-copy";
import {
  splitWalkPageChoice,
  parseWalkPageSections,
  serializeWalkPageSections,
} from "@/lib/walk-page-sections";
import { guardArgs, guardForm } from "@/lib/safe-action";

import { parseTextSize } from "@/lib/text-sizes";
import { revalidatePath, revalidateTag } from "@/lib/revalidate";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { actorStillOwner } from "@/lib/site-owner";
import {
  parseTestimonialsSectionEyebrow,
  parseTestimonialsSectionIntro,
  parseTestimonialsSectionTitle,
} from "@/lib/testimonials";
import { parseFaqSectionIntro, parseFaqSectionTitle } from "@/lib/faqs";
import {
  MAX_ABOUT_LIST_ITEM,
  MAX_ABOUT_LIST_ITEMS,
  MAX_ABOUT_RULES,
  MAX_ABOUT_SECTION_HEADING,
  parseAboutList,
  parseAboutRules,
  parseAboutSectionHeading,
  parseHowThisStartedBody,
  parseHowThisStartedEyebrow,
  parseHowThisStartedTeaser,
  parseHowThisStartedTitle,
  serializeAboutList,
  serializeAboutRules,
} from "@/lib/homepage-copy";
import { SITE_SETTING_ID, DEFAULT_PRIMARY_COLOR } from "@/lib/theme";
import { parseSiteFont } from "@/lib/site-font";
import { HOMEPAGE_CACHE_TAG } from "@/lib/homepage-cache";
import { parseContactEmail } from "@/lib/contact";
import {
  DEFAULT_COOKIE_CONSENT_VARIANT,
  parseCookieConsentVariant,
} from "@/lib/cookie-consent-variant";
import { parseFacebookGroupUrl, parseSiteName, parseSiteTagline } from "@/lib/site-branding";
import { MAX_MONTHLY_CLOCK_IN_GOAL } from "@/lib/walk-game";
import { MAX_RETENTION_DAYS, parseRetentionDays } from "@/lib/walk-retention";
import { readImageDimensions } from "@/lib/image-dimensions";
import { MAX_WALK_ESSENTIALS, parseEssentialList } from "@/lib/walk-essentials";
import {
  type ActionResult,
  logActionError,
  ownerDenied,
  permissionDenied,
  readOptionalImage,
  revalidateHomepage,
} from "./shared";

/** Site-wide switch for /progress (see getProgressEnabled) — off 404s the
 * page for everyone, organisers included, not just members. */
async function updateProgressEnabledWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const enabled = String(formData.get("progressEnabled") ?? "") === "on";

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        progressEnabled: enabled,
      },
      update: { progressEnabled: enabled },
    });
  } catch (err) {
    return logActionError("updateProgressEnabled", err, "Could not save that setting. Try again.");
  }

  // Not homepage-tagged (Progress isn't part of the homepage) — just the
  // nav (every page, via the root layout) and Progress itself.
  revalidatePath("/", "layout");
  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/progress");
  revalidatePath("/admin/settings");
  return {
    ok: true,
    message: enabled ? "Progress is back on for everyone." : "Progress is now off for everyone.",
  };
}

/** Site-wide switch for stories (see getStoriesEnabled). */
async function updateStoriesEnabledWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const enabled = String(formData.get("storiesEnabled") ?? "") === "on";

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        storiesEnabled: enabled,
      },
      update: { storiesEnabled: enabled },
    });
  } catch (err) {
    return logActionError("updateStoriesEnabled", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/walks");
  revalidatePath("/admin/walks");
  revalidatePath("/admin/settings/behaviour");
  return { ok: true, message: enabled ? "Stories are on." : "Stories are off for everyone." };
}

/** Toggles whether promoting a member to organiser sends an invite email
 * (taking effect only once accepted) instead of promoting immediately. */
async function updateOrganiserInviteRequiredWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const enabled = String(formData.get("organiserInviteRequired") ?? "") === "on";

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        organiserInviteRequired: enabled,
      },
      update: { organiserInviteRequired: enabled },
    });
  } catch (err) {
    return logActionError(
      "updateOrganiserInviteRequired",
      err,
      "Could not save that setting. Try again.",
    );
  }

  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/behaviour");
  return {
    ok: true,
    message: enabled
      ? "Promoting a member now sends them an invite to accept first."
      : "Promoting a member now takes effect immediately again.",
  };
}

/** Toggles whether clock-in requires an emergency contact name and phone. */
async function updateEmergencyContactRequiredWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const enabled = String(formData.get("emergencyContactRequired") ?? "") === "on";

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        emergencyContactRequired: enabled,
      },
      update: { emergencyContactRequired: enabled },
    });
  } catch (err) {
    return logActionError(
      "updateEmergencyContactRequired",
      err,
      "Could not save that setting. Try again.",
    );
  }

  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/behaviour");
  return {
    ok: true,
    message: enabled
      ? "Members now need an emergency contact before they can clock in."
      : "An emergency contact is optional at clock-in again.",
  };
}

/** Days a cancelled, unreopened walk is kept before the daily cron deletes
 * it — blank turns auto-delete off. A flagged (retentionLocked) walk is
 * kept regardless of this setting; see the walk's own page. */
async function updateCancelledWalkRetentionDaysWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  // Same gate as the Data retention settings page (permCacheReset) — not
  // Display. An organiser with branding access alone must not change
  // auto-delete windows.
  if (!admin.permCacheReset) return permissionDenied("permCacheReset");
  if (!(await actorStillOwner(admin.id))) return ownerDenied("change cancelled-walk retention");
  const parsed = parseRetentionDays(String(formData.get("cancelledWalkRetentionDays") ?? ""));
  if (parsed === "invalid") {
    return {
      ok: false,
      error: `Enter a whole number of days from 1 to ${MAX_RETENTION_DAYS.toLocaleString("en-GB")}, or leave it blank to turn auto-delete off.`,
    };
  }

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        cancelledWalkRetentionDays: parsed,
      },
      update: { cancelledWalkRetentionDays: parsed },
    });
  } catch (err) {
    return logActionError(
      "updateCancelledWalkRetentionDays",
      err,
      "Could not save that setting. Try again.",
    );
  }

  revalidatePath("/walks");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/retention");
  return {
    ok: true,
    message: parsed
      ? `Cancelled walks are deleted automatically after ${parsed.toLocaleString("en-GB")} ${parsed === 1 ? "day" : "days"}.`
      : "Cancelled walks are no longer deleted automatically.",
  };
}

/** Days an accident report is kept (from when it was logged) before the
 * daily cron deletes it — blank (the default) turns auto-delete off. A
 * flagged (retentionLocked) report is kept regardless; see the report
 * itself in Reports. */
async function updateAccidentReportRetentionDaysWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  // Same gate as the Data retention settings page (permCacheReset) — not
  // Display. An organiser with branding access alone must not change
  // auto-delete windows.
  if (!admin.permCacheReset) return permissionDenied("permCacheReset");
  if (!(await actorStillOwner(admin.id))) return ownerDenied("change accident-report retention");
  const parsed = parseRetentionDays(String(formData.get("accidentReportRetentionDays") ?? ""));
  if (parsed === "invalid") {
    return {
      ok: false,
      error: `Enter a whole number of days from 1 to ${MAX_RETENTION_DAYS.toLocaleString("en-GB")}, or leave it blank to turn auto-delete off.`,
    };
  }

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        accidentReportRetentionDays: parsed,
      },
      update: { accidentReportRetentionDays: parsed },
    });
  } catch (err) {
    return logActionError(
      "updateAccidentReportRetentionDays",
      err,
      "Could not save that setting. Try again.",
    );
  }

  revalidatePath("/admin/reports");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/retention");
  return {
    ok: true,
    message: parsed
      ? `Accident reports are deleted automatically ${parsed.toLocaleString("en-GB")} ${parsed === 1 ? "day" : "days"} after they're logged.`
      : "Accident reports are no longer deleted automatically.",
  };
}

/** Saves the three committee mailboxes the Contact us form sends to
 * (Chair, Treasurer, Secretary). */
async function updateContactAddressesWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const chair = parseContactEmail(String(formData.get("contactChairEmail") ?? ""));
  const treasurer = parseContactEmail(String(formData.get("contactTreasurerEmail") ?? ""));
  const secretary = parseContactEmail(String(formData.get("contactSecretaryEmail") ?? ""));
  if (chair === "invalid") return { ok: false, error: "Enter a valid Chair email address." };
  if (treasurer === "invalid") return { ok: false, error: "Enter a valid Treasurer email address." };
  if (secretary === "invalid") return { ok: false, error: "Enter a valid Secretary email address." };

  const data = {
    contactChairEmail: chair,
    contactTreasurerEmail: treasurer,
    contactSecretaryEmail: secretary,
  };
  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: { id: SITE_SETTING_ID, primaryColor: DEFAULT_PRIMARY_COLOR, ...data },
      update: data,
    });
  } catch (err) {
    return logActionError("updateContactAddresses", err, "Could not save that setting. Try again.");
  }

  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/behaviour");
  return { ok: true, message: "Contact form addresses saved." };
}

async function updateScrollToTopEnabledWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const enabled = String(formData.get("scrollToTopEnabled") ?? "") === "on";

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        scrollToTopEnabled: enabled,
      },
      update: { scrollToTopEnabled: enabled },
    });
  } catch (err) {
    return logActionError("updateScrollToTopEnabled", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/behaviour");
  return { ok: true, message: enabled ? "Back to top is on." : "Back to top is off." };
}

/** Homepage join strip ("New here? Come for a walk…") on or off. */
async function updateAnnouncementBannerWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const enabled = String(formData.get("announcementEnabled") ?? "") === "on";

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        announcementEnabled: enabled,
      },
      update: { announcementEnabled: enabled },
    });
  } catch (err) {
    return logActionError("updateAnnouncementBanner", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings/behaviour");
  return { ok: true, message: enabled ? "Join bar is showing." : "Join bar is hidden." };
}

/** The join bar's own words and link (empty title: the usual join wording). */
async function updateAnnouncementCopyWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const read = (key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);
  const title = read("announcementTitle", MAX_ANNOUNCEMENT_TITLE);
  const line = read("announcementLine", MAX_ANNOUNCEMENT_LINE);
  const linkLabel = read("announcementLinkLabel", MAX_ANNOUNCEMENT_LINK_LABEL);
  const rawHref = read("announcementHref", MAX_ANNOUNCEMENT_HREF);
  const href = rawHref ? cleanAnnouncementHref(rawHref) : "";
  if (href === null) {
    return { ok: false, error: "Enter a page on the site (starting with /) or a full web address (https://…)." };
  }
  const announcementText = title ? JSON.stringify({ title, line, linkLabel }) : "";
  const announcementLink = title ? href : "";

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: { id: SITE_SETTING_ID, primaryColor: DEFAULT_PRIMARY_COLOR, announcementText, announcementLink },
      update: { announcementText, announcementLink },
    });
  } catch (err) {
    return logActionError("updateAnnouncementCopy", err, "Could not save the join bar. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings/behaviour");
  return { ok: true, message: title ? "Join bar wording saved." : "Join bar is back to its usual wording." };
}

async function updateMobileNavWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const style = String(formData.get("mobileNav") ?? "") === "menu" ? "menu" : "bottom";

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: { id: SITE_SETTING_ID, primaryColor: DEFAULT_PRIMARY_COLOR, mobileNav: style },
      update: { mobileNav: style },
    });
  } catch (err) {
    return logActionError("updateMobileNav", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings/behaviour");
  return {
    ok: true,
    message: style === "menu" ? "Phones now use the ☰ menu." : "Phones now use the bottom bar.",
  };
}

/** Christmas snow over the whole site, on or off. */
async function updateSnowEnabledWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const enabled = String(formData.get("snowEnabled") ?? "") === "on";

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: { id: SITE_SETTING_ID, primaryColor: DEFAULT_PRIMARY_COLOR, snowEnabled: enabled },
      update: { snowEnabled: enabled },
    });
  } catch (err) {
    return logActionError("updateSnowEnabled", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings/behaviour");
  return { ok: true, message: enabled ? "Let it snow! Snow is on." : "Snow is off." };
}

async function updateFooterWordmarkMobileWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const enabled = String(formData.get("footerWordmarkMobile") ?? "") === "on";

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: { id: SITE_SETTING_ID, primaryColor: DEFAULT_PRIMARY_COLOR, footerWordmarkMobile: enabled },
      update: { footerWordmarkMobile: enabled },
    });
  } catch (err) {
    return logActionError("updateFooterWordmarkMobile", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings/behaviour");
  return { ok: true, message: enabled ? "Footer name shows on phones too." : "Footer name is hidden on phones." };
}

async function updateFooterWordmarkEnabledWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const enabled = String(formData.get("footerWordmarkEnabled") ?? "") === "on";

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        footerWordmarkEnabled: enabled,
      },
      update: { footerWordmarkEnabled: enabled },
    });
  } catch (err) {
    return logActionError("updateFooterWordmarkEnabled", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/behaviour");
  return { ok: true, message: enabled ? "Footer name is on." : "Footer name is off." };
}

async function updateSiteFontWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const font = parseSiteFont(String(formData.get("siteFont") ?? ""));
  if (!font) {
    return { ok: false, error: "Choose a site font." };
  }

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        scrollToTopEnabled: true,
        siteFont: font,
      },
      update: { siteFont: font },
    });
  } catch (err) {
    return logActionError("updateSiteFont", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/branding");
  return { ok: true, message: "Site font saved. The whole website is using it now." };
}

/** Settings → Branding → Page tops: the band at the top of a page, for everyone. */
async function updatePageTopStyleWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const asked = String(formData.get("pageTopStyle") ?? "");
  const style = PAGE_TOP_STYLES.includes(asked as PageTopStyle) ? (asked as PageTopStyle) : "plain";

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: { id: SITE_SETTING_ID, primaryColor: DEFAULT_PRIMARY_COLOR, pageTopStyle: style },
      update: { pageTopStyle: style },
    });
  } catch (err) {
    return logActionError("updatePageTopStyle", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings/branding");
  return { ok: true, message: "Page tops updated." };
}

async function updateTextSizesWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const headline = parseTextSize("headline", formData.get("headline"));
  const section = parseTextSize("section", formData.get("section"));
  const intro = parseTextSize("intro", formData.get("intro"));
  const body = parseTextSize("body", formData.get("body"));
  if (headline === null || section === null || intro === null || body === null) {
    return { ok: false, error: "Choose a size for each option." };
  }
  const sizes = { textHeadlinePx: headline, textSectionPx: section, textIntroPx: intro, textBodyPx: body };

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        scrollToTopEnabled: true,
        ...sizes,
      },
      update: sizes,
    });
  } catch (err) {
    return logActionError("updateTextSizes", err, "Could not save text sizes. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/branding");
  return { ok: true, message: "Text sizes saved. The whole website is using them now." };
}

async function updateCookieConsentVariantWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const variant = parseCookieConsentVariant(String(formData.get("cookieConsentVariant") ?? ""));
  if (!variant) {
    return { ok: false, error: "Choose a cookie notice layout." };
  }

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        scrollToTopEnabled: true,
        cookieConsentVariant: variant,
      },
      update: { cookieConsentVariant: variant },
    });
  } catch (err) {
    return logActionError("updateCookieConsentVariant", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/behaviour");
  return {
    ok: true,
    message:
      variant === "default"
        ? "Cookie notice set to the full layout."
        : variant === "mini"
          ? "Cookie notice set to the mini layout."
          : "Cookie notice set to the compact layout.",
  };
}

async function updateSiteBrandingWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const siteName = parseSiteName(String(formData.get("siteName") ?? ""));
  const siteTagline = parseSiteTagline(String(formData.get("siteTagline") ?? ""));
  if (siteName === "invalid") {
    return { ok: false, error: "Give the site a name of 2–80 characters." };
  }
  if (siteTagline === "invalid") {
    return { ok: false, error: "Give a short tagline of 8–220 characters." };
  }

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        scrollToTopEnabled: true,
        cookieConsentVariant: DEFAULT_COOKIE_CONSENT_VARIANT,
        siteName,
        siteTagline,
      },
      update: { siteName, siteTagline },
    });
  } catch (err) {
    return logActionError("updateSiteBranding", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/branding");
  return { ok: true, message: "Site name and tagline saved." };
}

async function updateFacebookGroupUrlWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const facebookGroupUrl = parseFacebookGroupUrl(String(formData.get("facebookGroupUrl") ?? ""));
  if (facebookGroupUrl === "invalid") {
    return {
      ok: false,
      error: "Enter a full https Facebook group link, or leave it blank to hide the link.",
    };
  }

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        scrollToTopEnabled: true,
        cookieConsentVariant: DEFAULT_COOKIE_CONSENT_VARIANT,
        facebookGroupUrl,
      },
      update: { facebookGroupUrl },
    });
  } catch (err) {
    return logActionError("updateFacebookGroupUrl", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/branding");
  return {
    ok: true,
    message: facebookGroupUrl
      ? "Facebook group link saved."
      : "Facebook group link hidden.",
  };
}

async function updateFaqSectionCopyWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const faqSectionTitle = parseFaqSectionTitle(String(formData.get("faqSectionTitle") ?? ""));
  const faqSectionIntro = parseFaqSectionIntro(String(formData.get("faqSectionIntro") ?? ""));
  if (faqSectionTitle === "invalid") {
    return { ok: false, error: "Give the FAQs a heading of 2–80 characters." };
  }
  if (faqSectionIntro === "invalid") {
    return { ok: false, error: "Give a short intro of 8–280 characters." };
  }

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        scrollToTopEnabled: true,
        cookieConsentVariant: DEFAULT_COOKIE_CONSENT_VARIANT,
        faqSectionTitle,
        faqSectionIntro,
      },
      update: { faqSectionTitle, faqSectionIntro },
    });
  } catch (err) {
    return logActionError("updateFaqSectionCopy", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/faqs");
  return { ok: true, message: "FAQ heading and intro saved." };
}

async function updateTestimonialsSectionCopyWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const testimonialsSectionEyebrow = parseTestimonialsSectionEyebrow(
    String(formData.get("testimonialsSectionEyebrow") ?? ""),
  );
  const testimonialsSectionTitle = parseTestimonialsSectionTitle(
    String(formData.get("testimonialsSectionTitle") ?? ""),
  );
  const testimonialsSectionIntro = parseTestimonialsSectionIntro(
    String(formData.get("testimonialsSectionIntro") ?? ""),
  );
  if (testimonialsSectionEyebrow === "invalid") {
    return { ok: false, error: "Keep the eyebrow under 80 characters, or leave it blank." };
  }
  if (testimonialsSectionTitle === "invalid") {
    return { ok: false, error: "Give testimonials a heading of 2–80 characters." };
  }
  if (testimonialsSectionIntro === "invalid") {
    return { ok: false, error: "Give a short intro of 8–280 characters." };
  }

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        scrollToTopEnabled: true,
        cookieConsentVariant: DEFAULT_COOKIE_CONSENT_VARIANT,
        testimonialsSectionEyebrow,
        testimonialsSectionTitle,
        testimonialsSectionIntro,
      },
      update: { testimonialsSectionEyebrow, testimonialsSectionTitle, testimonialsSectionIntro },
    });
  } catch (err) {
    return logActionError(
      "updateTestimonialsSectionCopy",
      err,
      "Could not save that setting. Try again.",
    );
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/testimonials");
  return { ok: true, message: "Testimonials heading and intro saved." };
}

async function updateHowThisStartedCopyWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const howThisStartedTitle = parseHowThisStartedTitle(
    String(formData.get("howThisStartedTitle") ?? ""),
  );
  const howThisStartedEyebrow = parseHowThisStartedEyebrow(
    String(formData.get("howThisStartedEyebrow") ?? ""),
  );
  const howThisStartedTeaser = parseHowThisStartedTeaser(
    String(formData.get("howThisStartedTeaser") ?? ""),
  );
  const howThisStartedBody = parseHowThisStartedBody(
    String(formData.get("howThisStartedBody") ?? ""),
  );
  if (howThisStartedTitle === "invalid") {
    return { ok: false, error: "Give How this started a heading of 2–80 characters." };
  }
  if (howThisStartedEyebrow === "invalid") {
    return { ok: false, error: "Keep the eyebrow under 80 characters, or leave it blank." };
  }
  if (howThisStartedTeaser === "invalid") {
    return { ok: false, error: "Give a short homepage blurb of 8–400 characters." };
  }
  if (howThisStartedBody === "invalid") {
    return { ok: false, error: "Give the full story at least 40 characters (up to 12,000)." };
  }

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        scrollToTopEnabled: true,
        cookieConsentVariant: DEFAULT_COOKIE_CONSENT_VARIANT,
        howThisStartedTitle,
        howThisStartedEyebrow,
        howThisStartedTeaser,
        howThisStartedBody,
      },
      update: {
        howThisStartedTitle,
        howThisStartedEyebrow,
        howThisStartedTeaser,
        howThisStartedBody,
      },
    });
  } catch (err) {
    return logActionError(
      "updateHowThisStartedCopy",
      err,
      "Could not save that setting. Try again.",
    );
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/site-wording/how-this-started");
  return { ok: true, message: "How this started copy saved." };
}

async function updateAboutListsWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const aboutGoals = parseAboutList(String(formData.get("aboutGoals") ?? ""));
  const aboutPlaces = parseAboutList(String(formData.get("aboutPlaces") ?? ""));
  const aboutExpect = parseAboutList(String(formData.get("aboutExpect") ?? ""));
  const aboutRules = parseAboutRules(String(formData.get("aboutRules") ?? ""));
  const aboutGoalsHeading = parseAboutSectionHeading(String(formData.get("aboutGoalsHeading") ?? ""));
  const aboutPlacesHeading = parseAboutSectionHeading(
    String(formData.get("aboutPlacesHeading") ?? ""),
  );
  const aboutExpectHeading = parseAboutSectionHeading(
    String(formData.get("aboutExpectHeading") ?? ""),
  );
  const aboutRulesHeading = parseAboutSectionHeading(
    String(formData.get("aboutRulesHeading") ?? ""),
  );
  if (aboutGoals === "invalid") {
    return {
      ok: false,
      error: `Goals need 1–${MAX_ABOUT_LIST_ITEMS} lines, each up to ${MAX_ABOUT_LIST_ITEM} characters.`,
    };
  }
  if (aboutPlaces === "invalid") {
    return {
      ok: false,
      error: `Places need 1–${MAX_ABOUT_LIST_ITEMS} lines, each up to ${MAX_ABOUT_LIST_ITEM} characters.`,
    };
  }
  if (aboutExpect === "invalid") {
    return {
      ok: false,
      error: `“What you can expect” needs 1–${MAX_ABOUT_LIST_ITEMS} lines, each up to ${MAX_ABOUT_LIST_ITEM} characters.`,
    };
  }
  if (aboutRules === "invalid") {
    return {
      ok: false,
      error: `Rules need 1–${MAX_ABOUT_RULES} lines as “Title | Body”.`,
    };
  }
  if (
    aboutGoalsHeading === "invalid" ||
    aboutPlacesHeading === "invalid" ||
    aboutExpectHeading === "invalid" ||
    aboutRulesHeading === "invalid"
  ) {
    return { ok: false, error: `Give each heading 2–${MAX_ABOUT_SECTION_HEADING} characters.` };
  }

  const aboutGoalsText = serializeAboutList(aboutGoals);
  const aboutPlacesText = serializeAboutList(aboutPlaces);
  const aboutExpectText = serializeAboutList(aboutExpect);
  const aboutRulesText = serializeAboutRules(aboutRules);

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        scrollToTopEnabled: true,
        cookieConsentVariant: DEFAULT_COOKIE_CONSENT_VARIANT,
        aboutGoals: aboutGoalsText,
        aboutPlaces: aboutPlacesText,
        aboutExpect: aboutExpectText,
        aboutRules: aboutRulesText,
        aboutGoalsHeading,
        aboutPlacesHeading,
        aboutExpectHeading,
        aboutRulesHeading,
      },
      update: {
        aboutGoals: aboutGoalsText,
        aboutPlaces: aboutPlacesText,
        aboutExpect: aboutExpectText,
        aboutRules: aboutRulesText,
        aboutGoalsHeading,
        aboutPlacesHeading,
        aboutExpectHeading,
        aboutRulesHeading,
      },
    });
  } catch (err) {
    return logActionError("updateAboutLists", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/site-wording/about-lists");
  return { ok: true, message: "About lists saved." };
}

/** Show or hide one of the two cards on a walk's own page. */
async function updateWalkPageCardEnabled(
  column: "beforeYouSetOffEnabled" | "howWalksWorkEnabled",
  formKey: string,
  formData: FormData,
  copy: { on: string; off: string },
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const enabled = String(formData.get(formKey) ?? "") === "on";

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        [column]: enabled,
      },
      update: { [column]: enabled },
    });
  } catch (err) {
    return logActionError("updateWalkPageCardEnabled", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/site-wording/walk-page-cards");
  return { ok: true, message: enabled ? copy.on : copy.off };
}

async function updateBeforeYouSetOffEnabledWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return updateWalkPageCardEnabled("beforeYouSetOffEnabled", "beforeYouSetOffEnabled", formData, {
    on: "Before you set off will show on walk pages again.",
    off: "Before you set off is now hidden on walk pages.",
  });
}

async function updateHowWalksWorkEnabledWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return updateWalkPageCardEnabled("howWalksWorkEnabled", "howWalksWorkEnabled", formData, {
    on: "How this group works will show on walk pages again.",
    off: "How this group works is now hidden on walk pages.",
  });
}

/** The walk-page "Before you set off" and "How this group works" cards —
 * same list/rule format as the About lists above, so it reuses their
 * parse/serialize helpers. */
async function updateWalkPageCopyWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");

  const tips = parseAboutList(String(formData.get("beforeYouSetOffTips") ?? ""));
  const steps = parseAboutRules(String(formData.get("howWalksWorkSteps") ?? ""));
  if (tips === "invalid") {
    return {
      ok: false,
      error: `"Before you set off" needs 1–${MAX_ABOUT_LIST_ITEMS} lines, each up to ${MAX_ABOUT_LIST_ITEM} characters.`,
    };
  }
  if (steps === "invalid") {
    return {
      ok: false,
      error: `"How this group works" needs 1–${MAX_ABOUT_RULES} lines as "Title | Body".`,
    };
  }

  const tipsText = serializeAboutList(tips);
  const stepsText = serializeAboutRules(steps);

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        scrollToTopEnabled: true,
        cookieConsentVariant: DEFAULT_COOKIE_CONSENT_VARIANT,
        beforeYouSetOffTips: tipsText,
        howWalksWorkSteps: stepsText,
      },
      update: {
        beforeYouSetOffTips: tipsText,
        howWalksWorkSteps: stepsText,
      },
    });
  } catch (err) {
    return logActionError("updateWalkPageCopy", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/site-wording/walk-page-cards");
  return { ok: true, message: "Walk page copy saved." };
}

function parseMonthlyClockInGoal(raw: string): number | null | "invalid" {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  if (!/^\d+$/.test(trimmed)) return "invalid";
  const n = Number(trimmed);
  if (n === 0) return null;
  if (n > MAX_MONTHLY_CLOCK_IN_GOAL) return "invalid";
  return n;
}

async function updateMonthlyClockInGoalWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permProgress) return permissionDenied("permProgress");
  const parsed = parseMonthlyClockInGoal(String(formData.get("monthlyClockInGoal") ?? ""));
  if (parsed === "invalid") {
    return {
      ok: false,
      error: `Enter a whole number from 1 to ${MAX_MONTHLY_CLOCK_IN_GOAL.toLocaleString("en-GB")}, or leave it blank.`,
    };
  }

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        monthlyClockInGoal: parsed,
      },
      update: { monthlyClockInGoal: parsed },
    });
  } catch (err) {
    return logActionError("updateMonthlyClockInGoal", err, "Could not save that setting. Try again.");
  }

  revalidatePath("/progress");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/progress");
  return {
    ok: true,
    message: parsed
      ? `Together goal is ${parsed.toLocaleString("en-GB")} ${parsed === 1 ? "clock-in" : "clock-ins"} this month.`
      : "Together goal is off.",
  };
}

async function updateSiteLogoWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const image = await readOptionalImage(formData);
  if (image && "error" in image) return { ok: false, error: image.error };
  const removing = !image && formData.get("removeImage") === "on";
  if (!image && !removing) return { ok: false, error: "Choose a logo to upload." };

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        ...(image ? { logoMime: image.mime, logoData: image.data, logoBlur: image.blur } : {}),
      },
      update: image
        ? { logoMime: image.mime, logoData: image.data, logoBlur: image.blur }
        : { logoMime: null, logoData: null, logoBlur: null },
    });
  } catch (err) {
    return logActionError("updateSiteLogo", err, "Could not save that logo. Try again.");
  }

  revalidateHomepage();
  revalidatePath("/", "layout");
  return { ok: true, message: removing ? "Back to the default logo." : "Logo updated." };
}

async function updateSiteFaviconWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const image = await readOptionalImage(formData);
  if (image && "error" in image) return { ok: false, error: image.error };
  const removing = !image && formData.get("removeImage") === "on";
  if (!image && !removing) return { ok: false, error: "Choose a favicon to upload." };

  // A favicon that isn't square gets squashed or cropped unpredictably by
  // different browsers — reject it here rather than letting a banner-shaped
  // logo photo end up as the browser tab icon. Dimensions that can't be read
  // are rejected too, rather than assumed to be fine.
  if (image) {
    const dims = readImageDimensions(image.data, image.mime);
    if (!dims || dims.width !== dims.height) {
      return { ok: false, error: "Favicon must be a square image — equal width and height." };
    }
  }

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: {
        id: SITE_SETTING_ID,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        ...(image ? { faviconMime: image.mime, faviconData: image.data } : {}),
      },
      update: image
        ? { faviconMime: image.mime, faviconData: image.data }
        : { faviconMime: null, faviconData: null },
    });
  } catch (err) {
    return logActionError("updateSiteFavicon", err, "Could not save that favicon. Try again.");
  }

  revalidatePath("/", "layout");
  return {
    ok: true,
    message: removing
      ? "Back to the default favicon."
      : "Favicon updated. Some browsers cache tab icons — a hard refresh may be needed to see it.",
  };
}

/**
 * Settings → Walk essentials: the whole tick-box list at once, as JSON
 * [{ key, label, icon }]. Removing an item takes it off every walk's page;
 * walks keep the key, so putting it back brings their ticks back too.
 */
async function updateWalkEssentialsWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permWalksEdit) return permissionDenied("permWalksEdit");

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return { ok: false, error: "Could not read the list. Try again." };
  }
  if (!Array.isArray(raw)) return { ok: false, error: "Could not read the list. Try again." };
  if (raw.length > MAX_WALK_ESSENTIALS) {
    return { ok: false, error: `Keep the list to ${MAX_WALK_ESSENTIALS} items or fewer.` };
  }
  if (raw.some((item) => !item || typeof item.label !== "string" || !item.label.trim())) {
    return { ok: false, error: "Give every item a name, or remove it." };
  }
  const items = parseEssentialList(raw);

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: { id: SITE_SETTING_ID, primaryColor: DEFAULT_PRIMARY_COLOR, walkEssentials: items },
      update: { walkEssentials: items },
    });
  } catch (err) {
    return logActionError("updateWalkEssentials", err, "Could not save the list. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  return { ok: true, message: "Walk essentials saved." };
}

/**
 * Settings → Site wording → Walk page cards → Walk status wording: the
 * status lines, countdown and messages, as JSON { key: text }. Only lines
 * changed from the defaults are saved; a blank line goes back to its default.
 */
async function updateWalkWordingWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("wording") ?? "{}"));
  } catch {
    return { ok: false, error: "Could not read the wording. Try again." };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Could not read the wording. Try again." };
  }
  const tooLong = Object.values(raw).some(
    (value) => typeof value === "string" && value.trim().length > MAX_WALK_WORDING,
  );
  if (tooLong) return { ok: false, error: `Keep each line to ${MAX_WALK_WORDING} characters or fewer.` };
  const changed = changedWalkWording(raw as Record<string, unknown>);

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: { id: SITE_SETTING_ID, primaryColor: DEFAULT_PRIMARY_COLOR, walkWording: changed },
      update: { walkWording: changed },
    });
  } catch (err) {
    return logActionError("updateWalkWording", err, "Could not save the wording. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings/site-wording/walk-page-cards");
  return { ok: true, message: "Walk status wording saved." };
}

const pass = z.object({});
const readPass = (_formData: FormData) => ({});

function readStrings<const K extends string>(
  formData: FormData,
  keys: readonly K[],
): { [P in K]: string } {
  const out = {} as { [P in K]: string };
  for (const key of keys) out[key] = String(formData.get(key) ?? "");
  return out;
}

function reject(ctx: z.RefinementCtx, path: string, message: string) {
  ctx.addIssue({ code: z.ZodIssueCode.custom, message, path: [path] });
}

const retentionMessage = `Enter a whole number of days from 1 to ${MAX_RETENTION_DAYS.toLocaleString("en-GB")}, or leave it blank to turn auto-delete off.`;

const cancelledRetentionSchema = z
  .object({ cancelledWalkRetentionDays: z.string() })
  .superRefine((value, ctx) => {
    if (parseRetentionDays(value.cancelledWalkRetentionDays) === "invalid") {
      reject(ctx, "cancelledWalkRetentionDays", retentionMessage);
    }
  });

const accidentRetentionSchema = z
  .object({ accidentReportRetentionDays: z.string() })
  .superRefine((value, ctx) => {
    if (parseRetentionDays(value.accidentReportRetentionDays) === "invalid") {
      reject(ctx, "accidentReportRetentionDays", retentionMessage);
    }
  });

const siteFontSchema = z.object({
  siteFont: z.string().refine((value) => parseSiteFont(value) !== null, "Choose a site font."),
});

const textSizesSchema = z
  .object({
    headline: z.string(),
    section: z.string(),
    intro: z.string(),
    body: z.string(),
  })
  .superRefine((value, ctx) => {
    if (
      parseTextSize("headline", value.headline) === null ||
      parseTextSize("section", value.section) === null ||
      parseTextSize("intro", value.intro) === null ||
      parseTextSize("body", value.body) === null
    ) {
      reject(ctx, "headline", "Choose a size for each option.");
    }
  });

const cookieSchema = z.object({
  cookieConsentVariant: z
    .string()
    .refine((value) => parseCookieConsentVariant(value) !== null, "Choose a cookie notice layout."),
});

const siteBrandingSchema = z
  .object({ siteName: z.string(), siteTagline: z.string() })
  .superRefine((value, ctx) => {
    if (parseSiteName(value.siteName) === "invalid") {
      reject(ctx, "siteName", "Give the site a name of 2–80 characters.");
      return;
    }
    if (parseSiteTagline(value.siteTagline) === "invalid") {
      reject(ctx, "siteTagline", "Give a short tagline of 8–220 characters.");
    }
  });

const facebookSchema = z
  .object({ facebookGroupUrl: z.string() })
  .superRefine((value, ctx) => {
    if (parseFacebookGroupUrl(value.facebookGroupUrl) === "invalid") {
      reject(
        ctx,
        "facebookGroupUrl",
        "Enter a full https Facebook group link, or leave it blank to hide the link.",
      );
    }
  });

const reorderIdsSchema = z
  .array(z.string().min(1, "Could not save that order. Try again."))
  .min(1, "Could not save that order. Try again.");

const faqSectionSchema = z
  .object({ faqSectionTitle: z.string(), faqSectionIntro: z.string() })
  .superRefine((value, ctx) => {
    if (parseFaqSectionTitle(value.faqSectionTitle) === "invalid") {
      reject(ctx, "faqSectionTitle", "Give the FAQs a heading of 2–80 characters.");
      return;
    }
    if (parseFaqSectionIntro(value.faqSectionIntro) === "invalid") {
      reject(ctx, "faqSectionIntro", "Give a short intro of 8–280 characters.");
    }
  });

const testimonialsSectionSchema = z
  .object({
    testimonialsSectionEyebrow: z.string(),
    testimonialsSectionTitle: z.string(),
    testimonialsSectionIntro: z.string(),
  })
  .superRefine((value, ctx) => {
    if (parseTestimonialsSectionEyebrow(value.testimonialsSectionEyebrow) === "invalid") {
      reject(ctx, "testimonialsSectionEyebrow", "Keep the eyebrow under 80 characters, or leave it blank.");
      return;
    }
    if (parseTestimonialsSectionTitle(value.testimonialsSectionTitle) === "invalid") {
      reject(ctx, "testimonialsSectionTitle", "Give testimonials a heading of 2–80 characters.");
      return;
    }
    if (parseTestimonialsSectionIntro(value.testimonialsSectionIntro) === "invalid") {
      reject(ctx, "testimonialsSectionIntro", "Give a short intro of 8–280 characters.");
    }
  });

const howThisStartedSchema = z
  .object({
    howThisStartedTitle: z.string(),
    howThisStartedEyebrow: z.string(),
    howThisStartedTeaser: z.string(),
    howThisStartedBody: z.string(),
  })
  .superRefine((value, ctx) => {
    if (parseHowThisStartedTitle(value.howThisStartedTitle) === "invalid") {
      reject(ctx, "howThisStartedTitle", "Give How this started a heading of 2–80 characters.");
      return;
    }
    if (parseHowThisStartedEyebrow(value.howThisStartedEyebrow) === "invalid") {
      reject(ctx, "howThisStartedEyebrow", "Keep the eyebrow under 80 characters, or leave it blank.");
      return;
    }
    if (parseHowThisStartedTeaser(value.howThisStartedTeaser) === "invalid") {
      reject(ctx, "howThisStartedTeaser", "Give a short homepage blurb of 8–400 characters.");
      return;
    }
    if (parseHowThisStartedBody(value.howThisStartedBody) === "invalid") {
      reject(ctx, "howThisStartedBody", "Give the full story at least 40 characters (up to 12,000).");
    }
  });

const aboutListsSchema = z
  .object({
    aboutGoals: z.string(),
    aboutPlaces: z.string(),
    aboutExpect: z.string(),
    aboutRules: z.string(),
    aboutGoalsHeading: z.string(),
    aboutPlacesHeading: z.string(),
    aboutExpectHeading: z.string(),
    aboutRulesHeading: z.string(),
  })
  .superRefine((value, ctx) => {
    if (parseAboutList(value.aboutGoals) === "invalid") {
      reject(
        ctx,
        "aboutGoals",
        `Goals need 1–${MAX_ABOUT_LIST_ITEMS} lines, each up to ${MAX_ABOUT_LIST_ITEM} characters.`,
      );
      return;
    }
    if (parseAboutList(value.aboutPlaces) === "invalid") {
      reject(
        ctx,
        "aboutPlaces",
        `Places need 1–${MAX_ABOUT_LIST_ITEMS} lines, each up to ${MAX_ABOUT_LIST_ITEM} characters.`,
      );
      return;
    }
    if (parseAboutList(value.aboutExpect) === "invalid") {
      reject(
        ctx,
        "aboutExpect",
        `“What you can expect” needs 1–${MAX_ABOUT_LIST_ITEMS} lines, each up to ${MAX_ABOUT_LIST_ITEM} characters.`,
      );
      return;
    }
    if (parseAboutRules(value.aboutRules) === "invalid") {
      reject(ctx, "aboutRules", `Rules need 1–${MAX_ABOUT_RULES} lines as “Title | Body”.`);
      return;
    }
    if (
      parseAboutSectionHeading(value.aboutGoalsHeading) === "invalid" ||
      parseAboutSectionHeading(value.aboutPlacesHeading) === "invalid" ||
      parseAboutSectionHeading(value.aboutExpectHeading) === "invalid" ||
      parseAboutSectionHeading(value.aboutRulesHeading) === "invalid"
    ) {
      reject(ctx, "aboutGoalsHeading", `Give each heading 2–${MAX_ABOUT_SECTION_HEADING} characters.`);
    }
  });

const walkPageCopySchema = z
  .object({
    beforeYouSetOffTips: z.string(),
    howWalksWorkSteps: z.string(),
  })
  .superRefine((value, ctx) => {
    if (parseAboutList(value.beforeYouSetOffTips) === "invalid") {
      reject(
        ctx,
        "beforeYouSetOffTips",
        `"Before you set off" needs 1–${MAX_ABOUT_LIST_ITEMS} lines, each up to ${MAX_ABOUT_LIST_ITEM} characters.`,
      );
      return;
    }
    if (parseAboutRules(value.howWalksWorkSteps) === "invalid") {
      reject(
        ctx,
        "howWalksWorkSteps",
        `"How this group works" needs 1–${MAX_ABOUT_RULES} lines as "Title | Body".`,
      );
    }
  });

const monthlyGoalSchema = z
  .object({ monthlyClockInGoal: z.string() })
  .superRefine((value, ctx) => {
    if (parseMonthlyClockInGoal(value.monthlyClockInGoal) === "invalid") {
      reject(
        ctx,
        "monthlyClockInGoal",
        `Enter a whole number from 1 to ${MAX_MONTHLY_CLOCK_IN_GOAL.toLocaleString("en-GB")}, or leave it blank.`,
      );
    }
  });

const walkEssentialsSchema = z
  .object({ items: z.string() })
  .superRefine((value, ctx) => {
    let raw: unknown;
    try {
      raw = JSON.parse(value.items || "[]");
    } catch {
      reject(ctx, "items", "Could not read the list. Try again.");
      return;
    }
    if (!Array.isArray(raw)) {
      reject(ctx, "items", "Could not read the list. Try again.");
      return;
    }
    if (raw.length > MAX_WALK_ESSENTIALS) {
      reject(ctx, "items", `Keep the list to ${MAX_WALK_ESSENTIALS} items or fewer.`);
      return;
    }
    if (raw.some((item) => !item || typeof item.label !== "string" || !item.label.trim())) {
      reject(ctx, "items", "Give every item a name, or remove it.");
    }
  });

function readWalkEssentials(formData: FormData) {
  return { items: String(formData.get("items") ?? "[]") };
}

export const updateProgressEnabled = guardForm("organiser", pass, readPass, updateProgressEnabledWork);
export const updateStoriesEnabled = guardForm("organiser", pass, readPass, updateStoriesEnabledWork);
export const updateOrganiserInviteRequired = guardForm(
  "organiser",
  pass,
  readPass,
  updateOrganiserInviteRequiredWork,
);
export const updateEmergencyContactRequired = guardForm(
  "organiser",
  pass,
  readPass,
  updateEmergencyContactRequiredWork,
);
export const updateCancelledWalkRetentionDays = guardForm(
  "organiser",
  cancelledRetentionSchema,
  (formData) => readStrings(formData, ["cancelledWalkRetentionDays"] as const),
  updateCancelledWalkRetentionDaysWork,
);
export const updateAccidentReportRetentionDays = guardForm(
  "organiser",
  accidentRetentionSchema,
  (formData) => readStrings(formData, ["accidentReportRetentionDays"] as const),
  updateAccidentReportRetentionDaysWork,
);
export const updateContactAddresses = guardForm("organiser", pass, readPass, updateContactAddressesWork);
export const updateScrollToTopEnabled = guardForm("organiser", pass, readPass, updateScrollToTopEnabledWork);
export const updateAnnouncementBanner = guardForm("organiser", pass, readPass, updateAnnouncementBannerWork);
export const updateAnnouncementCopy = guardForm("organiser", pass, readPass, updateAnnouncementCopyWork);
export const updateMobileNav = guardForm("organiser", pass, readPass, updateMobileNavWork);
export const updateFooterWordmarkMobile = guardForm("organiser", pass, readPass, updateFooterWordmarkMobileWork);
export const updateSnowEnabled = guardForm("organiser", pass, readPass, updateSnowEnabledWork);
export const updateFooterWordmarkEnabled = guardForm("organiser", pass, readPass, updateFooterWordmarkEnabledWork);
export const updatePageTopStyle = guardForm("organiser", pass, readPass, updatePageTopStyleWork);
export const updateSiteFont = guardForm(
  "organiser",
  siteFontSchema,
  (formData) => readStrings(formData, ["siteFont"] as const),
  updateSiteFontWork,
);
export const updateTextSizes = guardForm(
  "organiser",
  textSizesSchema,
  (formData) => readStrings(formData, ["headline", "section", "intro", "body"] as const),
  updateTextSizesWork,
);
export const updateCookieConsentVariant = guardForm(
  "organiser",
  cookieSchema,
  (formData) => readStrings(formData, ["cookieConsentVariant"] as const),
  updateCookieConsentVariantWork,
);
export const updateSiteBranding = guardForm(
  "organiser",
  siteBrandingSchema,
  (formData) => readStrings(formData, ["siteName", "siteTagline"] as const),
  updateSiteBrandingWork,
);
export const updateFacebookGroupUrl = guardForm(
  "organiser",
  facebookSchema,
  (formData) => readStrings(formData, ["facebookGroupUrl"] as const),
  updateFacebookGroupUrlWork,
);
/** Every tab bar on the site: standard or underline (tab-style.ts). */
async function updateTabStyleWork(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const style = parseTabStyle(String(formData.get("tabStyle") ?? ""));

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: { id: SITE_SETTING_ID, primaryColor: DEFAULT_PRIMARY_COLOR, tabStyle: style },
      update: { tabStyle: style },
    });
  } catch (err) {
    return logActionError("updateTabStyle", err, "Could not save that setting. Try again.");
  }

  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings/behaviour");
  return {
    ok: true,
    message: style === "underline" ? "Tabs now use the underline style." : "Tabs now use the standard style.",
  };
}
export const updateTabStyle = guardForm("organiser", pass, readPass, updateTabStyleWork);

/** Walk pages: one column or two (walk-page-sections.ts, WalkPageLayout). */
async function updateWalkPageLayoutWork(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  // One choice sets both: the layout, and (for A to D) its header style.
  const { layout, header } = splitWalkPageChoice(String(formData.get("walkPageLayout") ?? ""));

  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: { id: SITE_SETTING_ID, primaryColor: DEFAULT_PRIMARY_COLOR, walkPageLayout: layout, walkHeaderStyle: header },
      update: { walkPageLayout: layout, walkHeaderStyle: header },
    });
  } catch (err) {
    return logActionError("updateWalkPageLayout", err, "Could not save that setting. Try again.");
  }

  // Walk pages only (and this settings page) — not the whole site.
  revalidateTag(WALK_PAGE_CHOICE_TAG, { expire: 0 });
  revalidatePath("/admin/settings/site-wording/walk-page-cards");
  return {
    ok: true,
    message: "Walk page layout saved.",
  };
}
export const updateWalkPageLayout = guardForm("organiser", pass, readPass, updateWalkPageLayoutWork);

/**
 * Walk page designer (Puck): saves one audience's design ("organiser",
 * "member" or "visitor") as JSON, refreshing walk pages only. Owners and
 * organisers with the Display permission.
 */
async function saveWalkDesignWork(input: { audience: string; data: string }): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const audience = input.audience === "member" || input.audience === "visitor" ? input.audience : "organiser";
  let design: unknown;
  try {
    design = JSON.parse(input.data);
  } catch {
    return { ok: false, error: "That design couldn't be read. Try again." };
  }
  try {
    const row = await prisma.siteSetting.findUnique({
      where: { id: SITE_SETTING_ID },
      select: { walkPageDesigns: true, walkWording: true },
    });
    const designs = (() => {
      try {
        return row?.walkPageDesigns ? (JSON.parse(row.walkPageDesigns) as Record<string, unknown>) : {};
      } catch {
        return {};
      }
    })();
    designs[audience] = design;
    const text = JSON.stringify(designs);
    const extracted = extractWalkDesignCopy(design, parseWalkWording(row?.walkWording ?? null));
    const extra: {
      beforeYouSetOffTips?: string;
      howWalksWorkSteps?: string;
      walkWording?: ReturnType<typeof changedWalkWording>;
    } = {};
    if (extracted.tips) {
      const tips = parseAboutList(extracted.tips.join("\n"));
      if (tips === "invalid") {
        return {
          ok: false,
          error: `"Before you set off" needs 1–${MAX_ABOUT_LIST_ITEMS} tips, each up to ${MAX_ABOUT_LIST_ITEM} characters.`,
        };
      }
      extra.beforeYouSetOffTips = serializeAboutList(tips);
    }
    if (extracted.steps) {
      const steps = parseAboutRules(serializeAboutRules(extracted.steps));
      if (steps === "invalid") {
        return {
          ok: false,
          error: `"How this group works" needs 1–${MAX_ABOUT_RULES} steps as a title and a short line.`,
        };
      }
      extra.howWalksWorkSteps = serializeAboutRules(steps);
    }
    if (extracted.wording) extra.walkWording = changedWalkWording(extracted.wording);
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: { id: SITE_SETTING_ID, primaryColor: DEFAULT_PRIMARY_COLOR, walkPageDesigns: text, ...extra },
      update: { walkPageDesigns: text, ...extra },
    });
    revalidateTag(WALK_PAGE_CHOICE_TAG, { expire: 0 });
    if (extra.beforeYouSetOffTips || extra.howWalksWorkSteps || extra.walkWording) {
      revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
      revalidatePath("/", "layout");
    }
  } catch (err) {
    return logActionError("saveWalkDesign", err, "Could not save the design. Try again.");
  }
  return { ok: true, message: "Design saved. Walk pages use it when Layout is set to Designed." };
}
const saveWalkDesignGuarded = guardArgs(
  "organiser",
  z.object({
    audience: z.string().max(20),
    data: z.string().max(500_000, "That design is too big to save."),
  }),
  (value) => saveWalkDesignWork(value as { audience: string; data: string }),
);
export async function saveWalkDesign(audience: string, data: string): Promise<ActionResult> {
  return saveWalkDesignGuarded({ audience, data });
}

/** Walk pages: the order and show/hide of the shared sections (walk-page-sections.ts). */
async function saveWalkPageSectionsWork(value: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.permDisplay) return permissionDenied("permDisplay");
  const sections = parseWalkPageSections(value);
  const text = serializeWalkPageSections(sections);
  try {
    await prisma.siteSetting.upsert({
      where: { id: SITE_SETTING_ID },
      create: { id: SITE_SETTING_ID, primaryColor: DEFAULT_PRIMARY_COLOR, walkPageSections: text },
      update: { walkPageSections: text },
    });
  } catch (err) {
    return logActionError("saveWalkPageSections", err, "Could not save the walk page layout. Try again.");
  }
  revalidateTag(HOMEPAGE_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/site-wording/walk-page-cards");
  return { ok: true, message: "Walk page layout saved." };
}
const saveWalkPageSectionsGuarded = guardArgs(
  "organiser",
  z.string().max(200, "Could not save the walk page layout. Try again."),
  (value) => saveWalkPageSectionsWork(value as string),
);
export async function saveWalkPageSections(value: string): Promise<ActionResult> {
  return saveWalkPageSectionsGuarded(value);
}
export const updateFaqSectionCopy = guardForm(
  "organiser",
  faqSectionSchema,
  (formData) => readStrings(formData, ["faqSectionTitle", "faqSectionIntro"] as const),
  updateFaqSectionCopyWork,
);
export const updateTestimonialsSectionCopy = guardForm(
  "organiser",
  testimonialsSectionSchema,
  (formData) =>
    readStrings(formData, [
      "testimonialsSectionEyebrow",
      "testimonialsSectionTitle",
      "testimonialsSectionIntro",
    ] as const),
  updateTestimonialsSectionCopyWork,
);
export const updateHowThisStartedCopy = guardForm(
  "organiser",
  howThisStartedSchema,
  (formData) =>
    readStrings(formData, [
      "howThisStartedTitle",
      "howThisStartedEyebrow",
      "howThisStartedTeaser",
      "howThisStartedBody",
    ] as const),
  updateHowThisStartedCopyWork,
);
export const updateAboutLists = guardForm(
  "organiser",
  aboutListsSchema,
  (formData) =>
    readStrings(formData, [
      "aboutGoals",
      "aboutPlaces",
      "aboutExpect",
      "aboutRules",
      "aboutGoalsHeading",
      "aboutPlacesHeading",
      "aboutExpectHeading",
      "aboutRulesHeading",
    ] as const),
  updateAboutListsWork,
);
export const updateBeforeYouSetOffEnabled = guardForm("organiser", pass, readPass, updateBeforeYouSetOffEnabledWork);
export const updateHowWalksWorkEnabled = guardForm("organiser", pass, readPass, updateHowWalksWorkEnabledWork);
export const updateWalkPageCopy = guardForm(
  "organiser",
  walkPageCopySchema,
  (formData) => readStrings(formData, ["beforeYouSetOffTips", "howWalksWorkSteps"] as const),
  updateWalkPageCopyWork,
);
export const updateMonthlyClockInGoal = guardForm(
  "organiser",
  monthlyGoalSchema,
  (formData) => readStrings(formData, ["monthlyClockInGoal"] as const),
  updateMonthlyClockInGoalWork,
);
export const updateSiteLogo = guardForm("organiser", pass, readPass, updateSiteLogoWork);
export const updateSiteFavicon = guardForm("organiser", pass, readPass, updateSiteFaviconWork);
export const updateWalkWording = guardForm(
  "organiser",
  z.object({ wording: z.string() }),
  (formData) => ({ wording: String(formData.get("wording") ?? "{}") }),
  updateWalkWordingWork,
);
export const updateWalkEssentials = guardForm(
  "organiser",
  walkEssentialsSchema,
  readWalkEssentials,
  updateWalkEssentialsWork,
);
