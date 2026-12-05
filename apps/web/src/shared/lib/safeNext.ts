/** Where to go after signing in: `?next=` if it is a path on this site, else the dashboard. */
export const safeNext = (): string => {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && /^\/(?![/\\])/.test(next) ? next : "/dashboard";
};
