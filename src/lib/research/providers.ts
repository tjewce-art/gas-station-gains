export type ProviderStatus = "connected" | "available_without_key" | "needs_credentials";

export type ResearchProvider = {
  id: string;
  category: string;
  status: ProviderStatus;
  note: string;
};

export const RESEARCH_PROVIDERS: ResearchProvider[] = [
  { id: "openstreetmap", category: "maps", status: "available_without_key", note: "Used for nearby places when Google Places is not connected." },
  { id: "healthyfastfood", category: "chain-nutrition", status: "available_without_key", note: "Published chain nutrition for known national menus." },
  { id: "restaurant-website", category: "website", status: "available_without_key", note: "Reads a public HTML menu page when the place has a website." },
  { id: "google-places", category: "maps", status: "needs_credentials", note: "Set GOOGLE_PLACES_API_KEY. Not connected until that key exists." },
  { id: "optional-ai", category: "background-candidates", status: "needs_credentials", note: "Optional background worker only (src/workers/optional-ai). Off unless GSG_AI_RESEARCH_ENABLED=1, GSG_AI_SPEND_APPROVED=1, a daily call budget and a key are set. Proposes candidate URLs only; never used in customer requests." },
  { id: "firecrawl", category: "extraction", status: "needs_credentials", note: "Not installed. Needs a Firecrawl API key and owner approval." },
  { id: "souslab", category: "menu-database", status: "needs_credentials", note: "Not used. Menus are read from public pages, not a purchased catalog." },
  { id: "menuportal", category: "menu-database", status: "needs_credentials", note: "Not used. Menus are read from public pages, not a purchased catalog." },
  { id: "menus-api", category: "menu-database", status: "needs_credentials", note: "Not used. Menus are read from public pages, not a purchased catalog." },
];

export function connectedProviders() {
  return RESEARCH_PROVIDERS.filter((provider) => provider.status !== "needs_credentials");
}
