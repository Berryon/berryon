import { MARKETING_BILLING } from "../lib/format-usd";
import { DEFAULT_LOCALE, type MarketingLocale } from "../lib/i18n";
import { jaLegalDocuments, jaLegalMeta } from "./locales/legal.ja";
import { koLegalDocuments, koLegalMeta } from "./locales/legal.ko";
import { zhLegalDocuments, zhLegalMeta } from "./locales/legal.zh-CN";

export interface LegalSection {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface LegalDocumentContent {
  title: string;
  description: string;
  updatedAt: string;
  intro: string;
  sections: LegalSection[];
}

export const legalMeta = {
  eyebrow: "Legal",
  updatedAtLabel: "Last updated:",
  contactEmail: "support@berryon.ai",
  footer:
    "If you have questions about this policy or these terms, or want to exercise privacy rights, contact us at support@berryon.ai.",
} as const;

export const legalDocuments = {
  privacy: {
    title: "Privacy Policy",
    description:
      "Read Berryon's Privacy Policy for the public website, AI creative canvas, generation tools, asset handling, account data, and payment records.",
    updatedAt: "September 18, 2026",
    intro:
      "This Privacy Policy explains how Berryon collects, uses, shares, stores, and protects information when you use our AI canvas, generation, asset management, Agent chat, website, and related services. Berryon is operated by DUMBOTECH LTD.",
    sections: [
      {
        title: "1. Who We Are and Data Controller",
        paragraphs: [
          "Berryon is operated by DUMBOTECH LTD, a private limited company registered in England and Wales (company number 16497730), with its registered office at 128 City Road, London, EC1V 2NX, United Kingdom.",
          "DUMBOTECH LTD is the data controller for the personal information described in this policy, including for the purposes of the UK GDPR and, where applicable, the EU GDPR. You can contact us about privacy and data protection at support@berryon.ai.",
        ],
      },
      {
        title: "2. Information We Collect",
        paragraphs: [
          "We collect information you provide directly, information generated when you use the service, and information provided by third parties when you choose to use login, payment, or integrated features.",
        ],
        bullets: [
          "Account information: name, email, avatar, login method, sessions, timezone, invite codes, and referral relationships.",
          "Content information: projects, canvas data, prompts, reference images, uploaded or pasted images and videos, asset library content, generated outputs, Agent chat messages, and feedback.",
          "Transaction information: top-up amount, currency, order status, Stripe customer or checkout identifiers, payment records, and billing portal access. We do not store full card numbers.",
          "Usage and device information: IP address, browser and device data, access times, features used, generation task status, model usage and charges, error logs, rate limits, and security events.",
          "Cookies and local storage: used for sessions, language preferences, invite attribution, drafts, interface preferences, and security protection.",
        ],
      },
      {
        title: "3. How We Use Information",
        bullets: [
          "To provide, maintain, and improve Berryon, including project saving, canvas sync, media upload, AI image and video generation, inpainting, AI image enhancement, background removal, layer decomposition, Agent actions, and asset management.",
          "To process authentication, invite codes, top-ups, refunds, order history, and support requests.",
          "To monitor reliability, debug errors, measure usage, improve product experience, and evaluate model and feature performance.",
          "To prevent fraud, abuse, spam, unauthorized access, malicious uploads, quota circumvention, and other violations of our terms.",
          "To detect, prevent, investigate, and enforce against prohibited pornographic, sexually explicit, non-consensual sexual, child sexual abuse, sexual exploitation, or other unsafe sexual content.",
          "To comply with legal, accounting, tax, dispute, platform safety, and rights-protection obligations.",
          "Where UK, EU, or similar data protection law requires a legal basis, we rely on: performing our contract with you; our legitimate interests in operating, securing, and improving Berryon; your consent where you give it; and our legal obligations.",
        ],
      },
      {
        title: "4. Third-Party Service Providers",
        paragraphs: [
          "We may share information with third-party service providers as needed to operate the service. We do not sell your personal information. These providers may include AI model and inference services, cloud storage and CDN, payment processing, authentication, email delivery, security verification, hosting infrastructure, log analytics, error monitoring, and customer support.",
          "When you use AI generation, editing, Agent, or other intelligent features, your prompts, reference image or video URLs, canvas context, selected elements, generation parameters, and necessary metadata may be sent to third-party AI services to fulfill your request. Specific providers may vary by feature, model, region, or runtime environment.",
        ],
      },
      {
        title: "5. Content and Media Storage",
        paragraphs: [
          "Images, videos, thumbnails, and related metadata you upload or generate may be stored in cloud object storage and loaded through Berryon's CDN domain. Project canvas data and Agent messages are stored in our database so you can reopen projects, continue editing, and view history.",
          "We may review, classify, restrict, block, delete, or preserve prompts, uploads, outputs, task metadata, and account records when reasonably necessary to enforce safety rules, including the prohibition on pornographic or sexually explicit content, or to comply with law.",
          "If you delete a project, asset, or account, we will delete or de-identify related records according to product capabilities. Backups, caches, logs, payment records, copies already processed by third parties, or information retained for legal, security, anti-fraud, or dispute purposes may remain for a reasonable period.",
        ],
      },
      {
        title: "6. Security",
        paragraphs: [
          "We use reasonable technical and organizational safeguards, including HTTPS/TLS, access controls, permission checks, rate limits, hosted third-party payments, and necessary audit logs. No internet transmission or electronic storage method is completely secure, and you should also protect your email, devices, and account access.",
        ],
      },
      {
        title: "7. Retention",
        paragraphs: [
          "We keep information only as long as needed for the purposes described in this policy. Account, project, canvas, media, asset, chat, and feedback data are generally retained until you delete the relevant content or account. Payment, accounting, tax, security, anti-fraud, and dispute records may be retained longer as required by law or legitimate business needs.",
        ],
      },
      {
        title: "8. Your Rights",
        paragraphs: [
          "Depending on your location, you may have rights to access, correct, delete, restrict, object to, export, or withdraw consent for processing personal information. You can also update account information or request account deletion in the product. We will process verified requests within the period required by applicable law.",
        ],
        bullets: [
          "If you are in the United Kingdom or the European Economic Area, your rights include access, rectification, erasure, restriction of processing, objection to processing, data portability, and withdrawal of consent. Withdrawing consent does not affect processing carried out before you withdrew it.",
          "To exercise a right, contact support@berryon.ai. We may ask for the information needed to verify your identity, and we will respond within the period required by applicable law, generally within one month for UK and EEA requests.",
          "If you are in the United Kingdom and are not satisfied with our response, you can complain to the Information Commissioner's Office (ICO), Wycliffe House, Water Lane, Wilmslow, Cheshire, SK9 5AF, United Kingdom, or through ico.org.uk. If you are in the EEA, you can complain to your local supervisory authority.",
        ],
      },
      {
        title: "9. Children's Privacy",
        paragraphs: [
          "Berryon is not intended for children under 13. If you are under 18 or under the age of majority where you live, you should use the service only with permission and supervision from a parent or legal guardian. If we learn that we collected personal information from a child who does not meet the age requirement, we will take reasonable steps to delete it.",
        ],
      },
      {
        title: "10. International Transfers",
        paragraphs: [
          "We and our service providers may process and store information outside your country or region. Data protection rules may differ between jurisdictions. We will use reasonable safeguards where required by applicable law. Where required, those safeguards may include the UK International Data Transfer Agreement, the UK Addendum to the EU Standard Contractual Clauses, and the EU Standard Contractual Clauses.",
        ],
      },
      {
        title: "11. Updates",
        paragraphs: [
          "We may update this Privacy Policy from time to time. Material changes will be communicated by updating this page, in-product notice, or other reasonable means. Continued use after the updated policy takes effect means you accept the update.",
        ],
      },
    ],
  },
  terms: {
    title: "Terms of Service",
    description:
      "Read Berryon's Terms of Service for the public website, AI creative canvas, generation tasks, your balance, payments, and acceptable use.",
    updatedAt: "September 18, 2026",
    intro:
      "These Terms of Service govern your access to and use of Berryon's website, AI canvas, generation, editing, asset management, Agent chat, payment, and related services. Berryon is operated by DUMBOTECH LTD. By using the service, you agree to these Terms and our Privacy Policy.",
    sections: [
      {
        title: "1. Who We Are and This Agreement",
        paragraphs: [
          "Berryon is operated by DUMBOTECH LTD, a private limited company registered in England and Wales (company number 16497730), with its registered office at 128 City Road, London, EC1V 2NX, United Kingdom. These Terms form an agreement between you and DUMBOTECH LTD, and you can contact us at support@berryon.ai.",
        ],
      },
      {
        title: "2. Service Description",
        paragraphs: [
          "Berryon is an AI infinite-canvas workspace for designers and creators. You can create projects, upload, organize, edit, and generate images or videos on a canvas, and use prompts, reference assets, and Agent chat to support creative work.",
          "The service may include image generation, image-to-image, inpainting, AI image enhancement, background removal, layer decomposition, video generation and editing, asset libraries, balance top-ups, and other features we introduce over time.",
        ],
      },
      {
        title: "3. Accounts and Security",
        bullets: [
          "You must provide accurate, complete, and current account information and are responsible for activity under your account.",
          "You must protect your login email, devices, OAuth accounts, and session access. Notify us if you suspect unauthorized use.",
          "Beta access, invite codes, and other promotional rules may be changed, suspended, or discontinued at any time.",
          "We may limit, suspend, or terminate your account or access if you violate these Terms, applicable law, or may harm Berryon, other users, or third parties.",
        ],
      },
      {
        title: "4. User Content",
        paragraphs: [
          'Prompts, text, images, videos, canvas data, reference cards, chat messages, and other materials you submit, upload, paste, save, or send to the service are "Input." Images, videos, text, metadata, and other results generated or returned by the service are "Output." Input and Output are together "User Content."',
          "You retain rights in your Input. You grant Berryon a worldwide, non-exclusive, royalty-free license to host, copy, process, transmit, display, format, create derivative results from, and store User Content as needed to provide, maintain, protect, troubleshoot, improve, and promote the service.",
        ],
      },
      {
        title: "5. Content Rights and Responsibility",
        bullets: [
          "You represent that you own or have all rights, permissions, and consents needed to upload, submit, process, and use your Input, including images, videos, likenesses, brands, trademarks, fonts, works, and reference materials.",
          "Subject to your compliance with these Terms, we do not claim ownership of your Input or Output generated through your use of the service. Output rights may be affected by applicable law, third-party model or platform terms, rights in the Input, third-party rights, and AI-generated content rules.",
          "You are responsible for evaluating the accuracy, legality, originality, commercial usability, and third-party-rights risks of Output. Berryon does not guarantee that Output is copyrightable, trademarkable, or suitable for any specific commercial use.",
          "If you publish, sell, advertise, distribute, or otherwise use Output, you are responsible for complying with applicable AI disclosure, advertising, intellectual property, publicity, privacy, and platform rules.",
        ],
      },
      {
        title: "6. Acceptable Use",
        bullets: [
          "Do not use the service for unlawful, fraudulent, infringing, harassing, hateful, violent extremist, malware, phishing, spam, security-circumvention, or quota-abuse activity.",
          "Do not upload or generate content that infringes intellectual property, privacy, publicity, trademark, trade secret, or other third-party rights.",
          "Do not request, upload, generate, edit, publish, sell, or distribute pornographic, sexually explicit, adult sexual, fetish, or nudity-focused content, including attempts to sexualize real people or realistic likenesses.",
          "Do not create or distribute child sexual abuse material, non-consensual sexual content, malicious deepfakes, impersonation, public deception, transaction fraud, or content likely to cause real-world harm.",
          "Do not use crawlers, mass registration, shared accounts, resale, reverse engineering, interface attacks, abuse of the signup balance, or other automation that harms service stability or business rules.",
          "Do not use Output as the sole basis for medical, legal, financial, investment, safety, employment, credit, insurance, or other high-stakes decisions.",
        ],
      },
      {
        title: "7. AI Disclaimer",
        paragraphs: [
          "AI and machine learning are uncertain technologies. Output may be inaccurate, incomplete, repetitive, outdated, biased, inconsistent with prompts, or contain unwanted elements. Generation tasks may fail, time out, queue, be refused by models, or become unavailable due to third-party service issues.",
          "Models, providers, features, parameters, prices, concurrency limits, rate limits, and available regions may change for business, cost, compliance, safety, or technical reasons. We do not guarantee permanent availability of any model or feature.",
        ],
      },
      {
        title: "8. Balance, Payment, and Refunds",
        bullets: [
          "Your Berryon balance is a prepaid amount in US dollars that pays for generations on Berryon. It is not a bank account or deposit, earns no interest, and cannot be redeemed for cash, transferred, or sold unless we expressly allow it. A balance does not expire.",
          `Topping up means you agree to the price, currency, and payment terms shown at checkout. A top-up can be any amount from ${MARKETING_BILLING.minTopUp} to ${MARKETING_BILLING.maxTopUp}. There is no top-up fee: the balance grows by exactly the amount you pay. Each generation and Agent conversation is charged from the balance at the price shown before it runs, which is the model provider's price plus a platform fee of ${MARKETING_BILLING.usageMarkup}. Payments are handled by a third-party payment processor.`,
          "Except where required by law or expressly approved by us, top-ups are generally non-refundable. Confirm the amount before payment.",
          "Failed generations caused by server errors, model issues, or timeouts are refunded to your balance automatically according to product rules. Violations of these Terms, non-compliant content, voluntary cancellation, deleted results, dissatisfaction with results, or third-party policy refusal may not qualify for refunds.",
          "Balance we grant without payment, such as the signup balance or a manual grant, may be adjusted, withdrawn, limited, or discontinued by us.",
        ],
      },
      {
        title: "9. Third-Party Services",
        paragraphs: [
          "The service depends on third-party AI model and inference, cloud storage, CDN, payment, authentication, email, security verification, hosting infrastructure, log analytics, and other providers. Your use may also be affected by their terms, policies, and technical limits.",
          "We do not control third-party service availability, speed, output quality, pricing, policy changes, or failures. We will reasonably assist with interruptions or issues, but are not liable beyond the extent permitted by law.",
        ],
      },
      {
        title: "10. Account Deletion and Termination",
        paragraphs: [
          "You may request account deletion through the product or by contacting us. After deletion, access to the service and related content will stop. We will delete or de-identify relevant account data, but backups, caches, logs, payment records, third-party processed copies, and information retained for legal, security, anti-fraud, dispute, or accounting reasons may remain for a reasonable period.",
        ],
      },
      {
        title: "11. Intellectual Property and Feedback",
        paragraphs: [
          "Berryon's software, interface, brand, design, code, systems, model orchestration, documentation, and other platform content are owned by DUMBOTECH LTD or its licensors. You may not copy, modify, reverse engineer, rent, resell, or otherwise commercialize the service itself without authorization.",
          "If you submit feedback, suggestions, or ideas, you agree that we may use them without restriction to improve the service and without paying you.",
        ],
      },
      {
        title: "12. Limitation of Liability",
        paragraphs: [
          'To the maximum extent permitted by law, the service is provided "as is" and "as available." We do not warrant that the service will be uninterrupted, error-free, secure, meet all your needs, or that Output will be accurate, lawful, or fit for a particular purpose.',
          "To the maximum extent permitted by law, we are not liable for indirect, incidental, special, punitive, or consequential damages. Our total liability related to your use of the service is limited to the amount you paid Berryon in the 12 months before the claim.",
          "Nothing in these Terms excludes or limits any liability that cannot be excluded or limited under applicable law, including liability for death or personal injury caused by our negligence, for fraud or fraudulent misrepresentation, and, for consumers, the rights given by the mandatory consumer law of your country of residence, including the Consumer Rights Act 2015 in the United Kingdom.",
        ],
      },
      {
        title: "13. Updates",
        paragraphs: [
          "We may update these Terms for product, business, technical, safety, or legal reasons. Material changes will be communicated by updating this page, in-product notice, or other reasonable means. Continued use after updated Terms take effect means you accept the update.",
        ],
      },
      {
        title: "14. Governing Law and Jurisdiction",
        paragraphs: [
          "These Terms and any dispute or claim arising out of or in connection with them or their subject matter are governed by the laws of England and Wales.",
          "The courts of England and Wales have exclusive jurisdiction, except that if you are a consumer, you may also bring proceedings in the courts of the country where you live, and nothing in these Terms affects the mandatory rights and protections that the law of your country of residence gives you. Either party may also apply to any competent court for interim or protective relief.",
        ],
      },
    ],
  },
} as const satisfies Record<"privacy" | "terms", LegalDocumentContent>;

export function getLegalMeta(locale: MarketingLocale = DEFAULT_LOCALE) {
  if (locale === "zh-CN") {
    return zhLegalMeta;
  }

  if (locale === "ja") {
    return jaLegalMeta;
  }

  if (locale === "ko") {
    return koLegalMeta;
  }

  return legalMeta;
}

export function getLegalDocuments(locale: MarketingLocale = DEFAULT_LOCALE) {
  if (locale === "zh-CN") {
    return zhLegalDocuments;
  }

  if (locale === "ja") {
    return jaLegalDocuments;
  }

  if (locale === "ko") {
    return koLegalDocuments;
  }

  return legalDocuments;
}

export function getLegalDocument(
  slug: keyof typeof legalDocuments,
  locale: MarketingLocale = DEFAULT_LOCALE,
) {
  return getLegalDocuments(locale)[slug];
}
