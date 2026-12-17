"use client";

import { isStudentSignedIn } from "./student/mock-session";
import { fetchWebbStudentSession, isLiveWebbApi } from "./webb-client-api";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { FaFacebookF, FaInstagram, FaLine, FaTiktok, FaYoutube } from "react-icons/fa6";
import { LuMail, LuMessageCircle, LuX } from "react-icons/lu";
import { defaultSocialSettings, readDemoAccount, readSocialSettings, type SocialSettings } from "./demo-store";
import { fetchPublicWebBSiteSettings } from "./social-settings-client";
import { emptyWebBBrandingSettings, emptyWebBSocialSettings, getWebBSupportChannels, type WebBBrandingSettings } from "./webb-social-settings-contract";
import { WebBImage } from "./WebBImage";
import WebBSupportLinks from "./WebBSupportLinks";

const mainLinks = [
  { label: "ทำไมต้องสอบกับเรา", href: "/webb#why" },
  { label: "วิชาที่เปิดสอบ", href: "/webb#subjects" },
  { label: "คู่มือการสอบ", href: "/webb#guide" },
  { label: "ขั้นตอนการสมัคร", href: "/webb#steps" },
];

export function WebBBrand({ onClick, studentLoggedIn, logo }: { onClick?: () => void; studentLoggedIn?: boolean; logo?: string } = {}) {
  const pathname = usePathname();
  const [loggedIn, setLoggedIn] = useState(false);
  useEffect(() => {
    if (studentLoggedIn !== undefined) return;
    if (isLiveWebbApi()) {
      let active = true;
      fetchWebbStudentSession()
        .then((response) => { if (active) setLoggedIn(response.ok); })
        .catch(() => { if (active) setLoggedIn(false); });
      return () => { active = false; };
    }
    const checkLogin = () => setLoggedIn(isStudentSignedIn());
    checkLogin();
    window.addEventListener("storage", checkLogin);
    window.addEventListener("webb-demo-auth-updated", checkLogin);
    return () => {
      window.removeEventListener("storage", checkLogin);
      window.removeEventListener("webb-demo-auth-updated", checkLogin);
    };
  }, [studentLoggedIn]);

  const isStudentArea = pathname?.startsWith("/webb/student");
  const isAuthenticated = (studentLoggedIn ?? loggedIn) || isStudentArea;

  return (
    <Link
      className="wb-brand"
      href={isAuthenticated ? "/webb/student?view=overview" : "/webb"}
      aria-label="เรียนต่อมหาลัย TCAS Mock Exam หน้าแรก"
      onClick={onClick}
    >
      {logo ? <WebBImage src={logo} alt="" className="wb-brand-uploaded" /> : (
        <>
          <span className="wb-brand-symbol" aria-hidden="true">
            <span className="wb-brand-person wb-brand-yellow"><i /><b /></span>
            <span className="wb-brand-person wb-brand-orange"><i /><b /></span>
            <span className="wb-brand-person wb-brand-blue"><i /><b /></span>
          </span>
          <span className="wb-brand-copy">
            <strong>เรียนต่อมหาลัย</strong>
            <small>TCAS MOCK EXAM</small>
          </span>
        </>
      )}
    </Link>
  );
}

type PublicSiteSettings = {
  social: SocialSettings & { facebookName?: string };
  branding: WebBBrandingSettings;
};

const PublicSiteLogoContext = createContext("");

export function usePublicSiteLogo() {
  return useContext(PublicSiteLogoContext);
}

export function usePublicSiteSettings() {
  const [settings, setSettings] = useState<PublicSiteSettings>(() => ({
    social: isLiveWebbApi() ? emptyWebBSocialSettings : defaultSocialSettings,
    branding: emptyWebBBrandingSettings,
  }));
  useEffect(() => {
    if (isLiveWebbApi()) {
      let active = true;
      void fetchPublicWebBSiteSettings().then((value) => { if (active) setSettings(value); });
      return () => { active = false; };
    }
    const refresh = () => setSettings((current) => ({ ...current, social: readSocialSettings() }));
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("webb-demo-social-updated", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("webb-demo-social-updated", refresh);
    };
  }, []);
  return settings;
}

