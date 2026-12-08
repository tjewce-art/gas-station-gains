import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, Utensils, Zap } from "lucide-react";
import { CUISINES, MANORVILLE, type LunchSpot } from "@/data/lunch";
import { findNearby, findTown, loadPlaceMenu, preloadStateMenus, type NearbyPlace } from "@/lib/nearby";
import { MealBadges } from "@/components/meal-marks";
import { COPY, publicNote } from "@/lib/copy";
import { FUEL_GOALS, goalMatch, meetsGoals, placeMatch, qualifyingCount, type GoalId } from "@/lib/goals";
import { mealPhoto, nutritionBadges } from "@/lib/meal-visual";
import { EMPTY_PROFILE, budgetUnlock, fitsProfile, fuelCombos, qualifyPlace, smartAsk, type FuelProfile } from "@/lib/profile";
import { scoreBreakdown } from "@/lib/rank";
import { CHAIN_NOTE, franchiseKey, localChainOrders } from "@/lib/chains";
import { INTENTS, STOPS, type Intent, type Line, type Order, type Stop } from "@/data/stops";

function sourceOrders(orders: Order[] | undefined) {
  return (orders ?? []).filter((order) => order.evidence !== "UNCONFIRMED_USUAL_ORDER");
}

function chainOrdersFor(place: { name: string; menuSlug?: string }) {
  return localChainOrders(franchiseKey(place.name) || place.menuSlug);
}

function sameBrand(places: NearbyPlace[], place: NearbyPlace) {
  const brand = franchiseKey(place.name);
  if (!brand) return [place];
  return places.filter((item) => franchiseKey(item.name) === brand);
}

function placeData(place: NearbyPlace) {
  return {
    id: place.id,
    name: place.name,
    miles: place.miles,
    lane: place.lane,
    detail: place.detail,
    phone: place.phone,
    lat: place.lat,
    lng: place.lng,
    website: place.website,
    cuisine: place.cuisine,
    kinds: place.kinds,
    foodService: place.foodService,
    menuSlug: place.menuSlug,
    mapsUrl: place.mapsUrl,
  };
}

export const Route = createFileRoute("/")({ component: Home });

const STATE_KEY = "gsg-state";

const STATES: { code: string; name: string }[] = [
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"],
  ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"], ["FL", "Florida"], ["GA", "Georgia"],
  ["HI", "Hawaii"], ["ID", "Idaho"], ["IL", "Illinois"], ["IN", "Indiana"], ["IA", "Iowa"],
  ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"], ["MD", "Maryland"],
  ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"], ["MS", "Mississippi"], ["MO", "Missouri"],
  ["MT", "Montana"], ["NE", "Nebraska"], ["NV", "Nevada"], ["NH", "New Hampshire"], ["NJ", "New Jersey"],
  ["NM", "New Mexico"], ["NY", "New York"], ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"],
  ["OK", "Oklahoma"], ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"],
  ["SD", "South Dakota"], ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"],
  ["VA", "Virginia"], ["WA", "Washington"], ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"],
].map(([code, name]) => ({ code, name }));

function sum(lines: Line[]) {
  return lines.reduce(
    (total, line) => ({
      cal: total.cal + line.cal,
      p: total.p + line.p,
      c: total.c + line.c,
      f: total.f + line.f,
      fiber: total.fiber + (line.fiber ?? 0),
    }),
    { cal: 0, p: 0, c: 0, f: 0, fiber: 0 },
  );
}

function stopsFor(code: string) {
  return STOPS.filter((stop) => stop.states === "*" || (Array.isArray(stop.states) && stop.states.includes(code)));
}

