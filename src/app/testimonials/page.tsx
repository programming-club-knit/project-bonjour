import SitePage from "@/components/site/SitePage";
import Testimonials from "@/components/Testimonials";

export const metadata = {
  title: "Testimonials",
  alternates: { canonical: "/testimonials" },
  description:
    "What members of the Programming and Tech Skills Club say about learning, building, and shipping together.",
};

export default function TestimonialsPage() {
  return (
    <SitePage>
      <Testimonials page />
    </SitePage>
  );
}
