"use client";

import {
  Phone,
  Smartphone,
  Hash,
  MessageCircle,
  Mail,
  Globe,
  Printer,
  ExternalLink,
} from "lucide-react";
import type { PlaceDetailData } from "@/components/places/PlaceDetailDrawer";
import {
  formatWebsiteUrl,
  formatWhatsAppUrl,
} from "@/lib/places/place-detail-utils";

interface PlaceContactListProps {
  contact: PlaceDetailData["contact"];
}

type ContactRowVariant = "default" | "amber" | "emerald";

interface ContactItem {
  key: string;
  href?: string;
  Icon: typeof Phone;
  iconClassName: string;
  label?: string;
  value: string;
  valueDir?: "ltr";
  valueClassName?: string;
  actionLabel?: string;
  variant: ContactRowVariant;
  external?: boolean;
}

const DEFAULT_ICON_CLASS = "w-4 h-4 text-[#064239] dark:text-emerald-400";
const EXTERNAL_LINK_PROPS = {
  target: "_blank",
  rel: "noopener noreferrer",
} as const;

const ROW_VARIANT_STYLES: Record<
  ContactRowVariant,
  { row: string; label: string; action: string }
> = {
  default: {
    row: "flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-zinc-800 border border-black/5 hover:border-[#064239]/30 transition-all text-xs font-bold text-[#064239] dark:text-zinc-200",
    label: "text-[11px] font-medium text-zinc-400",
    action: "text-[11px] text-[#c8a76a] font-semibold",
  },
  amber: {
    row: "flex items-center justify-between p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 hover:border-amber-400 transition-all text-xs font-bold text-amber-900 dark:text-amber-200",
    label: "text-[11px] font-medium text-zinc-600 dark:text-zinc-400",
    action:
      "text-[11px] bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-0.5 rounded-md font-semibold transition-colors",
  },
  emerald: {
    row: "flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 hover:border-emerald-400 transition-all text-xs font-bold text-emerald-800 dark:text-emerald-200",
    label: "text-[11px] font-medium text-zinc-600 dark:text-zinc-400",
    action:
      "text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-0.5 rounded-md font-semibold transition-colors",
  },
};

function buildContactItems(
  contact: PlaceDetailData["contact"],
): ContactItem[] {
  if (!contact) return [];

  const items: ContactItem[] = [];

  if (contact.short_number) {
    items.push({
      key: "short_number",
      href: `tel:${contact.short_number}`,
      Icon: Hash,
      iconClassName: "w-4 h-4 text-amber-600",
      label: "الرقم المختصر:",
      value: contact.short_number,
      valueDir: "ltr",
      valueClassName: "font-black text-sm tracking-wide",
      actionLabel: "اتصال سريع",
      variant: "amber",
    });
  }

  if (contact.phone) {
    items.push({
      key: "phone",
      href: `tel:${contact.phone}`,
      Icon: Phone,
      iconClassName: DEFAULT_ICON_CLASS,
      label: "هاتف ثابت:",
      value: contact.phone,
      valueDir: "ltr",
      actionLabel: "اتصال",
      variant: "default",
    });
  }
 if (contact.fax) {
  items.push({
    key: "fax",
    Icon: Printer,
    iconClassName: DEFAULT_ICON_CLASS,
    label: "فاكس:",
    value: contact.fax,
    valueDir: "ltr",
    variant: "default",
  });
 }

  if (contact.mobile) {
    items.push({
      key: "mobile",
      href: `tel:${contact.mobile}`,
      Icon: Smartphone,
      iconClassName: DEFAULT_ICON_CLASS,
      label: "موبايل:",
      value: contact.mobile,
      valueDir: "ltr",
      actionLabel: "اتصال",
      variant: "default",
    });
  }

  if (contact.whatsapp) {
    items.push({
      key: "whatsapp",
      href: formatWhatsAppUrl(contact.whatsapp),
      Icon: MessageCircle,
      iconClassName: "w-4 h-4 text-emerald-600",
      label: "واتساب:",
      value: contact.whatsapp,
      valueDir: "ltr",
      actionLabel: "مراسلة",
      variant: "emerald",
      external: true,
    });
  }

  if (contact.email) {
    items.push({
      key: "email",
      href: `mailto:${contact.email}`,
      Icon: Mail,
      iconClassName: DEFAULT_ICON_CLASS,
      label: "البريد:",
      value: contact.email,
      valueDir: "ltr",
      valueClassName: "truncate max-w-[180px]",
      actionLabel: "إرسال",
      variant: "default",
    });
  }

  if (contact.website) {
    items.push({
      key: "website",
      href: formatWebsiteUrl(contact.website),
      Icon: Globe,
      iconClassName: DEFAULT_ICON_CLASS,
      value: contact.website,
      valueClassName: "truncate max-w-[200px]",
      variant: "default",
      external: true,
    });
  }

  return items;
}

function ContactRow({ item }: { item: ContactItem }) {
  const { Icon, variant } = item;
  const styles = ROW_VARIANT_STYLES[variant];
  const content = (
    <>
      <div className="flex items-center gap-2">
        <Icon className={item.iconClassName} />
        {item.label && <span className={styles.label}>{item.label}</span>}
        <span dir={item.valueDir} className={item.valueClassName}>
          {item.value}
        </span>
      </div>
      {item.href &&
        (item.actionLabel ? (
          <span className={styles.action}>{item.actionLabel}</span>
        ) : (
          <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
        ))}
    </>
  );

  if (!item.href) {
    return (
      <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white dark:bg-zinc-800 border border-black/5 text-xs font-bold text-[#064239] dark:text-zinc-200">
        {content}
      </div>
    );
  }
  const linkProps = item.external ? EXTERNAL_LINK_PROPS : undefined;

  return (
    <a href={item.href} {...linkProps} className={styles.row}>
   {content}
    </a>
  );
}

function SocialMediaLinks({ entries }: { entries: Array<[string, string]> }) {
  return (
    <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-800 border border-black/5 space-y-1.5">
      <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 block">
        منصات التواصل الاجتماعي:
      </span>
      <div className="flex flex-wrap gap-1.5">
        {entries.map(([network, url]) => (
          <a
            key={network}
            href={formatWebsiteUrl(url)}
            {...EXTERNAL_LINK_PROPS}
            className="text-[10px] px-2 py-0.5 rounded-md bg-[#f7f4ed] dark:bg-zinc-700 text-[#064239] dark:text-zinc-200 font-bold hover:bg-[#edebe0] transition-all flex items-center gap-1"
          >
            <span>{network}</span>
            <ExternalLink className="w-2.5 h-2.5 opacity-60" />
          </a>
        ))}
      </div>
    </div>
  );
}

export default function PlaceContactList({ contact }: PlaceContactListProps) {
  const contactItems = buildContactItems(contact);
  const socialEntries =
   contact?.social_media &&
    typeof contact.social_media === "object" &&
    !Array.isArray(contact.social_media)
      ? Object.entries(contact.social_media).filter(
          (entry): entry is [string, string] =>
            typeof entry[1] === "string" && entry[1].trim().length > 0,
        )
      : [];

  if (contactItems.length === 0 && socialEntries.length === 0) return null;

  return (
    <div className="space-y-2">
      <h4 className="text-[11px] font-extrabold text-zinc-400 uppercase tracking-wider px-1">
        طرق التواصل المعتمدة
      </h4>

      {contactItems.map((item) => (
        <ContactRow key={item.key} item={item} />
      ))}

      {socialEntries.length > 0 && <SocialMediaLinks entries={socialEntries} />}
    </div>
  );
}