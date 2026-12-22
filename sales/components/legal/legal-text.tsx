import Link from 'next/link';
import { COMPANY, FIELD_LABELS, TODO_LABEL, type CompanyField } from '@/lib/legal/company';
import { LEGAL_DOCUMENTS, isLegalSlug, isParagraphShown, tokenize, type LegalBlock } from '@/lib/legal/documents';
import { VisitConsentToggle } from './visit-consent-toggle';
import { VisitMeasurementToggle } from './visit-measurement-toggle';

const isField = (name: string): name is CompanyField => name in COMPANY;

// Champ de la société : sa valeur, un lien mailto pour l'e-mail, ou un champ à compléter bien visible.
function Field({ name }: { name: string }) {
  if (!isField(name)) return <>{name}</>;
  const value = COMPANY[name];
  if (!value) {
    return (
      <mark data-legal-todo={name} className="rounded-md bg-bs-orange/20 px-1.5 py-0.5 font-semibold text-bs-ink ring-1 ring-bs-orange/70 [box-decoration-break:clone]">
        [{TODO_LABEL}: {FIELD_LABELS[name]}]
      </mark>
    );
  }
  if (name === 'email') {
    return (
      <a href={`mailto:${value}`} className="font-medium text-bs-blue underline underline-offset-2">
        {value}
      </a>
    );
  }
  return <>{value}</>;
}

export function LegalInline({ text }: { text: string }) {
  return (
    <>
      {tokenize(text).map((token, i) => {
        if (token.kind === 'text') return <span key={i}>{token.value}</span>;
        if (token.kind === 'field') return <Field key={i} name={token.name} />;
        if (!isLegalSlug(token.slug)) return null;
        return (
          <Link key={i} href={`/legal/${token.slug}`} className="font-medium text-bs-blue underline underline-offset-2">
            {LEGAL_DOCUMENTS[token.slug].title}
          </Link>
        );
      })}
    </>
  );
}

export function LegalBlockView({ block }: { block: LegalBlock }) {
  if (typeof block === 'string') {
    if (!isParagraphShown(block)) return null;
    return (
      <p>
        <LegalInline text={block} />
      </p>
    );
  }
  if ('control' in block) return block.control === 'visit-consent' ? <VisitConsentToggle /> : <VisitMeasurementToggle />;
  if ('ul' in block) {
    return (
      <ul className="grid list-disc gap-2 pl-5 marker:text-bs-blue">
        {block.ul.map((item, i) => (
          <li key={i}>
            <LegalInline text={item} />
          </li>
        ))}
      </ul>
    );
  }
  const { head, rows } = block.table;
  return (
    <>
      {/* Téléphone : une carte par ligne, chaque valeur sous son intitulé (pas de tableau à faire défiler). */}
      <ul className="grid gap-3 sm:hidden">
        {rows.map((row, r) => (
          <li key={r} className="rounded-2xl border border-bs-line bg-white p-4 shadow-[var(--bs-shadow-sm)]">
            <p className="font-semibold text-bs-ink">
              <LegalInline text={row[0]} />
            </p>
            <dl className="mt-2 grid gap-2 text-[15px]">
              {row.slice(1).map((cell, c) => (
                <div key={c}>
                  <dt className="text-[12px] font-bold tracking-[0.04em] text-bs-ink-2 uppercase">{head[c + 1]}</dt>
                  <dd className="text-bs-ink">
                    <LegalInline text={cell} />
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto rounded-2xl border border-bs-line bg-white shadow-[var(--bs-shadow-sm)] sm:block">
        <table className="w-full min-w-[520px] border-collapse text-left text-[14.5px]">
          <thead className="bg-bs-soft">
            <tr>
              {head.map((cell) => (
                <th key={cell} scope="col" className="border-b border-bs-line px-4 py-3 text-[12.5px] font-bold tracking-[0.04em] text-bs-ink uppercase">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className="align-top [&:not(:last-child)>td]:border-b [&:not(:last-child)>td]:border-bs-line">
                {row.map((cell, c) => (
                  <td key={c} className={c === 0 ? 'px-4 py-3 font-semibold text-bs-ink' : 'px-4 py-3 text-bs-ink'}>
                    <LegalInline text={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
