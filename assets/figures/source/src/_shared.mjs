// Helpers shared by the figure definitions. Files whose names start with "_" are helpers, not definitions.
// Every fact in these figures was checked against MXC v1.3.0 and its documentation on this date.
export const checked = "2026-12-21";
export const footer = (t, ...sources) => ({ sources: sources.map(source => t(source)), asOf: checked });