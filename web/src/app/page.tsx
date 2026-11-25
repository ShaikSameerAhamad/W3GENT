import Loader from "@/components/Loader";
import Nav from "@/components/Nav";
import SmoothScroll from "@/components/SmoothScroll";
import Hero from "@/components/hero/Hero";
import Platform from "@/components/platform/Platform";
import Superpowers from "@/components/superpowers/Superpowers";
import Trust from "@/components/trust/Trust";
import Faq from "@/components/faq/Faq";
import FinalCta from "@/components/cta/FinalCta";
import Footer from "@/components/Footer";

/** W3GENT landing page — six-section journey from the Master Design Handoff v2. */
export default function Home() {
  return (
    <>
      {/* hero globe material maps: fetched in parallel with the JS so the globe appears sooner (React hoists these into <head>) */}
      <link rel="preload" as="image" href="/textures/globe/marble_albedo.webp" type="image/webp" crossOrigin="anonymous" />
      <link rel="preload" as="image" href="/textures/globe/emission.webp" type="image/webp" crossOrigin="anonymous" />
      <link rel="preload" as="image" href="/textures/globe/micro_normal.webp" type="image/webp" crossOrigin="anonymous" />
      <Loader />
      <SmoothScroll />
      <Nav />
      <main>
        <Hero />
        <Platform />
        <Superpowers />
        <Trust />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  );
}
