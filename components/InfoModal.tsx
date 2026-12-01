"use client";

import { useEffect, useState } from "react";

export type InfoKind = "resume" | "contact";

const RESUME_FILE = "/Andrew-Weitzel-Resume.pdf";
const PORTRAIT_FILE = "/andrew-weitzel-portrait.jpg";
const LINKEDIN_URL = "https://www.linkedin.com/in/andyweitzel/";

// Contact email kept out of the source/markup as base64, decoded at runtime —
// a light deterrent against scraping bots. (App is client-only, so the plain
// address only ever exists in the live DOM once Contact is opened.)
const CONTACT_EMAIL_B64 = "YW5kcmV3LmpvaG4ud2VpdHplbEBnbWFpbC5jb20=";
function decode(b64: string) {
  return typeof window === "undefined" ? "" : window.atob(b64);
}

// Native submission to the Google Form (no embed, no click-out). Field ids
// were read from the form's FB_PUBLIC_LOAD_DATA_.
const FORM_ACTION =
  "https://docs.google.com/forms/d/e/1FAIpQLSep8EqJOnZfN7qU70TRF2F2oQWZBp8h18WuWX7Ly8GYpy9EOg/formResponse";
const FIELD = {
  name: "entry.608113601",
  email: "entry.1497395854",
  message: "entry.1322325202",
};

// Type system mirrors the résumé PDF: serif (New Spirit) for name/section/item
// headings, sans (Arial) for body copy and uppercase labels. The résumé panel
// and Contact are both black type now: the backdrop behind them is 85%
// white, and white type over that is nothing at all. They were inverted
// relative to each other, which is why these tokens are stated rather than
// inherited — the pair still has to move together.
const NAME = "text-3xl font-medium md:text-4xl";
const SECTION = "text-2xl font-medium md:text-3xl";
const ITEM = "text-xl font-medium md:text-2xl";
const LABEL = "font-label text-xs uppercase tracking-wide text-black";
const BODY = "font-sans-copy text-base leading-relaxed text-black";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12 border-t border-black/15 pt-8">
      <h3 className={SECTION}>{title}</h3>
      <div className="mt-6 space-y-8">{children}</div>
    </section>
  );
}

function Job({
  title,
  org,
  meta,
  children,
}: {
  title: string;
  org: string;
  meta?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h4 className={ITEM}>{title}</h4>
      <p className="mt-1.5">
        <span className={LABEL}>{org}</span>
        {meta && <span className="ml-2 font-sans-copy text-sm text-black">{meta}</span>}
      </p>
      <div className={`mt-3 space-y-3 ${BODY}`}>{children}</div>
    </div>
  );
}

function Skill({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className={ITEM}>{title}</h4>
      <div className={`mt-1.5 ${BODY}`}>{children}</div>
    </div>
  );
}

function Award({
  label,
  title,
  children,
}: {
  label: string;
  /** A node, not a string: one award's title carries the project's link. */
  title: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className={LABEL}>{label}</p>
      <h4 className={`mt-1 ${ITEM}`}>{title}</h4>
      <div className={`mt-2 space-y-0.5 ${BODY}`}>{children}</div>
    </div>
  );
}

const CLIENTS = [
  "Adidas", "AdventHealth", "Afterpay", "Amazon", "BBC", "BMW", "Burger King",
  "Cadillac", "Corona", "Crocs", "Crowne Plaza", "Downtown Newark", "Dyson",
  "Kroger", "e.l.f. Cosmetics", "Foot Locker", "GM", "JP Morgan", "Invesco QQQ",
  "Lionsgate Films", "LG", "L’Oréal", "Microsoft", "McKesson", "Modelo", "MoMA",
  "MTV", "Nature Valley", "Nickelodeon", "NY Islanders", "NY Life", "NY Yankees",
  "Oppenheimer", "Oxygen", "Paramount", "Pepsi", "Redken", "Showtime",
  "Stick With Me", "Synchrony", "TED Talks", "Timberland", "Westfield",
  "Urban Decay", "Visit New Jersey", "Visit Philly", "Winston-Salem Open",
];

