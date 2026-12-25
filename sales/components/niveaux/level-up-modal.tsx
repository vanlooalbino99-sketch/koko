"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LevelImage } from "@/components/niveaux/level-image";
import { LEVEL_GRADIENT, type Level } from "@/lib/analysis/levels";

export type LevelUpCopy = {
  kicker: string;
  title: string;
  description: string;
  text: string;
  continue: string;
  viewProgress?: string;
};

// Clé du plus haut niveau déjà montré à cette personne dans ce navigateur.
export const SEEN_KEY = (userId: string) => `bs-niveau-vu:${userId}`;

// Montée de niveau : ne s'ouvre que si le niveau calculé par le serveur (appels notés) dépasse le plus haut niveau
// déjà montré dans ce navigateur. La première visite enregistre le niveau actuel sans fête : on ne célèbre que les
// montées qui arrivent ensuite, une seule fois chacune.
export function BlackStartLevelUpModal({
  userId,
  level,
  rank,
  copy,
  progressHref,
}: {
  userId: string;
  level: Level;
  rank: number;
  copy: LevelUpCopy;
  progressHref?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let seen: number | null = null;
    try {
      const raw = window.localStorage.getItem(SEEN_KEY(userId));
      seen = raw === null ? null : Number(raw);
      if (seen === null || !Number.isFinite(seen)) {
        window.localStorage.setItem(SEEN_KEY(userId), String(rank));
        return;
      }
    } catch {
      return; // Stockage bloqué : pas de fête plutôt qu'une fête répétée.
    }
    if (rank > seen) {
      setOpen(true);
      ref.current?.showModal();
    }
  }, [userId, rank]);

  function close() {
    try {
      window.localStorage.setItem(SEEN_KEY(userId), String(rank));
    } catch {}
    ref.current?.close();
    setOpen(false);
  }

  const [a, b] = LEVEL_GRADIENT[level];
  return (
    <dialog
      ref={ref}
      className="bs-montee"
      aria-labelledby="montee-titre"
      aria-describedby="montee-texte"
      data-testid="level-up"
      data-level={level}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      style={{ ["--a" as string]: a, ["--b" as string]: b }}
    >
      {open && (
        <div className="bs-montee-carte">
          <div className="bs-montee-scene" aria-hidden="true">
            <span className="bs-montee-halo" />
            <span className="bs-montee-anneau" />
            <span className="bs-montee-anneau is-2" />
            {Array.from({ length: 10 }, (_, i) => (
              <span
                key={i}
                className="bs-montee-eclat"
                style={{
                  ["--r" as string]: `${i * 36 + 8}deg`,
                  ["--k" as string]: `${(i % 3) * 60}ms`,
                }}
              />
            ))}
            <span className="bs-montee-image">
              <LevelImage level={level} size={176} eager />
            </span>
          </div>
          <p className="bs-montee-texte bs-montee-t1 text-[12px] font-semibold tracking-[0.18em] text-bs-ink-2 uppercase">
            {copy.kicker}
          </p>
          <h2
            id="montee-titre"
            className="bs-montee-texte bs-montee-t2 mt-2 font-display text-[30px] leading-[1.05] font-bold tracking-[-0.04em] text-bs-ink sm:text-[34px]"
          >
            {copy.title}
          </h2>
          <p className="bs-montee-texte bs-montee-t3 mt-2 text-[15px] leading-snug font-medium text-bs-ink">
            {copy.description}
          </p>
          <p
            id="montee-texte"
            className="bs-montee-texte bs-montee-t3 mt-2 text-[14px] leading-relaxed text-bs-ink-2"
          >
            {copy.text}
          </p>
          <div className="bs-montee-texte bs-montee-t4 mt-6 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              className="bs-btn bs-btn-primary"
              onClick={close}
              autoFocus
            >
              {copy.continue}
            </button>
            {progressHref && copy.viewProgress && (
              <Link
                href={progressHref}
                className="bs-btn bs-btn-secondary"
                onClick={close}
              >
                {copy.viewProgress}
              </Link>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
