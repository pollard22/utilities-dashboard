export function getBasePath(): string {
  const raw = process.env.NEXT_PUBLIC_BASE_PATH;
  if (raw === "") return "";
  if (typeof raw === "string" && raw.length > 0) {
    return raw.startsWith("/") ? raw.replace(/\/$/, "") : `/${raw.replace(/\/$/, "")}`;
  }
  return "/utilities-dashboard";
}

export function withBasePath(path: string): string {
  const base = getBasePath();
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalized}`;
}

export function publicSiteUrl(): string {
  const origin = process.env.NEXT_PUBLIC_SITE_ORIGIN || "https://pollard22.github.io";
  return `${origin.replace(/\/$/, "")}${getBasePath()}`;
}
