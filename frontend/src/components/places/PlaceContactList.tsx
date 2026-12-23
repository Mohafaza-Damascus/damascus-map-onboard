"use client";

import {
  Phone,
  Smartphone,
  Hash,
  MessageCircle,
  Mail,
  Globe,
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

export default function PlaceContactList({ contact }: PlaceContactListProps) {
  const hasAnyContact = Boolean(
    contact?.phone ||
      contact?.mobile ||
      contact?.short_number ||
      contact?.whatsapp ||
      contact?.email ||
      contact?.website ||
      (contact?.social_media && Object.keys(contact.social_media).length > 0),
  );

  if (!hasAnyContact) return null;

  return (
    <div className="space-y-2">
      <h4 className="text-[11px] font-extrabold text-zinc-400 uppercase tracking-wider px-1">
        طرق التواصل المعتمدة
      </h4>
      {contact?.short_number && (
        <a
          href={`tel:${contact.short_number}`}
          className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 hover:border-amber-400 transition-all text-xs font-bold text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-center gap-2">
            <Hash className="w-4 h-4 text-amber-600" />
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              الرقم المختصر:
            </span>
            <span dir="ltr" className="font-black text-sm tracking-wide">
              {contact.short_number}
            </span>
          </div>
          <span className="text-[11px] bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-0.5 rounded-md font-semibold transition-colors">
            اتصال سريع
          </span>
        </a>
      )}
      {contact?.phone && (
        <a
          href={`tel:${contact.phone}`}
          className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-zinc-800 border border-black/5 hover:border-[#064239]/30 transition-all text-xs font-bold text-[#064239] dark:text-zinc-200"
        >
          <div className="flex items-center gap-2">
            <Phone className="w-4 h-4 text-[#064239] dark:text-emerald-400" />
            <span className="text-[11px] font-medium text-zinc-400">
              هاتف ثابت:
            </span>
            <span dir="ltr">{contact.phone}</span>
          </div>
          <span className="text-[11px] text-[#c8a76a] font-semibold">
            اتصال
          </span>
        </a>
      )}
      {contact?.mobile && (
        <a
          href={`tel:${contact.mobile}`}
          className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-zinc-800 border border-black/5 hover:border-[#064239]/30 transition-all text-xs font-bold text-[#064239] dark:text-zinc-200"
        >
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#064239] dark:text-emerald-400" />
            <span className="text-[11px] font-medium text-zinc-400">
              موبايل:
            </span>
            <span dir="ltr">{contact.mobile}</span>
          </div>
          <span className="text-[11px] text-[#c8a76a] font-semibold">
            اتصال
          </span>
        </a>
      )}
      {contact?.whatsapp && (
        <a
          href={formatWhatsAppUrl(contact.whatsapp)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 hover:border-emerald-400 transition-all text-xs font-bold text-emerald-800 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-emerald-600" />
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              واتساب:
            </span>
            <span dir="ltr">{contact.whatsapp}</span>
          </div>
          <span className="text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-0.5 rounded-md font-semibold transition-colors">
            مراسلة
          </span>
        </a>
      )}
      {contact?.email && (
        <a
          href={`mailto:${contact.email}`}
          className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-zinc-800 border border-black/5 hover:border-[#064239]/30 transition-all text-xs font-bold text-[#064239] dark:text-zinc-200"
        >
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#064239] dark:text-emerald-400" />
            <span className="text-[11px] font-medium text-zinc-400">
              البريد:
            </span>
            <span dir="ltr" className="truncate max-w-[180px]">
              {contact.email}
            </span>
          </div>
          <span className="text-[11px] text-[#c8a76a] font-semibold">
            إرسال
          </span>
        </a>
      )}
      {contact?.website && (
        <a
          href={formatWebsiteUrl(contact.website)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-zinc-800 border border-black/5 hover:border-[#064239]/30 transition-all text-xs font-bold text-[#064239] dark:text-zinc-200"
        >
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#064239] dark:text-emerald-400" />
            <span className="truncate max-w-[200px]">{contact.website}</span>
          </div>
          <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
        </a>
      )}
      {contact?.social_media &&
        typeof contact.social_media === "object" &&
        Object.keys(contact.social_media).length > 0 && (
          <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-800 border border-black/5 space-y-1.5">
            <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 block">
              منصات التواصل الاجتماعي:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(contact.social_media).map(([network, url]) => (
                <a
                  key={network}
                  href={formatWebsiteUrl(String(url))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] px-2 py-0.5 rounded-md bg-[#f7f4ed] dark:bg-zinc-700 text-[#064239] dark:text-zinc-200 font-bold hover:bg-[#edebe0] transition-all flex items-center gap-1"
                >
                  <span>{network}</span>
                  <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                </a>
              ))}
            </div>
          </div>
        )}
    </div>
  );
}