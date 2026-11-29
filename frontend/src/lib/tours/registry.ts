import type { TourDef } from "./types";
import { welcomeTour } from "./defs/welcome";
import { contactTour } from "./defs/contact";
import { orderTour } from "./defs/order";
import { trackingTour } from "./defs/tracking";
import { paymentTour } from "./defs/payment";
import { automationTour } from "./defs/automation";

/** Recorridos en el orden en que se sugieren. */
export const TOURS: TourDef[] = [
  welcomeTour,
  contactTour,
  orderTour,
  trackingTour,
  paymentTour,
  automationTour,
];

export const WELCOME_TOUR_ID = welcomeTour.id;

export function getTour(id: string): TourDef | undefined {
  return TOURS.find((tour) => tour.id === id);
}
