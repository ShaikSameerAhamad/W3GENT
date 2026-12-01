import MovedTo from "@/components/shell/MovedTo";

// Capabilities moved into each site's "Actions & kit".
export default function CapabilitiesMoved() {
  return <MovedTo section="actions" fallback="/app?add=1" />;
}
