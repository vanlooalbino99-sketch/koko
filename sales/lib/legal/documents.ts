// Textes juridiques anglais de Blackstart AI Closer Pro. Les jetons {{champ}} sont remplacés par les valeurs de
// lib/legal/company.ts (ou par un champ à compléter visible) ; {{doc:slug}} devient un lien vers un autre document.
// Sous-traitants cités : ceux réellement appelés par le code (Render, Supabase, ElevenLabs, Anthropic, Stripe).
// Mesure des visites : lib/analytics (collecte), lib/analytics/measurement.ts (stockage du navigateur et interrupteur).

import { COMPANY, OPTIONAL_FIELDS } from './company.ts';

export const LEGAL_SLUGS = ['notice', 'terms', 'privacy', 'cookies'] as const;
export type LegalSlug = (typeof LEGAL_SLUGS)[number];

// { control } : réglage interactif placé dans le texte (mesure des visites du navigateur, accord du compte connecté).
export type LegalBlock =
  | string
  | { ul: string[] }
  | { table: { head: string[]; rows: string[][] } }
  | { control: 'visit-measurement' | 'visit-consent' };
export type LegalSection = { id: string; heading: string; blocks: LegalBlock[] };
export type LegalDocument = { slug: LegalSlug; title: string; summary: string; sections: LegalSection[] };

const notice: LegalDocument = {
  slug: 'notice',
  title: 'Legal Notice',
  summary: 'Who publishes this website and the Blackstart AI Closer Pro service, and who hosts it.',
  sections: [
    {
      id: 'publisher',
      heading: 'Publisher',
      blocks: [
        'This website and the Blackstart AI Closer Pro service (the “Service”) are published by {{legalName}}, a limited liability company organized under the laws of the State of {{state}}, United States, operating under the trade name {{tradeName}}.',
        {
          ul: [
            'Registered name: {{legalName}}',
            'Legal form: limited liability company (LLC), State of {{state}}',
            '{{state}} Secretary of State entity ID: {{entityId}}',
            'Business address: {{address}}',
            'Email: {{email}}',
          ],
        },
      ],
    },
    {
      id: 'responsible',
      heading: 'Person responsible for publication',
      blocks: ['{{publisher}}, who can be reached at {{email}}.'],
    },
    {
      id: 'hosting',
      heading: 'Hosting',
      blocks: [
        'The Service is hosted by Render Services, Inc., San Francisco, California, United States (render.com). The application runs in Render’s Frankfurt, Germany region.',
        'Account and training data are stored in a PostgreSQL database operated by Supabase, Inc., San Francisco, California, United States (supabase.com).',
      ],
    },
    {
      id: 'ip',
      heading: 'Intellectual property',
      blocks: [
        'The Blackstart name and logo, the design of the website and the application, their texts, graphics, software, call scenarios and prospect personas are the property of {{legalName}} or are used under licence. Any reproduction, representation or adaptation, in whole or in part, without prior written permission is prohibited.',
        'Prospect portraits are illustrations of fictitious people. Any resemblance to a real person in a scenario is coincidental.',
      ],
    },
    {
      id: 'liability',
      heading: 'Liability',
      blocks: [
        'We take care to keep the information on this website accurate and up to date, but we cannot guarantee that it is complete or free of errors. Prices and features shown on the website may change; the conditions that apply to you are those in force when you subscribe.',
        'Links to third-party websites are provided for convenience. We do not control those websites and are not responsible for their content.',
      ],
    },
    {
      id: 'contact',
      heading: 'Contact',
      blocks: [
        'For any question about this notice, write to {{email}}. To learn how we handle personal data, read our {{doc:privacy}}; for cookies, read our {{doc:cookies}}.',
      ],
    },
  ],
};

