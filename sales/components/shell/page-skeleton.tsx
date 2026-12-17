// Squelettes affichés dès le clic, le temps que le serveur prépare la page (fichiers loading.tsx) : la coque reste
// en place et le contenu apparaît sans écran figé. Les autres pages ont la barre de navigation (nav-progress.tsx).
// Blocs gris lavande sur le fond clair ; ils ne pulsent que pendant le chargement.

const block = 'animate-pulse rounded-[14px] bg-[#ececf4]';

// Espace d'entraînement : un titre, une rangée d'indicateurs puis des cartes.
export function AppSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-4">
      <div className={`${block} h-9 w-64`} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={`${block} h-[168px]`} style={{ animationDelay: `${i * 70}ms` }} />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.15fr_1.45fr_1fr]">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className={`${block} h-[280px]`} style={{ animationDelay: `${200 + i * 70}ms` }} />
        ))}
      </div>
      <div className={`${block} h-[180px]`} style={{ animationDelay: '400ms' }} />
    </div>
  );
}

// Réglages : un titre et quelques blocs de formulaire.
export function SettingsSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-4 p-3">
      <div className={`${block} h-7 w-56`} />
      <div className={`${block} h-4 w-80 max-w-full`} />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className={`${block} h-[120px]`} style={{ animationDelay: `${i * 80}ms` }} />
      ))}
    </div>
  );
}
