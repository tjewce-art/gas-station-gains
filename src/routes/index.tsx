import { COOLER_NOTE, bestCoolerProtein, coolerCombos, sellsPackagedFood } from "../lib/cooler";
import { createFileRoute } from "@tanstack/react-router";
import { sendTiming, type BeaconTags } from "@/lib/beacon";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, Utensils, Zap } from "lucide-react";
import { findNearby, findPlace, findTown, loadPlaceMenu, savedNearby, type NearbyPlace } from "@/lib/nearby";
import { prefetchOrder } from "@/lib/prefetch";
import { MealBadges } from "@/components/meal-marks";
import { COPY, publicNote } from "@/lib/copy";
import { FUEL_GOALS, goalMatch, meetsGoals, rankPlacesByGoal, type GoalId } from "@/lib/goals";
import { mealPhoto, nutritionBadges } from "@/lib/meal-visual";
import { tidyMenu } from "@/lib/menu-tidy";
import { coolerIcon, placeIcon } from "@/lib/place-icon";
import { placeType, typicalLabel, typicalMenu } from "@/lib/typical-menu";
import { brandLogo } from "@/lib/brand-logo";
import { dishPhoto, photoPicker } from "@/lib/dish-photo";
import { mixList } from "@/lib/mixed-list";
import {
  EMPTY_PROFILE,
  estimatedMatch,
  hasLimits,
  fuelCombos,
  smartAsk,
  type FuelProfile,
} from "@/lib/profile";
import {
  TOP_PLACES,
  gsgScore,
  judgedMacros,
  qualifies,
  scoreBreakdown,
  topRecommendations,
} from "@/lib/rank";
import {
  EVIDENCE_LABEL,
  INTENTS,
  isAvailableNow,
  isLocationConfirmed,
  isServableEvidence,
  plateTotals,
  type Intent,
  type Line,
  type Order,
} from "@/lib/order";

/** Only meals with servable evidence and a recorded source reach the screen (INT-12). */
function sourceOrders(orders: Order[] | undefined) {
  // Repeated dishes and identical meat variants shown once (DEC-060, menu-tidy.ts).
  return tidyMenu(
    (orders ?? []).filter((order) => isServableEvidence(order.evidence) && Boolean(order.sourceUrl)),
  );
}

/** Places of the same chain share one researched menu (RES-dedup). Independent places never share. */
/**
 * Each location gets its own answer: chain items are decided per location
 * (identity, state, hours, recorded exceptions; DEC-029), so one location's
 * result is never copied to another location of the same chain. The server
 * still researches a chain's menu once and reuses it.
 */
function sameBrand(_places: NearbyPlace[], place: NearbyPlace) {
  return [place];
}

/** The server resolves identity, website and chain from its own registry. The client sends only the reference (SEC-03). */
function placeData(place: NearbyPlace) {
  return { id: place.id, lat: place.lat, lng: place.lng };
}

/** Prefetch is prioritized and bounded (PERF owner requirement). */
const PREFETCH_CONCURRENCY = 4;
const PREFETCH_MAX = 24;
const POLL_EVERY_MS = 4000;
const POLL_PER_TICK = 4;
/** After this long a menu stops showing as "searching". The research itself is shared and may still finish later. */
const POLL_GIVE_UP_MS = 120_000;
/** Maximum blocking wait on a detail screen before it says the menu is taking longer. */
const MAX_BLOCKING_MS = 15_000;
const CHECKING = "Checking this restaurant's menu.";
// Research runs during requests only (no always-on worker in the beta): the page keeps asking while it is open (DEC-044).
const STILL_CHECKING =
  "This menu is taking longer than usual. GSG keeps checking while this page is open. You can go back and pick another place, or come back later.";

declare const __GSG_BUILD__: string;
declare const __GSG_ENV__: string;

type ClientMetric = { name: string; ms: number; at: number } & BeaconTags;

/** Metrics reported to /api/timing for the real-device p50/p95/p99 report (src/lib/timing.ts). */
const REPORTED = new Set([
  "discovery_ms",
  "first_useful_ms",
  "complete_ms",
  "menu_open_ms",
  "menu_switch_ms",
  "filter_ms",
]);

/**
 * Client timing marks for the speed targets. Read them from window.__gsgPerf in the
 * browser console; reported metrics are also sent, without location, to /api/timing.
 */
function mark(name: string, ms: number, tags: BeaconTags = {}) {
  if (typeof window === "undefined") return;
  const holder = window as unknown as { __gsgPerf?: ClientMetric[] };
  const list = (holder.__gsgPerf ??= []);
  list.push({ name, ms: Math.round(ms), at: Date.now(), ...tags });
  if (list.length > 200) list.shift();
  if (REPORTED.has(name)) sendTiming(name, ms, tags);
}

type SearchTiming = {
  gen: number;
  started: number;
  lane: "quick" | "lunch";
  useful: boolean;
  done: boolean;
  results: number;
  gaveUp: boolean;
};

export const Route = createFileRoute("/")({ component: Home });

function sum(lines: Line[]) {
  return plateTotals(lines);
}

/** `research` is the server's real job status: "active" only while a worker holds a live lease. */
type MenuResult = {
  orders: Order[];
  note: string;
  pending?: boolean;
  research?: "active" | "queued" | "done" | "failed" | "none";
  held?: number;
};

