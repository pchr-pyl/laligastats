"use client";

import { UserRound } from "lucide-react";
import manifest from "../../public/data/manager-photos.json";
import { isSafeExternalUrl } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { Lang } from "@/store/useAppStore";

type Props = { name: string; lang: Lang };

export function ManagerPortrait({ name, lang }: Props) {
  const photo = manifest.photos.find((entry) => entry.names.includes(name));
  return (
    <figure className="manager-portrait">
      {photo ? (
        // These are local, deliberately pre-optimised square images.
        // eslint-disable-next-line @next/next/no-img-element
        <img className="manager-portrait__image" src={photo.path} alt={name} width={96} height={96} />
      ) : (
        <div className="manager-portrait__placeholder" role="img" aria-label={t(lang, "manager.photoMissingNamed", { name })}>
          <UserRound size={38} aria-hidden="true" />
        </div>
      )}
      {photo ? (
        <figcaption className="manager-portrait__credit">
          {isSafeExternalUrl(photo.source) ? (
            <a href={photo.source} target="_blank" rel="noopener noreferrer">{photo.author}</a>
          ) : (
            <span>{photo.author}</span>
          )}{" · "}
          {isSafeExternalUrl(photo.licenseUrl) ? (
            <a href={photo.licenseUrl} target="_blank" rel="license noopener noreferrer">{photo.license}</a>
          ) : (
            <span>{photo.license}</span>
          )}{" · "}
          {t(lang, "manager.photoChanged")}
        </figcaption>
      ) : (
        <figcaption className="manager-portrait__credit">{t(lang, "manager.photoMissing")}</figcaption>
      )}
    </figure>
  );
}
