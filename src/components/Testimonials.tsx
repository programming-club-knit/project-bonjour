import { Quote } from "lucide-react";
import Reveal from "@/components/motion/Reveal";

interface Testimonial {
  id: string;
  name: string;
  batch: string;
  role: string;
  achievement?: string;
  message: string;
}

const testimonials: Testimonial[] = [
  {
    id: "anshika-shukla",
    name: "Anshika Shukla",
    batch: "2025 Batch",
    role: "Software Engineer at American Express",
    achievement: "Gold Medalist · All Branches Topper 2025",
    message: `My journey at KNIT Sultanpur has been one of learning, growth, opportunities, and unforgettable experiences. From exploring technology and participating in hackathons to graduating as the Gold Medalist and All Branches Topper of 2025, KNIT has played a significant role in shaping both my technical and personal journey.

Being associated with the Programming & Tech Skills Club (PTSC) was one of the most valuable parts of my college experience. It gave me a platform to explore new technologies, collaborate with like-minded people, learn beyond the classroom, and develop the confidence to take on new challenges. The culture of peer learning, teamwork, and knowledge sharing makes PTSC a valuable community for every aspiring developer.

Today, as a Software Engineer at American Express, I carry forward the technical foundation, experiences, and lessons I gained during my time at KNIT.

To all my juniors, I would like to share something beyond academics and careers: Never let anything define the limits of your potential. It is not where you come from that matters most, but what you choose to do with the opportunities you have. Your actions, decisions, efforts, and attitude shape your present and create your future. You have the power to build the life you aspire to, but that requires being honest with yourself, staying consistent, taking responsibility for your choices, and never losing sight of your goals.

Remember that everything you do is ultimately a choice. So, choose wisely, give your best to whatever you commit to, and don't make excuses for the things you have the power to change. There will be times when things won't go as planned, when you might question yourself or feel left behind. Don't let temporary setbacks define you. Trust your journey, keep learning, and have the courage to start again whenever needed.

And along the way, make good friends. Surround yourself with people who inspire you, support you, celebrate your achievements, and stand beside you during difficult times. The right people won't just make your journey easier; they will make it more meaningful.

Dream big, stay grounded, be kind, and never stop growing. Make the most of your time at KNIT, because college is not just about the degree you earn, but also about the person you become along the way.`,
  },
  {
    id: "vansh-kunwarji",
    name: "Vansh Kunwarji",
    batch: "2025 Batch",
    role: "Competitive Programming Head",
    message: `PTSC was the silver lining of my college days. It raised and ruined me in ways I never saw coming. The only real drag about hosting a contest? You couldn't compete.`,
  },
];

export default function Testimonials() {
  return (
    <section
      id="testimonials"
      className="relative z-10 w-full bg-[#050505] border-t border-white/[0.08] py-20 px-6 sm:px-10 lg:px-14"
    >
      <div className="max-w-6xl mx-auto">
        {/* Section Header */}
        <Reveal className="pb-10 border-b border-white/[0.06]">
          <div className="inline-flex items-center gap-2 rounded-full bg-neutral-900 border border-white/10 px-3.5 py-1 text-xs font-medium text-neutral-300 mb-3">
            <Quote className="w-3.5 h-3.5 text-neutral-400" />
            <span>Alumni Experiences</span>
          </div>

          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white tracking-tight">
            Words from Our Alumni
          </h2>

          <p className="mt-2 text-sm sm:text-base text-neutral-400 max-w-xl leading-relaxed">
            Stories, experiences, and lessons from the people who made PTSC
            a part of their journey.
          </p>
        </Reveal>

        {/* Testimonial Cards */}
        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
          {testimonials.map((testimonial, index) => (
            <Reveal
              key={testimonial.id}
              className="h-full"
              delay={index * 0.1}
            >
              <article className="h-full flex flex-col rounded-2xl bg-[#121214] border border-white/[0.08] hover:border-white/20 p-6 sm:p-8 transition-all duration-300 shadow-xl">
                <Quote className="w-8 h-8 text-neutral-500 mb-5" />

                <div className="flex-1">
                  <p className="text-neutral-300 text-sm sm:text-[15px] leading-[1.9] whitespace-pre-line">
                    {testimonial.message}
                  </p>
                </div>

                <div className="mt-8 pt-5 border-t border-white/[0.08]">
                  <h3 className="text-lg font-bold text-white">
                    {testimonial.name}
                  </h3>

                  <p className="mt-1 text-sm text-neutral-400">
                    {testimonial.role}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-neutral-900 border border-white/10 px-3 py-1 text-xs text-neutral-300">
                      {testimonial.batch}
                    </span>

                    {testimonial.achievement && (
                      <span className="rounded-full bg-neutral-900 border border-white/10 px-3 py-1 text-xs text-neutral-300">
                        {testimonial.achievement}
                      </span>
                    )}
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