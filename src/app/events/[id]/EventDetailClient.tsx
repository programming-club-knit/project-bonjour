"use client";

import Link from "next/link";
import Image from "@/components/ui/cloud-image";
import {
  ChevronLeft,
  Ticket,
  BookOpen,
  ArrowUpRight,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import type { PublicEvent } from "@/lib/events";
import Reveal from "@/components/motion/Reveal";

interface EventDetailClientProps {
  event: PublicEvent;
}

export default function EventDetailClient({ event }: EventDetailClientProps) {
  // Hosts are only shown for events that list them.
  const hosts = (event.speakers ?? []).map((sp, idx) => ({
    initials: sp.name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase(),
    name: sp.name,
    isHost: idx === 0,
    color:
      idx === 0
        ? "bg-[#6366f1]" // Indigo/Purple
        : idx === 1
        ? "bg-[#10b981]" // Emerald/Green
        : "bg-[#f59e0b]", // Amber/Orange
  }));

  // Where the Register button goes. A Google Form (when the event uses one)
  // opens in a new tab; otherwise it's our own form.
  const reg = event.registration;
  const googleForm =
    reg.googleFormLink && (reg.forceGoogleForm || !reg.useCustomForm)
      ? reg.googleFormLink
      : null;
  const registerClass =
    "w-full mt-4 py-3.5 px-6 rounded-full font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 select-none shadow-lg";
  const whereWhen = [event.locationTitle, event.locationSubtitle].filter(Boolean).join(", ");

  return (
    <div className="relative min-h-screen bg-[#080809] text-white selection:bg-white selection:text-black overflow-x-hidden">
      {/* Site Navbar */}
      <Navbar />

      {/* Ambient Blurred Header Backdrop */}
      <div className="absolute top-0 inset-x-0 h-[460px] overflow-hidden pointer-events-none select-none z-0 [contain:paint]">
        <Image
          src={event.image}
          alt={event.title}
          fill
          priority
          className="object-cover blur-xl scale-110 opacity-30 will-change-transform"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-[#080809]/80 to-[#080809]" />
      </div>

      {/* Main Content Area */}
      <div className="relative z-10 max-w-5xl mx-auto px-6 sm:px-10 pt-28 sm:pt-32 pb-24">
        {/* Back Link */}
        <div className="mb-8">
          <Link
            href="/#events"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 text-sm font-medium text-white transition-all shadow-sm group"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5] transition-transform group-hover:-translate-x-0.5" />
            <span>Back to Events</span>
          </Link>
        </div>

        {/* Two-Column Event Details Layout */}
        <Reveal onMount y={28} className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left Column: Event Card Image, Register Button, WhatsApp & Rulebook */}
          <div className="md:col-span-5 flex flex-col items-center sm:items-start max-w-sm mx-auto md:max-w-none w-full">
            {/* Square Poster Card */}
            <div className="relative w-full aspect-square rounded-[26px] overflow-hidden bg-neutral-900 border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.6)]">
              <Image
                src={event.image}
                alt={event.title}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 420px"
                className="object-cover"
              />

              {/* Status Pill Badge (Top-Right) */}
              <div className="absolute top-3.5 right-3.5 z-10">
                <span className="inline-flex items-center rounded-full bg-black/60 backdrop-blur-md px-3 py-1 text-[11px] font-semibold text-white border border-white/15 tracking-wide">
                  {event.status === "past" ? "Event ended" : "Upcoming"}
                </span>
              </div>
            </div>

            {/* Register Action: our own form, a Google Form, or closed */}
            {!event.registrationOpen ? (
              <span
                aria-disabled="true"
                className={`${registerClass} bg-white/10 text-neutral-400 cursor-not-allowed`}
              >
                <Ticket className="w-4 h-4" />
                <span>{event.spotsLeft === 0 && event.status !== "past" ? "Event full" : "Registration closed"}</span>
              </span>
            ) : googleForm ? (
              <a
                href={googleForm}
                target="_blank"
                rel="noopener noreferrer"
                className={`${registerClass} cursor-pointer bg-white hover:bg-neutral-200 text-black shadow-white/10 hover:scale-[1.01] active:scale-[0.99]`}
              >
                <Ticket className="w-4 h-4" />
                <span>Register for this Event</span>
                <ArrowUpRight className="w-4 h-4" />
              </a>
            ) : (
              <Link
                href={`/events/${event.id}/register`}
                className={`${registerClass} cursor-pointer bg-white hover:bg-neutral-200 text-black shadow-white/10 hover:scale-[1.01] active:scale-[0.99]`}
              >
                <Ticket className="w-4 h-4" />
                <span>Register for this Event</span>
              </Link>
            )}

            {/* Event Quick-Action Cards: WhatsApp Group & Rulebook */}
            <div className="w-full mt-4 flex flex-col gap-2.5">
              {/* WhatsApp Card */}
              {event.whatsappLink && (
              <a
                href={event.whatsappLink}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center justify-between p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer bg-[#141416] hover:bg-[#1a1a1d] border-white/10 hover:border-white/20"
              >
                <div className="flex items-center gap-3">
                  {/* WhatsApp SVG Icon */}
                  <div className="w-9 h-9 rounded-xl bg-[#25D366]/15 border border-[#25D366]/30 flex items-center justify-center shrink-0">
                    <svg
                      className="w-5 h-5 fill-[#25D366]"
                      viewBox="0 0 24 24"
                    >
                      <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
                    </svg>
                  </div>
                  <div className="flex flex-col text-left">
                    <span className="text-xs sm:text-sm font-semibold text-white">
                      Join WhatsApp Group
                    </span>
                    <span className="text-[11px] sm:text-xs text-neutral-400">
                      Live announcements & attendee chat
                    </span>
                  </div>
                </div>

                <ArrowUpRight className="w-4 h-4 text-neutral-400 group-hover:text-white transition-colors" />
              </a>
              )}

              {/* Event Rulebook Card */}
              {event.rulebookUrl && (
              <a
                href={event.rulebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center justify-between p-3.5 rounded-2xl border text-left transition-all duration-200 cursor-pointer bg-[#141416] hover:bg-[#1a1a1d] border-white/10 hover:border-white/20"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4 text-indigo-400" />
                  </div>
                  <div className="flex flex-col text-left">
                    <span className="text-xs sm:text-sm font-semibold text-white">
                      Event Rulebook
                    </span>
                    <span className="text-[11px] sm:text-xs text-neutral-400">
                      Rules, schedule & guidelines
                    </span>
                  </div>
                </div>

                <ArrowUpRight className="w-4 h-4 text-neutral-400 group-hover:text-white transition-colors" />
              </a>
              )}
            </div>
          </div>

          {/* Right Column: Meta, Title, Description, and Host List */}
          <div className="md:col-span-7 flex flex-col">
            {/* Date & Time Header */}
            <span className="text-xs sm:text-sm font-medium text-neutral-400 tracking-wide">
              {event.month} {event.day}, {event.year} • {event.time}
            </span>

            {/* Big Event Title */}
            <h1 className="mt-2 text-2xl sm:text-3xl lg:text-[38px] font-bold text-white tracking-tight leading-[1.18]">
              {event.title}
            </h1>

            {/* Sub-meta Details row */}
            <div className="mt-3 flex flex-wrap items-center gap-2 sm:gap-2.5 text-xs sm:text-[13px] text-neutral-400">
              <span>{event.tag}</span>
              {whereWhen && (
                <>
                  <span>•</span>
                  <span>{whereWhen}</span>
                </>
              )}
              {event.registration.type === "team" && (
                <>
                  <span>•</span>
                  <span>
                    Teams of {event.registration.teamMinSize}
                    {event.registration.teamMaxSize !== event.registration.teamMinSize
                      ? `–${event.registration.teamMaxSize}`
                      : ""}
                  </span>
                </>
              )}
              {event.attendees ? (
                <>
                  <span>•</span>
                  <span>{event.attendees} registered</span>
                </>
              ) : null}
              {event.spotsLeft !== undefined && event.status !== "past" && (
                <>
                  <span>•</span>
                  <span>{event.spotsLeft === 0 ? "Full" : `${event.spotsLeft} spots left`}</span>
                </>
              )}
            </div>

            {/* Description Section */}
            <div className="mt-8 flex flex-col">
              <h2 className="text-xs sm:text-sm font-semibold text-neutral-400 uppercase tracking-wider">
                Description
              </h2>
              <p className="mt-3 text-sm sm:text-[15px] text-neutral-300 font-normal leading-relaxed whitespace-pre-line">
                {event.longDescription || event.description}
              </p>
            </div>

            {/* Resources */}
            {event.resources.length > 0 && (
              <div className="mt-9 flex flex-col">
                <h2 className="text-xs sm:text-sm font-semibold text-neutral-400 uppercase tracking-wider">
                  Resources
                </h2>
                <ul className="mt-4 flex flex-col gap-2.5">
                  {event.resources.map((r) => (
                    <li key={r.url}>
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm text-neutral-200 hover:text-white underline-offset-4 hover:underline"
                      >
                        <span>{r.label}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-neutral-500" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Event Host Section */}
            {hosts.length > 0 && (
            <div className="mt-9 flex flex-col">
              <h2 className="text-xs sm:text-sm font-semibold text-neutral-400 uppercase tracking-wider">
                Event Host
              </h2>

              <div className="mt-4 flex flex-col gap-3.5">
                {hosts.map((host, idx) => (
                  <div key={idx} className="flex items-center gap-3.5">
                    {/* Circle Avatar with Initials */}
                    <div
                      className={`w-9 h-9 rounded-full ${host.color} flex items-center justify-center text-xs font-bold text-white shadow-sm shrink-0`}
                    >
                      {host.initials}
                    </div>

                    {/* Host Name & Tag */}
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">
                        {host.name}
                      </span>
                      {host.isHost && (
                        <span className="text-xs font-medium text-neutral-400">
                          [Host]
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            )}
          </div>
        </Reveal>
      </div>

      {/* Minimal Footer */}
      <Footer />
    </div>
  );
}
