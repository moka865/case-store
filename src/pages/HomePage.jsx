import { ContinuousCaseHero } from '../components/home/ContinuousCaseHero';
import { CustomizerTeaser } from '../components/home/CustomizerTeaser';
import { ShippingTrustBand } from '../components/home/ShippingTrustBand';

/**
 * Home page (`/`):
 * 1. Full first-screen continuous case promenade (`ContinuousCaseHero`) on unified Logo Gold (`--hero-stage-bg`)
 * 2. Customizer teaser (`CustomizerTeaser`)
 * 3. Governorate shipping & COD assurance (`ShippingTrustBand`)
 */
export function HomePage() {
  return (
    <>
      <ContinuousCaseHero />
      <CustomizerTeaser />
      <ShippingTrustBand />
    </>
  );
}
