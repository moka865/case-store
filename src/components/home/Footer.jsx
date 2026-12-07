import { Link } from 'react-router-dom';
import { STORE_CONFIG } from '../../config/store';
import { useStore } from '../../context/StoreContext';
import { BrandLogo } from '../brand/BrandLogo';
import { SocialLinks } from '../common/SocialLinks';

const STORE_LINKS = [
  { to: '/', label: 'الرئيسية' },
  { to: '/categories', label: 'كل الجرابات' },
  { to: '/customize', label: 'صمم جرابك' },
  { to: '/how-it-works', label: 'إزاي تطلب والشحن' },
];

const linkClass =
  'inline-flex min-h-[44px] items-center text-[15px] text-white/80 transition-colors hover:text-white lg:min-h-[36px]';

/**
 * Brand-black footer: logo + socials, store links, and customer support hours/terms link.
 * Shares the Crimson + Gold rule used by the mobile drawer.
 */
export function Footer() {
  const { setIsModelSelectorOpen } = useStore();
  const year = new Date().getFullYear();

  return (
    <footer className="mt-[var(--section-pad-y)] bg-[var(--brand-black)] text-white">
      <div className="flex h-1 w-full" aria-hidden="true">
        <span className="w-2/3 bg-[var(--brand)]" />
        <span className="w-1/3 bg-[var(--brand-yellow)]" />
      </div>

      <div className="page-container pt-10 pb-6 sm:pt-12 lg:pt-14">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-x-[var(--grid-col-gap)]">
          {/* Brand + socials */}
          <div className="text-start lg:col-span-5">
            <Link
              to="/"
              aria-label={`${STORE_CONFIG.name} — الصفحة الرئيسية`}
              className="inline-flex items-center rounded-[var(--radius-ui)] py-1"
            >
              <BrandLogo size="lg" />
            </Link>

            <p className="mt-4 max-w-[38ch] text-[15px] leading-[1.75] text-white/75">
              {STORE_CONFIG.taglineAr}. كل جراب بيتطبع مخصوص على قالب موبايلك وفتحة كاميرته.
            </p>

            <p className="mt-6 text-[13px] font-bold text-[var(--brand-yellow)]">تابعنا</p>
            <SocialLinks tone="dark" className="mt-2.5" />
          </div>

          {/* Store links */}
          <nav aria-label="روابط المتجر" className="text-start lg:col-span-4 lg:ps-8">
            <h2 className="font-[family-name:var(--font-display)] text-[16px] font-bold text-[var(--brand-yellow)]">
              المتجر
            </h2>
            <ul className="mt-2 grid grid-cols-2 gap-x-4 lg:mt-3 lg:grid-cols-1 lg:gap-y-1">
              {STORE_LINKS.map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className={linkClass}>
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  data-model-selector-trigger="true"
                  onClick={() => setIsModelSelectorOpen(true)}
                  className={`${linkClass} cursor-pointer text-start hover:!text-[var(--brand-yellow)]`}
                >
                  اختار موديل موبايلك
                </button>
              </li>
            </ul>
          </nav>

          {/* Customer support + terms */}
          <div className="text-start lg:col-span-3">
            <h2 className="font-[family-name:var(--font-display)] text-[16px] font-bold text-[var(--brand-yellow)]">
              خدمة العملاء
            </h2>
            <p className="mt-3 max-w-[32ch] text-[15px] leading-[1.7] text-white/80">
              {STORE_CONFIG.contact.supportNoteAr}.
            </p>
            <p className="mt-3 text-[14px] text-white/65">
              مواعيد العمل: {STORE_CONFIG.contact.hoursAr}
            </p>
            <div className="mt-3">
              <Link
                to="/terms"
                className="inline-flex min-h-[44px] items-center text-[15px] font-bold text-[var(--brand-yellow)] underline decoration-[1.5px] underline-offset-[6px] transition-colors hover:text-white lg:min-h-[36px]"
              >
                الشروط والأحكام
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col-reverse items-start justify-between gap-3 border-t border-white/12 pt-5 text-[13px] text-white/60 sm:flex-row sm:items-center">
          <p className="tabular-nums">
            © {year} {STORE_CONFIG.name} — جميع الحقوق محفوظة
          </p>
          <p className="text-white/65">
            {STORE_CONFIG.paymentLabelAr}
          </p>
        </div>
      </div>
    </footer>
  );
}