export function PublicFooter({ settings }: { settings: PublicSiteSettings }) {
  const { social, branding } = settings;
  const lineHref = social.lineUrl || (social.lineId ? `https://line.me/R/ti/p/${encodeURIComponent(social.lineId)}` : "");
  const footerSocials = [
    { label: "LINE", href: lineHref, icon: <FaLine /> },
    { label: "Facebook", href: social.facebookUrl, icon: <FaFacebookF /> },
    { label: "Instagram", href: social.instagramUrl, icon: <FaInstagram /> },
    { label: "TikTok", href: social.tiktokUrl, icon: <FaTiktok /> },
    { label: "YouTube", href: social.youtubeUrl, icon: <FaYoutube /> },
  ].filter((item) => item.href);
  return (
    <footer className="wb-footer " id="footer">
      <div className="wb-container " id="site-map">
        <div className="wb-footer-grid ">
          <div className="wb-footer-company">
            <WebBBrand logo={branding.logo} />
            {(branding.companyName || branding.companyDescription) && <p>
              {branding.companyName && <b>{branding.companyName}</b>}
              {branding.companyName && branding.companyDescription && <>{" "}<br className="wb-desktop-only" /></>}
              {branding.companyDescription}
            </p>}
          </div>
          <div className="wb-footer-column">
            <h2>เกี่ยวกับเรา</h2>
            {mainLinks.map((link) => (
              <Link key={link.href} href={link.href}>
                {link.label}
              </Link>
            ))}
          </div>
          <div className="wb-footer-column">
            <h2>ติดต่อเรา</h2>
            <p>
              <b>Email:</b>{" "}
              {social.supportEmail ? <a href={`mailto:${social.supportEmail}`}>{social.supportEmail}</a> : "—"}
            </p>
            <p>
              <b>Line:</b>{" "}
              {lineHref ? <a href={lineHref} target="_blank" rel="noreferrer">{social.lineId || "LINE"}</a> : "—"}
            </p>
            <p>
              <b>Facebook:</b>{" "}
              {social.facebookUrl
                ? <a href={social.facebookUrl} target="_blank" rel="noreferrer">{social.facebookName || social.facebookUrl}</a>
                : social.facebookName || "—"}
            </p>
          </div>
          <div className="wb-footer-column">
            <h2>ช่องทางติดตาม</h2>
            <div className="wb-social" aria-label="ช่องทางติดตาม">
              {footerSocials.map((item) => <a key={item.label} href={item.href} aria-label={item.label} target="_blank" rel="noreferrer">{item.icon}</a>)}
            </div>
          </div>
        </div>
        <div className="wb-footer-bottom">
          {branding.companyName && <span>© 2569 {branding.companyName}</span>}
          <FooterLegalLinks />
        </div>
      </div>
    </footer>
  );
}

const legalLinks = [
  { label: "นโยบายการใช้คุกกี้", href: "/webb/policies/cookies" },
  { label: "แผนผังเว็บไซต์", href: "/webb/sitemap" },
  { label: "นโยบายความเป็นส่วนตัว", href: "/webb/policies/privacy" },
  { label: "ข้อตกลงและเงื่อนไขการใช้บริการ", href: "/webb/policies/terms" },
  { label: "นโยบายการยกเลิกและการคืนเงิน", href: "/webb/policies/refund" },
];

