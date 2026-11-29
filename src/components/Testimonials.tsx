import { Quote } from "lucide-react";
import Reveal from "@/components/motion/Reveal";

interface Testimonial {
  id: string;
  quote: string;
  name: string;
  role: string;
}

// Add another testimonial by appending an object with a unique id, quote, name, and role.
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
    role: "'25 batch",
  },
  {
    id: "vansh-kunwarji",
    quote:
      "PTSC was the silver lining of my college days. It raised and ruined me in ways I never saw coming. The only real drag about hosting a contest? You couldn't compete.",
    name: "Vansh Kunwarji",
    role: "'25 CP Head",
  },
];

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function Testimonials() {
  return (
    <section
      id="testimonials"
      className="relative z-10 w-full bg-[#080808] border-t border-white/[0.08] py-20 px-6 sm:px-10 lg:px-14 select-none"
    >
      <div className="max-w-6xl mx-auto">
        <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-10 border-b border-white/[0.06]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-neutral-900 border border-white/10 px-3.5 py-1 text-xs font-medium text-neutral-300 mb-3">
              <Quote className="w-3.5 h-3.5 text-neutral-400" />
              <span>Members</span>
            </div>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white tracking-tight">
              What members say
            </h2>
            <p className="mt-2 text-sm sm:text-base text-neutral-400 max-w-xl leading-relaxed">
              Students who learn, build, and ship alongside the rest of the club.
            </p>
          </div>
        </Reveal>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
          {testimonials.map((item, i) => (
            <Reveal key={item.id} delay={(i % 2) * 0.1} className="h-full">
              <article className="group flex h-[28rem] flex-col rounded-2xl bg-[#121214] border border-white/[0.08] p-6 sm:p-8 shadow-xl transition-all duration-300 hover:border-white/20 hover:shadow-2xl hover:-translate-y-1">
                <Quote className="w-5 h-5 shrink-0 text-neutral-500" aria-hidden="true" />
                <div
                  tabIndex={0}
                  className="mt-4 min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-2 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.28)_transparent] focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/20"
                >
                  {item.quote.split(/\n\n+/).map((paragraph) => (
                    <p
                      key={paragraph}
                      className="text-sm sm:text-[15px] leading-relaxed text-neutral-300"
                    >
                      {paragraph}
                    </p>
                  ))}
                </div>
                <div className="mt-6 flex shrink-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-neutral-900 text-xs font-semibold text-neutral-200">
                    {initials(item.name)}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.name}</p>
                    <p className="mt-0.5 text-xs text-neutral-500">{item.role}</p>
                  </div>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
