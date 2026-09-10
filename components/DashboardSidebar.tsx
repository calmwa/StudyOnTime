"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  CheckSquare2,
  LayoutDashboard,
  Megaphone,
  Sparkles,
} from "lucide-react";

const sections = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "workload", label: "Semester workload", icon: ChartNoAxesCombined },
  { id: "tasks", label: "Today's tasks", icon: CheckSquare2 },
  { id: "courses", label: "My courses", icon: BookOpen },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "deadlines", label: "Upcoming deadlines", icon: CalendarDays },
  { id: "study-tools", label: "Study tools", icon: Sparkles },
] as const;

type SectionId = (typeof sections)[number]["id"];

export function DashboardSidebar() {
  const [activeSection, setActiveSection] = useState<SectionId>("overview");
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeSectionRef = useRef<SectionId>("overview");
  const navigationUntil = useRef(0);

  function cancelHover() {
    if (hoverTimer.current) {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
  }

  function navigateTo(id: SectionId, moveFocus = false) {
    cancelHover();
    const target = document.getElementById(id);
    if (!target) return;
    activeSectionRef.current = id;
    setActiveSection(id);
    // Hold the selected label while smooth scrolling crosses other sections.
    navigationUntil.current = performance.now() + 1000;
    target.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "start",
    });
    if (moveFocus) target.focus({ preventScroll: true });
  }

  function scheduleHover(id: SectionId) {
    cancelHover();
    if (!window.matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)").matches) return;
    hoverTimer.current = setTimeout(() => navigateTo(id), 220);
  }

  useEffect(() => {
    let animationFrame = 0;
    const updateActiveSection = () => {
      animationFrame = 0;
      if (performance.now() < navigationUntil.current) return;
      const headerHeight = document.querySelector("[data-app-header]")?.getBoundingClientRect().height ?? 80;
      const mobileNavigation = window.innerWidth < 1024 ? document.querySelector("[data-dashboard-navigation]")?.getBoundingClientRect().height ?? 0 : 0;
      const position = headerHeight + mobileNavigation + 32;
      const candidates = sections.flatMap((section) => {
        const element = document.getElementById(section.id);
        return element ? [{ id: section.id, top: element.getBoundingClientRect().top }] : [];
      });
      if (!candidates.length) return;
      // Keep the selected section when two desktop columns share a heading row.
      const reached = candidates.filter((candidate) => candidate.top <= position);
      const ordered = (reached.length ? reached : candidates).sort((a, b) =>
        reached.length ? b.top - a.top : a.top - b.top,
      );
      const closest = ordered[0];
      const current = ordered.find((candidate) => candidate.id === activeSectionRef.current);
      const id = current && Math.abs(current.top - closest.top) < 2 ? current.id : closest.id;
      activeSectionRef.current = id;
      setActiveSection(id);
    };
    const onScroll = () => {
      if (!animationFrame) animationFrame = window.requestAnimationFrame(updateActiveSection);
    };
    const onUserScroll = () => {
      navigationUntil.current = 0;
      cancelHover();
    };
    const hashSection = sections.find((section) => `#${section.id}` === window.location.hash);
    if (hashSection) {
      activeSectionRef.current = hashSection.id;
      setActiveSection(hashSection.id);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("wheel", onUserScroll, { passive: true });
    window.addEventListener("touchstart", onUserScroll, { passive: true });
    return () => {
      cancelHover();
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("wheel", onUserScroll);
      window.removeEventListener("touchstart", onUserScroll);
    };
  }, []);

  return (
    <>
      <a href="#dashboard-main" className="dashboard-skip-link">Skip to dashboard</a>
      <aside className="dashboard-sidebar" data-dashboard-navigation>
        <div className="hidden px-4 pb-5 pt-3 lg:block">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-400">Your workspace</p>
          <p className="mt-2 text-sm font-medium text-gray-200">Make room for learning.</p>
        </div>
        <nav aria-label="Dashboard sections" className="dashboard-section-links">
          {sections.map(({ id, label, icon: Icon }) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={activeSection === id ? "location" : undefined}
              className="dashboard-section-link"
              onMouseEnter={() => scheduleHover(id)}
              onMouseLeave={cancelHover}
              onBlur={cancelHover}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                navigateTo(id, event.detail === 0);
                window.history.replaceState(null, "", `#${id}`);
              }}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
              <span className="dashboard-active-dot" aria-hidden="true" />
            </a>
          ))}
        </nav>
        <div className="dashboard-sidebar-hint">
          <ArrowDownToLine className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <p>Hover over a section to jump there. You can also click or use your keyboard.</p>
        </div>
      </aside>
    </>
  );
}
