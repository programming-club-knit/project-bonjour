import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Events from "@/components/Events";
import Featured from "@/components/Featured";
import Footer from "@/components/Footer";
import LatestPosts from "@/components/LatestPosts";
import { getPublicEventCardsSafe } from "@/lib/server/public-events";
import { getLatestBlogs } from "@/lib/server/public-blogs";
import { getPublicTestimonialsSafe } from "@/lib/server/public-testimonials";
import { AnimatedTestimonials } from "@/components/ui/animated-testimonials";
import JsonLd from "@/components/seo/JsonLd";
import { SITE_ADDRESS, SITE_NAME, SITE_SHORT_NAME, siteUrl } from "@/lib/site";

export const metadata = {
  alternates: { canonical: "/" },
};

export default async function Home() {
  // Only the first few events are shown here, so only those are fetched.
  const [{ events, total }, latestPosts, testimonials] = await Promise.all([
    getPublicEventCardsSafe(1, 3),
    // A blog failure shouldn't take the home page down: the strip just doesn't show.
    getLatestBlogs(3).catch((error) => {
      console.error("Loading latest blog posts failed:", error);
      return [];
    }),
    getPublicTestimonialsSafe(),
  ]);

  return (
    <main className="relative min-h-screen w-full bg-[#050505] overflow-x-clip">
      {/* Tells Google the site's name (and short name) for search results. */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              name: SITE_NAME,
              alternateName: [SITE_SHORT_NAME, `${SITE_SHORT_NAME} Club`],
              url: `${siteUrl()}/`,
            },
            {
              "@type": "Organization",
              name: SITE_NAME,
              alternateName: SITE_SHORT_NAME,
              url: `${siteUrl()}/`,
              logo: `${siteUrl()}/logo.png`,
              address: SITE_ADDRESS,
            },
          ],
        }}
      />
      <Navbar />
      <Hero />
      <Events events={events} total={total} />
      <Featured />
      {testimonials.length > 0 && (
        <section className="border-t border-white/[0.08] bg-[#050505] px-6 py-16 sm:px-10 lg:px-14">
          <div className="mx-auto max-w-6xl">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-neutral-400">
              Community voices
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              What our members say
            </h2>
            <div className="mt-4">
              <AnimatedTestimonials
                autoplay
                testimonials={testimonials.map((testimonial) => ({
                  quote: testimonial.quote,
                  name: testimonial.name,
                  designation: testimonial.designation,
                  src: testimonial.imageUrl || "/logo.png",
                }))}
              />
            </div>
          </div>
        </section>
      )}
      <LatestPosts posts={latestPosts} />
      <Footer />
    </main>
  );
}