function FooterLegalLinks() {
  return (
    <nav className="wb-legal-nav" aria-label="นโยบายและข้อมูลเว็บไซต์">
      {legalLinks.map((link) => (
        <Link key={link.href} href={link.href}>
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

export type PublicStudentSession = "loading" | "guest" | "student" | "unavailable";

export function PublicShell({ children, onStudentSessionChange }: {
  children: ReactNode;
  onStudentSessionChange?: (session: PublicStudentSession) => void;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const [studentLoggedIn, setStudentLoggedIn] = useState(false);
  const [registered, setRegistered] = useState(false);
  const [accountLabel, setAccountLabel] = useState("บัญชีผู้เรียน");
  const [accountAvatar, setAccountAvatar] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(false);
  const socialWidgetRef = useRef<HTMLDivElement>(null);
  const siteSettings = usePublicSiteSettings();
  const { social, branding } = siteSettings;

  const floatingActions = getWebBSupportChannels(social).filter(({ id }) => id === "line" || id === "email");
  const showFloatingSocial =
    floatingActions.length > 0 &&
    Boolean(pathname?.startsWith("/webb")) &&
    !pathname?.includes("/exam");
  useEffect(() => {
    if (isLiveWebbApi()) {
      let active = true;
      fetchWebbStudentSession()
        .then(async (response) => {
          if (!active) return;
          if (!response.ok) {
            setStudentLoggedIn(false);
            setRegistered(false);
            onStudentSessionChange?.(response.status === 401 ? "guest" : "unavailable");
            return;
          }
          const result = await response.json();
          if (!active) return;
          const student = result.student;
          if (result.ok !== true || !student) throw new Error("Invalid student session response");
          setStudentLoggedIn(true);
          setRegistered(true);
          onStudentSessionChange?.("student");
          setAccountLabel(student?.displayName || [student?.firstName, student?.lastName].filter(Boolean).join(" ") || "บัญชีผู้เรียน");
          setAccountAvatar(typeof student?.avatar === "string" ? student.avatar : null);
        })
        .catch(() => {
          if (!active) return;
          setStudentLoggedIn(false);
          setRegistered(false);
          onStudentSessionChange?.("unavailable");
        });
      return () => { active = false; };
    }
    const syncLogin = () => {
      const account = readDemoAccount();
      setStudentLoggedIn(isStudentSignedIn());
      setRegistered(!!account);
      setAccountLabel(account ? [account.firstName, account.lastName].filter(Boolean).join(" ") || account.username : "sss");
    };
    syncLogin();
    window.addEventListener("storage", syncLogin);
    window.addEventListener("webb-demo-auth-updated", syncLogin);
    return () => {
      window.removeEventListener("storage", syncLogin);
      window.removeEventListener("webb-demo-auth-updated", syncLogin);
    };
  }, [onStudentSessionChange]);
  useEffect(() => {
    if (!menuOpen && !helpOpen && !socialOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (menuOpen) menuToggleRef.current?.focus();
        setMenuOpen(false);
        setHelpOpen(false);
        setSocialOpen(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen, helpOpen, socialOpen]);
  useEffect(() => {
    if (!socialOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!socialWidgetRef.current?.contains(event.target as Node)) setSocialOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [socialOpen]);

  function renderSignupAction(mobile = false) {
    if (studentLoggedIn) {
      return <Link className="wb-pill-button wb-pill-yellow" href="/webb/products" onClick={() => mobile && setMenuOpen(false)}>สมัครสอบ</Link>;
    }
    return (
      <>
        <Link className="wb-pill-button wb-pill-outline" href="/webb/login" onClick={() => mobile && setMenuOpen(false)}>เข้าห้องสอบ</Link>
        <Link className="wb-pill-button wb-pill-yellow" href="/webb/register" onClick={() => mobile && setMenuOpen(false)}>สมัครสอบ</Link>
      </>
    );
  }

  function renderAccountAction(mobile = false) {
    if (!studentLoggedIn) return null;
    return (
      <Link
        className={`wb-account-chip${mobile ? " is-mobile" : ""}`}
        href="/webb/student?view=overview"
        onClick={() => mobile && setMenuOpen(false)}
        aria-label={`บัญชี ${accountLabel} · ไปหน้าหลักผู้เรียน`}
      >
        <span className="wb-account-avatar" aria-hidden="true">{accountAvatar ? <img src={accountAvatar} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }} onError={() => setAccountAvatar(null)} /> : accountLabel.slice(0, 1).toUpperCase()}</span>
        <span className="wb-account-copy"><b>{accountLabel}</b><small>บัญชีผู้เรียน</small></span>
      </Link>
    );
  }

  return (
    <div className="webb-site wb-shell">
      <header className="wb-header">
        <div className="wb-container wb-header-inner">
          <WebBBrand studentLoggedIn={studentLoggedIn} logo={branding.logo} />
          <nav className="wb-desktop-nav" aria-label="เมนูหลัก">
            {mainLinks.map((link) => (
              <Link key={link.href} href={link.href}>
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="wb-header-actions">
            {renderSignupAction()}
            {renderAccountAction()}
          </div>
          <button
            className="wb-menu-toggle"
            ref={menuToggleRef}
            type="button"
            aria-label={menuOpen ? "ปิดเมนู" : "เปิดเมนู"}
            aria-expanded={menuOpen}
            aria-controls="wb-mobile-menu"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? (
              <LuX aria-hidden="true" className="wb-menu-close" />
            ) : (
              <span className="wb-hamburger">
                <i />
                <i />
                <i />
              </span>
            )}
          </button>
        </div>
        <div className={`wb-mobile-menu${menuOpen ? " is-open" : ""}`}>
          <button
            className="wb-mobile-backdrop"
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            onClick={() => setMenuOpen(false)}
          />
          <nav
            className="wb-mobile-drawer"
            id="wb-mobile-menu"
            aria-label="เมนูมือถือ"
            aria-hidden={!menuOpen}
            inert={!menuOpen}
          >
            <div className="wb-mobile-drawer-inner">
              <div className="wb-mobile-links">
                {mainLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
              <div className="wb-mobile-actions">
                {studentLoggedIn && renderAccountAction(true)}
                {renderSignupAction(true)}
                <button className="wb-header-help" type="button" onClick={() => { setMenuOpen(false); setHelpOpen(true); }}>ขอความช่วยเหลือ</button>
              </div>
            </div>
          </nav>
        </div>
      </header>
      <PublicSiteLogoContext.Provider value={branding.logo}>{children}</PublicSiteLogoContext.Provider>
      <PublicFooter settings={siteSettings} />
      {showFloatingSocial && (
        <div className={`wb-social-widget${socialOpen ? " is-open" : ""}`} ref={socialWidgetRef}>
          {socialOpen && (
            <div
              className="wb-social-float-menu"
              id="wb-social-float-menu"
              role="group"
              aria-label="ช่องทาง Social & ติดต่อ"
            >
              {floatingActions.map(({ id, label, href }, index) => {
                const isLine = id === "line";
                const Icon = isLine ? FaLine : LuMail;
                const style = {
                  "--item-index": index,
                  backgroundColor: isLine ? "#06c755" : "#2563eb",
                } as CSSProperties & Record<string, string | number>;
                return (
                  <a
                    key={id}
                    href={href}
                    className="wb-social-float-btn"
                    style={style}
                    aria-label={label}
                    title={label}
                    target={isLine ? "_blank" : undefined}
                    rel={isLine ? "noreferrer" : undefined}
                    onClick={() => setSocialOpen(false)}
                  >
                    <span className="wb-social-tip">{label}</span>
                    <i className="wb-social-icon" aria-hidden="true">
                      <Icon />
                    </i>
                  </a>
                );
              })}
            </div>
          )}
          <button
            className={`wb-social-toggle${socialOpen ? " is-active" : ""}`}
            type="button"
            aria-label={socialOpen ? "ปิดเมนู Social" : "เปิดเมนู Social"}
            aria-expanded={socialOpen}
            aria-controls="wb-social-float-menu"
            onClick={() => setSocialOpen((open) => !open)}
          >
            {socialOpen ? (
              <LuX className="wb-toggle-icon is-close" aria-hidden="true" />
            ) : (
              <LuMessageCircle className="wb-toggle-icon is-open" aria-hidden="true" />
            )}
          </button>
        </div>
      )}
      {helpOpen && <div className="wb-contact-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setHelpOpen(false); }}>
        <section className="wb-contact-dialog" role="dialog" aria-modal="true" aria-labelledby="wb-contact-title">
          <button type="button" className="wb-contact-close" aria-label="ปิด" onClick={() => setHelpOpen(false)}>
            <LuX aria-hidden="true" className="size-5" />
          </button>
          <span className="webb-kicker">STUDY UNITH · SUPPORT</span>
          <h2 id="wb-contact-title">เราพร้อมช่วยเหลือ</h2>
          <WebBSupportLinks settings={social} />
        </section>
      </div>}
    </div>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  detail,
}: {
  eyebrow: string;
  title: string;
  detail?: string;
}) {
  return (
    <div className="webb-section-title">
      <span>{eyebrow}</span>
      <h2>{title}</h2>
      {detail && <p>{detail}</p>}
    </div>
  );
}
