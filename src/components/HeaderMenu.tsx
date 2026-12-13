"use client";

import { useTranslations } from "next-intl";
import { signOut, useSession } from "next-auth/react";
import { Heart, LogIn, LogOut, MapPin, Menu, MessagesSquare, PawPrint, ShieldCheck, Stethoscope } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link, usePathname } from "@/i18n/navigation";
import { CHANNEL_ENABLED } from "@/lib/channel/constants";
import { getPrivacyContact } from "@/lib/legal/privacy";

const NAV_ITEMS = [
  { href: "/places", labelKey: "places", icon: MapPin },
  { href: "/profile/dogs", labelKey: "myDog", icon: PawPrint },
  { href: "/favorites", labelKey: "favorites", icon: Heart },
  { href: "/vets", labelKey: "vets", icon: Stethoscope },
  // 동네 이야기 — 스위치가 켜졌을 때만(채널 설계 §3-2).
  ...(CHANNEL_ENABLED ? [{ href: "/channel", labelKey: "channel", icon: MessagesSquare } as const] : []),
] as const;

/**
 * 계정 메뉴 (DESIGN.md v3.0 §5 Global Header).
 *
 * 헤더 가운데를 검색 알약이 쓰므로 화면 이동 링크는 이 메뉴로 모은다. **비로그인에서도 열린다** —
 * 좁은 폭에서 로고 말고 이동할 길이 사라지면 안 된다. 현재 화면은 `aria-current`로 알린다.
 */
export default function HeaderMenu() {
  const t = useTranslations("header");
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const isAuthenticated = status === "authenticated" && !!session?.user;
  // 책임자·연락처가 설정되기 전에는 처리방침 링크를 두지 않는다(페이지도 404).
  const hasPrivacyPolicy = getPrivacyContact() !== null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("menu")}
        className="flex h-11 items-center gap-2 rounded-full border border-border px-3 text-sm font-medium text-content outline-none transition-colors hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Menu className="size-4" aria-hidden="true" />
        <span className="hidden max-w-[8rem] truncate sm:inline">
          {isAuthenticated ? (session.user?.name ?? t("account")) : t("login")}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="z-dropdown min-w-[13rem]">
        <DropdownMenuLabel>{t("primaryNav")}</DropdownMenuLabel>
        {NAV_ITEMS.map(({ href, labelKey, icon: Icon }) => {
          const current = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <DropdownMenuItem key={href} asChild>
              <Link href={href} aria-current={current ? "page" : undefined} className="min-h-11">
                <Icon className="size-4" aria-hidden="true" />
                {t(labelKey)}
              </Link>
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        {isAuthenticated ? (
          <DropdownMenuItem onSelect={() => signOut()} className="min-h-11">
            <LogOut className="size-4" aria-hidden="true" />
            {t("logout")}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem asChild>
            <Link href="/login" className="min-h-11">
              <LogIn className="size-4" aria-hidden="true" />
              {t("login")}
            </Link>
          </DropdownMenuItem>
        )}
        {hasPrivacyPolicy && (
          <DropdownMenuItem asChild>
            <Link href="/privacy" aria-current={pathname === "/privacy" ? "page" : undefined} className="min-h-11">
              <ShieldCheck className="size-4" aria-hidden="true" />
              {t("privacy")}
            </Link>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
