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
