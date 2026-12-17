import { Outlet } from "react-router-dom";
import { usePublishedListings } from "./use-public-jobs";

export function CareersLayout() {
  const listings = usePublishedListings();
  return <Outlet context={listings} />;
}
