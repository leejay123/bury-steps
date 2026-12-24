/**
 * Barrel re-export. The actual server actions live in `./actions/*.ts`,
 * split by domain (walks, journey, attendance, members, homepage content,
 * notices, site settings, reports, admin cache) — this file exists so every
 * existing `import { x } from "@/server/actions"` keeps working unchanged.
 */

export type { ActionResult } from "./actions/shared";

export {
  createWalk,
  duplicateWalk,
  searchWalkPlaces,
  cancelWalk,
  reopenWalk,
  updateWalk,
  deleteWalk,
  setWalkRetentionLocked,
  endWalkEarly,
} from "./actions/walks";
// Not a server action — a plain constant used by both endWalkEarly and the
// End walk dialog. Lives in @/lib/walk-window (see there for why), not in
// the "use server" file, which may only export async functions.
export { END_WALK_MINUTES_AGO_OPTIONS } from "@/lib/walk-window";

export { createJourneyEvent, updateJourneyEvent, deleteJourneyEvent } from "./actions/journey";

export {
  clockIn,
  dismissMemberWelcome,
  searchAddableMembers,
  adminClockIn,
  adminRemoveAttendance,
  clockOut,
} from "./actions/attendance";

export {
  deleteMember,
  setMemberRole,
  transferOwnership,
  addOwner,
  removeOwner,
  getMemberHistory,
  searchMembers,
  resendOrganiserInvite,
  cancelOrganiserInvite,
  acceptOrganiserInvite,
  type MemberHistoryItem,
  type MemberRow,
  type MemberRoleFilter,
  type MemberGroupTotals,
  type MemberSort,
} from "./actions/members";


export {
  addHomepageTestimonial,
  updateHomepageTestimonial,
  deleteHomepageTestimonial,
  reorderHomepageTestimonials,
} from "./actions/homepage-testimonials";

export {
  addHomepageFaq,
  updateHomepageFaq,
  deleteHomepageFaq,
  reorderHomepageFaqs,
  addHomepageFaqCategory,
  updateHomepageFaqCategory,
  deleteHomepageFaqCategory,
  reorderHomepageFaqCategories,
} from "./actions/homepage-faqs";

export {
  addSiteNotice,
  updateSiteNotice,
  deleteSiteNotice,
  setSiteNoticeEnabled,
  markSiteNoticesRead,
  markSiteNoticeRead,
  addSiteNoticeCategory,
  updateSiteNoticeCategory,
  deleteSiteNoticeCategory,
  reorderSiteNoticeCategories,
} from "./actions/notices";

export {
  updateProgressEnabled,
  updateStoriesEnabled,
  updateAccidentReportRetentionDays,
  updateCancelledWalkRetentionDays,
  updateContactAddresses,
  updateOrganiserInviteRequired,
  updateEmergencyContactRequired,
  updateScrollToTopEnabled,
  updateFooterWordmarkEnabled,
  updateFooterWordmarkMobile,
  updateSnowEnabled,
  updateAnnouncementBanner,
  updateAnnouncementCopy,
  updateMobileNav,
  updateCookieConsentVariant,
  updateSiteFont,
  updatePageTopStyle,
  updateTextSizes,
  updateSiteBranding,
  updateFacebookGroupUrl,
  saveWalkPageSections,
  updateWalkPageLayout,
  saveWalkDesign,
  updateTabStyle,
  updateFaqSectionCopy,
  updateTestimonialsSectionCopy,
  updateHowThisStartedCopy,
  updateAboutLists,
  updateWalkPageCopy,
  updateWalkWording,
  updateBeforeYouSetOffEnabled,
  updateHowWalksWorkEnabled,
  updateMonthlyClockInGoal,
  updateSiteLogo,
  updateSiteFavicon,
  updateWalkEssentials,
} from "./actions/site-settings";

export {
  saveSitePageDraft,
  publishSitePageDesign,
  discardSitePageDraft,
  resetPublishedSitePageDesigns,
} from "./actions/site-page-designs";

export { summarizeWalkDescription } from "./actions/walk-summarize";

export {
  addAccidentReport,
  updateAccidentReport,
  deleteAccidentReport,
  setAccidentReportRetentionLocked,
  getWalkAttendeesForReportForm,
} from "./actions/reports";

export { clearSiteCache, resetSiteToDefault } from "./actions/admin-cache";


export {
  getContactFormDefaults,
  submitContactMessage,
  markContactMessageRead,
  deleteContactMessage,
} from "./actions/contact";

export {
  updateMemberEmailPreferences,
  updateMyEmailPreferences,
} from "./actions/email-preferences";

export {
  getEmailTemplateOverrides,
  updateEmailTemplate,
  resetEmailTemplate,
  sendTestEmailTemplate,
  setEmailEnabled,
} from "./actions/email-templates";
