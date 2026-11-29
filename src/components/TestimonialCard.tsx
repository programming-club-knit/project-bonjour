import Image from "next/image";
import { Quote } from "lucide-react";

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
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121214] shadow-xl transition-all duration-300 hover:-translate-y-1 hover:border-white/20 hover:shadow-2xl">
      <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-neutral-900">
        <Image
          src={item.image}
          alt=""
          fill
          sizes="(max-width: 768px) 100vw, 50vw"
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          style={{ objectPosition: item.imagePosition }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
        <div className="absolute top-4 left-4">
          <span className="inline-flex items-center rounded-full border border-white/10 bg-black/60 px-3 py-1 text-xs font-medium text-neutral-200 backdrop-blur-md">
            {item.role}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-6 sm:p-7">
        <h3 className="text-xl font-bold leading-snug tracking-tight text-white sm:text-[22px]">
          {item.name}
        </h3>
        <div
          tabIndex={0}
          className="mt-3 h-36 space-y-4 overflow-y-auto overscroll-contain pr-2 text-sm leading-relaxed text-neutral-400 [scrollbar-color:rgba(255,255,255,0.28)_transparent] [scrollbar-width:thin] focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/20 sm:h-40 sm:text-[14.5px]"
        >
          {item.quote.split(/\n\n+/).map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        <div className="mt-6 flex items-center justify-between border-t border-white/[0.06] pt-4 text-xs font-semibold text-neutral-300">
          <span>{item.role}</span>
          <Quote className="h-4 w-4 text-neutral-500" aria-hidden="true" />
        </div>
      </div>
    </article>
  );
}
