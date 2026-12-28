import { useEffect, useState } from "react";
import { api, isDesktop } from "../api/client";

/**
 * Party avatar: stored photo when one exists, otherwise initials on a
 * deterministic color. Photo bytes are fetched lazily per party and
 * cached for the session; party lists never carry photo data.
 */
const cache = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();

export function clearPartyPhotoCache(partyId?: string) {
  if (partyId) cache.delete(partyId);
  else cache.clear();
}

function loadPhoto(partyId: string): Promise<string | null> {
  const cached = cache.get(partyId);
  if (cached !== undefined) return Promise.resolve(cached);
  let request = pending.get(partyId);
  if (!request) {
    request = api
      .getPartyPhoto(partyId)
      .then((photo) => photo?.data_url ?? null)
      .catch(() => null)
      .then((url) => {
        cache.set(partyId, url);
        pending.delete(partyId);
        return url;
      });
    pending.set(partyId, request);
  }
  return request;
}

const COLORS = [
  "#176b3a", "#7a3b2e", "#2e5a7a", "#6b3a7a",
  "#7a6b2e", "#2e7a6b", "#7a2e4f", "#3a4a7a",
];

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = [...(words[0] ?? "")][0] ?? "?";
  const second = words.length > 1 ? ([...(words[1] ?? "")][0] ?? "") : "";
  return (first + second).toUpperCase();
}

export function avatarColor(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return COLORS[hash % COLORS.length] ?? COLORS[0]!;
}

interface Props {
  partyId: string;
  name: string;
  hasPhoto: boolean;
  size?: number;
}

export function PartyAvatar({ partyId, name, hasPhoto, size = 32 }: Props) {
  const [url, setUrl] = useState<string | null>(() =>
    hasPhoto ? (cache.get(partyId) ?? null) : null,
  );
  useEffect(() => {
    if (!hasPhoto || !isDesktop()) {
      setUrl(null);
      return;
    }
    let live = true;
    void loadPhoto(partyId).then((loaded) => {
      if (live) setUrl(loaded);
    });
    return () => {
      live = false;
    };
  }, [partyId, hasPhoto]);

  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.38) };
  if (hasPhoto && url) {
    return (
      <img
        className="party-avatar"
        style={style}
        src={url}
        alt=""
        aria-hidden="true"
        loading="lazy"
      />
    );
  }
  return (
    <span
      className="party-avatar party-avatar-initials"
      style={{ ...style, background: avatarColor(name) }}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  );
}

interface PartyIdentityProps {
  partyId: string;
  name: string;
  code?: string | null | undefined;
  meta?: string | undefined;
  hasPhoto?: boolean | undefined;
  avatarSize?: number | undefined;
  title?: string | undefined;
  onClick?: (() => void) | undefined;
}

/**
 * One party identity for every table and list: avatar fixed at the
 * left, name with muted code beside it, optional meta under
 * the name. The text column wraps in full; the avatar and code never
 * wrap under the name or center themselves in the cell.
 */
export function PartyIdentity({
  partyId,
  name,
  code,
  meta,
  hasPhoto = false,
  avatarSize = 28,
  title,
  onClick,
}: PartyIdentityProps) {
  const content = (
    <>
      <PartyAvatar partyId={partyId} name={name} hasPhoto={hasPhoto} size={avatarSize} />
      <span className="party-identity-text">
        <span className="party-name-line">
          <span className="party-name">{name}</span>
          {code && <small className="party-code">{code}</small>}
        </span>
        {meta && <small className="party-meta">{meta}</small>}
      </span>
    </>
  );
  if (onClick) {
    return (
      <button type="button" className="party-link party-identity" title={title} onClick={onClick}>
        {content}
      </button>
    );
  }
  return <span className="party-identity">{content}</span>;
}