function ResumeBody() {
  return (
    <>
      <div className="mt-8 space-y-4 text-lg leading-relaxed text-black md:text-xl">
        <p>
          I’m a creative director with more than 20 years of experience in
          branding and integrated marketing. I’ve led teams, developed
          strategies, and created award-winning digital and experiential work
          for clients ranging from startups to Fortune 50 companies. As a
          full-stack developer, I keep the creative vision connected to the
          build from concept through launch.
        </p>
        <p>
          I currently serve as Creative Director and Chief Creative Officer at
          Box Creative, a marketing studio, and Dayworker, a tech startup that
          connects blue-collar workers with jobs.
        </p>
      </div>

      <Section title="Professional Experience">
        <Job
          title="Chief Creative Officer, Creative Director"
          org="Box Creative"
          meta="June 2007 — Present • www.box.biz"
        >
          <p>
            I co-founded Box Creative, an award-winning NYC design firm and
            digital studio, and secured projects for Pepsi and MoMA PS1 in our
            first year. Those early projects laid the foundation for nearly two
            decades of work with clients ranging from Fortune 50 companies to
            startups. As a hands-on creative director, I led teams, shaped
            integrated marketing strategies, and worked directly on campaigns
            across print, digital, motion, emerging technology, and live
            activations. My work spanned copywriting and full-stack
            development, as well as developing audience insights to inform
            social media strategy and integrating AI into creative workflows.
          </p>
        </Job>

        <Job
          title="Chief Creative Officer, Creative Director"
          org="Dayworker"
          meta="January 2023 — Present • www.dayworker.co"
        >
          <p>
            I built the Dayworker brand and guided its evolution across the
            native apps and website. I led the team across brand and product
            strategy, design, integrated marketing, and advertising campaigns.
            I set the UX direction for the engineers, built front-end
            applications with React and Next.js, and integrated AI into the
            product.
          </p>
        </Job>

        <Job
          title="Art Director"
          org="Asphalt Jungle"
          meta="June 2005 — May 2007"
        >
          <p>
            Provided design, web development, production, illustration, and
            animation for a national client roster including Hanes, working
            across both digital and traditional media. Began as a Senior
            Designer and promoted to Art Director.
          </p>
        </Job>

        <Job
          title="Senior Designer"
          org="Flight Design Communications"
          meta="January 2004 — May 2005"
        >
          <p>
            Design and production across print, packaging, and point-of-sale
            for major brands including Reebok.
          </p>
        </Job>
      </Section>

      <Section title="Skills & Expertise">
        {/* This panel follows the supplied PDF's own section order, which
            is the only rule here: the keyword list used to be printed above
            the jobs on the theory that a résumé parser weights what comes
            first, and that is no longer how the sheet is built. One repeat
            is dropped from each list below — Project Management and Prompt
            engineering are each named twice in the source. */}
        <Skill title="Creative Leadership">
          Creative Direction, Art Direction, Brand Strategy, Integrated
          Campaigns, Experiential Marketing, Visionary Strategist, Campaign &
          Marketing Strategy, Team Leadership, Brand Visual Identity, Project
          Management, AI Prompt Engineer, AI Workflows, Application Development
          Direction, Social Media Marketing, Print and Packaging QC, Media &
          Ad Ops, Budget Steward, Copywriting, Creative Operations, New
          Business Development
        </Skill>
        <Skill title="Creative Tools">
          <p>
            <span className={LABEL}>Core</span> — Adobe Creative Cloud
            (Illustrator, Photoshop, InDesign, Premiere Pro, After Effects,
            Dreamweaver, Express), Figma, Blender (3D/CGI)
          </p>
          <p className="mt-1.5">
            <span className={LABEL}>AI</span> — Claude, Adobe Firefly,
            Midjourney, Runway, Higgsfield, Meshy (3D model generation)
          </p>
        </Skill>
        <Skill title="Coding Tools">
          Agentic Full-Stack Development (Claude Code, OpenAI Codex), VS Code,
          Xcode, Google Web Designer, Nova
        </Skill>
        <Skill title="Generative &amp; Applied AI">
          Prompt engineering, Multimodal AI, AI Image and Video Generation,
          AI-assisted Creative Production, Rapid Prototyping, Presentation and
          Proposal Decks, Conversational AI, AI agent integration, Workflow
          automation, Model evaluation
        </Skill>
        <Skill title="Coding Languages">
          <p>
            <span className={LABEL}>Core</span> — JavaScript, HTML, CSS
          </p>
          <p className="mt-1.5">
            <span className={LABEL}>Libraries & Frameworks</span> — React,
            Tailwind, Bootstrap, Node.js, Three.js / React Three Fiber, jQuery,
            Google MediaPipe, 8th Wall, Google Analytics, Google Studio (Fmly
            Doubleclick, QA-certified)
          </p>
        </Skill>
        <Skill title="Management Tools">
          <p>
            <span className={LABEL}>CMS</span> — Sanity (Headless CMS), Drupal,
            WordPress, Shopify, Webflow
          </p>
          <p className="mt-1.5">
            <span className={LABEL}>Network</span> — Slack, Linear, Asana
          </p>
        </Skill>
      </Section>

      <Section title="Awards">
        {/* The PDF’s own wording, line for line. The one thing it cannot
            have is the link — the title already reads as a URL, so the site
            points it at the project. */}
        <Award
          label="Webby Awards, 2026"
          title={
            <>
              e.l.f. Cosmetics:{" "}
              <a
                href="https://elfnalysis.elfcosmetics.com"
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2"
              >
                elfnalysis.elfcosmetics.com
              </a>
            </>
          }
        >
          <p>Webby winner, People’s Voice winner</p>
          <p>AI interactive experience with Pinterest</p>
          <p>Agency: Movement Strategy</p>
        </Award>
        <Award
          label="Shorty Awards, 2020"
          title="MTV &amp; Burger King x Lil Yachty"
        >
          <p>AR interactive experience during the MTV VMAs</p>
          <p>Agency: Coffee Labs</p>
        </Award>
        <Award label="Shorty Awards, 2020" title="Kroger A.I. Chatbot">
          <p>Agency: Coffee Labs</p>
        </Award>
      </Section>

      <Section title="Education">
        <div>
          <h4 className={ITEM}>Columbus College of Art &amp; Design</h4>
          <p className="mt-1.5">
            <span className={LABEL}>Bachelor of Fine Arts (BFA)</span>
            <span className="ml-2 font-sans-copy text-sm text-black">
              1999 — 2003
            </span>
          </p>
          <p className={`mt-2 ${BODY}`}>
            Major in Illustration, additional studies in Graphic Design, Fine
            Arts, Industrial Design
          </p>
        </div>
        <div>
          <h4 className={ITEM}>LaSalle High School</h4>
          <p className={`mt-1.5 ${LABEL}`}>Class of 1999</p>
        </div>
      </Section>

      <Section title="Clients">
        <ul className="columns-2 gap-8 text-base leading-relaxed text-black sm:columns-3">
          {CLIENTS.map((c) => (
            <li key={c} className="break-inside-avoid">
              {c}
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

function ContactForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const body = new URLSearchParams();
    body.append(FIELD.name, String(data.get("name") ?? ""));
    body.append(FIELD.email, String(data.get("email") ?? ""));
    body.append(FIELD.message, String(data.get("message") ?? ""));
    body.append("fvv", "1");
    body.append("pageHistory", "0");
    setStatus("sending");
    // no-cors: Google records the response; the opaque reply can't be read, so
    // we treat completion as success and keep the user on-site.
    await fetch(FORM_ACTION, { method: "POST", mode: "no-cors", body }).catch(
      () => {}
    );
    form.reset();
    setStatus("sent");
  };

  if (status === "sent") {
    return (
      <div className="mt-8 border-t border-black/15 pt-8">
        <p className="text-base font-medium text-black">
          Thanks — your message has been sent.
        </p>
        <button
          type="button"
          onClick={() => setStatus("idle")}
          className="mt-4 inline-flex items-center rounded-full border border-black/60 px-5 py-2 text-sm font-medium text-black transition-colors hover:bg-black/10"
        >
          Send another
        </button>
      </div>
    );
  }

  const fieldCls =
    "w-full border-b border-black/30 bg-transparent py-2 font-sans-copy text-sm text-black placeholder-black/40 outline-none transition-colors focus:border-black md:text-base";

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-6 border-t border-black/15 pt-8">
      <input name="name" required placeholder="Full name" className={fieldCls} />
      <input
        name="email"
        type="email"
        required
        placeholder="Email"
        className={fieldCls}
      />
      <textarea
        name="message"
        required
        placeholder="Message"
        rows={4}
        className={`${fieldCls} resize-none`}
      />
      <button
        type="submit"
        disabled={status === "sending"}
        className="inline-flex items-center rounded-full border border-black/60 px-6 py-2 text-sm font-medium text-black transition-colors hover:bg-black/10 disabled:opacity-50"
      >
        {status === "sending" ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}

/**
 * Floating popup over the full-screen dark backdrop. The résumé is a wide,
 * airy, all-white panel (serif headings / sans body, matching the PDF) with a
 * top download link; Contact has a native form that posts straight to the
 * Google Form. Escape / outside-click / X close it.
 */
export default function InfoModal({
  kind,
  onClose,
  height,
}: {
  kind: InfoKind;
  onClose: () => void;
  /** Measured window height. Never size this panel in vh — see below. */
  height: number;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Read after mount rather than during render, so server and client markup
  // agree. Deliberately counts an iPad with a trackpad as touch — see below.
  const [touch, setTouch] = useState(false);
  useEffect(() => setTouch(navigator.maxTouchPoints > 0), []);

  const isResume = kind === "resume";
  const email = decode(CONTACT_EMAIL_B64);

  return (
    // z-90 keeps this above the splash gate (z-80), which repeats these links.
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6">
      {/* Full-screen tint + blur backdrop; closes on outside click. White,
          not the black it was: these panels sit over a landing that is now a
          white plate and a gallery whose own chrome is dark, and a black
          scrim over the white one read as the page going out rather than as
          something arriving over it. Flipping it flips Contact with it —
          white type over 85% white is nothing at all — which is the pair the
          theme notes say cannot be split. */}
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-white/85 backdrop-blur-md"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isResume ? "Resume" : "Contact"}
        // Height comes from the measured window, never vh. A vh-sized panel is
        // laid out against the *large* viewport, so on mobile Safari — where
        // the chrome collapses and expands as you scroll — the panel's height
        // and the visible area disagree mid-scroll, and the scroller paints
        // short until things settle.
        //
        // No overflow-hidden here on purpose either: the scroller below
        // already clips both axes (overflow-y:auto forces overflow-x to auto),
        // so a clip here bought nothing while making this panel an ancestor
        // clip wrapping a composited scrolling child.
        style={{ maxHeight: Math.round(height * 0.88) }}
        className={`relative z-10 flex w-full flex-col ring-1 ${
          isResume
            ? "max-w-4xl bg-white text-black ring-black"
            : "max-w-lg text-black ring-black/80"
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className={`absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
            isResume ? "text-black hover:bg-black/10" : "text-black hover:bg-black/10"
          }`}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
          >
            <line x1="5" y1="5" x2="19" y2="19" />
            <line x1="19" y1="5" x2="5" y2="19" />
          </svg>
        </button>
        <div className={`min-h-0 overflow-y-auto ${isResume ? "p-8 sm:p-12" : "p-8"}`}>
          {isResume ? (
            <>
              {/* Portrait beside the title block. The right padding moves
                  from the heading to the whole row, since the row is now what
                  runs under the close button. Stacked on a phone: the panel
                  there is barely 280px of content, and a circle on the left of
                  it left too little for "Andrew Weitzel" to hold one line. */}
              <div className="flex flex-col gap-4 pr-12 sm:flex-row sm:items-center sm:gap-6">
                <img
                  src={PORTRAIT_FILE}
                  alt="Andrew Weitzel"
                  width={512}
                  height={512}
                  className="h-28 w-28 shrink-0 rounded-full object-cover sm:h-36 sm:w-36"
                />
                <div className="min-w-0">
                  <p className="font-label text-xs uppercase tracking-[0.2em] text-black">
                    Résumé — 2026
                  </p>
                  <h2 className={`mt-2 ${NAME}`}>Andrew Weitzel</h2>
                  <p className="mt-3 text-lg font-medium text-black md:text-xl">
                    Creative Director • New York City
                  </p>
                </div>
              </div>
              {/* Wraps rather than squeezing: at the narrowest the panel
                  gets, the two pills together are wider than the content box. */}
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href={RESUME_FILE}
                  // Desktop honours `download` and saves the file. iOS Safari
                  // honours it too, but by opening its download preview in the
                  // *current* tab — `target` is ignored once `download` is set —
                  // which dropped visitors out of the site. So touch devices get
                  // a plain new tab, where the OS viewer offers share/save.
                  download={touch ? undefined : true}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex items-center rounded-full border border-black px-5 py-2 font-medium text-black transition-colors hover:bg-black hover:text-white"
                >
                  Download Resume
                </a>
                <a
                  href={LINKEDIN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-full border border-black px-5 py-2 font-medium text-black transition-colors hover:bg-black hover:text-white"
                >
                  LinkedIn
                </a>
              </div>
              <ResumeBody />
            </>
          ) : (
            <>
              <h2 className="pr-12 text-3xl font-medium md:text-4xl">Contact</h2>
              <div className="mt-5 font-sans-copy text-sm leading-relaxed text-black md:text-base">
                <p>
                  Nice to meet ya! Feel free to email me at{" "}
                  <a
                    href={`mailto:${email}`}
                    className="font-medium underline underline-offset-2"
                  >
                    {email}
                  </a>{" "}
                  or rock the fields below. Thanks!
                </p>
                <p className="mt-3">
                  Let&rsquo;s connect on{" "}
                  <a
                    href={LINKEDIN_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium underline underline-offset-2"
                  >
                    LinkedIn
                  </a>
                  .
                </p>
              </div>
              <ContactForm />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
