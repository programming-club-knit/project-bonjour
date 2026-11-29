import Image from "next/image";

export interface Testimonial {
  id: string;
  quote: string;
  name: string;
  role: string;
  image: string;
  imagePosition: string;
}

export default function TestimonialCard({ item }: { item: Testimonial }) {
  return (
    <article className="group flex h-full flex-col rounded-2xl border border-white/[0.08] bg-[#121214] p-5 shadow-xl transition-all duration-300 hover:-translate-y-1 hover:border-white/20 hover:shadow-2xl sm:p-6">
      <div className="flex min-w-0 items-center gap-3">
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-white/10 bg-neutral-900">
          <Image
            src={item.image}
            alt=""
            fill
            sizes="48px"
            className="object-cover"
            style={{ objectPosition: item.imagePosition }}
          />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-bold leading-tight tracking-tight text-white">
            {item.name}
          </p>
          <p className="mt-0.5 truncate text-sm text-neutral-500">{item.role}</p>
        </div>
      </div>

      <div
        tabIndex={0}
        className="mt-4 h-48 space-y-3 overflow-y-auto overscroll-contain pr-1 text-[15px] leading-relaxed text-neutral-200 [scrollbar-color:rgba(255,255,255,0.28)_transparent] [scrollbar-width:thin] focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/20 sm:h-56 sm:text-base"
      >
        {item.quote.split(/\n\n+/).map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
    </article>
  );
}