const terms: LegalDocument = {
  slug: 'terms',
  title: 'Terms of Service',
  summary: 'The rules for using Blackstart AI Closer Pro: accounts, plans, payment, acceptable use and liability.',
  sections: [
    {
      id: 'agreement',
      heading: '1. Agreement',
      blocks: [
        'These Terms of Service (the “Terms”) form a binding agreement between you and {{legalName}} (“Blackstart”, “we”, “us”) for the use of the Blackstart AI Closer Pro website and application (the “Service”). By creating an account or using the Service, you accept these Terms and our {{doc:privacy}}. If you use the Service on behalf of a company, you confirm that you are authorised to accept these Terms for it.',
        'You must be at least 18 years old to use the Service.',
      ],
    },
    {
      id: 'service',
      heading: '2. The Service',
      blocks: [
        'Blackstart AI Closer Pro is a sales training platform. You practise phone calls with AI-generated prospects that speak in real time, then receive an automated analysis, a score, a level and coaching advice, and you follow your progress over time. Prospects, companies and situations in the scenarios are fictitious.',
        'Feedback, scores and coaching produced by the Service are generated by artificial intelligence. They are training aids, may contain mistakes and are not professional, legal or HR advice. Do not use them as the only basis for decisions about a person, such as hiring, evaluating or dismissing an employee.',
      ],
    },
    {
      id: 'account',
      heading: '3. Your account',
      blocks: [
        'You agree to give accurate information when you sign up, to keep your password confidential and to tell us promptly at {{email}} if you think your account has been used without your permission. You are responsible for activity under your account.',
        'On team plans, the account owner can invite members, assign roles and see the training results of members of the workspace. Members accept that their results are visible to the owner and administrators of their workspace.',
      ],
    },
    {
      id: 'plans',
      heading: '4. Free plan, paid plans and payment',
      blocks: [
        'The Free plan includes a small number of short training calls per calendar month. Paid plans (Starter, Pro and Team) are monthly subscriptions, as described on the pricing section of the website at the time you subscribe: Starter includes a set number of calls per calendar month; Pro and Team include unlimited calls within a fair-use limit of call minutes per month; Team is billed per user. Enterprise plans are agreed by quote. Unused calls and minutes do not roll over.',
        'Payments are processed by Stripe. Subscriptions renew automatically each month until cancelled. You can cancel at any time from the Billing page; cancellation takes effect at the end of the current billing period and you keep access until then. Except where the law requires otherwise, payments already made are not refunded.',
        'We may change our prices. Any new price applies from your next billing period, and we will inform you in advance by email or in the application. Prices are shown in US dollars; taxes may apply depending on your location.',
        'Consumers in the European Union or the United Kingdom have a 14-day right of withdrawal for online contracts. By starting a paid training call during that period, you ask us to begin the Service immediately and acknowledge that you lose your right of withdrawal once the Service has been fully performed; otherwise you may be charged in proportion to what has been used.',
      ],
    },
    {
      id: 'use',
      heading: '5. Acceptable use',
      blocks: [
        'You agree not to:',
        {
          ul: [
            'use the Service to break the law, harass anyone, or produce hateful, sexual, violent or discriminatory content;',
            'enter in scenarios, prompts or calls the personal data of real people without a lawful basis, or sensitive data (health, political opinions, payment card numbers and similar);',
            'attempt to imitate a real, identifiable person with the AI prospects;',
            'resell, sublicense or give access to the Service to third parties outside your workspace;',
            'bypass usage limits, scrape the Service, reverse engineer it, or disrupt its security or operation;',
            'use the Service or its outputs to build a competing product or to train an AI model.',
          ],
        },
        'We may suspend or close an account that breaches these Terms, after notice where possible.',
      ],
    },
    {
      id: 'content',
      heading: '6. Your content',
      blocks: [
        'You keep your rights in what you put into the Service: your profile description, custom scenarios, your voice during calls, and the resulting transcripts and reports (“Your Content”). You grant us a limited licence to host, process and display Your Content only to provide, secure and improve the Service for you, including by sending it to the service providers listed in our {{doc:privacy}}.',
        'Calls are recorded and transcribed so that they can be analysed and replayed by you. Do not start a call if you do not want your voice to be recorded.',
      ],
    },
    {
      id: 'ip',
      heading: '7. Our intellectual property',
      blocks: [
        'The Service, its software, design, scenarios, personas, voices and brand belong to {{legalName}} or its licensors. We grant you a personal, non-exclusive, non-transferable right to use the Service for your own training during your subscription. Feedback you send us may be used freely to improve the Service.',
      ],
    },
    {
      id: 'availability',
      heading: '8. Availability and changes',
      blocks: [
        'We work to keep the Service available, but it is provided “as is” and “as available”. Interruptions can happen for maintenance, updates or because of our service providers. We may change or remove features; if a change materially reduces a paid plan, you may cancel it.',
      ],
    },
    {
      id: 'liability',
      heading: '9. Disclaimer and limitation of liability',
      blocks: [
        'To the extent permitted by law, we disclaim all implied warranties, including merchantability, fitness for a particular purpose and non-infringement, and we do not guarantee any sales result from using the Service.',
        'To the extent permitted by law, {{legalName}} will not be liable for indirect, incidental, special or consequential damages, or for loss of profits, revenue or data. Our total liability for any claim relating to the Service is limited to the amounts you paid us in the twelve months before the event giving rise to the claim.',
        'Nothing in these Terms limits liability that cannot be limited by law, nor the mandatory rights you have as a consumer in your country of residence.',
      ],
    },
    {
      id: 'termination',
      heading: '10. Termination',
      blocks: [
        'You can stop using the Service and ask us to delete your account at any time by writing to {{email}}. We may terminate these Terms if you seriously or repeatedly breach them. Sections that by their nature should survive termination (such as intellectual property, liability and governing law) remain in force.',
      ],
    },
    {
      id: 'law',
      heading: '11. Governing law and disputes',
      blocks: [
        'These Terms are governed by the laws of the State of {{state}}, United States, without regard to conflict-of-law rules. Before any legal action, please contact us at {{email}} so we can try to resolve the issue amicably. Any dispute will be brought before the competent courts of the State of {{state}}, unless the law of your country of residence gives you, as a consumer, the right to bring a claim before your local courts.',
        'Consumers in the European Union can also use an approved consumer mediator in their country.',
      ],
    },
    {
      id: 'changes',
      heading: '12. Changes to these Terms',
      blocks: [
        'We may update these Terms. We will announce material changes at least 15 days before they take effect, by email or in the application. If you continue to use the Service after that date, the new Terms apply.',
      ],
    },
    {
      id: 'contact',
      heading: '13. Contact',
      blocks: ['{{legalName}}, {{address}}. Email: {{email}}.'],
    },
  ],
};

