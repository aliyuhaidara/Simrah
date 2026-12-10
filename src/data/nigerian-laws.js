export const LAWS = [];
export const LAW_AREAS = [];
export const lawById = (...a) => (typeof a[0]==='string'?a[0].toLowerCase().replace(/[^a-z0-9]+/g,'-'):null);
