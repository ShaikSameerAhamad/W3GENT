import MovedTo from "@/components/shell/MovedTo";

// "List your site" moved into onboarding and each site's Health (listing).
export default function ListMoved() {
  return <MovedTo section="health#listing" fallback="/app?add=1" />;
}