const privacy: LegalDocument = {
  slug: 'privacy',
  title: 'Privacy Policy',
  summary: 'What personal data we collect, why, who processes it with us, how long we keep it and your rights (GDPR and CCPA).',
  sections: [
    {
      id: 'controller',
      heading: '1. Who we are',
      blocks: [
        '{{legalName}}, {{address}} (“Blackstart”, “we”) is the controller of the personal data processed through the Blackstart AI Closer Pro website and application. For any privacy question or request, contact us at {{email}}.',
        'EU representative (Article 27 GDPR): {{euRepresentative}}.',
        'When a company subscribes to a team plan, it decides which employees to invite and sees their training results. For that use, the company is the controller and we act as its processor.',
      ],
    },
    {
      id: 'data',
      heading: '2. Data we collect',
      blocks: [
        {
          ul: [
            'Account data: your name, email address, password (stored only as a salted hash), language, role and workspace.',
            'Profile and onboarding data: the description of your job, company, customers and the type of calls you want to practise, used to write your scenarios.',
            'Training data: the scenarios you create or generate, the audio of your calls with AI prospects, their transcripts, durations, scores, levels and coaching reports.',
            'Billing data: your plan, subscription status, invoices and Stripe customer reference. Your card details are collected and stored by Stripe; we never see your full card number.',
            'Technical data: IP address, browser type, the microphone you choose (kept only in your browser), security and error logs, and the cookies described in our {{doc:cookies}}.',
            'Visit data: the pages you view on our website and in the application, when and for how long, how you arrived (for example a search engine, a social network or a campaign link), your approximate location (city, region and country, looked up from your IP address, which we do not keep with this data), your type of device, browser, operating system and language. See section 4.',
            'Messages you send us, for example to our contact address.',
          ],
        },
        'We do not ask for sensitive data. Please do not mention health, political, religious or financial details of real people in your scenarios or calls.',
      ],
    },
    {
      id: 'purposes',
      heading: '3. Why we use it and on what legal basis',
      blocks: [
        {
          table: {
            head: ['Purpose', 'Legal basis (GDPR)'],
            rows: [
              ['Create and manage your account, run your training calls, analyse them and show your progress', 'Performance of our contract with you (Art. 6(1)(b))'],
              ['Write personalised scenarios from your profile', 'Performance of the contract (Art. 6(1)(b))'],
              ['Process payments, invoices and accounting', 'Contract and legal obligations (Art. 6(1)(b) and (c))'],
              ['Secure the Service: rate limits, fraud and abuse prevention, error logs', 'Our legitimate interests (Art. 6(1)(f))'],
              ['Answer your messages and send service emails (account, billing, changes to our terms)', 'Contract and legitimate interests (Art. 6(1)(b) and (f))'],
              ['Remember your language and keep you signed in', 'Strictly necessary for the service you request'],
              ['Measure the audience of our website and application with anonymous statistics', 'Our legitimate interests (Art. 6(1)(f)); audience measurement exempt from consent (section 4)'],
              ['If you agree to it: record your activity in the Service with your account, to support you, improve the Service and follow up with you about your account and our offers', 'Your consent (Art. 6(1)(a)), asked once in the application and withdrawable at any time (section 4)'],
            ],
          },
        },
        'We do not sell your personal data, we do not share it for cross-context behavioural advertising, and we do not use advertising trackers or third-party analytics services. We measure visits ourselves, as explained in section 4.',
      ],
    },
    {
      id: 'visits',
      heading: '4. Visit measurement',
      blocks: [
        'We measure visits to our website and application ourselves, with our own code and on our own servers. No analytics company, advertising network or social network receives this data.',
        {
          ul: [
            'If you are not signed in: a random identifier kept in your browser’s local storage (bs_vid, for 13 months from its creation, not extended by later visits) lets us count visitors and visits, see which pages are viewed, how people arrive and from which city or country. These statistics are used only to measure and improve our audience. They are never linked to an account, a customer file or any other data, even if you create an account later. This audience measurement meets the conditions under which the French data protection authority (CNIL) exempts it from consent.',
            'If you are signed in: the application asks you once whether our team may see your activity with your account. Only if you accept, the pages you view in the Service, when and for how long, your approximate location and your device are recorded with your account, and our team sees this activity, including whether you are online, in our internal customer relationship tool, to support you, understand how the Service is used, improve it and follow up with you about your account and our offers. Your account is then recognised by its session cookie, not by the visitor identifier above, and pages you viewed before signing in are not added to your account. If you decline, or until you answer, your visits are counted only in the anonymous statistics above.',
            'Your approximate location is looked up from your IP address in a database installed on our own servers (IP Geolocation by DB-IP, db-ip.com). Your IP address is not kept with your visit data and is not sent to anyone for this purpose.',
            'Language: until you choose English or French yourself (or in your account settings), we may use the same lookup of your country to choose the language in which our pages are shown. Nothing is recorded for this, whether or not visit measurement is on.',
          ],
        },
        'You can withdraw or give your consent at any time in our {{doc:cookies}}; when you withdraw it, the visit history linked to your account is deleted. On the same page, you can turn visit measurement off for your browser: we then stop recording your visits, signed in or not, and remove the visitor identifier from your browser. If your browser sends a Global Privacy Control or Do Not Track signal, we do not measure your visits, except, if you agreed to it, those linked to your account. You can also object to this processing, or ask us to delete your visit data, by writing to {{email}}.',
      ],
    },
    {
      id: 'ai',
      heading: '5. Artificial intelligence and automated processing',
      blocks: [
        'During a call, your voice is streamed in real time to our voice AI provider so the AI prospect can hear and answer you. After the call, the transcript is analysed by an AI model to produce a score, a level and coaching advice. These results are training feedback only: they do not produce legal effects for you, and you can ask a human at {{email}} to review them.',
        'We do not use your calls to train our own AI models. Our AI providers process your data on our behalf under their business terms and data processing agreements.',
      ],
    },
    {
      id: 'processors',
      heading: '6. Who processes your data with us',
      blocks: [
        'We share personal data only with the service providers we need to run the Service, bound by contract to use it on our instructions:',
        {
          table: {
            head: ['Provider', 'Role', 'Location'],
            rows: [
              ['Render Services, Inc.', 'Application hosting, including our internal customer relationship tool', 'Frankfurt, Germany; Oregon, USA for the internal tool (company based in the USA)'],
              ['Supabase, Inc.', 'Database hosting', 'Cloud region chosen for the project (company based in the USA)'],
              ['ElevenLabs (Eleven Labs, Inc.)', 'Real-time voice of the AI prospects, call recording and transcription', 'USA and EU'],
              ['Anthropic, PBC', 'AI analysis of calls and scenario writing', 'USA'],
              ['Stripe, Inc. and its affiliates', 'Payments, subscriptions and invoices', 'USA and EU'],
            ],
          },
        },
        'Within a team workspace, the owner and administrators can see the members’ results. We may also disclose data if the law requires it, to protect our rights, or to a buyer in case of a merger or acquisition, with the same protections.',
      ],
    },
    {
      id: 'transfers',
      heading: '7. International transfers',
      blocks: [
        'We are a United States company, and some of our providers are in the United States. When personal data from the European Economic Area, the United Kingdom or Switzerland is transferred there, we rely on the EU-U.S. Data Privacy Framework where the provider is certified, or on the European Commission’s Standard Contractual Clauses, with additional safeguards where needed. You can ask us for a copy of these safeguards.',
      ],
    },
    {
      id: 'retention',
      heading: '8. How long we keep it',
      blocks: [
        {
          ul: [
            'Account, profile and training data: as long as your account is open, then deleted within 30 days after you close it, except where we must keep it longer.',
            'Call recordings held by our voice provider: as long as needed to let you replay your calls, and deleted with your account.',
            'Billing records: for the period required by tax and accounting law (generally up to 10 years).',
            'Security logs: up to 12 months.',
            'Visit data: 13 months, then deleted automatically; the history linked to your account is deleted as soon as you withdraw your consent, and with your account if you close it.',
            'Session cookie: 30 days; language cookie: 12 months; demo cookie: 6 hours; visitor identifier: 13 months from its creation; visit identifier: until the tab is closed or after 30 minutes without activity.',
          ],
        },
      ],
    },
    {
      id: 'security',
      heading: '9. Security',
      blocks: [
        'Data is encrypted in transit (HTTPS). Passwords are hashed, access to production systems is restricted, sign-ups and sign-ins are rate limited, and each workspace only sees its own data. No system is perfectly secure; if a breach affects your data, we will notify you and the authorities as the law requires.',
      ],
    },
    {
      id: 'gdpr',
      heading: '10. Your rights (EEA, UK and Switzerland)',
      blocks: [
        'You have the right to access your data, to correct it, to have it erased, to restrict or object to its processing, and to receive it in a portable format. Where processing relies on consent, you can withdraw it at any time. You can export part of your results from the application, and exercise all of these rights by writing to {{email}}. We answer within one month.',
        'You can also lodge a complaint with your local data protection authority (in France, the CNIL: www.cnil.fr).',
      ],
    },
    {
      id: 'ccpa',
      heading: '11. Your rights (California and other U.S. states)',
      blocks: [
        'If you live in California (CCPA as amended by the CPRA) or in another U.S. state with a privacy law, you have the right to know what personal information we collect, use and disclose, to access it, to correct it, to delete it, and to receive it in a portable format. You also have the right not to be discriminated against for exercising these rights.',
        'The categories of personal information we collected in the last 12 months are: identifiers (name, email, IP address); commercial information (plan and payment history); internet activity (logs, and pages viewed on our website and in the Service); geolocation data (approximate, city level); audio information (call recordings); professional information (job description you give us); and inferences (training scores and levels). Sources, purposes and recipients are described above.',
        'We do not sell or share personal information, as those terms are defined by the CCPA, and we do not use sensitive personal information to infer characteristics about you. To make a request, write to {{email}}; we may need to verify your identity, and you can use an authorised agent.',
      ],
    },
    {
      id: 'children',
      heading: '12. Children',
      blocks: ['The Service is intended for adults (18 and over). We do not knowingly collect data from children. If you think a child has given us data, contact us and we will delete it.'],
    },
    {
      id: 'changes',
      heading: '13. Changes',
      blocks: ['We may update this policy. The date at the top shows the latest version; we will inform you of material changes by email or in the application.'],
    },
  ],
};

