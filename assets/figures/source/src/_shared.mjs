// Helpers shared by the figure definitions. Files whose names start with "_" are helpers, not definitions.
// Every fact in these figures was checked against MXC v1.3.0 and its documentation on these dates.
export const checked = "2026-12-21";
export const checkedArchitecture = "2026-12-22";
// The guides 06 to 10.
export const checkedGuides06 = "2026-12-26";
// The guides 13 and 14: release notes, registries and announcements as read on this date.
export const checkedGuides13 = "2026-12-26";
// The facilitator guide in workshops/.
export const checkedWorkshops = "2026-12-27";
// The backend matrix (R01): its column of this guide's runs includes the LXC run in WSL2 on this date.
export const checkedR01 = "2026-12-27";
export const footer = (t, ...sources) => ({ sources: sources.map(source => t(source)), asOf: checked });
export const footerAt = (asOf, t, ...sources) => ({ sources: sources.map(source => t(source)), asOf });
// One footer entry made of groups. English separates the groups with semicolons, so a folder's files, listed with
// commas, read as one group.
export const footerGroups = (asOf, t, ...groups) => ({
  sources: [t({ ja: groups.map(group => group.ja).join("、"), en: groups.map(group => group.en).join("; ") })], asOf,
});
