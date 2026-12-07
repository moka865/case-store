import case1Sm from '../assets/showcase/case-1-sm.webp';
import case1 from '../assets/showcase/case-1.webp';
import case2Sm from '../assets/showcase/case-2-sm.webp';
import case2 from '../assets/showcase/case-2.webp';
import case3Sm from '../assets/showcase/case-3-sm.webp';
import case3 from '../assets/showcase/case-3.webp';
import case4Sm from '../assets/showcase/case-4-sm.webp';
import case4 from '../assets/showcase/case-4.webp';

/**
 * Real transparent WebP phone case cutouts generated from `Cases/1-4.png` with uniform
 * neutral studio shadows calibrated for the unified Logo Gold (`--hero-stage-bg: #FECE05`)
 * hero canvas, ordered for maximum visual contrast across the endless promenade.
 */
export const SHOWCASE_CASES = [
  {
    id: 'morning-shift-edition',
    productSlug: 'morning-shift-edition',
    name: 'Morning Shift Edition',
    price: 285,
    imageUrl: case2,
    imageSmUrl: case2Sm,
    width: 600,
    height: 1140,
    altAr: 'جراب Morning Shift Edition أسود مطفي بتصميم جرافيك ستريت',
  },
  {
    id: 'persian-stallions',
    productSlug: 'persian-stallions',
    name: 'Persian Stallions',
    price: 295,
    imageUrl: case1,
    imageSmUrl: case1Sm,
    width: 600,
    height: 1140,
    altAr: 'جراب Persian Stallions بطباعة سجاد شرقي وخيل عربي مطفي',
  },
  {
    id: 'golden-tide',
    productSlug: 'golden-tide',
    name: 'Golden Tide',
    price: 295,
    imageUrl: case4,
    imageSmUrl: case4Sm,
    width: 600,
    height: 1140,
    altAr: 'جراب Golden Tide بطباعة حوت أزرق وأمواج بحر وقمر ذهبي',
  },
  {
    id: 'starry-night',
    productSlug: 'starry-night',
    name: 'Starry Night',
    price: 290,
    imageUrl: case3,
    imageSmUrl: case3Sm,
    width: 600,
    height: 1140,
    altAr: 'جراب Starry Night بطباعة لوحة ليلة النجوم بألوان أزرق وذهبي',
  },
];
