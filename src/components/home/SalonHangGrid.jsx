import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import { storeService } from '../../services/storeService';
import { ModelChip } from '../header/ModelChip';
import { ProductCard } from '../product/ProductCard';

function getColsForWidth(width) {
  if (width >= 1800) return 6;
  if (width >= 1360) return 5;
  if (width >= 1024) return 4;
  if (width >= 680) return 3;
  return 2;
}

function useResponsiveCols() {
  const [cols, setCols] = useState(() =>
    typeof window === 'undefined' ? 4 : getColsForWidth(window.innerWidth)
  );

  useEffect(() => {
    const sync = () => {
      const next = getColsForWidth(window.innerWidth);
      setCols((prev) => (prev === next ? prev : next));
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  return cols;
}

/**
 * Unified responsive product grid for غلاف.
 * Every product card uses the same fixed `--card-bg` stage background,
 * scaling columns up on wide screens (2 -> 3 -> 4 -> 5 -> 6).
 */
export function SalonHangGrid({
  categoryId = null,
  headingText = null,
  compactTop = false,
}) {
  const {
    categories,
    searchQuery,
    setSearchQuery,
    phoneSelection,
    selectedModel,
    visualPreviewModel,
    setIsModelSelectorOpen,
    addCatalogProductToCart,
  } = useStore();

  const cols = useResponsiveCols();

  const categoryNameMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.nameAr])),
    [categories]
  );

  const products = useMemo(() => {
    return storeService.getProducts({
      modelId: phoneSelection.modelId,
      modelStatus: phoneSelection.status,
      categoryId,
      searchQuery,
    });
  }, [phoneSelection.modelId, phoneSelection.status, categoryId, searchQuery]);

  const activeCategory = categories.find((c) => c.id === categoryId);

  const sectionHeading = searchQuery.trim()
    ? `نتايج البحث عن "${searchQuery.trim()}"`
    : headingText || (activeCategory ? activeCategory.nameAr : 'كل الجرابات');

  return (
    <section
      id="designs"
      aria-labelledby="designs-heading"
      className={`scroll-mt-[var(--header-offset)] ${
        compactTop
          ? 'pt-[var(--heading-to-content)] pb-[var(--section-pad-y)]'
          : 'section-band'
      }`}
    >
      <div className="page-container">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <h2 id="designs-heading" className="type-h2 text-[var(--ink)]">
              {sectionHeading}
            </h2>
            <ModelChip />
            {categoryId || searchQuery.trim() ? (
              <Link
                to="/categories"
                onClick={() => setSearchQuery('')}
                className="btn-secondary !min-h-[36px] !text-[14px] text-[var(--ink-muted)]"
              >
                عرض الكل
              </Link>
            ) : null}
          </div>
        </div>

        {products.length > 0 ? (
          <div
            className="grid gap-x-[var(--grid-col-gap)] gap-y-[var(--grid-row-gap)]"
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            }}
          >
            <AnimatePresence mode="popLayout">
              {products.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  categoryNameAr={categoryNameMap[product.categoryId] || ''}
                  displayModel={visualPreviewModel}
                  selectedModel={selectedModel}
                  onAdd={addCatalogProductToCart}
                />
              ))}
            </AnimatePresence>
          </div>
        ) : (
          <div className="rounded-[var(--radius-stage)] border border-[var(--border-subtle)] bg-[var(--surface)] p-6 sm:p-8 text-start">
            <p className="type-h3 max-w-[60ch] text-[var(--ink)]">
              {searchQuery.trim()
                ? 'مفيش تصميمات بالاسم ده دلوقتي. جرب كلمة تانية أو ارفع تصميمك.'
                : 'مفيش تصميمات للموديل ده لسه. جرب موبايل تاني أو ارفع تصميمك.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              {searchQuery.trim() ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="btn-primary"
                >
                  امسح البحث
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsModelSelectorOpen(true)}
                  className="btn-primary"
                >
                  اختار موبايل تاني
                </button>
              )}
              <Link to="/customize" className="btn-outline">
                ارفع تصميمك
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
