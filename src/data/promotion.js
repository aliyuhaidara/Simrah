export const GRADES = [];
export const PAPERS = [];
export const SECTORS = [];
export const SERVICES = [];
export const paperById = (...a) => (typeof a[0]==='string'?a[0].toLowerCase().replace(/[^a-z0-9]+/g,'-'):null);
export const serviceById = (...a) => (typeof a[0]==='string'?a[0].toLowerCase().replace(/[^a-z0-9]+/g,'-'):null);