const cookies: LegalDocument = {
  slug: 'cookies',
  title: 'Cookie Policy',
  summary: 'The few cookies and browser storage items the Service uses. No advertising cookies; our own visit measurement, and your consent to link your visits to your account, can be changed on this page.',
  sections: [
    {
      id: 'what',
      heading: '1. What cookies are',
      blocks: [
        'Cookies are small text files that a website stores in your browser. Similar technologies, such as local storage, keep information on your device in the same way. This policy explains the ones Blackstart AI Closer Pro uses.',
      ],
    },
    {
      id: 'list',
      heading: '2. Cookies we use',
      blocks: [
        'We only use cookies and storage that are strictly necessary for the Service, that remember a choice you made, or that measure our audience ourselves. We do not use advertising cookies or third-party analytics. Our audience measurement meets the conditions under which the French data protection authority (CNIL) exempts it from consent, so no cookie banner is shown; you can still turn it off below. Linking your visits to your account is different: the application asks for your consent once, and you can change your answer below.',
        {
          table: {
            head: ['Name', 'Purpose', 'Type', 'Duration'],
            rows: [
              ['bs_session', 'Keeps you signed in securely; if you agreed to it, also links your visits to your account', 'Strictly necessary, first-party, HTTP-only', '30 days'],
              ['bs_locale', 'Remembers the language you chose (English or French)', 'Preference, first-party', '12 months'],
              ['bs_demo', 'Opens the read-only demo workspace during a demo visit', 'Strictly necessary, first-party, HTTP-only', '6 hours'],
              ['Microphone choice (local storage)', 'Remembers which microphone you selected for calls', 'Preference, stays in your browser', 'Until you clear it'],
              ['bs_vid', 'Random visitor identifier for our own audience measurement, never linked to an account', 'Audience measurement, first-party, local storage', '13 months from its creation'],
              ['bs_sid', 'Groups the pages viewed during one visit', 'Audience measurement, first-party, session storage', 'Until the tab is closed, or 30 minutes without activity'],
              ['bs_vm', 'Remembers that you turned visit measurement off', 'Preference, first-party, local storage', 'Until you turn it back on'],
            ],
          },
        },
      ],
    },
    {
      id: 'measurement',
      heading: '3. Visit measurement',
      blocks: [
        'Turn visit measurement off for this browser: we stop recording your visits, whether you are signed in or not, and remove the visitor identifier. If your browser sends a Global Privacy Control or Do Not Track signal, your visits are not measured, except, if you agreed to it, those linked to your account. Our {{doc:privacy}} explains what is recorded and why.',
        { control: 'visit-measurement' },
        'When you are signed in, a second switch gives or withdraws your consent to have your visits linked to your account. Withdrawing it deletes the history already linked; your visits are then counted only in the anonymous statistics.',
        { control: 'visit-consent' },
      ],
    },
    {
      id: 'third',
      heading: '4. Third-party services',
      blocks: [
        'When you pay or manage your subscription, you are redirected to pages hosted by Stripe, which sets its own cookies to process the payment securely and prevent fraud (see stripe.com/privacy). During a training call, your browser connects directly to our voice AI provider to stream the audio. These providers act under their own policies and our data processing agreements; see our {{doc:privacy}}.',
      ],
    },
    {
      id: 'control',
      heading: '5. How to control cookies',
      blocks: [
        'You can delete or block cookies in your browser settings. If you block the session cookie, you will not be able to sign in; if you delete the language cookie, the Service will use your browser language again. Clearing your browser’s storage also removes the visitor identifier, and your choice to turn visit measurement off: turn it off again afterwards if you wish.',
      ],
    },
    {
      id: 'contact',
      heading: '6. Contact',
      blocks: ['For any question about cookies, write to {{email}}.'],
    },
  ],
};

export const LEGAL_DOCUMENTS: Record<LegalSlug, LegalDocument> = { notice, terms, privacy, cookies };

export function isLegalSlug(value: string): value is LegalSlug {
  return (LEGAL_SLUGS as readonly string[]).includes(value);
}

// Découpe un texte en morceaux : texte brut, champ de la société, ou lien vers un autre document.
export type LegalToken = { kind: 'text'; value: string } | { kind: 'field'; name: string } | { kind: 'doc'; slug: string };

export function tokenize(text: string): LegalToken[] {
  const out: LegalToken[] = [];
  const pattern = /\{\{(doc:)?([a-zA-Z]+)\}\}/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) out.push({ kind: 'text', value: text.slice(last, match.index) });
    out.push(match[1] ? { kind: 'doc', slug: match[2] } : { kind: 'field', name: match[2] });
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push({ kind: 'text', value: text.slice(last) });
  return out;
}

// Un paragraphe qui cite un champ facultatif encore vide (représentant dans l'UE) n'est pas affiché.
export function isParagraphShown(text: string, company: Record<string, string | null> = COMPANY): boolean {
  return !tokenize(text).some((token) => token.kind === 'field' && OPTIONAL_FIELDS.has(token.name) && !company[token.name]);
}