function Home() {
  const [lane, setLane] = useState<"quick" | "lunch">("quick");
  const [intent, setIntent] = useState<Intent>("hungry");
  const [nearby, setNearby] = useState<NearbyPlace[] | null>(null);
  const [nearId, setNearId] = useState<string | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("light");
  const [goal, setGoal] = useState<GoalId>("overall");
  const [extras, setExtras] = useState<GoalId[]>([]);
  // One goal at a time (owner 2026-12-16: two layers of filters were confusing).
  const strictGoals = false;
  const [profile, setProfile] = useState<FuelProfile>(EMPTY_PROFILE);
  const [savedMeals, setSavedMeals] = useState<string[]>([]);
  const [confirmedOnly, setConfirmedOnly] = useState(false);
  const [booted, setBooted] = useState(false);
  const [placeQuery, setPlaceQuery] = useState("");
  const [locLabel, setLocLabel] = useState("");
  // Find one place by name (DEC-079).
  const [nameQuery, setNameQuery] = useState("");
  const [nameResults, setNameResults] = useState<NearbyPlace[] | null>(null);
  const [nameStatus, setNameStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [nameNote, setNameNote] = useState("");

  const [working, setWorking] = useState<string[]>([]);
  const [menuTick, setMenuTick] = useState(0);
  const listScroll = useRef(0);
  const [locStatus, setLocStatus] = useState<
    "idle" | "asking" | "loading" | "denied" | "error" | "ready"
  >("idle");
  const [locError, setLocError] = useState("");
  /** A discovery answer that is real but limited (part of the map search failed, or earlier results). */
  const [locNote, setLocNote] = useState("");
  const [menuNote, setMenuNote] = useState("");
  const [emptyIds, setEmptyIds] = useState<string[]>([]);
  const [menuOrders, setMenuOrders] = useState<Order[] | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [waitedLong, setWaitedLong] = useState(false);
  const searchGen = useRef(0);
  /** Saved-library places of the current search, and which search discovery last answered. */
  const libraryPlaces = useRef<NearbyPlace[]>([]);
  const searchCenter = useRef<{ lat: number; lng: number } | null>(null);
  const discoveredFor = useRef(0);
  const [libraryReady, setLibraryReady] = useState<number | null>(null);
  const menuCache = useRef<Record<string, { orders: Order[]; note: string; held?: number }>>({});
  const pendingSince = useRef<Record<string, number>>({});
  const researchState = useRef<Record<string, MenuResult["research"]>>({});
  const inFlight = useRef<Set<string>>(new Set());
  const openedAt = useRef<{ id: string; at: number; cached: boolean } | null>(null);
  const searchTiming = useRef<SearchTiming | null>(null);
  /** Places whose menu had to be researched (not already stored) during this search: "cold". */
  const coldIds = useRef<Set<string>>(new Set());
  const nearbyRef = useRef(nearby);
  nearbyRef.current = nearby;
  const nearIdRef = useRef(nearId);
  nearIdRef.current = nearId;
  const laneRef = useRef(lane);
  laneRef.current = lane;

  useEffect(() => {
    // Clean blue (light) is the default; a new key so earlier saved choices do not hide it (DEC-078).
    const saved = localStorage.getItem("gsg-theme-2");
    if (saved === "light" || saved === "dark") setTheme(saved);
    setConfirmedOnly(localStorage.getItem("gsg-confirmed-only") === "1");
    const savedGoal = localStorage.getItem("gsg-goal");
    if (savedGoal && FUEL_GOALS.some((item) => item.id === savedGoal)) setGoal(savedGoal as GoalId);
    const savedProfile = localStorage.getItem("gsg-profile");
    if (savedProfile) {
      try {
        const parsed = JSON.parse(savedProfile) as FuelProfile;
        // Only known limits are kept: an old saved time limit is ignored (time budgets removed, DEC-045).
        // Prices are no longer part of GSG: an old saved budget is ignored (2026-12-11).
        setProfile({
          minProtein: parsed.minProtein ?? null,
          maxCalories: parsed.maxCalories ?? null,
          maxRatio: parsed.maxRatio ?? null,
        });
      } catch {
        setProfile(EMPTY_PROFILE);
      }
    }
    const favoriteIds = localStorage.getItem("gsg-favorites");
    if (favoriteIds) setSavedMeals(favoriteIds.split("|").filter(Boolean));
    const raw = localStorage.getItem("gsg-session");
    if (raw) {
      try {
        const session = JSON.parse(raw) as {
          lane?: "quick" | "lunch";
          nearId?: string | null;
          nearby?: NearbyPlace[] | null;
          menus?: Record<string, { orders: Order[]; note: string; held?: number }>;
          scroll?: number;
          intent?: Intent;
          locLabel?: string;
          placeQuery?: string;
          center?: { lat: number; lng: number };
        };
        if (session.lane) setLane(session.lane);
        if (session.intent) setIntent(session.intent);
        if (session.nearby?.length) {
          setNearby(session.nearby);
          setLocStatus("ready");
        }
        if (typeof session.locLabel === "string") setLocLabel(session.locLabel);
        if (typeof session.placeQuery === "string") setPlaceQuery(session.placeQuery);
        setNearId(session.nearId ?? null);
        if (session.menus) {
          const menus: Record<string, { orders: Order[]; note: string; held?: number }> = {};
          for (const [id, menu] of Object.entries(session.menus)) {
            // Menus saved by older versions may hold boards or unlabeled meals. Only sourced meals come back.
            const orders = sourceOrders(menu?.orders);
            if (orders.length)
              menus[id] = { orders, note: typeof menu.note === "string" ? menu.note : "" };
          }
          menuCache.current = menus;
        }
        if (session.nearId && menuCache.current[session.nearId]) {
          setMenuFor(session.nearId);
          setMenuOrders(menuCache.current[session.nearId].orders);
          setMenuNote(menuCache.current[session.nearId].note);
        }
        listScroll.current = session.scroll ?? 0;
        mark("session_restore_ms", performance.now());
        // The restored list is shown at once, then refreshed from the saved library and discovery.
        const center = session.center;
        if (
          center &&
          Number.isFinite(center.lat) &&
          Number.isFinite(center.lng) &&
          session.nearby?.length
        )
          window.setTimeout(() => runSearch(center.lat, center.lng, session.locLabel ?? ""), 0);
      } catch {
        // A broken saved session should not block the screen.
      }
    }
    setBooted(true);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function saveSession() {
    const menus = Object.fromEntries(
      Object.entries(menuCache.current)
        .filter(([, menu]) => menu.orders.length > 0)
        .slice(-8),
    );
    try {
      localStorage.setItem(
        "gsg-session",
        JSON.stringify({
          lane,
          nearId,
          nearby,
          menus,
          scroll: listScroll.current,
          intent,
          locLabel,
          placeQuery,
          center: searchCenter.current,
        }),
      );
    } catch {
      // Storage can be full or blocked. The app keeps working without a saved session.
    }
  }

  useEffect(() => {
    if (!booted) return;
    saveSession();
    document.addEventListener("visibilitychange", saveSession);
    window.addEventListener("pagehide", saveSession);
    return () => {
      document.removeEventListener("visibilitychange", saveSession);
      window.removeEventListener("pagehide", saveSession);
    };
  }, [booted, lane, nearId, nearby, intent, locLabel, placeQuery]);

  useEffect(() => {
    if (!booted || nearby?.length || locLabel) return;
    if (!navigator.geolocation) return;
    const go = () => {
      setLocStatus("asking");
      const finish = (position: GeolocationPosition) =>
        runSearch(position.coords.latitude, position.coords.longitude);
      navigator.geolocation.getCurrentPosition(
        finish,
        () => {
          navigator.geolocation.getCurrentPosition(
            finish,
            (error) => setLocStatus(error.code === 1 ? "denied" : "error"),
            {
              enableHighAccuracy: false,
              timeout: 15000,
              maximumAge: 300000,
            },
          );
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 120000 },
      );
    };
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((result) => {
          if (result.state === "granted") go();
        })
        .catch(() => {});
    }
  }, [booted]);

  /** Discovered places first, then saved-library places the discovery list did not include. */
  function mergePlaces(found: NearbyPlace[], saved: NearbyPlace[]) {
    const ids = new Set(found.map((place) => place.id));
    return [...found, ...saved.filter((place) => !ids.has(place.id))];
  }

  function runSearch(lat: number, lng: number, label = "") {
    const gen = ++searchGen.current;
    const started = performance.now();
    libraryPlaces.current = [];
    searchCenter.current = { lat, lng };
    setLibraryReady(null);
    // Search reads the saved library at once, in parallel with discovery (2026-12-11).
    savedNearby({ data: { lat, lng } })
      .then((library) => {
        if (gen !== searchGen.current) return;
        mark("library_ms", performance.now() - started, { lane: laneRef.current });
        libraryPlaces.current = library.places;
        for (const place of library.places) {
          const menu = library.menus[place.id];
          if (menu) applyResult(place, menu);
        }
        setNearby((current) =>
          current && discoveredFor.current === gen
            ? mergePlaces(current, library.places)
            : (current ?? library.places),
        );
      })
      .catch(() => undefined)
      .finally(() => {
        if (gen === searchGen.current) setLibraryReady(gen);
      });
    searchTiming.current = {
      gen,
      started,
      lane: laneRef.current,
      useful: false,
      done: false,
      results: 0,
      gaveUp: false,
    };
    coldIds.current = new Set();
    setLocError("");
    setLocNote("");
    if (label) setLocLabel(label);
    setLocStatus("loading");
    findNearby({ data: { lat, lng } })
      .then((result) => {
        if (gen !== searchGen.current) return;
        mark("discovery_ms", performance.now() - started, {
          lane: laneRef.current,
          outcome: result.places.length > 0 ? "ok" : result.error ? "error" : "none",
        });
        if (result.error && result.places.length === 0) {
          setLocStatus("error");
          setLocError(result.error);
          setNearby([]);
          return;
        }
        if (result.places.length === 0) {
          setLocStatus("error");
          setLocError(
            label ? `No food places within 6 miles of ${label}.` : "No food places within 6 miles.",
          );
          setNearby([]);
          return;
        }
        setLocNote(result.error ?? "");
        discoveredFor.current = gen;
        setNearby(mergePlaces(result.places, libraryPlaces.current));
        setNearId((current) =>
          current && result.places.some((place) => place.id === current) ? current : null,
        );
        setLocStatus("ready");
      })
      .catch((error: unknown) => {
        if (gen !== searchGen.current) return;
        setLocStatus("error");
        setLocError(
          /429|too many/i.test(String(error))
            ? "Too many searches in a short time. Wait a minute and try again."
            : COPY.failed,
        );
      });
  }

  function searchTown() {
    const query = placeQuery.trim();
    if (query.length < 3) return;
    setLocStatus("loading");
    setLocError("");
    findTown({ data: { query } })
      .then((spot) => {
        if (!spot) {
          setLocStatus("error");
          setLocError("That town or ZIP did not match a place in the United States.");
          return;
        }
        setLocLabel(spot.label);
        runSearch(spot.lat, spot.lng, spot.label);
      })
      .catch(() => {
        setLocStatus("error");
        setLocError("The town search did not answer.");
      });
  }

  /** A place by name near the current search point (DEC-079); found places open like any other. */
  function searchName() {
    const query = nameQuery.trim();
    if (query.length < 3) return;
    const point = searchCenter.current;
    if (!point) {
      setNameStatus("error");
      setNameNote("Tap Near me or search a town first, so GSG knows where to look.");
      setNameResults(null);
      return;
    }
    setNameStatus("loading");
    setNameNote("");
    findPlace({ data: { query, lat: point.lat, lng: point.lng } })
      .then((result) => {
        setNameResults(result.places);
        setNameStatus("done");
        setNameNote(
          result.places.length > 0
            ? ""
            : result.mapAnswered
              ? "No place by that name within 30 miles on GSG's list or OpenStreetMap. A very new place may not be on the map yet."
              : "The map search did not answer. Try again in a minute.",
        );
      })
      .catch((error: unknown) => {
        setNameStatus("error");
        setNameResults(null);
        setNameNote(
          /429|too many/i.test(String(error))
            ? "Too many searches in a short time. Wait a minute and try again."
            : "The place search did not answer.",
        );
      });
  }

  function openFound(place: NearbyPlace) {
    setNearby((current) =>
      current?.some((p) => p.id === place.id) ? current : [...(current ?? []), place],
    );
    openPlace(place.id);
  }

  function shareLocation() {
    if (!navigator.geolocation) {
      setLocStatus("error");
      setLocError("This browser did not share a location.");
      return;
    }
    setLocStatus("asking");
    setNearId(null);
    const finish = (position: GeolocationPosition) =>
      runSearch(position.coords.latitude, position.coords.longitude);
    navigator.geolocation.getCurrentPosition(
      finish,
      () => {
        navigator.geolocation.getCurrentPosition(
          finish,
          (error) => {
            setLocStatus(error.code === 1 ? "denied" : "error");
            if (error.code !== 1)
              setLocError("Could not read this location. Nothing was substituted.");
          },
          {
            enableHighAccuracy: false,
            timeout: 15000,
            maximumAge: 300000,
          },
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 120000 },
    );
  }

  function openPlace(place: string) {
    listScroll.current = window.scrollY;
    window.scrollTo(0, 0);
    openedAt.current = {
      id: place,
      at: performance.now(),
      cached: sourceOrders(menuCache.current[place]?.orders).length > 0,
    };
    setNearId(place);
    window.history.pushState({ gsgPlace: place }, "", window.location.href);
  }

  function goBack() {
    const state = window.history.state;
    if (state && typeof state === "object" && state.gsgPlace) {
      window.history.back();
      return;
    }
    setNearId(null);
  }

  useEffect(() => {
    const onPop = () => {
      const state = window.history.state;
      const place =
        state && typeof state === "object" && typeof state.gsgPlace === "string"
          ? state.gsgPlace
          : null;
      setNearId(place);
      if (!place) window.requestAnimationFrame(() => window.scrollTo(0, listScroll.current));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const near = nearby?.find((place) => place.id === nearId) ?? null;
  const menuReady = Boolean(near && menuFor === near.id && menuOrders);
  const shownOrders = sourceOrders(menuReady ? (menuOrders ?? undefined) : undefined);
  const shownReality =
    near && shownOrders.length > 0
      ? `${near.name} is about ${near.miles} mi away (straight line). ${menuNote}`
      : "";

  /** One place for every answer from the server: prefetch, detail and polling. */
  function applyResult(place: NearbyPlace, result: MenuResult) {
    const places = nearbyRef.current ?? [place];
    const targets = sameBrand(places, place);
    const ids = targets.map((target) => target.id);
    const previous = menuCache.current[place.id];
    const orders = sourceOrders(result.orders.length > 0 ? result.orders : previous?.orders);
    const expired = Date.now() - (pendingSince.current[place.id] ?? Date.now()) > POLL_GIVE_UP_MS;
    const stillPending = Boolean(result.pending) && !expired;
    // A refresh that found nothing keeps the meals already shown, with their own note.
    const keptPrevious = result.orders.length === 0 && orders.length > 0;
    const note = keptPrevious
      ? (previous?.note ?? "")
      : orders.length > 0
        ? publicNote(result.note)
        : stillPending
          ? result.research === "queued"
            ? publicNote(result.note) || CHECKING
            : CHECKING
          : result.pending
            ? "This menu is taking longer than expected. Open it again later."
            : publicNote(result.note) || COPY.unavailable;
    const changed =
      JSON.stringify(previous?.orders ?? []) !== JSON.stringify(orders) || previous?.note !== note;
    if (
      result.orders.length === 0 &&
      (result.pending || result.research === "active" || result.research === "queued")
    ) {
      for (const id of ids) coldIds.current.add(id);
    }
    const timing = searchTiming.current;
    if (timing && timing.gen === searchGen.current) {
      timing.results += 1;
      if (result.pending && expired) timing.gaveUp = true;
    }
    for (const id of ids) {
      menuCache.current[id] = { orders, note, held: result.held ?? 0 };
      researchState.current[id] = result.research;
    }
    if (changed) setMenuTick((tick) => tick + 1);
    if (stillPending) {
      for (const id of ids) pendingSince.current[id] ??= Date.now();
      setWorking((current) => [...new Set([...current, ...ids])]);
    } else {
      for (const id of ids) delete pendingSince.current[id];
      setWorking((current) => current.filter((id) => !ids.includes(id)));
      if (orders.length === 0) setEmptyIds((current) => [...new Set([...current, ...ids])]);
    }
    const open = nearIdRef.current;
    if (open && ids.includes(open)) {
      setMenuFor(open);
      setMenuOrders(orders);
      setMenuNote(orders.length > 0 || stillPending ? note : COPY.unavailable);
    }
  }

  async function fetchMenu(place: NearbyPlace, purpose: "open" | "prefetch" = "open") {
    if (inFlight.current.has(place.id)) return;
    inFlight.current.add(place.id);
    pendingSince.current[place.id] ??= Date.now();
    const gen = searchGen.current;
    try {
      const result = await loadPlaceMenu({ data: { ...placeData(place), purpose } });
      if (gen !== searchGen.current) return;
      applyResult(place, result);
    } catch {
      // A failed request leaves the place in its current state. Polling retries within the give-up window.
    } finally {
      inFlight.current.delete(place.id);
    }
  }

  // Prioritized, bounded research of the selected lane: likely kitchens first (prefetch.ts), then
  // nearest. Runs after the saved menus are in, and again when the customer switches lanes.
  useEffect(() => {
    // Waits for the saved library and for discovery, so known places are never researched again.
    if (!nearby?.length || libraryReady !== searchGen.current) return;
    if (discoveredFor.current !== searchGen.current) return;
    const queue = prefetchOrder(
      nearby,
      lane,
      (id) => menuCache.current[id] !== undefined || inFlight.current.has(id),
      PREFETCH_MAX,
    );
    if (queue.length === 0) return;
    const queuedIds = queue.flatMap((place) => sameBrand(nearby, place).map((target) => target.id));
    setWorking((current) => [...new Set([...current, ...queuedIds])]);
    let cancelled = false;
    const worker = async () => {
      while (!cancelled && queue.length) {
        const place = queue.shift();
        if (place) await fetchMenu(place, "prefetch");
      }
    };
    for (let i = 0; i < PREFETCH_CONCURRENCY; i += 1) void worker();
    return () => {
      cancelled = true;
    };
  }, [nearby, lane, libraryReady]);

  // Detail screen: show what is saved at once, then ask the server.
  useEffect(() => {
    if (!near) return;
    const place = near;
    setWaitedLong(false);
    const cached = menuCache.current[place.id];
    if (cached && sourceOrders(cached.orders).length > 0) {
      setMenuFor(place.id);
      setMenuOrders(sourceOrders(cached.orders));
      setMenuNote(cached.note);
    } else {
      setMenuFor(place.id);
      setMenuOrders(null);
      setMenuNote(CHECKING);
    }
    const blocking = window.setTimeout(() => setWaitedLong(true), MAX_BLOCKING_MS);
    void fetchMenu(place);
    return () => window.clearTimeout(blocking);
  }, [near?.id]);

  // Client timing: open-to-meals for a saved menu and for a new one.
  useEffect(() => {
    const opened = openedAt.current;
    if (!opened || !near || opened.id !== near.id || shownOrders.length === 0) return;
    const ms = performance.now() - opened.at;
    const tags: BeaconTags = {
      kind: near.chainSlug ? "chain" : "independent",
      lane: near.lane === "quick" ? "quick" : "lunch",
      cache: opened.cached || !coldIds.current.has(near.id) ? "warm" : "cold",
    };
    window.requestAnimationFrame(() =>
      mark(opened.cached ? "menu_switch_ms" : "menu_open_ms", ms, tags),
    );
    openedAt.current = null;
  }, [near?.id, shownOrders.length]);

  // Search timing: first location-confirmed recommendation, then every prefetched menu settled.
  useEffect(() => {
    const timing = searchTiming.current;
    if (!timing || timing.done || timing.gen !== searchGen.current || !nearby?.length) return;
    const elapsed = performance.now() - timing.started;
    // Useful = at least one meal the customer could act on: eligible for the lane and with known
    // protein and calories (Cycle 3A; previously any confirmed item counted).
    const confirmed = nearby.filter((place) =>
      (menuCache.current[place.id]?.orders ?? []).some((order) =>
        qualifies(order, place.lane === "quick" ? "quick" : "lunch", profile),
      ),
    );
    if (!timing.useful && confirmed.length > 0) {
      timing.useful = true;
      const first = confirmed.find((place) => !coldIds.current.has(place.id)) ?? confirmed[0];
      const tags: BeaconTags = {
        lane: timing.lane,
        kind: first.chainSlug ? "chain" : "independent",
        cache: coldIds.current.has(first.id) ? "cold" : "warm",
        outcome: "ok",
      };
      window.requestAnimationFrame(() => mark("first_useful_ms", elapsed, tags));
    }
    const prefetchable = nearby.some((place) => place.foodService !== "none");
    if (working.length > 0 || (prefetchable && timing.results === 0)) return;
    timing.done = true;
    const researched = nearby.filter((place) => menuCache.current[place.id]);
    const chains = researched.some((place) => place.chainSlug);
    const independents = researched.some((place) => !place.chainSlug);
    const tags: BeaconTags = {
      lane: timing.lane,
      kind: chains && independents ? "mixed" : chains ? "chain" : "independent",
      cache: researched.some((place) => coldIds.current.has(place.id)) ? "cold" : "warm",
      outcome: timing.gaveUp ? "timeout" : timing.useful ? "ok" : "none",
    };
    if (!timing.useful) mark("first_useful_ms", elapsed, { ...tags, outcome: "none" });
    mark("complete_ms", elapsed, tags);
  }, [menuTick, working, nearby]);

  // Polling: a few pending places per tick, the open one first. Stops after the give-up window.
  const workingRef = useRef(working);
  workingRef.current = working;
  useEffect(() => {
    if (!nearby) return;
    let turn = 0;
    const timer = window.setInterval(() => {
      const active = workingRef.current.filter((id) => !inFlight.current.has(id));
      if (!active.length) return;
      const open = nearIdRef.current;
      const rest = active.filter((id) => id !== open);
      const offset = rest.length ? turn % rest.length : 0;
      turn += POLL_PER_TICK;
      const order = [
        ...(open && active.includes(open) ? [open] : []),
        ...rest.slice(offset),
        ...rest.slice(0, offset),
      ];
      const seen = new Set<string>();
      for (const id of order) {
        if (seen.size >= POLL_PER_TICK) break;
        const place = nearby.find((item) => item.id === id);
        if (!place) {
          setWorking((ids) => ids.filter((item) => item !== id));
          continue;
        }
        const key = place.id;
        if (seen.has(key)) continue;
        seen.add(key);
        if (Date.now() - (pendingSince.current[id] ?? Date.now()) > POLL_GIVE_UP_MS) {
          applyResult(place, { orders: [], note: "", pending: true });
          continue;
        }
        void fetchMenu(place, id === open ? "open" : "prefetch");
      }
    }, POLL_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [nearby]);

  const goals = [goal, ...extras.filter((id) => id !== goal)];
  const activeMode = MODES.find(
    (mode) => mode.goal === goal && mode.minProtein === profile.minProtein && mode.maxCalories === profile.maxCalories,
  );
  function chooseGoal(next: GoalId) {
    setGoal(next);
    setExtras([]);
    localStorage.setItem("gsg-goal", next);
  }
  function chooseMin(grams: number | null) {
    const next = { ...profile, minProtein: grams };
    setProfile(next);
    localStorage.setItem("gsg-profile", JSON.stringify(next));
  }
  function chooseRatio(ratio: number | null) {
    const next = { ...profile, maxRatio: ratio };
    setProfile(next);
    localStorage.setItem("gsg-profile", JSON.stringify(next));
  }
  function applyMode(mode: Mode) {
    chooseGoal(mode.goal);
    const next = { ...profile, minProtein: mode.minProtein, maxCalories: mode.maxCalories };
    setProfile(next);
    localStorage.setItem("gsg-profile", JSON.stringify(next));
  }

  function toggleSave(id: string) {
    setSavedMeals((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
      localStorage.setItem("gsg-favorites", next.join("|"));
      return next;
    });
  }

  return (
    <main className="mx-auto min-h-dvh w-full max-w-lg px-4 pt-4 pb-24">
      {near && shownOrders && shownOrders.length > 0 ? (
        <PlaceView
          placeId={near.id}
          name={near.name}
          reality={shownReality}
          orders={shownOrders}
          phone={near.phone}
          address={near.detail && near.detail !== "Nearby" ? near.detail : ""}
          mapsUrl={near.mapsUrl}
          intent={intent}
          onIntent={setIntent}
          onBack={goBack}
          lane={near.lane === "quick" ? "quick" : "lunch"}
          goals={goals}
          strictGoals={strictGoals}
          profile={profile}
          savedMeals={savedMeals}
          onSave={toggleSave}
          onGoal={chooseGoal}
          packaged={sellsPackagedFood(near)}
          place={near}
        />
      ) : near ? (
        <section>
          <button
            type="button"
            onClick={goBack}
            className="inline-flex min-h-11 items-center gap-1 text-base font-semibold text-accent"
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
            Back
          </button>
          <h1 className="font-display mt-4 text-3xl font-extrabold text-fg">{near.name}</h1>
          {near && (!menuReady || working.includes(near.id)) && !waitedLong ? (
            <div className="mt-6 flex flex-col gap-3" aria-live="polite">
              <p className="text-sm font-semibold text-muted">Finding your best fuel.</p>
              <div className="h-28 animate-pulse rounded-2xl bg-surface" />
              <div className="h-28 animate-pulse rounded-2xl bg-surface" />
            </div>
          ) : near && working.includes(near.id) ? (
            <p className="mt-4 text-base text-fg" aria-live="polite">
              {researchState.current[near.id] === "active" ? STILL_CHECKING : menuNote || CHECKING}
            </p>
          ) : (
            <p className="mt-4 text-base text-fg">{menuNote || COPY.unavailable}</p>
          )}
          {sellsPackagedFood(near) ? (
            <div className="mt-5">
              <CoolerCombos lane={near.lane === "quick" ? "quick" : "lunch"} profile={profile} />
            </div>
          ) : null}
          {!sellsPackagedFood(near) ? (
            <div className="mt-5">
              <TypicalMenu
                place={near}
                lane={near.lane === "quick" ? "quick" : "lunch"}
                profile={profile}
              />
            </div>
          ) : null}
          {near.mapsUrl ? (
            <a
              className="mt-4 inline-flex min-h-11 items-center font-semibold text-accent"
              href={near.mapsUrl}
              target="_blank"
              rel="noreferrer"
            >
              Directions
            </a>
          ) : null}
        </section>
      ) : (
        <>
          {/* Owner's logo (DEC-061). Black panel so it also sits right in the light theme. */}
          <header className="flex items-start justify-between gap-3">
            <h1 className="m-0">
              <span className="sr-only">Gas Station Gains</span>
              <img
                src="/brand/gsg-logo.webp"
                alt=""
                width={720}
                height={451}
                className="h-[112px] w-auto rounded-2xl bg-[#090705]"
              />
            </h1>
              <button
                type="button"
                onClick={() => {
                  const next = theme === "dark" ? "light" : "dark";
                  setTheme(next);
                  localStorage.setItem("gsg-theme-2", next);
                }}
                className="ml-auto min-h-9 shrink-0 rounded-full bg-surface px-3 text-xs font-semibold text-muted ring-1 ring-line"
              >
                {theme === "dark" ? "Light" : "Dark"}
              </button>
          </header>
          <div className="checker mt-2 h-1.5 rounded-full opacity-80" aria-hidden />

          <section className="mt-3" aria-label="Modes">
            <div className="grid grid-cols-4 gap-1.5">
              {MODES.map((mode) => {
                const on = activeMode?.id === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => applyMode(mode)}
                    className={
                      "flex min-h-11 flex-col items-center justify-center rounded-xl px-1 py-1 transition active:scale-[0.97] " +
                      (on ? "mode-on" : "bg-surface text-fg ring-1 ring-line")
                    }
                    data-testid={`mode-${mode.id}`}
                  >
                    <span className="text-base leading-none" aria-hidden>
                      {mode.icon}
                    </span>
                    <span className="font-display mt-0.5 text-[0.95rem] leading-none font-extrabold tracking-wide uppercase italic">
                      {mode.label}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-center text-xs text-muted" data-testid="mode-hint">
              {activeMode ? `${activeMode.icon} ${activeMode.label} mode: ${activeMode.hint}` : "Pick a mode, or set your own below."}
            </p>
          </section>

          {/* Location in one compact row (owner 2026-12-16: less scrolling before the list; DEC-060). */}
          <div className="mt-3 rounded-2xl bg-surface p-2 ring-1 ring-line" data-testid="where">
            <form
              className="flex gap-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                searchTown();
              }}
            >
              <button
                type="button"
                onClick={shareLocation}
                disabled={locStatus === "asking" || locStatus === "loading"}
                aria-label={nearby ? "Refresh location" : "Use my location"}
                className="min-h-10 shrink-0 rounded-full bg-accent px-3 text-sm font-bold text-accent-ink disabled:opacity-70"
              >
                {locStatus === "asking" || locStatus === "loading" ? "Finding…" : nearby ? "↻ Near me" : "📍 Near me"}
              </button>
              <label className="sr-only" htmlFor="town">
                Town or ZIP
              </label>
              <input
                id="town"
                value={placeQuery}
                onChange={(event) => setPlaceQuery(event.target.value)}
                placeholder="Town or ZIP"
                className="min-h-10 min-w-0 flex-1 rounded-full border border-line bg-surface-2 px-3 text-base text-fg"
              />
              <button type="submit" className="min-h-10 shrink-0 rounded-full border border-line px-3 text-sm font-semibold text-fg">
                Search
              </button>
            </form>
            <p className="mt-1 px-1 text-xs leading-snug text-muted">
              {locStatus === "denied"
                ? "Location is off. Turn it on to see places near you."
                : locStatus === "error"
                  ? locError || COPY.failed
                  : locLabel
                    ? `Within 6 miles of ${locLabel}.`
                    : COPY.nearby}
              {locStatus === "ready" && locNote ? (
                <span className="mt-0.5 block text-yellow-ink" data-testid="discovery-note">
                  {locNote}
                </span>
              ) : null}
            </p>
            {/* Find one place by name, even one the area list does not show (DEC-079). */}
            <form
              className="mt-2 flex gap-1.5"
              data-testid="find-place"
              onSubmit={(event) => {
                event.preventDefault();
                searchName();
              }}
            >
              <label className="sr-only" htmlFor="place-name">
                Find a place by name
              </label>
              <input
                id="place-name"
                value={nameQuery}
                onChange={(event) => setNameQuery(event.target.value)}
                placeholder="Find a place by name"
                className="min-h-10 min-w-0 flex-1 rounded-full border border-line bg-surface-2 px-3 text-base text-fg"
              />
              <button
                type="submit"
                disabled={nameStatus === "loading"}
                className="min-h-10 shrink-0 rounded-full border border-line px-3 text-sm font-semibold text-fg disabled:opacity-70"
              >
                {nameStatus === "loading" ? "Finding…" : "Find"}
              </button>
            </form>
            {nameNote ? <p className="mt-1 px-1 text-xs leading-snug text-muted">{nameNote}</p> : null}
            {nameResults && nameResults.length > 0 ? (
              <ul className="mt-2 space-y-1" data-testid="find-results">
                {nameResults.map((place) => (
                  <li key={place.id}>
                    <button
                      type="button"
                      onClick={() => openFound(place)}
                      className="flex w-full items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-left ring-1 ring-line"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-fg">{place.name}</span>
                        <span className="block truncate text-xs text-muted">
                          about {place.miles} mi · {place.detail}
                        </span>
                      </span>
                      <span className="shrink-0 text-accent" aria-hidden>
                        ›
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-surface p-1 shadow-sm ring-1 ring-line">
            <LaneButton
              selected={lane === "quick"}
              onClick={() => setLane("quick")}
              label="Quick stop"
              hint="Gas · counter · drive-through"
              tone="quick"
            />
            <LaneButton
              selected={lane === "lunch"}
              onClick={() => setLane("lunch")}
              label="Lunch"
              hint="A real plate, still on track"
              tone="lunch"
            />
          </div>

          {(locStatus === "loading" || locStatus === "asking") && !nearby ? (
            <div className="mt-8 flex flex-col items-center gap-4" role="status" aria-live="polite">
              <div className="relative grid size-16 place-items-center">
                <span
                  className="absolute inset-0 animate-spin rounded-full border-4 border-track border-t-accent"
                  style={{ animationDuration: "0.9s" }}
                />
                <span className="font-display text-lg font-bold italic text-accent">GSG</span>
              </div>
              <p className="text-base font-semibold text-fg">Finding your best fuel.</p>
            </div>
          ) : locStatus === "error" && !nearby ? (
            <button
              type="button"
              onClick={shareLocation}
              className="mt-6 text-sm font-semibold text-accent"
            >
              Try the search again
            </button>
          ) : nearby ? (
            <>
              {locStatus === "loading" || locStatus === "asking" ? (
                <p className="mt-4 text-sm text-muted">Finding your best fuel.</p>
              ) : null}
              <FilterBar
                goal={goal}
                onGoal={chooseGoal}
                minProtein={profile.minProtein}
                onMinProtein={chooseMin}
                maxRatio={profile.maxRatio ?? null}
                onMaxRatio={chooseRatio}
              />
              <NearList
                goal={goal}
                places={nearby.filter((place) => place.lane === lane)}
                lane={lane}
                profile={profile}
                pending={working}
                research={researchState.current}
                menus={menuCache.current}
                revision={menuTick}
                empty={emptyIds}
                onPick={(id) => openPlace(id)}
                confirmedOnly={confirmedOnly}
                onConfirmedOnly={(next) => {
                  setConfirmedOnly(next);
                  localStorage.setItem("gsg-confirmed-only", next ? "1" : "");
                }}
              />
            </>
          ) : (
            <p className="mt-6 text-base text-fg">
              Search a town or use your location. Meals show up only after they are read from a menu
              tied to that restaurant.
            </p>
          )}
        </>
      )}
      <div className="mt-10">
        <ReportProblem />
      </div>
      <footer className="mt-6 space-y-2 text-center text-xs leading-relaxed text-muted">
        <p>{COPY.nutritionNote}</p>
        <p>{COPY.allergyNote}</p>
        <p>{COPY.distance}</p>
        <p>
          Place data ©{" "}
          <a
            className="underline"
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            OpenStreetMap contributors
          </a>
          , ODbL (outside New York). New York places:{" "}
          <a className="underline" href="/attribution.html" target="_blank" rel="noreferrer">
            Overture Maps Foundation and its sources
          </a>
          , plus public food-inspection lists from cities, counties and states.
        </p>
      </footer>
      <p className="mt-4 text-center text-xs text-muted" data-testid="build-id">
        Build {__GSG_BUILD__} · {__GSG_ENV__}
      </p>
    </main>
  );
}

/** Protein and calories as shown in a list or card: published as printed, an estimate as its range. */
function macroText(order: Order) {
  const plate = plateTotals(order.lines);
  if (order.nutritionStatus === "published")
    return `${Math.round(plate.p)} g protein · ${Math.round(plate.cal)} cal · published`;
  const e = order.estimate;
  if (e)
    return `${e.lowProtein}-${e.highProtein} g protein · ${e.lowKcal}-${e.highKcal} cal · estimated`;
  return `${Math.round(plate.p)} g protein · ${Math.round(plate.cal)} cal · estimated`;
}

/** What GSG actually checked for a place that is not in the top list. */
function placeStatus(
  place: NearbyPlace,
  menu: { orders: Order[]; note: string; held?: number } | undefined,
  searching: boolean,
  queued: boolean,
  empty: boolean,
  limited: boolean,
  lane: "quick" | "lunch",
) {
  const orders = menu?.orders ?? [];
  const type = placeType(place.name, place.board, place.kinds);
  if (orders.length > 0) {
    if (!orders.some(isLocationConfirmed)) return "Chain menu found, checking this location";
    if (!orders.some((order) => judgedMacros(order)))
      return type
        ? `Menu found, not yet estimable · typical ${type.one} menu shown`
        : "Menu found, nutrition data unavailable for its dishes";
    if (limited) return "Menu found, no meal fits your limits";
    const floor = lane === "lunch" ? 20 : 12;
    // Meals that might reach the floor but whose portions are not stated well enough to rank.
    if (
      orders.some(
        (order) =>
          order.estimate && !order.estimate.rankable && order.estimate.highProtein >= floor,
      )
    )
      return "Menu found, portions not stated clearly enough to rank";
    return lane === "lunch"
      ? "Menu found, no full meal reaches 20 g protein"
      : "Menu found, nothing reaches 12 g protein";
  }
  if (searching) return queued ? "Queued for research" : "Reading this menu now";
  // Convenience stores and gas stations with a shop: combos of usually stocked products (DEC-054).
  if (sellsPackagedFood(place)) return `Cooler combos, up to ${bestCoolerProtein(lane)} g protein`;
  if (place.foodService === "none") return "Fuel stop, no food service listed";
  if ((menu?.held ?? 0) > 0) return "Chain menu found, checking this location";
  // No menu of its own: a typical menu for its type, clearly not confirmed (DEC-064).
  if (empty && type) return `No menu found · typical ${type.one} menu shown`;
  if (empty) return publicNote(menu?.note ?? "") || "No menu found yet";
  if (!place.chainSlug && !place.website)
    return type
      ? `No website · typical ${type.one} menu shown`
      : "No website listed, so no menu to read yet";
  return "Not checked yet. Tap to check the menu";
}

function NearList({
  goal,
  places,
  lane,
  profile,
  pending,
  research,
  menus,
  revision,
  empty,
  onPick,
  confirmedOnly,
  onConfirmedOnly,
}: {
  confirmedOnly: boolean;
  onConfirmedOnly: (next: boolean) => void;
  goal: GoalId;
  places: NearbyPlace[];
  lane: "quick" | "lunch";
  profile: FuelProfile;
  pending: string[];
  research: Record<string, MenuResult["research"]>;
  menus: Record<string, { orders: Order[]; note: string; held?: number }>;
  revision: number;
  empty: string[];
  onPick: (id: string) => void;
}) {
  void revision;
  const limited = hasLimits(profile);
  // One rule (rank.ts `qualifies`) for the counts, the ranking and the restaurant screen.
  // With a goal other than "best overall" the list re-ranks by each place's best meal for that
  // goal (owner 2026-12-16: "every time you click it, it changes the whole list"; DEC-059).
  const { rows, top } = rankPlacesByGoal(
    places,
    Object.fromEntries(places.map((place) => [place.id, menus[place.id]?.orders])),
    lane,
    goal,
    profile,
  );
  // Places with no menu GSG can score: their typical menu competes for a spot, at most one in
  // three and never first (DEC-066). A place whose own dishes are scored is judged by them alone.
  const typicalRows = confirmedOnly
    ? []
    : rows.flatMap((row) => {
        if (row.rank.qualifying > 0 || sellsPackagedFood(row.place) || row.place.foodService === "none")
          return [];
        if ((menus[row.place.id]?.orders ?? []).some((order) => judgedMacros(order))) return [];
        const type = placeType(row.place.name, row.place.board, row.place.kinds);
        const dish = type ? typicalMenu(type, lane, profile)[0] : undefined;
        return type && dish ? [{ row, type, dish }] : [];
      });
  type Guess = (typeof typicalRows)[number];
  type Real = (typeof top)[number];
  const mixed = mixList<Real | Guess>(
    top,
    typicalRows,
    (x) => ("type" in x ? x.row.miles : x.miles),
    TOP_PLACES,
  );
  const topIds = new Set(mixed.map((m) => ("type" in m.item ? m.item.row.place.id : m.item.place.id)));
  // Every other listed place, nearest first, so a place without a readable menu (for example a
  // chain whose website refuses automated readers) is still visible with what GSG found (DEC-050).
  const others = rows.filter((row) => !topIds.has(row.place.id)).sort((a, b) => a.miles - b.miles);
  const checking = rows.filter((row) => pending.includes(row.place.id)).length;
  const laneName = lane === "lunch" ? "Lunch" : "Quick stop";
  return (
    <div className="mt-6" data-testid="top-list">
      <h2 className="text-sm font-semibold text-muted">
        {mixed.length > 0
          ? `Top ${mixed.length} ${laneName} ${mixed.length === 1 ? "place" : "places"} near you`
          : `${laneName} near you`}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {places.length === 0
          ? "The area search did not return places. That does not mean there is no food here."
          : mixed.length > 0
            ? `The ${mixed.length === 1 ? "place" : `${mixed.length} places`} with ${goal === "overall" ? "the most meals close to 1 g protein per 10 calories" : `the best meals for "${GOAL_INFO[goal]?.short ?? goal}"`}, shown closest first. Typical menus fill at most one spot in three.${checking ? ` ${checking} more ${checking === 1 ? "menu is" : "menus are"} being read now.` : ""}`
            : checking
              ? `No qualifying meal saved yet. ${checking} ${checking === 1 ? "menu is" : "menus are"} being read now.`
              : "No qualifying meal found yet within 6 miles."}
      </p>
      <label className="mt-2 flex min-h-11 items-center gap-2 text-sm text-muted">
        <input
          type="checkbox"
          className="size-5 accent-accent"
          checked={confirmedOnly}
          onChange={(event) => onConfirmedOnly(event.target.checked)}
          data-testid="confirmed-only"
        />
        Confirmed menus only
      </label>
      <ul className="mt-2 flex flex-col gap-2">
        {(() => {
          // One photo chooser for the list: no picture repeats (DEC-077).
          const pickPhoto = photoPicker();
          return mixed.map(({ item }) => {
          if ("type" in item) {
            const { row, type, dish } = item;
            return (
              <li key={row.place.id} data-testid="typical-place">
                <PickRow
                  title={row.place.name}
                  detail={`about ${row.place.miles} mi · no menu online`}
                  sub={`Typical ${type.one}: ${dish.name} · ${dish.lowP}–${dish.highP} g protein · ${dish.cal} cal`}
                  shot={logoFor(row.place.name) ?? shotFor(`${row.place.name} ${row.place.lane}`)}
                  logo={logoFor(row.place.name) != null}
                  mark={false}
                  icon={placeIcon(row.place.name, row.place.board, row.place.kinds)}
                  photo={logoFor(row.place.name) ? null : pickPhoto(dish.name)}
                  tags={["Typical"]}
                  onClick={() => onPick(row.place.id)}
                />
              </li>
            );
          }
          const row = item;
          const best = row.rank.best;
          return (
            <li key={row.place.id} data-testid="top-place">
              <PickRow
                title={row.place.name}
                detail={[
                  `about ${row.place.miles} mi`,
                  `${row.rank.qualifying} ${row.rank.qualifying === 1 ? "meal qualifies" : "meals qualify"}`,
                ].join(" · ")}
                sub={best ? `Best: ${best.title} · ${macroText(best)}` : undefined}
                shot={logoFor(row.place.name) ?? shotFor(`${row.place.name} ${row.place.lane}`)}
                logo={logoFor(row.place.name) != null}
                mark={false}
                icon={placeIcon(row.place.name, row.place.board, row.place.kinds)}
                photo={best && !logoFor(row.place.name) ? pickPhoto(best.title) : null}
                tags={[best?.nutritionStatus === "published" ? "Published" : "Estimated"]}
                onClick={() => onPick(row.place.id)}
              />
            </li>
          );
          });
        })()}
      </ul>
      {others.length > 0 ? (
        <details className="mt-4" open>
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-muted">
            Other places nearby ({others.length}), closest first
          </summary>
          <ul className="mt-2 flex flex-col gap-2">
            {others.map((row) => {
              const searching = pending.includes(row.place.id);
              // Qualifying places beyond the top 10 say so; they are not "nothing qualifies".
              const status =
                row.rank.qualifying > 0
                  ? `${row.rank.qualifying} ${row.rank.qualifying === 1 ? "meal qualifies" : "meals qualify"}, not in the top ${TOP_PLACES}`
                  : placeStatus(
                      row.place,
                      menus[row.place.id],
                      searching,
                      research[row.place.id] === "queued",
                      empty.includes(row.place.id),
                      limited,
                      lane,
                    );
              return (
                <li key={row.place.id}>
                  <PickRow
                    title={row.place.name}
                    detail={[`about ${row.place.miles} mi`, status].join(" · ")}
                    shot={logoFor(row.place.name) ?? shotFor(`${row.place.name} ${row.place.lane}`)}
                    logo={logoFor(row.place.name) != null}
                    mark={false}
                    icon={placeIcon(row.place.name, row.place.board, row.place.kinds)}
                    tags={
                      searching && !(menus[row.place.id]?.orders.length ?? 0) ? ["Searching"] : []
                    }
                    onClick={() => onPick(row.place.id)}
                  />
                </li>
              );
            })}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

/**
 * Rank-by chips. Protein and Ratio are left out: the Min protein and Ratio-or-better rows below
 * already cover them (owner 2026-12-21, DEC-076); Beast and Shred still rank by them.
 */
const RANK_CHIPS = FUEL_GOALS.filter((item) => item.id !== "protein" && item.id !== "efficiency");

/** What each goal does, in a few words, for the goal tiles and the header boxes. */
const GOAL_CHIP: Partial<Record<GoalId, string>> = {
  overall: "Overall",
  efficiency: "Ratio",
  protein: "Protein",
  carb: "Low carb",
  fat: "Low fat",
  fiber: "Fiber",
  calorie: "Low cal",
};

const GOAL_INFO: Partial<Record<GoalId, { short: string; hint: string }>> = {
  overall: { short: "Best overall", hint: "The GSG score: protein, ratio and fiber together" },
  efficiency: { short: "Best ratio", hint: "Most protein per calorie" },
  protein: { short: "Most protein", hint: "Most grams" },
  carb: { short: "Low carb", hint: "Fewest carbs" },
  fat: { short: "Low fat", hint: "Least fat" },
  fiber: { short: "High fiber", hint: "Most fiber" },
  calorie: { short: "Fewer cal", hint: "Fewer calories, still protein" },
};

/** Modes are presets of the goal and limits (owner 2026-12-16: "beast mode ... presets to the preferences"). */
type Mode = { id: string; icon: string; label: string; hint: string; goal: GoalId; minProtein: number | null; maxCalories: number | null };
const MODES: Mode[] = [
  { id: "beast", icon: "🔥", label: "Beast", hint: "Most protein · 40 g+", goal: "protein", minProtein: 40, maxCalories: null },
  { id: "shred", icon: "⚡", label: "Shred", hint: "Best ratio · 30 g+ · <700 cal", goal: "efficiency", minProtein: 30, maxCalories: 700 },
  { id: "cruise", icon: "🛣️", label: "Cruise", hint: "Best overall · 25 g+", goal: "overall", minProtein: 25, maxCalories: null },
  { id: "lowcarb", icon: "🥩", label: "Low-carb", hint: "Fewest carbs · 25 g+", goal: "carb", minProtein: 25, maxCalories: null },
];

/** The one set of filters: goal (re-ranks the whole list) and minimum protein. */
function FilterBar({
  goal,
  onGoal,
  minProtein,
  onMinProtein,
  maxRatio,
  onMaxRatio,
  compact = false,
}: {
  goal: GoalId;
  onGoal: (goal: GoalId) => void;
  minProtein?: number | null;
  onMinProtein?: (grams: number | null) => void;
  maxRatio?: number | null;
  onMaxRatio?: (ratio: number | null) => void;
  compact?: boolean;
}) {
  return (
    <div className={(compact ? "" : "mt-3 ") + "rounded-2xl bg-surface p-2.5 ring-1 ring-line"} data-testid="filter-bar">
      {/* One organised block, no sideways scrolling (owner 2026-12-16, DEC-060; UX-05). */}
      <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label="Rank by">
        {RANK_CHIPS.map((item) => {
          const on = goal === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={on}
              title={GOAL_INFO[item.id]?.hint}
              onClick={() => onGoal(item.id)}
              className={
                "min-h-9 rounded-full px-1 text-[13px] leading-tight font-semibold whitespace-nowrap transition " +
                (on ? "bg-accent text-accent-ink" : "bg-surface-2 text-fg ring-1 ring-line")
              }
            >
              {GOAL_CHIP[item.id] ?? item.label}
            </button>
          );
        })}
      </div>
      {onMinProtein ? (
        <div className="mt-2 flex items-center gap-1.5">
          <span className="w-14 shrink-0 text-[11px] leading-tight font-bold tracking-wide text-muted uppercase">Min protein</span>
          <div className="grid flex-1 grid-cols-6 gap-1">
            {[null, 20, 30, 40, 50, 60].map((grams) => {
              const on = (minProtein ?? null) === grams;
              return (
                <button
                  key={grams ?? "any"}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onMinProtein(grams)}
                  className={
                    "min-h-9 rounded-full text-[13px] font-bold tabular-nums transition " +
                    (on ? "bg-fg text-bg" : "bg-surface-2 text-fg ring-1 ring-line")
                  }
                >
                  {grams == null ? "Any" : `${grams}g`}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      {onMaxRatio ? (
        // Calories per gram of protein at most: "1:15 or better" (owner 2026-12-21, DEC-074).
        <div className="mt-2 flex items-center gap-1.5">
          <span className="w-14 shrink-0 text-[11px] leading-tight font-bold tracking-wide text-muted uppercase">Ratio or better</span>
          <div className="grid flex-1 grid-cols-6 gap-1" role="radiogroup" aria-label="Ratio or better">
            {[null, 10, 15, 20, 25, 30].map((ratio) => {
              const on = (maxRatio ?? null) === ratio;
              return (
                <button
                  key={ratio ?? "any"}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={ratio == null ? "Any ratio" : `1 to ${ratio} or better`}
                  onClick={() => onMaxRatio(ratio)}
                  className={
                    "min-h-9 rounded-full text-[13px] font-bold tabular-nums transition " +
                    (on ? "bg-fg text-bg" : "bg-surface-2 text-fg ring-1 ring-line")
                  }
                >
                  {ratio == null ? "Any" : `1:${ratio}`}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function LaneButton({
  selected,
  onClick,
  label,
  hint,
  tone,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
  hint: string;
  tone: "quick" | "lunch";
}) {
  const on = "bg-accent text-accent-ink";
  const Icon = tone === "quick" ? Zap : Utensils;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={
        "min-h-11 rounded-lg px-2 py-1.5 text-center transition duration-200 " +
        (selected ? on : "text-fg")
      }
    >
      <span className="flex items-center justify-center gap-1 text-base leading-none font-semibold">
        <Icon className="size-4" aria-hidden="true" />
        {label}
      </span>
      <span
        className={
          "mt-0.5 block text-[11px] leading-tight " + (selected ? "text-accent-ink/80" : "text-muted")
        }
      >
        {hint}
      </span>
    </button>
  );
}

function shotFor(text: string) {
  const t = text.toLowerCase();
  if (t.includes("reuben")) return "/shots/reuben.jpg";
  if (t.includes("philly") || t.includes("cheese steak") || t.includes("cheesesteak"))
    return "/shots/philly.jpg";
  if (t.includes("parmesan") || t.includes("parm")) return "/shots/parm.jpg";
  if (t.includes("tuna")) return "/shots/tuna.jpg";
  if (t.includes("pastrami") || t.includes("new yorker")) return "/shots/pastrami.jpg";
  if (t.includes("falafel")) return "/shots/falafel.jpg";
  if (t.includes("gyro")) return "/shots/gyro.jpg";
  if (t.includes("souvlaki") || t.includes("greek") || t.includes("pita"))
    return "/shots/greek.jpg";
  if (t.includes("tso") || t.includes("sweet and sour") || t.includes("sweet & sour"))
    return "/shots/tso.jpg";
  if (
    t.includes("broccoli") ||
    t.includes("chinese") ||
    t.includes("asian pearl") ||
    t.includes("asian")
  )
    return "/shots/chinese.jpg";
  if (t.includes("salad")) return "/shots/salad.jpg";
  if (t.includes("chili")) return "/shots/chili.jpg";
  if (
    t.includes("bacon, egg") ||
    t.includes("egg and cheese") ||
    t.includes("wake-up") ||
    t.includes("egg mcmuffin") ||
    t.includes("breakfast")
  )
    return "/shots/breakfast.jpg";
  if (
    t.includes("red bridge") ||
    t.includes("grilled chicken sandwich") ||
    t.includes("grilled chicken sub") ||
    t.includes("sports illustrated") ||
    t.includes("fresh mozzarella") ||
    t.includes("honey dijon")
  )
    return "/shots/grilledchicken.jpg";
  if (
    t.includes("wrap") ||
    t.includes("santa fe") ||
    t.includes("turkey classic") ||
    (t.includes("turkey") && t.includes("cheese"))
  )
    return "/shots/wrap.jpg";
  if (
    t.includes("country club") ||
    t.includes("turkey club") ||
    t.includes("blt") ||
    t.includes("american") ||
    t.includes("roast beef") ||
    t.includes("hero") ||
    t.includes("cold cut")
  )
    return "/shots/hero.jpg";
  if (t.includes("wing")) return "/shots/wings.jpg";
  if (t.includes("nugget") || t.includes("8-count") || t.includes("chick-fil"))
    return "/shots/nuggets.jpg";
  if (
    t.includes("shake") ||
    t.includes("cooler") ||
    t.includes("7-eleven") ||
    t.includes("cumberland") ||
    t.includes("bolla") ||
    t.includes("speedway") ||
    t.includes("dunkin") ||
    t.includes("convenience")
  )
    return "/shots/cooler.jpg";
  if (
    t.includes("burger") ||
    t.includes("mcdouble") ||
    t.includes("whopper") ||
    t.includes("dave") ||
    t.includes("quarter") ||
    t.includes("big mac") ||
    t.includes("baconator") ||
    t.includes("mcdonald")
  )
    return "/shots/burger.jpg";
  if (t.includes("club")) return "/shots/deli.jpg";
  return "/shots/deli.jpg";
}

function logoFor(name: string) {
  // Commons logo library first (DEC-065), then the original hand-drawn marks.
  const library = brandLogo(name);
  if (library) return library;
  const n = name.toLowerCase();
  if (n.includes("mcdonald")) return "/logos/mcdonalds.svg";
  if (n.includes("wendy")) return "/logos/wendys.svg";
  if (n.includes("burger king")) return "/logos/burgerking.svg";
  if (n.includes("chick-fil")) return "/logos/chickfila.svg";
  if (n.includes("7-eleven") || n.includes("7 eleven")) return "/logos/seven.svg";
  if (n.includes("dunkin")) return "/logos/dunkin.svg";
  if (n.includes("cumberland")) return "/logos/cumberland.svg";
  return null;
}

/** Trust tags, one colour each (DEC-078): published solid blue, estimated soft blue, typical yellow. */
const TAG_TONE: Record<string, string> = {
  Published: "bg-accent text-accent-ink",
  Estimated: "bg-accent-soft text-accent",
  Typical: "bg-yellow-soft text-yellow-ink ring-1 ring-yellow/60",
  Searching: "bg-surface-2 text-muted",
};

function PickRow({
  title,
  detail,
  shot,
  logo,
  mark,
  tags,
  sub,
  icon,
  photo,
  onClick,
}: {
  title: string;
  detail: string;
  sub?: string;
  shot: string;
  logo: boolean;
  mark: boolean;
  tags?: string[];
  icon?: string;
  /** A representative photo of the place's best meal (DEC-077). */
  photo?: string | null;
  onClick: () => void;
}) {
  const [photoFailed, setPhotoFailed] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-surface px-3 py-3 text-left shadow-sm ring-1 ring-line"
    >
      {logo ? (
        <img
          src={shot}
          alt=""
          className="size-16 shrink-0 rounded-xl bg-white object-contain p-1.5 ring-1 ring-line"
        />
      ) : photo && !photoFailed ? (
        // Bigger tiles with a real food photo (owner 2026-12-21: "bigger and more delicious looking").
        // A photo that fails to load falls back to the food icon, never a broken image.
        <img
          src={photo}
          alt=""
          loading="lazy"
          onError={() => setPhotoFailed(true)}
          className="size-16 shrink-0 rounded-xl object-cover ring-1 ring-line"
        />
      ) : (
        <span
          className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-4xl ring-1 ring-accent/30"
          aria-hidden
        >
          {icon ?? title.trim().charAt(0).toUpperCase()}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-base leading-tight font-semibold text-fg">{title}</span>
        <span className="mt-1 block text-sm text-muted">{detail}</span>
        {sub ? (
          <span className="mt-1 block text-sm font-semibold text-fg" data-testid="best-meal">
            {sub}
          </span>
        ) : null}
        {tags && tags.length > 0 ? (
          <span className="mt-2 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <span key={tag} className={"inline-block rounded-md px-1.5 py-0.5 text-xs font-semibold " + (TAG_TONE[tag] ?? TAG_TONE.Estimated)}>
                {tag}
              </span>
            ))}
          </span>
        ) : null}
        {mark ? (
          <span className="mt-1 block text-sm font-semibold text-accent">Fits your goals</span>
        ) : null}
      </span>
      <ChevronRight className="size-5 shrink-0 text-accent" aria-hidden="true" />
    </button>
  );
}
function PlaceView({
  placeId,
  name,
  reality,
  orders,
  phone,
  address,
  mapsUrl,
  intent,
  onIntent,
  onBack,
  lane,
  goals,
  strictGoals,
  profile,
  savedMeals,
  onSave,
  onGoal,
  packaged = false,
  place,
}: {
  packaged?: boolean;
  /** The place itself, for its typical menu when none of its own dishes can be scored (DEC-066). */
  place?: NearbyPlace;
  placeId: string;
  name: string;
  reality: string;
  orders: Order[];
  phone?: string;
  address?: string;
  mapsUrl?: string;
  intent: Intent;
  onIntent: (intent: Intent) => void;
  onBack: () => void;
  lane: "quick" | "lunch";
  goals: GoalId[];
  strictGoals: boolean;
  profile: FuelProfile;
  savedMeals: string[];
  onSave: (id: string) => void;
  onGoal: (goal: GoalId) => void;
}) {
  const changedAt = useRef<number | null>(null);
  const shown = useMemo(() => {
    // Eligibility and the customer's filters first, then ranking, then the display cap (15).
    return topRecommendations(
      orders,
      (order) =>
        order.intent === intent &&
        qualifies(order, lane, profile) &&
        (!strictGoals || meetsGoals(order, goals, lane)),
      (a, b) => {
        if (goals[0] !== "overall" || goals.length > 1)
          return (goalMatch(b, goals, lane) ?? -1) - (goalMatch(a, goals, lane) ?? -1);
        // Unknown ratios last; a consistent comparator (both unknown → GSG score) keeps the sort stable.
        const ar = ratioOf(a);
        const br = ratioOf(b);
        if (ar == null || br == null)
          return ar == null && br == null
            ? gsgScore(b, lane) - gsgScore(a, lane)
            : ar == null
              ? 1
              : -1;
        return ar - br;
      },
    );
  }, [orders, intent, goals, lane, strictGoals, profile]);
  // Items read from the menu without known protein and calories: listed by name only, never scored (NUT-03).
  const unscored = orders.filter((order) => {
    if (!isAvailableNow(order) || order.intent !== intent) return false;
    const plate = sum(order.lines);
    return !plate.known.p || !plate.known.cal || plate.p <= 0 || plate.cal <= 0;
  });
  // The complete saved menu stays available, collapsed and secondary: everything not recommended above.
  const shownIds = new Set(shown.map((order) => order.id));
  const unscoredIds = new Set(unscored.map((order) => order.id));
  const restOfMenu = orders.filter(
    (order) => isAvailableNow(order) && order.intent === intent && !shownIds.has(order.id),
  );
  const filtered = strictGoals || hasLimits(profile);
  useEffect(() => {
    const at = changedAt.current;
    if (at == null) return;
    changedAt.current = null;
    window.requestAnimationFrame(() => mark("filter_ms", performance.now() - at));
  }, [shown]);
  // Convenience stores get Cooler combos instead (DEC-054).
  const combos =
    lane === "quick" && !packaged
      ? fuelCombos(
          orders.filter((order) => order.intent === intent),
          profile,
        )
      : [];

  return (
    <div className="mt-5 pb-28">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-accent"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back
      </button>

      <h2 className="mt-1 text-3xl leading-tight font-bold text-fg">{name}</h2>
      {address ? <p className="mt-1 text-sm text-muted">{address}</p> : null}
      {phone ? (
        <a
          className="mt-1 block text-sm font-semibold text-accent"
          href={`tel:${phone.replace(/[^\d+]/g, "")}`}
        >
          {phone}
        </a>
      ) : null}
      <p className="mt-3 text-base leading-relaxed text-fg">{reality}</p>
      {mapsUrl ? (
        <a
          className="mt-3 inline-flex min-h-11 items-center font-semibold text-accent"
          href={mapsUrl}
          target="_blank"
          rel="noreferrer"
        >
          Directions
        </a>
      ) : null}

      <div className="mt-5 grid grid-cols-1 gap-2">
        {INTENTS.map((item) => {
          const selected = item.id === intent;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                changedAt.current = performance.now();
                onIntent(item.id);
              }}
              className={
                "min-h-12 rounded-xl border px-4 py-3 text-left transition-colors duration-200 " +
                (selected
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-line bg-surface text-fg hover:border-accent")
              }
            >
              <span className="block text-base font-semibold">{item.label}</span>
              <span
                className={"mt-1 block text-sm " + (selected ? "text-accent-ink" : "text-muted")}
              >
                {item.hint}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-4">
        <FilterBar
          compact
          goal={goals[0] ?? "overall"}
          onGoal={(next) => {
            changedAt.current = performance.now();
            onGoal(next);
          }}
        />
      </div>

      <div className="mt-5 flex flex-col gap-4">
        {combos.length ? (
          <section className="rounded-2xl bg-surface-2 p-4 ring-1 ring-line">
            <h3 className="font-display text-xl font-bold text-accent">Cooler combo</h3>
            <p className="mt-1 text-xs text-muted">
              Built only from items already on this stop's menu.
            </p>
            <ul className="mt-3 flex flex-col gap-2">
              {combos.map((combo) => (
                <li key={combo.titles.join("|")} className="text-sm text-fg">
                  <span className="font-semibold">{combo.titles.join(" + ")}</span>
                  <span className="mt-1 block font-semibold text-protein">
                    {combo.protein}g protein · {combo.calories} cal
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {packaged ? <CoolerCombos lane={lane} profile={profile} /> : null}
        {!packaged && place && shown.length === 0 ? (
          <TypicalMenu place={place} lane={lane} profile={profile} />
        ) : null}
        {shown.length > 1 ? (
          <p className="text-sm leading-relaxed text-muted">
            Best match first. Estimates are judged at the low-protein, high-calorie end of their
            range; vague dishes are not ranked.
          </p>
        ) : null}
        {shown.length === 0 && unscored.length > 0 && !filtered ? (
          <section className="rounded-2xl bg-surface p-4 ring-1 ring-line">
            <p className="text-sm text-fg">
              The menu was found, but GSG has no published nutrition for these items and could not
              estimate them from the menu's own words, so they are not scored or ranked.
            </p>
            <ul className="mt-2 grid gap-1 text-sm text-muted">
              {unscored.slice(0, 20).map((order) => (
                <li key={order.id}>{order.title} · nutrition data unavailable</li>
              ))}
            </ul>
          </section>
        ) : shown.length === 0 ? (
          <p className="text-sm text-fg">
            {orders.some(isAvailableNow)
              ? unscored.length > 0 && !filtered
                ? "Nutrition data is unavailable for this menu's dishes, so none can be ranked yet."
                : "Nothing here fits the goals or limits you set."
              : orders.some(isLocationConfirmed)
                ? "Nothing on this menu is being served right now."
                : "No meal is confirmed for this location yet."}
          </p>
        ) : null}
        {shown.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            lane={lane}
            goals={goals}
            saved={savedMeals.includes(order.id)}
            onSave={() => onSave(order.id)}
            estimated={estimatedMatch(order, profile)}
          />
        ))}
        {shown.length > 0 && restOfMenu.length > 0 ? (
          <details className="rounded-2xl bg-surface p-4 ring-1 ring-line">
            <summary className="cursor-pointer text-sm font-semibold text-muted">
              Full menu ({restOfMenu.length} more items, not recommended)
            </summary>
            <ul className="mt-2 grid gap-1 text-sm text-muted">
              {restOfMenu.map((order) => (
                <li key={order.id}>
                  {order.title}
                  {unscoredIds.has(order.id) ? " · nutrition data unavailable" : ""}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        <OtherTimesMenu orders={orders} />
        <ReportProblem
          placeId={placeId}
          placeName={name}
          itemTitles={orders.map((order) => order.title)}
        />
      </div>
      {phone ? (
        <a
          href={`tel:${phone.replace(/[^\d+]/g, "")}`}
          className="fixed inset-x-0 bottom-0 z-20 mx-auto flex min-h-14 w-full max-w-lg items-center justify-between bg-accent px-4 font-bold text-accent-ink"
        >
          <span>Call to order</span>
          <span>{phone}</span>
        </a>
      ) : null}
    </div>
  );
}

const REPORT_KINDS: { id: string; label: string }[] = [
  { id: "unavailable_item", label: "An item is not sold here" },
  { id: "missing_item", label: "An item is missing" },
  { id: "wrong_nutrition", label: "Wrong nutrition" },
  { id: "wrong_hours", label: "Wrong hours" },
  { id: "closed", label: "This place is closed" },
  { id: "wrong_place_info", label: "Wrong place details" },
  { id: "app_problem", label: "The app did something wrong" },
  { id: "other", label: "Something else" },
];

/**
 * Report a problem (OC-7 §20). Reports go to a moderation list; they never change
 * menus or nutrition by themselves. A "not sold here" item report hides that item at
 * this place for a while and asks for a re-check (DEC-040). No account, location or contact details are sent.
 */
function ReportProblem({
  placeId,
  placeName,
  itemTitles = [],
}: {
  placeId?: string;
  placeName?: string;
  itemTitles?: string[];
}) {
  const [kind, setKind] = useState(placeName ? "unavailable_item" : "app_problem");
  const [item, setItem] = useState("");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  async function send() {
    setState("sending");
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind,
          placeId,
          placeName,
          itemTitle: item || undefined,
          message: message || undefined,
        }),
      });
      setState(response.ok ? "sent" : "failed");
    } catch {
      setState("failed");
    }
  }
  if (state === "sent")
    return (
      <p className="text-sm text-muted" data-testid="report-sent">
        {kind === "unavailable_item" && item
          ? "Thanks. That item is hidden here for now while we re-check this store."
          : "Thanks. Your report was saved for review."}
      </p>
    );
  return (
    <details
      className="rounded-2xl bg-surface p-3 ring-1 ring-line"
      data-testid="report-problem"
    >
      <summary className="min-h-11 cursor-pointer text-sm font-semibold text-muted">
        {placeName ? "Report a problem with this place" : "Report a problem"}
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        <label className="text-xs text-muted">
          What is wrong?
          <select
            className="mt-1 block min-h-11 w-full rounded-xl bg-surface-2 px-3 text-sm text-fg ring-1 ring-line"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            {REPORT_KINDS.filter((k) => placeName || ["app_problem", "other"].includes(k.id)).map(
              (k) => (
                <option key={k.id} value={k.id}>
                  {k.label}
                </option>
              ),
            )}
          </select>
        </label>
        {itemTitles.length > 0 ? (
          <label className="text-xs text-muted">
            Item (optional)
            <select
              className="mt-1 block min-h-11 w-full rounded-xl bg-surface-2 px-3 text-sm text-fg ring-1 ring-line"
              value={item}
              onChange={(e) => setItem(e.target.value)}
            >
              <option value="">None</option>
              {itemTitles.slice(0, 40).map((title) => (
                <option key={title} value={title}>
                  {title}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="text-xs text-muted">
          Details (optional)
          <textarea
            className="mt-1 block w-full rounded-xl bg-surface-2 p-3 text-sm text-fg ring-1 ring-line"
            rows={3}
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="min-h-11 rounded-xl bg-accent px-4 text-sm font-bold text-accent-ink disabled:opacity-60"
          disabled={state === "sending"}
          onClick={() => void send()}
        >
          {state === "sending" ? "Sending…" : "Send report"}
        </button>
        {state === "failed" ? (
          <p className="text-xs text-red">
            The report could not be sent. Try again in a minute.
          </p>
        ) : null}
      </div>
    </details>
  );
}

/**
 * Confirmed items whose daypart is not being served now (e.g. breakfast after
 * breakfast hours; DEC-029). Shown with their hours, never counted or matched.
 */
/** Combos of products usually stocked at convenience stores, never confirmed for the store (DEC-054). */
function CoolerCombos({
  lane,
  profile,
}: {
  lane: "quick" | "lunch";
  profile: FuelProfile;
}) {
  const combos = coolerCombos(lane, { minProtein: profile.minProtein, maxCalories: profile.maxCalories, maxRatio: profile.maxRatio ?? null });
  if (!combos.length) return null;
  return (
    <section className="rounded-3xl bg-surface p-4 shadow-sm ring-1 ring-line" data-testid="cooler-combos">
      <div className="flex items-baseline justify-between border-b border-line pb-2">
        <h3 className="font-display text-2xl font-bold tracking-wide text-fg uppercase italic">Cooler combos</h3>
        <span className="text-xs font-semibold text-muted">{combos.length} combos</span>
      </div>
      <p className="mt-2 text-xs text-muted">{COOLER_NOTE}</p>
      {/* Each combo is its own clearly separated card (owner 2026-12-16: "I can't even tell
          that they're different combos"; DEC-062). */}
      <ol className="mt-3 flex flex-col gap-4">
        {combos.map((combo, index) => {
          const ratio = Math.round(combo.calories / Math.max(combo.protein, 1));
          const carbs = combo.items.reduce((total, item) => total + item.c, 0);
          const fat = combo.items.reduce((total, item) => total + item.f, 0);
          return (
            <li
              key={combo.items.map((i) => i.id).join("|")}
              className="overflow-hidden rounded-2xl bg-surface-2 ring-2 ring-accent/60"
              data-testid="cooler-combo"
            >
              <div className="flex items-center justify-between gap-2 bg-accent px-3 py-2 text-accent-ink">
                <p className="font-display text-xl leading-none font-extrabold tracking-wide uppercase italic">
                  Combo {index + 1}
                  <span className="ml-2 text-lg not-italic" aria-hidden>
                    {combo.items.map((item) => coolerIcon(item.name)).join(" + ")}
                  </span>
                </p>
                <p className="font-display text-2xl leading-none font-extrabold tabular-nums">
                  {combo.protein}
                  <span className="text-sm">g protein</span>
                </p>
              </div>
              <ul className="flex flex-col gap-2 px-3 pt-3">
                {combo.items.map((item) => (
                  <li key={item.id} className="flex items-center gap-3">
                    <ItemMark name={item.name} />
                    <span className="min-w-0 flex-1 text-sm leading-snug font-semibold text-fg">{item.name}</span>
                    <span className="shrink-0 text-right text-xs text-muted tabular-nums">
                      <span className="block text-sm font-bold text-protein">{item.p}g</span>
                      {item.cal} cal
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-line px-3 py-2">
                <p className="text-xs font-semibold text-muted tabular-nums">
                  Total: {combo.calories} cal · {carbs}g carb · {fat}g fat
                </p>
                <RatioBadge ratio={ratio} size="sm" />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** A representative photo of the dish type when the library has one, else the place's food icon. */
function DishThumb({ name, icon }: { name: string; icon: string }) {
  const photo = dishPhoto(name);
  const [failed, setFailed] = useState(false);
  return (
    <span
      className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface text-2xl ring-1 ring-line"
      aria-hidden
    >
      {photo && !failed ? (
        <img src={photo} alt="" className="size-full object-cover" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        icon
      )}
    </span>
  );
}

/** A product's brand logo on a white tile when GSG has one, else its food icon. */
function ItemMark({ name }: { name: string }) {
  const logo = brandLogo(name);
  return (
    <span
      className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface text-2xl ring-1 ring-line"
      aria-hidden
    >
      {logo ? (
        <img src={logo} alt="" className="size-full bg-white object-contain p-1" loading="lazy" />
      ) : (
        coolerIcon(name)
      )}
    </span>
  );
}

/**
 * What places of this type almost always serve, estimated from USDA data, for a place whose own
 * menu GSG could not read (DEC-064). Labelled every time; never counted, ranked or merged.
 */
function TypicalMenu({
  place,
  lane,
  profile,
}: {
  place: NearbyPlace;
  lane: "quick" | "lunch";
  profile: FuelProfile;
}) {
  const type = placeType(place.name, place.board, place.kinds);
  if (!type) return null;
  const dishes = typicalMenu(type, lane, profile);
  if (!dishes.length) return null;
  const icon = placeIcon(place.name, place.board, place.kinds);
  return (
    <section className="rounded-3xl bg-surface p-4 ring-1 ring-line" data-testid="typical-menu">
      <h3 className="font-display text-2xl font-bold tracking-wide text-fg uppercase italic">
        Typical menu
      </h3>
      <p className="mt-1 rounded-lg bg-yellow-soft px-2 py-1 text-xs font-semibold text-fg ring-1 ring-yellow/60">
        {typicalLabel(type)}. Ask before you order. Estimated from USDA data; photos show the kind of dish.
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {dishes.map((dish) => (
          <li
            key={dish.name}
            className="flex items-center gap-3 rounded-2xl bg-surface-2 p-2 ring-1 ring-line"
            data-testid="typical-dish"
          >
            <DishThumb name={dish.name} icon={icon} />
            <span className="min-w-0 flex-1 text-sm leading-snug font-semibold text-fg">
              {dish.name}
              <span className="block text-xs font-normal text-muted tabular-nums">
                {dish.cal} cal · {dish.c}g carb · {dish.f}g fat
              </span>
            </span>
            <span className="shrink-0 text-right tabular-nums">
              <span className="block text-sm font-bold text-protein">
                {dish.lowP}–{dish.highP}g
              </span>
              <RatioBadge ratio={dish.ratio} size="sm" />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OtherTimesMenu({ orders }: { orders: Order[] }) {
  const items = orders.filter((order) => isLocationConfirmed(order) && order.servedNow === false);
  if (items.length === 0) return null;
  return (
    <details className="rounded-2xl bg-surface p-3 ring-1 ring-line" data-testid="other-times">
      <summary className="min-h-11 cursor-pointer text-sm font-semibold text-muted">
        Served at other times ({items.length})
      </summary>
      <ul className="mt-2 flex flex-col gap-1">
        {items.map((order) => {
          const plate = sum(order.lines);
          const facts = [
            plate.known.p ? `${plate.p}g protein` : "",
            plate.known.cal ? `${plate.cal} cal` : "",
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <li key={order.id} className="text-sm text-fg">
              {order.title}
              {facts ? <span className="text-muted"> · {facts}</span> : null}
              {order.timeNote ? (
                <span className="block text-xs text-muted">{order.timeNote}</span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function MacroBar({ protein, carbs, fat }: { protein: number; carbs: number; fat: number }) {
  const pk = protein * 4;
  const ck = carbs * 4;
  const fk = fat * 9;
  const total = pk + ck + fk || 1;
  return (
    <div className="mt-3" aria-hidden="true">
      <div className="flex h-2 overflow-hidden rounded-full bg-track">
        <span className="bg-protein" style={{ width: `${(pk / total) * 100}%` }} />
        <span className="bg-carb" style={{ width: `${(ck / total) * 100}%` }} />
        <span className="bg-fat" style={{ width: `${(fk / total) * 100}%` }} />
      </div>
      <p className="mt-1 flex justify-between text-[10px] font-semibold tracking-wide uppercase">
        <span className="text-protein">Protein</span>
        <span className="text-carb">Carb</span>
        <span className="text-fat">Fat</span>
      </p>
    </div>
  );
}

function OrderCard({
  order,
  lane,
  goals,
  saved,
  onSave,
  estimated,
}: {
  order: Order;
  lane: "quick" | "lunch";
  goals: GoalId[];
  saved: boolean;
  onSave: () => void;
  estimated: boolean;
}) {
  const unavailable = order.nutritionStatus === "unavailable";
  const totals = sum(order.lines);
  const known = totals.known;
  const ratio =
    !unavailable && known.p && known.cal && totals.p > 0 ? Math.round(totals.cal / totals.p) : null;
  const show = (key: "cal" | "c" | "f", unit = "") =>
    unavailable || !known[key] ? "—" : `${totals[key]}${unit}`;
  const card = unavailable ? null : scoreBreakdown(order, lane);
  const match = unavailable ? null : goalMatch(order, goals, lane);
  const ask = unavailable ? null : smartAsk(order, lane);
  const badges = nutritionBadges({
    title: order.title,
    protein: known.p ? totals.p : 0,
    carbs: known.c ? totals.c : Number.NaN,
    fat: known.f ? totals.f : Number.NaN,
    fiber: known.fiber ? totals.fiber : 0,
    bestValue: false,
    published: order.nutritionStatus === "published",
  });

  // Dish-type library first (DEC-065), then the original hand-picked photos.
  const photo = dishPhoto(order.title) ?? mealPhoto(order.title);
  return (
    <article className="overflow-hidden rounded-2xl bg-surface shadow-sm ring-1 ring-line">
      {photo ? (
        <>
          <img src={photo} alt="" className="h-36 w-full object-cover" />
          <p className="px-4 pt-2 text-[11px] text-muted">{COPY.representative}</p>
        </>
      ) : null}
      <div className="flex items-end justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <h3 className="font-display text-2xl leading-none font-bold text-fg">{order.title}</h3>
          {card ? (
            <p className="mt-2 text-sm font-semibold text-accent">
              {card.rating} · {Math.round(card.total)} GSG
            </p>
          ) : null}
          {match != null && goals[0] !== "overall" ? (
            <p className="mt-1 text-sm font-semibold text-fat">
              Goal match {Math.round(match)}
            </p>
          ) : null}
          {estimated ? (
            <p className="mt-1 text-xs font-semibold text-yellow-ink">{COPY.estimatedMatch}</p>
          ) : null}
        </div>
        {card ? (
          <div className="flex shrink-0 items-center gap-2">
            {ratio != null ? <RatioBadge ratio={ratio} /> : null}
            <ScoreRing score={card.total} />
          </div>
        ) : ratio != null ? (
          <RatioBadge ratio={ratio} />
        ) : (
          <p className="text-right">
            <span className="font-display block text-4xl leading-none font-bold text-protein">
              {unavailable || !known.p ? "—" : `${totals.p}`}
              <span className="text-lg">g</span>
            </span>
            <span className="text-xs text-muted">protein</span>
          </p>
        )}
      </div>
      <div className="px-4 pb-3">
        <MealBadges badges={badges} limit={3} />
        {!unavailable && known.p && known.c && known.f ? (
          <MacroBar protein={totals.p} carbs={totals.c} fat={totals.f} />
        ) : null}
        <dl
          className={
            "mt-3 grid gap-1.5 text-center " +
            (known.fiber && totals.fiber > 0 ? "grid-cols-5" : "grid-cols-4")
          }
        >
          <Stat label="Protein" value={unavailable || !known.p ? "—" : `${totals.p}g`} tone="text-protein" />
          <Stat label="Cal" value={show("cal")} tone="text-[var(--color-cal)]" />
          <Stat label="Carb" value={show("c", "g")} tone="text-[var(--color-carb)]" />
          <Stat label="Fat" value={show("f", "g")} tone="text-[var(--color-fat)]" />
          {known.fiber && totals.fiber > 0 ? (
            <Stat label="Fiber" value={`${totals.fiber}g`} tone="text-[var(--color-fiber)]" />
          ) : null}
        </dl>
        <p className="mt-2 text-sm font-semibold text-fg" data-testid="macro-line">
          {unavailable ? "Nutrition data unavailable" : macroText(order)}
        </p>
        {order.estimate ? (
          <p className="mt-1 text-xs text-muted">
            Estimate counts only what the menu names: {order.estimate.basis}.
            {order.estimate.statedPortion
              ? ` Portion stated on the menu: ${order.estimate.statedPortion}.`
              : ""}
          </p>
        ) : null}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onSave}
            className={
              "rounded-full px-3 py-2 text-xs font-semibold " +
              (saved ? "bg-red text-white" : "border border-line text-muted")
            }
          >
            {saved ? "Saved" : "Save"}
          </button>
          {ask ? (
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(ask.say)}
              className="rounded-full bg-yellow px-3 py-2 text-xs font-semibold text-[#422006]"
            >
              Copy my order
            </button>
          ) : null}
        </div>
        {ask ? (
          <div className="mt-3 rounded-2xl bg-yellow-soft p-3 ring-1 ring-yellow">
            <p className="text-xs font-semibold tracking-wide text-yellow-ink uppercase">
              Say this at the counter
            </p>
            <p className="mt-1 text-sm text-fg">{ask.say}</p>
            <p className="mt-1 text-xs text-muted">{ask.note}</p>
          </div>
        ) : null}
        {order.evidence && isServableEvidence(order.evidence) ? (
          <p className="mt-2 text-xs font-semibold text-muted">
            {EVIDENCE_LABEL[order.evidence]}
            {order.scope ? `. ${order.scope}` : ""}
          </p>
        ) : null}
        {order.timeNote ? <p className="mt-1 text-xs text-muted">{order.timeNote}.</p> : null}
        <p className="mt-1 text-xs text-muted">
          {order.nutritionStatus === "published"
            ? known.c && known.f
              ? COPY.published
              : `${COPY.published} Values shown as — were not listed.`
            : order.nutritionStatus === "unavailable"
              ? "Nutrition data unavailable for this item."
              : (order.nutritionLabel ?? COPY.estimated)}
        </p>
        <details className="mt-2">
          <summary className="cursor-pointer text-sm font-semibold text-muted">
            Performance breakdown
          </summary>
          {card ? (
            <ul className="mt-3 flex flex-col gap-2">
              {card.parts.map((part) => (
                <li key={part.id}>
                  <div className="flex justify-between text-xs font-semibold text-muted">
                    <span>{part.label}</span>
                    <span>{part.earned == null ? "Not listed" : `${part.earned}/${part.max}`}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-track">
                    <div
                      className="h-full bg-accent"
                      style={{
                        width: part.earned == null ? "0%" : `${(part.earned / part.max) * 100}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          {card && card.why.length ? (
            <ul className="mt-3 flex flex-col gap-1">
              {card.why.map((line) => (
                <li key={line} className="text-sm text-fg">
                  {line}
                </li>
              ))}
            </ul>
          ) : null}
          {order.lines[0]?.detail ? (
            <p className="mt-2 text-sm text-muted">{order.lines[0].detail}</p>
          ) : null}
          {order.sourceUrl ? (
            <a
              className="mt-2 block text-sm font-semibold text-accent"
              href={order.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              View menu source
            </a>
          ) : null}
        </details>
      </div>
      {(order.tags ?? []).length ? (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            {(order.tags ?? []).slice(0, 3).map((tag) => (
              <span
                key={tag.id}
                className="rounded-full border border-line px-2 py-1 text-xs font-semibold text-fg"
              >
                {tag.label}
              </span>
            ))}
          </div>
          <details className="mt-2">
            <summary className="cursor-pointer text-sm font-semibold text-muted">
              Why these tags
            </summary>
            <ul className="mt-2 flex flex-col gap-2">
              {(order.tags ?? []).map((tag) => (
                <li key={tag.id} className="text-sm leading-relaxed text-muted">
                  <span className="font-semibold text-fg">{tag.label}. </span>
                  {tag.why}
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : null}
      {badges.length > 3 ? (
        <details className="mt-2">
          <summary className="text-sm font-semibold text-accent">Why these marks</summary>
          <MealBadges badges={badges} />
        </details>
      ) : null}
    </article>
  );
}

/** Calories per gram of protein, GSG's headline number: lower is better (1:10 is the target). */
function ratioTone(ratio: number) {
  // Theme colours (DEC-078): blue for the best, then yellow, orange, and grey.
  return ratio <= 15 ? "var(--color-accent)" : ratio <= 20 ? "var(--color-yellow-ink)" : ratio <= 25 ? "var(--color-protein)" : "var(--color-muted)";
}

function RatioBadge({ ratio, size = "lg" }: { ratio: number; size?: "lg" | "sm" }) {
  const color = ratioTone(ratio);
  return (
    <div
      className={
        "grid shrink-0 place-items-center rounded-2xl text-center " + (size === "lg" ? "h-16 min-w-[4.5rem] px-2" : "h-12 min-w-[3.75rem] px-1.5")
      }
      style={{ background: `color-mix(in srgb, ${color} 12%, transparent)`, boxShadow: `inset 0 0 0 2px ${color}` }}
      aria-label={`Protein ratio 1 to ${ratio}: one gram of protein per ${ratio} calories`}
      data-testid="ratio-badge"
    >
      <span>
        <span className={"font-display block leading-none font-extrabold tabular-nums italic " + (size === "lg" ? "text-3xl" : "text-xl")} style={{ color }}>
          1:{ratio}
        </span>
        <span className="mt-0.5 block text-[9px] font-semibold tracking-[0.12em] text-muted uppercase">ratio</span>
      </span>
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const turn = Math.max(0, Math.min(100, score));
  const color =
    score >= 80 ? "var(--color-accent)" : score >= 65 ? "var(--color-yellow-ink)" : score >= 50 ? "var(--color-protein)" : "var(--color-muted)";
  return (
    <div
      className="grid size-16 shrink-0 place-items-center rounded-full"
      style={{ background: `conic-gradient(${color} ${turn * 3.6}deg, var(--color-track) 0deg)` }}
      aria-label={`GSG score ${Math.round(score)}`}
    >
      <div className="grid size-12 place-items-center rounded-full bg-surface">
        <span className="font-display text-lg leading-none font-bold" style={{ color }}>
          {Math.round(score)}
        </span>
      </div>
    </div>
  );
}

function ratioOf(order: Order): number | null {
  const totals = sum(order.lines);
  if (!totals.known.p || !totals.known.cal || totals.p <= 0) return null;
  return totals.cal / totals.p;
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-0.5 py-2.5 shadow-sm ring-1 ring-line">
      <dt className="text-[10px] tracking-wide text-muted uppercase">{label}</dt>
      <dd
        className={
          "font-display mt-0.5 text-xl leading-none font-extrabold tabular-nums " + (tone ?? "text-fg")
        }
      >
        {value}
      </dd>
    </div>
  );
}