function Home() {
  const [stateCode, setStateCode] = useState("NY");
  const [lane, setLane] = useState<"quick" | "lunch">("quick");
  const [stopId, setStopId] = useState<string | null>(null);
  const [spotId, setSpotId] = useState<string | null>(null);
  const [intent, setIntent] = useState<Intent>("hungry");
  const [nearby, setNearby] = useState<NearbyPlace[] | null>(null);
  const [nearId, setNearId] = useState<string | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [goal, setGoal] = useState<GoalId>("overall");
  const [extras, setExtras] = useState<GoalId[]>([]);
  const [strictGoals, setStrictGoals] = useState(false);
  const [profile, setProfile] = useState<FuelProfile>(EMPTY_PROFILE);
  const [savedMeals, setSavedMeals] = useState<string[]>([]);
  const [booted, setBooted] = useState(false);
  const [placeQuery, setPlaceQuery] = useState("");
  const [locLabel, setLocLabel] = useState("");
  const [openNow, setOpenNow] = useState(false);
  const [working, setWorking] = useState<string[]>([]);
  const [menuTick, setMenuTick] = useState(0);
  const listScroll = useRef(0);
  const [showSaved, setShowSaved] = useState(false);
  const [locStatus, setLocStatus] = useState<"idle" | "asking" | "loading" | "denied" | "error" | "ready">("idle");
  const [locError, setLocError] = useState("");
  const [provider, setProvider] = useState("");
  const [menuNote, setMenuNote] = useState("");
  const [emptyIds, setEmptyIds] = useState<string[]>([]);
  const [menuOrders, setMenuOrders] = useState<Order[] | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [chainStat, setChainStat] = useState<{ ready: number; waiting: number; total: number } | null>(null);
  const searchGen = useRef(0);
  const menuCache = useRef<Record<string, { orders: Order[]; note: string }>>({});

  useEffect(() => {
    let stop = false;
    setChainStat(null);
    preloadStateMenus({ data: { state: stateCode } })
      .then((result) => {
        if (!stop) setChainStat({ ready: result.ready, waiting: result.waiting, total: result.total });
      })
      .catch(() => {
        if (!stop) setChainStat({ ready: 0, waiting: 0, total: 0 });
      });
    return () => {
      stop = true;
    };
  }, [stateCode]);

  useEffect(() => {
    const saved = localStorage.getItem("gsg-theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
    const state = localStorage.getItem(STATE_KEY);
    if (state && STATES.some((item) => item.code === state)) setStateCode(state);
    const savedGoal = localStorage.getItem("gsg-goal");
    if (savedGoal && FUEL_GOALS.some((item) => item.id === savedGoal)) setGoal(savedGoal as GoalId);
    const savedProfile = localStorage.getItem("gsg-profile");
    if (savedProfile) {
      try {
        const parsed = JSON.parse(savedProfile) as FuelProfile;
        setProfile({ ...EMPTY_PROFILE, ...parsed });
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
          stopId?: string | null;
          spotId?: string | null;
          nearby?: NearbyPlace[] | null;
          menus?: Record<string, { orders: Order[]; note: string }>;
          scroll?: number;
          intent?: Intent;
          showSaved?: boolean;
          openNow?: boolean;
          locLabel?: string;
          placeQuery?: string;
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
        setStopId(session.stopId ?? null);
        setSpotId(session.spotId ?? null);
        setShowSaved(Boolean(session.showSaved));
        setOpenNow(Boolean(session.openNow));
        if (session.menus) {
          const menus: typeof session.menus = {};
          for (const [id, menu] of Object.entries(session.menus)) {
            menus[id] = { orders: sourceOrders(menu.orders), note: menu.note };
          }
          menuCache.current = menus;
        }
        if (session.nearId && menuCache.current[session.nearId]) {
          setMenuFor(session.nearId);
          setMenuOrders(menuCache.current[session.nearId].orders);
          setMenuNote(menuCache.current[session.nearId].note);
        }
        listScroll.current = session.scroll ?? 0;
      } catch {
        // A broken saved session should not block the screen.
      }
    }
    setBooted(true);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (!booted) return;
    const menus = Object.fromEntries(Object.entries(menuCache.current).slice(-8));
    localStorage.setItem(
      "gsg-session",
      JSON.stringify({
        lane,
        nearId,
        stopId,
        spotId,
        nearby,
        menus,
        scroll: listScroll.current,
        intent,
        showSaved,
        openNow,
        locLabel,
        placeQuery,
      }),
    );
  }, [booted, lane, nearId, stopId, spotId, nearby, intent, showSaved, openNow, locLabel, placeQuery]);

  useEffect(() => {
    if (!booted) return;
    const save = () => {
      const menus = Object.fromEntries(Object.entries(menuCache.current).slice(-8));
      localStorage.setItem(
        "gsg-session",
        JSON.stringify({ lane, nearId, stopId, spotId, nearby, menus, scroll: listScroll.current, intent, showSaved, openNow, locLabel, placeQuery }),
      );
    };
    document.addEventListener("visibilitychange", save);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("visibilitychange", save);
      window.removeEventListener("pagehide", save);
    };
  }, [booted, lane, nearId, stopId, spotId, nearby, intent, showSaved, openNow, locLabel, placeQuery]);

  useEffect(() => {
    if (!booted || nearby?.length || locLabel) return;
    if (!navigator.geolocation) return;
    const go = () => {
      setLocStatus("asking");
      const finish = (position: GeolocationPosition) => runSearch(position.coords.latitude, position.coords.longitude);
      navigator.geolocation.getCurrentPosition(finish, () => {
        navigator.geolocation.getCurrentPosition(finish, (error) => setLocStatus(error.code === 1 ? "denied" : "error"), {
          enableHighAccuracy: false,
          timeout: 15000,
          maximumAge: 300000,
        });
      }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 120000 });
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

  function runSearch(lat: number, lng: number, label = "") {
    const gen = ++searchGen.current;
    setLocError("");
    if (label) setLocLabel(label);
    setProvider("");
    setLocStatus("loading");
    findNearby({ data: { lat, lng } })
      .then((result) => {
        if (gen !== searchGen.current) return;
        if (result.error && result.places.length === 0) {
          setLocStatus("error");
          setLocError(result.error);
          setNearby([]);
          return;
        }
        if (result.places.length === 0) {
          setLocStatus("error");
          setLocError(label ? `No food places within 6 miles of ${label}.` : "No food places within 6 miles.");
          setNearby([]);
          return;
        }
        setNearby(result.places);
        setNearId((current) => (current && result.places.some((place) => place.id === current) ? current : null));
        setProvider(result.provider);
        setLocStatus("ready");
      })
      .catch(() => {
        if (gen !== searchGen.current) return;
        setLocStatus("error");
        setLocError(COPY.failed);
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

  function shareLocation() {
    if (!navigator.geolocation) {
      setLocStatus("error");
      setLocError("This browser did not share a location.");
      return;
    }
    setLocStatus("asking");
    setNearId(null);
    const finish = (position: GeolocationPosition) => runSearch(position.coords.latitude, position.coords.longitude);
    navigator.geolocation.getCurrentPosition(finish, () => {
      navigator.geolocation.getCurrentPosition(finish, (error) => {
        setLocStatus(error.code === 1 ? "denied" : "error");
        if (error.code !== 1) setLocError("Could not read this location. Nothing was substituted.");
      }, {
        enableHighAccuracy: false,
        timeout: 15000,
        maximumAge: 300000,
      });
    }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 120000 });
  }

  function pickState(code: string) {
    setStateCode(code);
    localStorage.setItem(STATE_KEY, code);
    setStopId(null);
    setSpotId(null);
    setNearId(null);
  }

  function openPlace(place: string) {
    listScroll.current = window.scrollY;
    window.scrollTo(0, 0);
    if (place.startsWith("stop:")) {
      setStopId(place.slice(5));
      setSpotId(null);
      setNearId(null);
    } else if (place.startsWith("spot:")) {
      setSpotId(place.slice(5));
      setStopId(null);
      setNearId(null);
    } else {
      setNearId(place);
      setStopId(null);
      setSpotId(null);
    }
    window.history.pushState({ gsgPlace: place }, "", window.location.href);
  }

  function goBack() {
    const state = window.history.state;
    if (state && typeof state === "object" && state.gsgPlace) {
      window.history.back();
      return;
    }
    setNearId(null);
    setStopId(null);
    setSpotId(null);
  }

  useEffect(() => {
    const onPop = () => {
      const state = window.history.state;
      const place = state && typeof state === "object" && typeof state.gsgPlace === "string" ? state.gsgPlace : null;
      if (!place) {
        setNearId(null);
        setStopId(null);
        setSpotId(null);
        window.requestAnimationFrame(() => window.scrollTo(0, listScroll.current));
        return;
      }
      if (place.startsWith("stop:")) {
        setStopId(place.slice(5));
        setSpotId(null);
        setNearId(null);
      } else if (place.startsWith("spot:")) {
        setSpotId(place.slice(5));
        setStopId(null);
        setNearId(null);
      } else {
        setNearId(place);
        setStopId(null);
        setSpotId(null);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const near = nearby?.find((place) => place.id === nearId) ?? null;
  const menuReady = Boolean(near && menuFor === near.id && menuOrders);
  const shownOrders = sourceOrders(menuReady ? menuOrders ?? undefined : undefined);
  const shownReality = near && shownOrders.length > 0 ? `${near.name} is ${near.miles} miles away. ${menuNote}` : "";

  const stop = STOPS.find((item) => item.id === stopId) ?? null;
  const lunchList = stateCode === "NY" ? MANORVILLE : CUISINES;
  const spot = lunchList.find((item) => item.id === spotId) ?? null;

  useEffect(() => {
    if (!nearby?.length) return;
    let seeded = false;
    for (const place of nearby) {
      const orders = chainOrdersFor(place);
      if (!orders?.length || menuCache.current[place.id]?.orders.length) continue;
      menuCache.current[place.id] = { orders, note: CHAIN_NOTE };
      seeded = true;
    }
    if (seeded) setMenuTick((tick) => tick + 1);
    const gen = searchGen.current;
    const seenBrand = new Set<string>();
    const picks = [...nearby.filter((place) => place.foodService !== "none" && !chainOrdersFor(place))].sort((a, b) => {
      if (a.lane !== b.lane) return a.lane === "lunch" ? -1 : 1;
      return a.miles - b.miles;
    });
    for (const place of picks) {
      const brand = franchiseKey(place.name);
      if (brand) {
        if (seenBrand.has(brand)) continue;
        seenBrand.add(brand);
      }
      if (menuCache.current[place.id]?.orders.length) continue;
      setWorking((ids) => (ids.includes(place.id) ? ids : [...ids, place.id]));
      loadPlaceMenu({ data: placeData(place) })
        .then((result) => {
          if (gen !== searchGen.current) return;
          const note = result.orders.length > 0 ? publicNote(result.note) : result.pending ? "Checking this restaurant's menu." : publicNote(result.note);
          for (const target of sameBrand(nearby, place)) {
            if (chainOrdersFor(target)) continue;
            menuCache.current[target.id] = { orders: result.orders, note };
          }
          setMenuTick((tick) => tick + 1);
          if (result.pending) setWorking((ids) => (ids.includes(place.id) ? ids : [...ids, place.id]));
          if (result.orders.length === 0 && !result.pending) {
            for (const target of sameBrand(nearby, place)) {
              setEmptyIds((ids) => (ids.includes(target.id) ? ids : [...ids, target.id]));
            }
          }
        })
        .catch(() => {});
    }
  }, [nearby]);

  useEffect(() => {
    if (!near) return;
    const place = near;
    const fixed = chainOrdersFor(place);
    if (fixed?.length) {
      menuCache.current[place.id] = { orders: fixed, note: CHAIN_NOTE };
      setMenuFor(place.id);
      setMenuOrders(sourceOrders(fixed));
      setMenuNote(CHAIN_NOTE);
      setWorking((ids) => ids.filter((id) => id !== place.id));
      return;
    }
    const cached = menuCache.current[place.id];
    if (cached && sourceOrders(cached.orders).length > 0) {
      setMenuFor(place.id);
      setMenuOrders(sourceOrders(cached.orders));
      setMenuNote(cached.note);
    } else {
      setMenuFor(place.id);
      setMenuOrders([]);
      setMenuNote("Checking this restaurant's menu.");
    }
    let stop = false;
    loadPlaceMenu({ data: placeData(place) })
      .then((result) => {
        const previous = menuCache.current[place.id];
        const orders = sourceOrders(result.orders.length > 0 ? result.orders : previous?.orders);
        const note = orders.length > 0 ? publicNote(result.note) : result.pending ? "Checking this restaurant's menu." : COPY.unavailable;
        const targets = nearby ? sameBrand(nearby, place) : [place];
        for (const target of targets) {
          if (chainOrdersFor(target)) continue;
          menuCache.current[target.id] = { orders, note };
        }
        setMenuTick((tick) => tick + 1);
        if (result.pending) setWorking((ids) => (ids.includes(place.id) ? ids : [...ids, place.id]));
        else setWorking((ids) => ids.filter((id) => id !== place.id));
        if (stop) return;
        setMenuFor(place.id);
        setMenuOrders(orders);
        setMenuNote(note);
        if (result.orders.length === 0 && !result.pending) {
          setEmptyIds((ids) => (ids.includes(place.id) ? ids : [...ids, place.id]));
        }
      })
      .catch(() => {
        if (stop || cached) return;
        setMenuFor(place.id);
        setMenuOrders([]);
        setMenuNote(COPY.failed);
      });
    return () => {
      stop = true;
    };
  }, [near, nearby]);

  const workingRef = useRef(working);
  workingRef.current = working;
  const nearIdRef = useRef(nearId);
  nearIdRef.current = nearId;
  useEffect(() => {
    if (!nearby) return;
    const timer = window.setInterval(() => {
      const active = workingRef.current;
      if (!active.length) return;
      for (const id of active) {
        const place = nearby.find((item) => item.id === id);
        if (!place || chainOrdersFor(place)) {
          if (place) setWorking((ids) => ids.filter((item) => item !== id));
          continue;
        }
        loadPlaceMenu({ data: placeData(place) })
          .then((result) => {
            const previous = menuCache.current[id];
            const orders = sourceOrders(result.orders.length > 0 ? result.orders : previous?.orders);
            const note = orders.length > 0 ? publicNote(result.note) : result.pending ? "Checking this restaurant's menu." : COPY.unavailable;
            const changed = JSON.stringify(previous?.orders ?? []) !== JSON.stringify(orders);
            for (const target of sameBrand(nearby, place)) {
              if (chainOrdersFor(target)) continue;
              menuCache.current[target.id] = { orders, note };
            }
            if (changed) setMenuTick((tick) => tick + 1);
            if (!result.pending) setWorking((ids) => ids.filter((item) => item !== id));
            if (sameBrand(nearby, place).some((target) => target.id === nearIdRef.current) && changed) {
              setMenuFor(nearIdRef.current ?? id);
              setMenuOrders(orders);
              setMenuNote(note);
            }
          })
          .catch(() => {});
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [nearby]);

  const goals = [goal, ...extras.filter((id) => id !== goal)];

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
          name={near.name}
          reality={shownReality}
          orders={shownOrders}
          phone={near.phone}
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
        />
      ) : near ? (
        <section>
          <button type="button" onClick={goBack} className="inline-flex min-h-11 items-center gap-1 text-base font-semibold text-accent">
            <ArrowLeft className="size-5" aria-hidden="true" />
            Back
          </button>
          <h1 className="font-display mt-4 text-3xl font-extrabold text-fg">{near.name}</h1>
          {near && !menuReady ? (
            <div className="mt-6 flex flex-col gap-3" aria-live="polite">
              <p className="text-sm font-semibold text-muted">Finding your best fuel.</p>
              <div className="h-28 animate-pulse rounded-2xl bg-surface" />
              <div className="h-28 animate-pulse rounded-2xl bg-surface" />
            </div>
          ) : (
            <p className="mt-4 text-base text-fg">{menuNote || "Your saved results are ready."}</p>
          )}
          {near.mapsUrl ? (
            <a className="mt-4 inline-flex min-h-11 items-center font-semibold text-accent" href={near.mapsUrl} target="_blank" rel="noreferrer">
              Directions
            </a>
          ) : null}
        </section>
      ) : (
        <>
          <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#303b34] via-[#1c231e] to-[#101411] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.28)] ring-1 ring-[#53685a]">
            <div
              className="pointer-events-none absolute inset-0 opacity-70"
              style={{
                background:
                  "repeating-linear-gradient(-18deg, transparent 0 16px, rgba(182,242,61,0.07) 16px 17px), radial-gradient(420px 120px at 100% 0%, rgba(255,181,71,0.22), transparent 60%)",
              }}
            />
            <div className="relative flex items-center gap-3">
              <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[#b6f23d] text-[#101411] shadow-md">
                <span className="font-display text-2xl leading-none font-bold italic">GSG</span>
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-3xl leading-none font-bold tracking-wide text-[#f4f6f0] italic">GAS STATION GAINS</h1>
                <p className="font-display mt-1 text-sm font-bold tracking-[0.16em] text-[#b6f23d]">GAINS ON THE MOVE</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = theme === "dark" ? "light" : "dark";
                  setTheme(next);
                  localStorage.setItem("gsg-theme", next);
                }}
                className="ml-auto min-h-11 rounded-xl bg-[#101411]/70 px-3 text-sm font-semibold text-[#d7e5d1]"
              >
                {theme === "dark" ? "Light" : "Dark"}
              </button>
            </div>
            <div className="relative mt-4 grid grid-cols-3 gap-2">
              <Mark label="Protein" value="First" tone="text-[#b6f23d]" />
              <Mark label="Calories" value="1:10" tone="text-[#ffb547]" />
              <Mark label="Fiber" value="Gold" tone="text-[#facc15]" />
            </div>
          </section>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Real food near you. Protein first. Then you get back on the road.
          </p>
          <label className="mt-5 block text-sm font-semibold text-muted" htmlFor="state">
            Your state
          </label>
          <select
            id="state"
            value={stateCode}
            onChange={(event) => pickState(event.target.value)}
            className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-surface px-4 text-base font-semibold text-fg"
          >
            {STATES.map((state) => (
              <option key={state.code} value={state.code}>
                {state.name}
              </option>
            ))}
          </select>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {chainStat
              ? `${chainStat.ready} chain menus are already saved for this state. ${chainStat.waiting ? `${chainStat.waiting} more are loading in the background. ` : ""}Search still looks up every place near you.`
              : "Saving chain menus for this state. That does not replace the area search."}
          </p>

          <div className="mt-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold tracking-[0.14em] text-[#d7e5d1] uppercase">Find your fuel</p>
              <button
                type="button"
                onClick={() => {
                  setGoal("overall");
                  setExtras([]);
                  setStrictGoals(false);
                  setOpenNow(false);
                  setProfile(EMPTY_PROFILE);
                  localStorage.setItem("gsg-goal", "overall");
                  localStorage.setItem("gsg-profile", JSON.stringify(EMPTY_PROFILE));
                }}
                className="text-xs font-semibold text-muted"
              >
                Reset
              </button>
            </div>
            <label className="block text-sm font-semibold text-muted" htmlFor="goal">
              Nutritional goal
              <select
                id="goal"
                value={goal}
                onChange={(event) => {
                  const next = event.target.value as GoalId;
                  setGoal(next);
                  localStorage.setItem("gsg-goal", next);
                }}
                className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-surface px-4 text-base font-semibold text-fg"
              >
                {FUEL_GOALS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold text-muted" htmlFor="budget">
              Meal budget
              <select
                id="budget"
                value={profile.maxPrice ?? ""}
                onChange={(event) => {
                  const next = { ...profile, maxPrice: event.target.value ? Number(event.target.value) : null };
                  setProfile(next);
                  localStorage.setItem("gsg-profile", JSON.stringify(next));
                }}
                className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-surface px-4 text-base font-semibold text-fg"
              >
                <option value="">Any price</option>
                <option value="5">Under $5</option>
                <option value="10">Under $10</option>
                <option value="15">Under $15</option>
                <option value="20">Under $20</option>
                <option value="25">Under $25</option>
              </select>
            </label>
            <label className="block text-sm font-semibold text-muted" htmlFor="time">
              Available time
              <select
                id="time"
                value={profile.maxMinutes ?? ""}
                onChange={(event) => {
                  const next = { ...profile, maxMinutes: event.target.value ? Number(event.target.value) : null };
                  setProfile(next);
                  localStorage.setItem("gsg-profile", JSON.stringify(next));
                }}
                className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-surface px-4 text-base font-semibold text-fg"
              >
                <option value="">Any time</option>
                <option value="5">5 minutes</option>
                <option value="10">10 minutes</option>
                <option value="15">15 minutes</option>
                <option value="20">20 minutes</option>
                <option value="30">30 minutes</option>
                <option value="45">45 minutes</option>
              </select>
            </label>
            <label className="block text-sm font-semibold text-muted" htmlFor="hours">
              Hours
              <select
                id="hours"
                value={openNow ? "open" : "any"}
                onChange={(event) => setOpenNow(event.target.value === "open")}
                className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-surface px-4 text-base font-semibold text-fg"
              >
                <option value="any">Any hours</option>
                <option value="open">Open now</option>
              </select>
            </label>
            {openNow ? <p className="text-sm text-muted">Hours aren't listed on these places yet, so nothing was hidden.</p> : null}
            <details className="rounded-2xl bg-surface p-3 ring-1 ring-line">
              <summary className="cursor-pointer text-sm font-semibold text-fg">Advanced preferences</summary>
              <label className="mt-3 block text-sm font-semibold text-muted" htmlFor="protein">
                Minimum protein
                <select
                  id="protein"
                  value={profile.minProtein ?? ""}
                  onChange={(event) => {
                    const next = { ...profile, minProtein: event.target.value ? Number(event.target.value) : null };
                    setProfile(next);
                    localStorage.setItem("gsg-profile", JSON.stringify(next));
                  }}
                  className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-[#101411] px-4 text-base font-semibold text-fg"
                >
                  <option value="">Any protein</option>
                  <option value="20">20g</option>
                  <option value="30">30g</option>
                  <option value="40">40g</option>
                  <option value="50">50g</option>
                  <option value="60">60g</option>
                </select>
              </label>
              <label className="mt-3 block text-sm font-semibold text-muted" htmlFor="also">
                Also consider
                <select
                  id="also"
                  value={extras[0] ?? ""}
                  onChange={(event) => setExtras(event.target.value ? [event.target.value as GoalId] : [])}
                  className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-[#101411] px-4 text-base font-semibold text-fg"
                >
                  <option value="">Nothing else</option>
                  {FUEL_GOALS.filter((item) => item.id !== goal).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                aria-pressed={strictGoals}
                onClick={() => setStrictGoals((value) => !value)}
                className={"mt-3 rounded-full px-3 py-2 text-xs font-semibold " + (strictGoals ? "bg-[#ffb547] text-[#101411]" : "border border-line text-muted")}
              >
                {strictGoals ? "Only meals that hit every goal" : "Prioritize my goals"}
              </button>
            </details>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={shareLocation}
              disabled={locStatus === "asking" || locStatus === "loading"}
              className="min-h-12 w-full rounded-xl bg-accent px-5 py-3 text-center text-base font-semibold text-accent-ink disabled:opacity-70"
            >
              {locStatus === "asking"
                ? "Finding places near you."
                : locStatus === "loading"
                  ? "Finding places near you."
                  : nearby
                    ? "Refresh location"
                    : "Use my location"}
            </button>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {locStatus === "denied"
                ? "Location is off. Turn it on to see places near you."
                : locStatus === "error"
                  ? locError || COPY.failed
                  : locLabel
                    ? `Places within 6 miles of ${locLabel}.`
                    : COPY.nearby}
            </p>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                searchTown();
              }}
            >
              <label className="sr-only" htmlFor="town">
                Town or ZIP
              </label>
              <input
                id="town"
                value={placeQuery}
                onChange={(event) => setPlaceQuery(event.target.value)}
                placeholder="Town or ZIP"
                className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface px-4 text-base text-fg"
              />
              <button type="submit" className="min-h-12 rounded-xl border border-line px-4 text-sm font-semibold text-fg">
                Search
              </button>
            </form>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-surface p-1 shadow-sm ring-1 ring-line">
            <LaneButton selected={lane === "quick"} onClick={() => setLane("quick")} label="Quick stop" hint="Gas · counter · drive-through" tone="quick" />
            <LaneButton selected={lane === "lunch"} onClick={() => setLane("lunch")} label="Lunch" hint="A real plate, still on track" tone="lunch" />
          </div>

          {(locStatus === "loading" || locStatus === "asking") && !nearby ? (
            <div className="mt-8 flex flex-col items-center gap-4" role="status" aria-live="polite">
              <div className="relative grid size-16 place-items-center">
                <span className="absolute inset-0 animate-spin rounded-full border-4 border-[#303b34] border-t-[#b6f23d]" style={{ animationDuration: "0.9s" }} />
                <span className="font-display text-lg font-bold italic text-[#b6f23d]">GSG</span>
              </div>
              <p className="text-base font-semibold text-fg">Finding your best fuel.</p>
            </div>
          ) : locStatus === "error" && !nearby ? (
            <button type="button" onClick={shareLocation} className="mt-6 text-sm font-semibold text-accent">
              Try the search again
            </button>
          ) : nearby && !showSaved ? (
            <>
              {locStatus === "loading" || locStatus === "asking" ? <p className="mt-4 text-sm text-muted">Finding your best fuel.</p> : null}
              <NearList
                places={nearby.filter((place) => place.lane === lane && place.foodService !== "none")}
                profile={profile}
                pending={working}
                menus={menuCache.current}
                revision={menuTick}
                onPick={(id) => openPlace(id)}
                onSaved={() => setShowSaved(true)}
              />
            </>
          ) : (
            <p className="mt-6 text-base text-fg">Search a town or use your location. Menus show up only after they are read from that restaurant. Nothing is filled in.</p>
          )}
          {nearby && showSaved ? (
            <button type="button" onClick={() => setShowSaved(false)} className="mt-4 text-sm font-semibold text-accent">
              Back to places within 6 miles
            </button>
          ) : null}
        </>
      )}
    </main>
  );
}

const TIERS = ["Really good", "Pretty good", "Decent", "Okay", "Last choice"] as const;
type Tier = (typeof TIERS)[number];

const TIER_LINE: Record<Tier, string> = {
  "Really good": "Most of what you'd order here is high protein.",
  "Pretty good": "You can eat here and stay on track.",
  Decent: "There's a good order. You have to ask for it.",
  Okay: "You'll get by. Not if something better is close.",
  "Last choice": "Mostly bread or fried. Only if you're stuck.",
};

function judge(orders: Order[], board: string) {
  const ratios: number[] = [];
  const grams: number[] = [];
  const waits: number[] = [];
  for (const order of orders) {
    if (order.intent !== "hungry") continue;
    const totals = sum(order.lines);
    if (totals.p <= 0) continue;
    ratios.push(totals.cal / totals.p);
    if (order.price != null && order.price > 0) grams.push(order.price / totals.p);
    const minutes = Number(String(order.minutes ?? "").replace(/[^0-9]/g, ""));
    if (Number.isFinite(minutes) && minutes > 0) waits.push(minutes);
  }
  ratios.sort((a, b) => a - b);
  grams.sort((a, b) => a - b);
  waits.sort((a, b) => a - b);
  const mid = ratios.length ? ratios[Math.floor((ratios.length - 1) / 2)] : 40;
  const bestRatio = ratios[0] ?? 40;
  const bestGram = grams[0] ?? null;
  const wait = waits.length ? waits[Math.floor((waits.length - 1) / 2)] : 20;
  let tier: Tier = "Last choice";
  if (board === "any-pizza") tier = "Last choice";
  else if (board === "any-grill") tier = "Decent";
  else if (mid <= 15) tier = "Really good";
  else if (mid <= 19) tier = "Pretty good";
  else if (mid <= 24) tier = "Decent";
  else if (mid <= 30) tier = "Okay";
  return { tier, mid, bestRatio, bestGram, wait, board };
}

function menuBoard(place: NearbyPlace) {
  const n = place.name.toLowerCase();
  if (n.includes("fancy lee") || n.includes("fancylee")) return "fancy-lee";
  if (n.includes("sushi") || n.includes("sashimi") || n.includes("japanese")) return "any-sushi";
  return place.board;
}

function boardFor(id: string): { reality: string; orders: Order[] } | null {
  if (id === "typical-cooler") {
    const cooler = STOPS.find((item) => item.id === "seven");
    if (!cooler) return null;
    return {
      reality:
        "Typical convenience cooler, not this store's inventory. A shake, a turkey sandwich, or a tuna kit if you can see them. Skip the hot dogs unless they're actually in the case.",
      orders: cooler.orders,
    };
  }
  const stop = STOPS.find((item) => item.id === id);
  if (stop) return { reality: stop.reality, orders: stop.orders };
  const spot = [...MANORVILLE, ...CUISINES].find((item) => item.id === id);
  if (spot) return { reality: spot.reality, orders: spot.orders };
  return null;
}

function nearReality(place: NearbyPlace, fallback: string) {
  const miles = place.miles < 0.1 ? "under 0.1 miles" : `${place.miles} miles`;
  return `${place.name} is ${miles} from you. ${fallback}`;
}

function NearList({
  places,
  profile,
  pending,
  menus,
  revision,
  onPick,
  onSaved,
}: {
  places: NearbyPlace[];
  profile: FuelProfile;
  pending: string[];
  menus: Record<string, { orders: Order[]; note: string }>;
  revision: number;
  onPick: (id: string) => void;
  onSaved: () => void;
}) {
  void revision;
  const limited = profile.maxPrice != null || profile.minProtein != null || profile.maxMinutes != null || profile.maxCalories != null;
  const ranked = places
    .map((place) => {
      const orders = menus[place.id]?.orders;
      const fit = qualifyPlace(orders, pending.includes(place.id), profile);
      const matches = orders?.filter((order) => fitsProfile(order, profile)).length ?? 0;
      return { place, fit, matches };
    })
    .sort((a, b) => {
      const rank = { matching: 0, looking: 1, unknown: 2, outside: 3 };
      return rank[a.fit] - rank[b.fit] || b.matches - a.matches || a.place.miles - b.place.miles;
    });
  const withFood = ranked.filter((row) => {
    const orders = menus[row.place.id]?.orders ?? [];
    if (orders.length === 0) return false;
    if (!limited) return true;
    return orders.some((order) => fitsProfile(order, profile));
  });
  const ready = withFood;
  const checking = ranked.filter((row) => (menus[row.place.id]?.orders.length ?? 0) === 0);
  const unlocks = ranked.flatMap((row) => {
    const hint = menus[row.place.id] ? budgetUnlock(menus[row.place.id].orders, profile) : null;
    return hint ? [hint] : [];
  });
  const bestUnlock = unlocks.sort((a, b) => b.count - a.count)[0];
  return (
    <div className="mt-6">
      <h2 className="text-sm font-semibold text-muted">{limited ? "Matches your limits" : "Places near you"}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {places.length === 0
          ? "The area search did not return places. That does not mean there is no food here."
          : ready.length > 0
            ? `${places.length} places found within 6 miles. ${ready.length} already have meals. ${checking.length ? `${checking.length} menus are being read at the same time.` : ""}`
            : `${places.length} places found within 6 miles. Their menus are being read at the same time. Nothing is being skipped because it was not saved before.`}
      </p>
      {bestUnlock ? (
        <p className="mt-2 text-sm font-semibold text-[#ffb547]">{bestUnlock.count} saved meals open up at ${bestUnlock.price}. The limit stays where you set it.</p>
      ) : null}
      <ul className="mt-3 flex flex-col gap-2">
        {ranked.map((row) => {
          const orders = menus[row.place.id]?.orders ?? [];
          const searching = orders.length === 0;
          return (
            <li key={row.place.id}>
              <PickRow
                title={row.place.name}
                detail={[`${row.place.miles} mi`, searching ? "Searching this menu" : row.fit === "matching" ? `${row.matches} fit` : row.place.detail].filter(Boolean).join(" · ")}
                shot={logoFor(row.place.name) ?? shotFor(`${row.place.name} ${row.place.lane}`)}
                logo={logoFor(row.place.name) != null}
                mark={row.fit === "matching"}
                tags={[searching ? "Searching" : row.fit === "matching" ? "Fits" : ""].filter(Boolean)}
                onClick={() => onPick(row.place.id)}
              />
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={onSaved} className="mt-4 text-sm font-semibold text-accent">
        Show the sample board
      </button>
    </div>
  );
}

function Mark({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-2xl bg-[#101411]/80 px-2 py-3 text-center shadow-sm ring-1 ring-[#53685a]">
      <p className={"font-display text-xl leading-none font-bold " + (tone ?? "text-protein")}>{value}</p>
      <p className="mt-2 text-xs text-[#d7e5d1]">{label}</p>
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
  const on =
    tone === "quick"
      ? "bg-gradient-to-br from-[#b6f23d] to-[#32b768] text-[#101411]"
      : "bg-gradient-to-br from-[#ffb547] to-[#facc15] text-[#101411]";
  const Icon = tone === "quick" ? Zap : Utensils;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={"min-h-14 rounded-xl px-3 py-2 text-center transition duration-200 " + (selected ? on : "text-fg")}
    >
      <span className="flex items-center justify-center gap-1 text-base leading-none font-semibold">
        <Icon className="size-4" aria-hidden="true" />
        {label}
      </span>
      <span className={"mt-1 block text-xs leading-snug " + (selected ? "text-accent-ink" : "text-muted")}>
        {hint}
      </span>
    </button>
  );
}

function StopList({ stops, stateCode, goals, profile, onPick }: { stops: Stop[]; stateCode: string; goals: GoalId[]; profile: FuelProfile; onPick: (id: string) => void }) {
  const groups = ["Convenience", "Fast food"] as const;
  const stateName = STATES.find((state) => state.code === stateCode)?.name ?? stateCode;
  const regional = stops.some((stop) => stop.states !== "*");
  const ranked = stops.slice().sort((a, b) => rankStore(b.orders, goals, profile, "quick") - rankStore(a.orders, goals, profile, "quick"));

  return (
    <div className="mt-6 flex flex-col gap-8">
      {stateCode === "NY" ? (
        <section>
          <h2 className="text-sm font-semibold text-muted">
            Around Manorville
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Saved stops for this state. Open one and pick an order.
          </p>
          <ul className="mt-3 flex flex-col gap-2">
            {ranked
              .filter((stop) => stop.board === "manorville")
              .map((stop) => (
                <li key={stop.id}>
                  <PickRow
                    title={stop.name}
                    detail={stop.how}
                    shot={logoFor(stop.name) ?? shotFor(`${stop.name} ${stop.how} ${stop.group}`)}
                    logo={logoFor(stop.name) != null}
                    mark={strongBoard(stop.orders)}
                    onClick={() => onPick(stop.id)}
                  />
                </li>
              ))}
          </ul>
        </section>
      ) : null}
      {groups.map((group) => {
        const items = ranked.filter((stop) => stop.group === group && stop.board !== "manorville");
        if (items.length === 0) return null;
        return (
          <section key={group}>
            <h2 className="text-sm font-semibold text-muted">{group}</h2>
            <ul className="mt-3 flex flex-col gap-2">
              {items.map((stop) => (
                <li key={stop.id}>
                  <PickRow
                    title={stop.name}
                    detail={stop.how}
                    shot={logoFor(stop.name) ?? shotFor(`${stop.name} ${stop.how} ${stop.group}`)}
                    logo={logoFor(stop.name) != null}
                    mark={strongBoard(stop.orders)}
                    onClick={() => onPick(stop.id)}
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="text-sm leading-relaxed text-muted">
        {regional
          ? `Showing national chains plus the local ones loaded for ${stateName}. Not a live shelf count.`
          : `${stateName} local chains aren't loaded yet. These are the national stops. Not a live shelf count.`}
      </p>
    </div>
  );
}

function LunchList({ spots, stateCode, goals, profile, onPick }: { spots: LunchSpot[]; stateCode: string; goals: GoalId[]; profile: FuelProfile; onPick: (id: string) => void }) {
  const local = stateCode === "NY";
  const ranked = spots.slice().sort((a, b) => rankStore(b.orders, goals, profile, "lunch") - rankStore(a.orders, goals, profile, "lunch"));
  return (
    <div className="mt-6">
      <h2 className="text-sm font-semibold text-muted">
        {local ? "Around Manorville" : "How to order"}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {local
          ? "Lunch spots for this area. Availability may vary."
          : "This state doesn't have a town board yet. Pick the kind of place you can see, and use the order."}
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {ranked.map((spot) => (
          <li key={spot.id}>
            <PickRow
              title={spot.name}
              detail={`${spot.where} · ${qualifyingCount(spot.orders, goals, "lunch")} strong matches`}
              shot={shotFor(`${spot.name} ${spot.how}`)}
              logo={false}
              mark={strongBoard(spot.orders)}
              onClick={() => onPick(spot.id)}
            />
          </li>
        ))}
      </ul>
      {local ? (
        <p className="mt-6 text-sm leading-relaxed text-muted">
          Nothing on this list is open or close enough? Switch to Quick stop. A 7-Eleven shake beats standing in a pizza shop talking yourself into a pie.
        </p>
      ) : null}
    </div>
  );
}

function shotFor(text: string) {
  const t = text.toLowerCase();
  if (t.includes("reuben")) return "/shots/reuben.jpg";
  if (t.includes("philly") || t.includes("cheese steak") || t.includes("cheesesteak")) return "/shots/philly.jpg";
  if (t.includes("parmesan") || t.includes("parm")) return "/shots/parm.jpg";
  if (t.includes("tuna")) return "/shots/tuna.jpg";
  if (t.includes("pastrami") || t.includes("new yorker")) return "/shots/pastrami.jpg";
  if (t.includes("falafel")) return "/shots/falafel.jpg";
  if (t.includes("gyro")) return "/shots/gyro.jpg";
  if (t.includes("souvlaki") || t.includes("greek") || t.includes("pita")) return "/shots/greek.jpg";
  if (t.includes("tso") || t.includes("sweet and sour") || t.includes("sweet & sour")) return "/shots/tso.jpg";
  if (t.includes("broccoli") || t.includes("chinese") || t.includes("asian pearl") || t.includes("asian"))
    return "/shots/chinese.jpg";
  if (t.includes("salad")) return "/shots/salad.jpg";
  if (t.includes("chili")) return "/shots/chili.jpg";
  if (t.includes("bacon, egg") || t.includes("egg and cheese") || t.includes("wake-up") || t.includes("egg mcmuffin") || t.includes("breakfast"))
    return "/shots/breakfast.jpg";
  if (t.includes("red bridge") || t.includes("grilled chicken sandwich") || t.includes("grilled chicken sub") || t.includes("sports illustrated") || t.includes("fresh mozzarella") || t.includes("honey dijon"))
    return "/shots/grilledchicken.jpg";
  if (t.includes("wrap") || t.includes("santa fe") || t.includes("turkey classic") || (t.includes("turkey") && t.includes("cheese")))
    return "/shots/wrap.jpg";
  if (t.includes("country club") || t.includes("turkey club") || t.includes("blt") || t.includes("american") || t.includes("roast beef") || t.includes("hero") || t.includes("cold cut"))
    return "/shots/hero.jpg";
  if (t.includes("wing")) return "/shots/wings.jpg";
  if (t.includes("nugget") || t.includes("8-count") || t.includes("chick-fil")) return "/shots/nuggets.jpg";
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

function strongBoard(orders: Order[]) {
  return orders.filter((order) => order.intent === "hungry" && (ratioOf(order) ?? 99) <= 12).length >= 2;
}

function PickRow({
  title,
  detail,
  shot,
  logo,
  mark,
  tags,
  onClick,
}: {
  title: string;
  detail: string;
  shot: string;
  logo: boolean;
  mark: boolean;
  tags?: string[];
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-surface px-3 py-3 text-left shadow-sm ring-1 ring-line"
    >
      {logo ? (
        <img src={shot} alt="" className="size-11 shrink-0 rounded-xl bg-white object-contain p-1 ring-1 ring-line" />
      ) : (
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-base font-bold text-accent">
          {title.trim().charAt(0).toUpperCase()}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-base leading-tight font-semibold text-fg">{title}</span>
        <span className="mt-1 block text-sm text-muted">{detail}</span>
        {tags && tags.length > 0 ? (
          <span className="mt-2 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <span key={tag} className="inline-block rounded-md bg-accent-soft px-1.5 py-0.5 text-xs font-semibold text-accent">
                {tag}
              </span>
            ))}
          </span>
        ) : null}
        {mark ? <span className="mt-1 block text-sm font-semibold text-accent">Strong board</span> : null}
      </span>
      <ChevronRight className="size-5 shrink-0 text-accent" aria-hidden="true" />
    </button>
  );
}
function PlaceView({
  name,
  reality,
  orders,
  phone,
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
}: {
  name: string;
  reality: string;
  orders: Order[];
  phone?: string;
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
}) {
  const [focus, setFocus] = useState<"ratio" | "lean" | "carb" | "fiber" | "value" | "fast">("ratio");
  const shown = useMemo(() => {
    const rows = orders.filter((order) => order.intent === intent && (!strictGoals || (order.evidence !== "UNCONFIRMED_USUAL_ORDER" && meetsGoals(order, goals, lane))) && fitsProfile(order, profile)).slice();
    const protein = (order: Order) => sum(order.lines).p;
    const carbs = (order: Order) => sum(order.lines).c;
    const fiber = (order: Order) => sum(order.lines).fiber ?? -1;
    rows.sort((a, b) => {
      if (goals[0] !== "overall" || goals.length > 1) return (goalMatch(b, goals, lane) ?? -1) - (goalMatch(a, goals, lane) ?? -1);
      if (focus === "lean") return protein(b) - protein(a);
      if (focus === "carb") return carbs(a) - carbs(b);
      if (focus === "fiber") return fiber(b) - fiber(a);
      if (focus === "value") return (perGram(a) ?? 99) - (perGram(b) ?? 99);
      if (focus === "fast") return (Number(a.minutes.replace(/\D/g, "")) || 99) - (Number(b.minutes.replace(/\D/g, "")) || 99);
      const ar = ratioOf(a);
      const br = ratioOf(b);
      if (ar == null) return 1;
      if (br == null) return -1;
      return ar - br;
    });
    return rows;
  }, [orders, intent, focus, goals, lane, strictGoals, profile]);
  const bestBuy = shown.reduce<number | null>((lowest, order) => {
    const cost = perGram(order);
    if (cost == null) return lowest;
    return lowest == null || cost < lowest ? cost : lowest;
  }, null);
  const combos = lane === "quick" ? fuelCombos(orders.filter((order) => order.intent === intent), profile) : [];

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
      <p className="mt-3 text-base leading-relaxed text-fg">{reality}</p>
      {mapsUrl ? (
        <a className="mt-3 inline-flex min-h-11 items-center font-semibold text-accent" href={mapsUrl} target="_blank" rel="noreferrer">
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
              onClick={() => onIntent(item.id)}
              className={
                "min-h-12 rounded-xl border px-4 py-3 text-left transition-colors duration-200 " +
                (selected
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-line bg-surface text-fg hover:border-accent")
              }
            >
              <span className="block text-base font-semibold">{item.label}</span>
              <span className={"mt-1 block text-sm " + (selected ? "text-accent-ink" : "text-muted")}>
                {item.hint}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex gap-2 overflow-x-auto">
        {[
          ["ratio", "Best ratio"],
          ["lean", "More protein"],
          ["carb", "Fewer carbs"],
          ["fiber", "More fiber"],
          ["value", "Best value"],
          ["fast", "Fastest"],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFocus(id as typeof focus)}
            className={
              "shrink-0 rounded-full border px-3 py-2 text-sm font-semibold " +
              (focus === id
                ? id === "carb"
                  ? "border-[#a78bfa] bg-[#a78bfa] text-[#101411]"
                  : id === "fiber"
                    ? "border-[#facc15] bg-[#facc15] text-[#101411]"
                    : id === "value"
                      ? "border-[#32b768] bg-[#32b768] text-[#101411]"
                      : id === "fast"
                        ? "border-[#ffb547] bg-[#ffb547] text-[#101411]"
                        : id === "lean"
                          ? "border-[#b6f23d] bg-[#b6f23d] text-[#101411]"
                          : "border-[#38bdf8] bg-[#38bdf8] text-[#101411]"
                : "border-line bg-surface text-muted")
            }
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5 flex flex-col gap-4">
        {combos.length ? (
          <section className="rounded-2xl bg-[#1c231e] p-4 ring-1 ring-[#53685a]">
            <h3 className="font-display text-xl font-bold text-[#b6f23d]">Cooler combo</h3>
            <p className="mt-1 text-xs text-muted">Built only from items already on this stop's menu.</p>
            <ul className="mt-3 flex flex-col gap-2">
              {combos.map((combo) => (
                <li key={combo.titles.join("|")} className="text-sm text-fg">
                  <span className="font-semibold">{combo.titles.join(" + ")}</span>
                  <span className="mt-1 block text-[#b6f23d]">{combo.protein}g protein · {combo.calories} cal{combo.price == null ? "" : ` · ${money(combo.price)}`}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {shown.length > 1 ? (
          <p className="text-sm leading-relaxed text-muted">
            Best match first. A price or time limit hides meals that do not fit. A missing price stays off a budget list.
          </p>
        ) : null}
        {shown.length === 0 ? <p className="text-sm text-fg">Nothing here fits the goals, price, or time you set.</p> : null}
        {shown.map((order) => (
          <OrderCard key={order.id} order={order} bestBuy={perGram(order) != null && perGram(order) === bestBuy} lane={lane} goals={goals} saved={savedMeals.includes(order.id)} onSave={() => onSave(order.id)} />
        ))}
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

function perGram(order: Order): number | null {
  if (order.price == null || order.price <= 0) return null;
  const protein = sum(order.lines).p;
  if (protein <= 0) return null;
  return order.price / protein;
}

function MacroBar({ protein, carbs, fat }: { protein: number; carbs: number; fat: number }) {
  const pk = protein * 4;
  const ck = carbs * 4;
  const fk = fat * 9;
  const total = pk + ck + fk || 1;
  return (
    <div className="mt-3" aria-hidden="true">
      <div className="flex h-2 overflow-hidden rounded-full bg-[#101411]">
        <span style={{ width: `${(pk / total) * 100}%`, background: "#b6f23d" }} />
        <span style={{ width: `${(ck / total) * 100}%`, background: "#a78bfa" }} />
        <span style={{ width: `${(fk / total) * 100}%`, background: "#38bdf8" }} />
      </div>
      <p className="mt-1 flex justify-between text-[10px] font-semibold tracking-wide uppercase">
        <span className="text-[#b6f23d]">Protein</span>
        <span className="text-[#a78bfa]">Carb</span>
        <span className="text-[#38bdf8]">Fat</span>
      </p>
    </div>
  );
}

function rankStore(orders: Order[], goals: GoalId[], profile: FuelProfile, lane: "quick" | "lunch") {
  const fit = orders.filter((order) => fitsProfile(order, profile));
  if (!fit.length) return -1;
  return placeMatch(fit, goals, lane);
}

function money(value: number) {
  return `$${value.toFixed(2)}`;
}

function OrderCard({ order, bestBuy, lane, goals, saved, onSave }: { order: Order; bestBuy: boolean; lane: "quick" | "lunch"; goals: GoalId[]; saved: boolean; onSave: () => void }) {
  const unavailable = order.nutritionStatus === "unavailable";
  const totals = sum(order.lines);
  const ratio = !unavailable && totals.p > 0 ? Math.round(totals.cal / totals.p) : null;
  const cost = perGram(order);
  const card = unavailable ? null : scoreBreakdown(order, lane);
  const match = unavailable ? null : goalMatch(order, goals, lane);
  const ask = unavailable ? null : smartAsk(order, lane);
  const badges = nutritionBadges({
    title: order.title,
    protein: totals.p,
    carbs: totals.c,
    fat: totals.f,
    fiber: totals.fiber,
    minutes: order.minutes,
    bestValue: bestBuy,
    published: order.nutritionStatus === "published",
  });

  const photo = mealPhoto(order.title);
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
          {card ? <p className="mt-2 text-sm font-semibold text-[#b6f23d]">{card.rating} · {Math.round(card.total)} GSG</p> : null}
          {match != null && goals[0] !== "overall" ? <p className="mt-1 text-sm font-semibold text-[#38bdf8]">Goal match {Math.round(match)}</p> : null}
        </div>
        {card ? <ScoreRing score={card.total} /> : (
        <p className="text-right">
          <span className="font-display block text-4xl leading-none font-bold text-protein">{unavailable ? "—" : `${totals.p}`}<span className="text-lg">g</span></span>
          <span className="text-xs text-muted">protein</span>
        </p>
        )}
      </div>
      <div className="px-4 pb-3">
      <MealBadges badges={badges} limit={3} />
      {!unavailable ? <MacroBar protein={totals.p} carbs={totals.c} fat={totals.f} /> : null}
      <dl className={"mt-3 grid gap-2 text-center " + (totals.fiber > 0 ? "grid-cols-4" : "grid-cols-3")}>
        <Stat label="Cal" value={unavailable ? "—" : String(totals.cal)} tone="text-[var(--color-cal)]" />
        <Stat label="Carb" value={unavailable ? "—" : `${totals.c}g`} tone="text-[var(--color-carb)]" />
        <Stat label="Fat" value={unavailable ? "—" : `${totals.f}g`} tone="text-[var(--color-fat)]" />
        {totals.fiber > 0 ? <Stat label="Fiber" value={`${totals.fiber}g`} tone="text-[var(--color-fiber)]" /> : null}
      </dl>
      <div className={"mt-2 grid gap-2 text-center " + (order.minutes ? "grid-cols-3" : "grid-cols-2")}>
        {order.minutes ? (
          <p className="rounded-2xl bg-surface-2 px-1 py-2">
            <span className="font-display block text-xl leading-none font-extrabold tabular-nums">{order.minutes.replace("About ", "")}</span>
            <span className="text-xs tracking-wide text-muted uppercase">time</span>
          </p>
        ) : null}
        <p className="rounded-2xl bg-surface-2 px-1 py-2">
          <span className="font-display block text-xl leading-none font-extrabold tabular-nums">{order.price == null ? "—" : money(order.price)}</span>
          <span className="text-xs tracking-wide text-muted uppercase">{order.priceStatus === "verified" ? "price" : "est. price"}</span>
        </p>
        <p className="rounded-2xl bg-surface-2 px-1 py-2">
          <span className="font-display block text-xl leading-none font-extrabold tabular-nums">{ratio == null ? "—" : `1:${ratio}`}</span>
          <span className="text-xs tracking-wide text-muted uppercase">protein</span>
        </p>
      </div>
      {cost != null ? <p className="mt-2 text-sm text-muted">{money(cost)} per gram of protein{bestBuy ? " · Best value" : ""}</p> : null}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onSave} className={"rounded-full px-3 py-2 text-xs font-semibold " + (saved ? "bg-[#fb7185] text-[#101411]" : "border border-line text-muted")}>
          {saved ? "Saved" : "Save"}
        </button>
        {ask ? (
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(ask.say)}
            className="rounded-full bg-[#32b768] px-3 py-2 text-xs font-semibold text-[#101411]"
          >
            Copy my order
          </button>
        ) : null}
      </div>
      {ask ? (
        <div className="mt-3 rounded-2xl bg-[#101411] p-3 ring-1 ring-[#32b768]">
          <p className="text-xs font-semibold tracking-wide text-[#32b768] uppercase">Ask for it this way</p>
          <p className="mt-1 text-sm text-fg">{ask.say}</p>
          <p className="mt-2 text-sm text-[#b6f23d]">{ask.protein}g protein · {ask.calories} cal · score {Math.round(ask.before)} to {Math.round(ask.after)}</p>
          {ask.price != null ? <p className="text-sm text-[#facc15]">About {money(ask.price)} if they charge for the extra protein.</p> : null}
          <p className="mt-1 text-xs text-muted">{ask.note}</p>
        </div>
      ) : null}
      <p className="mt-1 text-xs text-muted">{order.nutritionStatus === "published" ? COPY.published : order.nutritionStatus === "unavailable" ? "Nutrition was not printed with this item." : COPY.estimated}</p>
      <details className="mt-2">
        <summary className="cursor-pointer text-sm font-semibold text-muted">Performance breakdown</summary>
        {card ? (
          <ul className="mt-3 flex flex-col gap-2">
            {card.parts.map((part) => (
              <li key={part.id}>
                <div className="flex justify-between text-xs font-semibold text-muted">
                  <span>{part.label}</span>
                  <span>{part.earned == null ? "Not listed" : `${part.earned}/${part.max}`}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#101411]">
                  <div className="h-full bg-[#b6f23d]" style={{ width: part.earned == null ? "0%" : `${(part.earned / part.max) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {card && card.why.length ? (
          <ul className="mt-3 flex flex-col gap-1">
            {card.why.map((line) => (
              <li key={line} className="text-sm text-fg">{line}</li>
            ))}
          </ul>
        ) : null}
        {card?.perGram != null ? <p className="mt-2 text-sm text-muted">{money(card.perGram)} per gram · {card.perDollar?.toFixed(1)}g protein per dollar</p> : null}
        {order.lines[0]?.detail ? <p className="mt-2 text-sm text-muted">{order.lines[0].detail}</p> : null}
        {order.sourceUrl ? (
          <a className="mt-2 block text-sm font-semibold text-accent" href={order.sourceUrl} target="_blank" rel="noreferrer">
            View menu source
          </a>
        ) : null}
      </details>
      </div>
      {(order.tags ?? []).length ? (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            {(order.tags ?? []).slice(0, 3).map((tag) => (
              <span key={tag.id} className="rounded-full border border-line px-2 py-1 text-xs font-semibold text-fg">
                {tag.label}
              </span>
            ))}
          </div>
          <details className="mt-2">
            <summary className="cursor-pointer text-sm font-semibold text-muted">Why these tags</summary>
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

function ScoreRing({ score }: { score: number }) {
  const turn = Math.max(0, Math.min(100, score));
  const color = score >= 90 ? "#b6f23d" : score >= 80 ? "#32b768" : score >= 70 ? "#2dd4bf" : score >= 60 ? "#38bdf8" : score >= 50 ? "#ffb547" : "#fb7185";
  return (
    <div className="grid size-16 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(${color} ${turn * 3.6}deg, #303b34 0deg)` }} aria-label={`GSG score ${Math.round(score)}`}>
      <div className="grid size-12 place-items-center rounded-full bg-surface">
        <span className="font-display text-lg leading-none font-bold" style={{ color }}>{Math.round(score)}</span>
      </div>
    </div>
  );
}

function ratioOf(order: Order): number | null {
  const totals = sum(order.lines);
  if (totals.p <= 0) return null;
  return totals.cal / totals.p;
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 px-1 py-3 shadow-sm ring-1 ring-line">
      <dt className="text-xs tracking-wide text-muted uppercase">{label}</dt>
      <dd className={"font-display text-2xl leading-none font-extrabold tabular-nums " + (tone ?? "text-fg")}>{value}</dd>
    </div>
  );
}
