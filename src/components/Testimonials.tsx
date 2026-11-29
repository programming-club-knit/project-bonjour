import { Quote } from "lucide-react";
import Reveal from "@/components/motion/Reveal";
import TestimonialCard, { type Testimonial } from "@/components/TestimonialCard";

// Add another testimonial by appending an object here. The grid wraps on its own.
const testimonials: Testimonial[] = [
  {
    id: "anshika-shukla",
    quote: `My journey at KNIT Sultanpur has been one of learning, growth, opportunities, and unforgettable experiences. From exploring technology and participating in hackathons to graduating as the Gold Medalist and All Branches Topper of 2025, KNIT has played a significant role in shaping both my technical and personal journey.

Being associated with the Programming & Tech Skills Club (PTSC) was one of the most valuable parts of my college experience. It gave me a platform to explore new technologies, collaborate with like-minded people, learn beyond the classroom, and develop the confidence to take on new challenges. The culture of peer learning, teamwork, and knowledge sharing makes PTSC a valuable community for every aspiring developer.

Today, as a Software Engineer at American Express, I carry forward the technical foundation, experiences, and lessons I gained during my time at KNIT.

To all my juniors, I would like to share something beyond academics and careers: Never anything define the limits of your potential. It is not where you come from that matters most, but what you choose to do with the opportunities you have. Your actions, decisions, efforts, and attitude shape your present and create your future. You have the power to build the life you aspire to, but that requires being honest with yourself, staying consistent, taking responsibility for your choices, and never losing sight of your goals.

Remember that everything you do is ultimately a choice. So, choose wisely, give your best to whatever you commit to, and don't make excuses for the things you have the power to change. There will be times when things won't go as planned, when you might question yourself or feel left behind. Don't let temporary setbacks define you. Trust your journey, keep learning, and have the courage to start again whenever needed.

And along the way, make good friends. Surround yourself with people who inspire you, support you, celebrate your achievements, and stand beside you during difficult times. The right people won't just make your journey easier; they will make it more meaningful.

Dream big, stay grounded, be kind, and never stop growing. Make the most of your time at KNIT, because college is not just about the degree you earn, but also about the person you become along the way.`,
    name: "Anshika Shukla",
    role: "'25 Secretary",
    image: "/testimonials/anshika.jpg",
    imagePosition: "center 28%",
  },
  {
    id: "vansh-kunwarji",
    quote:
      "PTSC was the silver lining of my college days. It raised and ruined me in ways I never saw coming. The only real drag about hosting a contest? You couldn't compete.",
    name: "Vansh Kunwarji",
    role: "'25 CP Head",
    image: "/testimonials/vansh.jpg",
    imagePosition: "center 22%",
  },
];

export default function Testimonials({ page = false }: { page?: boolean }) {
  const columns = testimonials.length >= 3 ? "md:grid-cols-2 lg:grid-cols-3" : "md:grid-cols-2";
  const stagger = testimonials.length >= 3 ? 3 : 2;

  return (
    <section
      id="testimonials"
      className={`relative z-10 w-full select-none bg-[#080808] px-6 sm:px-10 lg:px-14 ${
        page ? "pb-20 pt-32" : "border-t border-white/[0.08] py-20"
      }`}
    >
      <div className="mx-auto max-w-6xl">
        <Reveal className="flex flex-col justify-between gap-6 border-b border-white/[0.06] pb-10 sm:flex-row sm:items-end">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-neutral-900 px-3.5 py-1 text-xs font-medium text-neutral-300">
              <Quote className="h-3.5 w-3.5 text-neutral-400" />
              <span>Members</span>
            </div>
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl md:text-5xl">
              What members say
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-400 sm:text-base">
              Students who learn, build, and ship alongside the rest of the club.
            </p>
          </div>
        </Reveal>

        <div className={`mt-12 grid grid-cols-1 gap-6 sm:gap-8 ${columns} [grid-auto-rows:1fr]`}>
          {testimonials.map((item, i) => (
            <Reveal key={item.id} className="h-full" delay={(i % stagger) * 0.1}>
              <TestimonialCard item={item} />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
